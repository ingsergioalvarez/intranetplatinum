import {
  NIVEL_PARECIDO_LABEL,
  nivelParecido,
  type BitacoraPerfilQuery,
  type CategoriaPerfil,
  type EntradaPerfil,
  type Paginated,
  type TipoEventoBitacora,
} from '@platinum/shared';
import { HttpError, firmarArchivo } from '../../core';
import { getPrisma } from '../../core/data/prisma';

/**
 * Bitácora completa de una persona (A-166): junta en una sola línea de tiempo lo que ya se guarda en tres lugares (la bitácora
 * del guardia, la auditoría y los intentos de rostro) y lo cuenta en tercera persona. No guarda nada nuevo ni borra nada.
 */

/** Lo que se lee de cada origen, ya sin Prisma (para probar con dobles). */
export interface FilasPerfil {
  nombre: string;
  eventos: {
    id: number;
    tipo: TipoEventoBitacora;
    ocurrioEn: Date;
    detalle: string;
    actorNombre: string | null;
    fotoClave: string | null;
  }[];
  auditoria: {
    id: number;
    accion: string;
    fecha: Date;
    datos: unknown;
    /** Quien hizo la acción (puede ser la propia persona). */
    actorId: number | null;
    actorNombre: string | null;
  }[];
  /** Intentos en los que la cámara reconoció la cara de esta persona en la cuenta de otra. */
  conSuCara: {
    id: number;
    creadaEn: Date;
    motivo: string;
    distancia: number | null;
    fotoClave: string;
    deNombre: string;
  }[];
}

export interface BitacoraPerfilPuerto {
  /** null si la persona no existe. */
  filas(usuarioId: number): Promise<FilasPerfil | null>;
}

/** Cuántas filas se leen de cada origen (la más reciente primero). */
const TOPE = 1500;

/** Acciones de auditoría que ya salen como evento de la bitácora: se omiten para no repetirlas. */
const YA_EN_BITACORA = [
  'asistencia.autoregistro_rostro',
  'asistencia.registrar_rostro',
  'asistencia.eliminar_rostro',
  'asistencia.aprobar_rostro',
  'asistencia.rechazar_rostro',
  'asistencia.incidencia_rostro',
  'asistencia.rostro_no_soy',
];

export const bitacoraPerfilConPrisma: BitacoraPerfilPuerto = {
  async filas(usuarioId) {
    const prisma = getPrisma();
    const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } });
    if (!usuario) return null;
    const [eventos, auditoria, conSuCara] = await Promise.all([
      prisma.eventoBitacora.findMany({
        where: { usuarioId },
        orderBy: [{ ocurrioEn: 'desc' }, { id: 'desc' }],
        take: TOPE,
        select: { id: true, tipo: true, ocurrioEn: true, detalle: true, actor: { select: { nombre: true } }, incidencia: { select: { fotoClave: true } } },
      }),
      prisma.auditoria.findMany({
        where: {
          accion: { notIn: YA_EN_BITACORA },
          OR: [
            { entidad: 'usuarios', entidadId: String(usuarioId) },
            { usuarioId, accion: { startsWith: 'auth.' } },
            { accion: 'auth.dispositivo_quitado_admin', datos: { path: '$.guardiaId', equals: usuarioId } },
          ],
        },
        orderBy: { id: 'desc' },
        take: TOPE,
        select: { id: true, accion: true, fecha: true, datos: true, usuarioId: true, usuario: { select: { nombre: true } } },
      }),
      prisma.incidenciaRostro.findMany({
        where: { rostroDeId: usuarioId },
        orderBy: { id: 'desc' },
        take: TOPE,
        select: { id: true, createdAt: true, motivo: true, distancia: true, fotoClave: true, usuario: { select: { nombre: true } } },
      }),
    ]);
    return {
      nombre: usuario.nombre,
      eventos: eventos.map((e) => ({
        id: e.id,
        tipo: e.tipo,
        ocurrioEn: e.ocurrioEn,
        detalle: e.detalle,
        actorNombre: e.actor?.nombre ?? null,
        fotoClave: e.incidencia?.fotoClave ?? null,
      })),
      auditoria: auditoria.map((a) => ({ id: Number(a.id), accion: a.accion, fecha: a.fecha, datos: a.datos, actorId: a.usuarioId, actorNombre: a.usuario?.nombre ?? null })),
      conSuCara: conSuCara.map((i) => ({ id: i.id, creadaEn: i.createdAt, motivo: i.motivo, distancia: i.distancia, fotoClave: i.fotoClave, deNombre: i.usuario.nombre })),
    };
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------------------------------------------------

type Datos = Record<string, unknown>;
const obj = (d: unknown): Datos => (d && typeof d === 'object' && !Array.isArray(d) ? (d as Datos) : {});
const txt = (v: unknown): string => (v === null || v === undefined || v === '' ? 'vacío' : typeof v === 'boolean' ? (v ? 'sí' : 'no') : String(v));

const CAMPOS: Record<string, string> = {
  nombre: 'nombre',
  email: 'correo',
  telefono: 'teléfono',
  telefonoPersonal: 'teléfono personal',
  rol: 'rol',
  turnoId: 'turno de checadas',
  activo: 'activo',
};

const categoriaDeEvento = (tipo: TipoEventoBitacora): CategoriaPerfil => {
  if (tipo === 'incidencia_rostro' || tipo.startsWith('rostro_')) return 'rostro';
  if (tipo === 'asignacion' || tipo === 'asignacion_cambio' || tipo === 'asignacion_fin' || tipo === 'grupo_alta' || tipo === 'grupo_baja') return 'sitio';
  return 'asistencia';
};

/** Dónde queda la persona según el dato guardado al cambiar de sitio. */
function ubicacionTexto(u: unknown): string {
  const d = obj(u);
  if (d.comodin) return d.supervisor ? `comodín de ${txt(d.supervisor)}` : 'comodín';
  return d.sitio ? txt(d.sitio) : 'sin sitio';
}

const CONCLUSION: Record<string, string> = { falsa_alarma: 'falsa alarma', confirmada: 'confirmada' };

/** Cómo se cuenta una acción de la auditoría; null si no aporta a la bitácora de la persona. */
function textoAuditoria(accion: string, datos: unknown, propia: boolean): { categoria: CategoriaPerfil; texto: string } | null {
  const d = obj(datos);
  switch (accion) {
    case 'usuarios.crear': {
      const extra = [d.sitio ? `en ${txt(d.sitio)}` : null, d.comodin ? 'comodín' : null].filter(Boolean).join(', ');
      return { categoria: 'cuenta', texto: `Se creó su cuenta (${txt(d.rol)}${extra ? `, ${extra}` : ''})` };
    }
    case 'usuarios.editar': {
      const antes = obj(d.antes);
      const despues = obj(d.despues);
      const cambios = Object.keys(despues).map((k) => `${CAMPOS[k] ?? k}: «${txt(antes[k])}» → «${txt(despues[k])}»`);
      return { categoria: 'cuenta', texto: cambios.length ? `Se cambiaron sus datos. ${cambios.join('; ')}` : 'Se editaron sus datos' };
    }
    case 'usuarios.permisos_personalizados_borrados':
      return { categoria: 'cuenta', texto: `Al cambiarle el rol (${txt(d.rolAnterior)} → ${txt(d.rolNuevo)}) se borraron sus ${txt(d.borrados)} permisos personalizados` };
    case 'usuarios.cambiar_sitio': {
      const cerradas = Number(d.turnosCerrados) || 0;
      return {
        categoria: 'sitio',
        texto:
          `Cambió de ${ubicacionTexto(obj(d.antes))} a ${ubicacionTexto(obj(d.despues))}` +
          (cerradas > 0 ? `; se cerraron ${cerradas} ${cerradas === 1 ? 'turno' : 'turnos'}` : '') +
          (d.motivo ? `. Motivo: ${txt(d.motivo)}` : ''),
      };
    }
    case 'usuarios.super_admin_asignar':
      return { categoria: 'cuenta', texto: 'Se le dio el rol de super administrador' };
    case 'usuarios.super_admin_quitar':
      return { categoria: 'cuenta', texto: 'Se le quitó el rol de super administrador' };
    case 'usuarios.baja':
      return { categoria: 'cuenta', texto: 'Se dio de baja su cuenta' };
    case 'usuarios.reactivar':
      return { categoria: 'cuenta', texto: 'Se reactivó su cuenta' };
    case 'usuarios.reset_password':
      return { categoria: 'cuenta', texto: 'Se le generó una contraseña temporal: debe cambiarla al entrar' };
    case 'privacidad.aceptar':
      return { categoria: 'cuenta', texto: `Aceptó el aviso de privacidad${d.version ? ` (versión ${txt(d.version)})` : ''}` };
    case 'auth.cambiar_password':
      return { categoria: 'cuenta', texto: 'Cambió su contraseña' };
    case 'auth.cuenta_bloqueada':
      return { categoria: 'cuenta', texto: 'Su cuenta se bloqueó por demasiados intentos fallidos' };
    case 'auth.login':
      return { categoria: 'accesos', texto: 'Inició sesión' };
    case 'auth.login_pin':
      return { categoria: 'accesos', texto: 'Inició sesión con el PIN de su celular' };
    case 'auth.logout':
      return { categoria: 'accesos', texto: 'Cerró sesión' };
    case 'auth.login_fallido':
      return { categoria: 'accesos', texto: 'Intento de entrar a su cuenta con una contraseña incorrecta' };
    case 'auth.dispositivo_guardado':
      return { categoria: 'accesos', texto: 'Guardó un celular para entrar con PIN' };
    case 'auth.dispositivo_quitado':
      return { categoria: 'accesos', texto: 'Quitó un celular guardado' };
    case 'auth.dispositivo_quitado_admin':
      return { categoria: 'accesos', texto: 'Se le quitó un celular guardado' };
    case 'auth.dispositivos_quitados_admin':
      return { categoria: 'accesos', texto: `Se le quitaron ${txt(d.quitados)} celulares guardados` };
    case 'auth.pin_creado':
      return { categoria: 'accesos', texto: 'Creó el PIN de un celular' };
    case 'auth.pin_cambiado':
      return { categoria: 'accesos', texto: 'Cambió el PIN de un celular' };
    case 'auth.pin_quitado':
      return { categoria: 'accesos', texto: 'Quitó el PIN de un celular' };
    case 'auth.pin_fallido':
      return { categoria: 'accesos', texto: 'Se falló el PIN de un celular suyo' };
    case 'auth.pin_bloqueado':
      return { categoria: 'accesos', texto: 'El PIN de un celular se bloqueó por demasiados intentos fallidos' };
    case 'auth.refresh_reutilizado':
      return { categoria: 'accesos', texto: 'Se detectó que una sesión suya se usó dos veces: se cerraron todas sus sesiones por seguridad' };
    case 'asistencia.intento_fuera_de_rango': {
      const m = Math.round(Number(d.distanciaM) || 0);
      return { categoria: 'asistencia', texto: `Intentó marcar su ${d.tipo === 'salida' ? 'salida' : 'entrada'} a ${m} m de su sitio (máximo ${txt(d.radioM)} m): no se registró` };
    }
    case 'asistencia.registro_fallido': {
      const fotos = Array.isArray(d.fotos) ? (d.fotos as number[]) : [];
      return {
        categoria: 'rostro',
        texto: `Intentó registrar su rostro, pero las fotos no parecían de la misma persona${fotos.length ? ` (${fotos.length === 1 ? 'la foto' : 'las fotos'} ${fotos.join(' y ')})` : ''}. No se guardó`,
      };
    }
    case 'asistencia.revisar_incidencia':
      return { categoria: 'rostro', texto: `Se revisó un intento de rostro: ${CONCLUSION[String(d.conclusion)] ?? txt(d.conclusion)}${d.nota ? `. Nota: ${txt(d.nota)}` : ''}` };
    default:
      // Una acción nueva que todavía no tiene texto propio: se muestra tal cual, sin esconderla.
      return accion.startsWith('usuarios.') || accion.startsWith('auth.') ? { categoria: propia ? 'accesos' : 'cuenta', texto: `Acción registrada: ${accion}` } : null;
  }
}

const ENCONTRADO: Record<string, string> = {
  rostro_de_otro: 'intentó marcar con su cuenta',
  registro_duplicado: 'intentó registrar su rostro en otra cuenta',
};

/** Pone en orden las tres fuentes y las cuenta en tercera persona. */
export function armarLinea(f: FilasPerfil, usuarioId: number): EntradaPerfil[] {
  const out: EntradaPerfil[] = [];
  for (const e of f.eventos) {
    out.push({ id: `b-${e.id}`, cuando: e.ocurrioEn.toISOString(), categoria: categoriaDeEvento(e.tipo), texto: e.detalle, quien: e.actorNombre, foto: e.fotoClave && firmarArchivo(e.fotoClave) });
  }
  for (const a of f.auditoria) {
    const propia = a.actorId === usuarioId;
    const t = textoAuditoria(a.accion, a.datos, propia);
    if (!t) continue;
    out.push({ id: `a-${a.id}`, cuando: a.fecha.toISOString(), categoria: t.categoria, texto: t.texto, quien: propia ? null : a.actorNombre, foto: null });
  }
  for (const i of f.conSuCara) {
    const parecido = i.distancia === null ? '' : ` (parecido ${NIVEL_PARECIDO_LABEL[nivelParecido(i.distancia)]})`;
    out.push({
      id: `i-${i.id}`,
      cuando: i.creadaEn.toISOString(),
      categoria: 'rostro',
      texto: `La cámara reconoció su cara cuando ${i.deNombre} ${ENCONTRADO[i.motivo] ?? 'usó su cuenta'}${parecido}`,
      quien: null,
      foto: firmarArchivo(i.fotoClave),
    });
  }
  return out.sort((x, y) => (x.cuando < y.cuando ? 1 : x.cuando > y.cuando ? -1 : 0));
}

export class BitacoraPerfilService {
  constructor(private readonly puerto: BitacoraPerfilPuerto = bitacoraPerfilConPrisma) {}

  async delUsuario(usuarioId: number, { categoria, page, limit }: BitacoraPerfilQuery, conJornadaExtra = false): Promise<Paginated<EntradaPerfil>> {
    const filas = await this.puerto.filas(usuarioId);
    if (!filas) throw HttpError.notFound('Usuario no encontrado');
    // La jornada extraordinaria (horas extra) solo la ve quien tiene `informes.tiempo_extra` (RH, A-214).
    if (!conJornadaExtra) filas.eventos = filas.eventos.filter((e) => e.tipo !== 'horas_extra');
    const todas = armarLinea(filas, usuarioId).filter((e) => !categoria || e.categoria === categoria);
    return { items: todas.slice((page - 1) * limit, page * limit), total: todas.length, page, limit };
  }
}
