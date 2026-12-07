import {
  PERMISOS,
  RESULTADO_EMERGENCIA_LABEL,
  ROLES,
  SEGUNDOS_ESCALAR_EMERGENCIA,
  TIPO_EMERGENCIA_LABEL,
  textoRespuestaC2,
  type ContactoEmergencia,
  type ContactoTelefono,
  type Emergencia,
  type EmergenciaCancelarInput,
  type EmergenciaCerrarInput,
  type EmergenciaCreateInput,
  type EmergenciaRespuestaInput,
  type EmergenciaTipoInput,
  type EmergenciasLista,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, esSuperAdmin, hoyISO, type AccionCtx, type AuthUser } from '../../core';
import { sinAtencion, type AvisosAtencion } from '../avisos/atencion';
import { sinAvisos, type AvisarUsuarios } from '../avisos/avisar';
import { sinEventosC2, sinRespuestas, type RegistrarEventoC2, type RespuestasDe } from '../c2/bitacora';
import type { EmergenciaRow, EmergenciasRepository } from './emergencias.repository';

const RUTA = '/asistencia/emergencias';

const aEmergencia = (
  { createdAt, acusadaEn, cerradaEn, ...e }: EmergenciaRow,
  supervisor?: ContactoTelefono | null,
): Emergencia => ({
  ...e,
  ...(supervisor !== undefined && { supervisor }),
  createdAt: createdAt.toISOString(),
  acusadaEn: acusadaEn?.toISOString() ?? null,
  cerradaEn: cerradaEn?.toISOString() ?? null,
});

/**
 * Botón de pánico (A-60). Se manda al instante, sin preguntar nada: ubicación, hora del servidor y sitio salen
 * de aquí. Avisa (con push urgente) al supervisor del sitio y a los admin; si nadie la acusa en un minuto la
 * alerta se repite a todos los supervisores y admin hasta que alguien la reciba. Todo queda en auditoría.
 */
export class EmergenciasService extends BaseService {
  constructor(
    private readonly repo: EmergenciasRepository,
    private readonly audit: AuditLogger,
    private readonly avisar: AvisarUsuarios = sinAvisos,
    private readonly atencion: AvisosAtencion = sinAtencion,
    private readonly ahora: () => Date = () => new Date(),
    /** Bitácora del C2 (A-80): cada paso de la emergencia queda registrado. */
    private readonly bitacoraC2: RegistrarEventoC2 = sinEventosC2,
    /** Lo que ya se hizo en cada emergencia, para mostrarlo (A-81). */
    private readonly respuestasDe: RespuestasDe = sinRespuestas,
  ) {
    super();
  }

  /**
   * A quién le llega la alerta (A-65): de un guardia, su supervisor del sitio, el admin de ese supervisor y los
   * admin dueños del guardia y del cliente; de un supervisor, su admin; de un admin, sus supervisores y el super
   * admin; del super admin, todos los admin. Si no resulta nadie (sin asignar), el super admin.
   */
  private async destinatarios(
    e: { usuario: { id: number; rol: string }; lanzadaPorSuper: boolean },
    sitio: { id: number; supervisorId: number | null } | null,
  ) {
    const ids = new Set<number>();
    const rol = e.usuario.rol;
    if (rol === ROLES.GUARDIA) {
      if (sitio?.supervisorId) {
        ids.add(sitio.supervisorId);
        const adminDelSup = await this.repo.propietarioDe(sitio.supervisorId);
        if (adminDelSup) ids.add(adminDelSup);
      }
      for (const a of await this.repo.adminsDe({ guardiaId: e.usuario.id, sitioId: sitio?.id ?? null })) ids.add(a);
    } else if (rol === ROLES.SUPERVISOR) {
      const admin = await this.repo.propietarioDe(e.usuario.id);
      if (admin) ids.add(admin);
    } else if (e.lanzadaPorSuper) {
      for (const a of await this.repo.todosAdmins()) ids.add(a);
    } else {
      for (const s of await this.repo.supervisoresDe(e.usuario.id)) ids.add(s);
      for (const a of await this.repo.superAdmins()) ids.add(a);
    }
    ids.delete(e.usuario.id);
    // Solo recibe quien tiene el permiso de atender emergencias (A-216): la cadena por cartera o por rol no basta.
    const atienden = new Set(await this.repo.conPermiso([...ids], PERMISOS.EMERGENCIAS_ATENDER));
    // Sin nadie que pueda atenderla, que no se pierda: le llega al super admin.
    if (atienden.size === 0) for (const a of await this.repo.superAdmins()) if (a !== e.usuario.id) atienden.add(a);
    // El C2 recibe toda emergencia, en paralelo con la cadena (A-61).
    for (const c of await this.repo.usuariosC2()) atienden.add(c);
    return [...atienden];
  }

  /** ¿Esta emergencia le toca a quien consulta? El super admin las ve todas; los demás, solo si se les avisó. */
  private visibleParaMi(e: EmergenciaRow, user: AuthUser) {
    return esSuperAdmin(user) || e.destinatarios.includes(user.id);
  }

  /** Cuánto lleva (o llevó) la emergencia, en minutos. */
  private minutosDesde(e: EmergenciaRow) {
    return Math.max(0, Math.round((this.ahora().getTime() - e.createdAt.getTime()) / 60_000));
  }

  private mensaje(e: EmergenciaRow) {
    return `${e.usuario.nombre} pidió ayuda${e.sitio ? ` en ${e.sitio.nombre}` : ''}`;
  }

  /** Lanza la alerta. Si ya tiene una activa, devuelve esa (un doble toque no la duplica). */
  async crear(input: EmergenciaCreateInput, user: AuthUser, ctx: AccionCtx): Promise<Emergencia> {
    const previa = await this.repo.activaDe(user.id);
    if (previa) return aEmergencia(previa, await this.supervisorDe(user));
    const sitio = user.rol === ROLES.GUARDIA ? await this.repo.sitioDe(user.id, hoyISO()) : null;
    const destinatarios = await this.destinatarios(
      { usuario: { id: user.id, rol: user.rol }, lanzadaPorSuper: esSuperAdmin(user) },
      sitio,
    );
    const e = await this.repo.crear({ usuarioId: user.id, sitioId: sitio?.id ?? null, ...input }, destinatarios);
    await this.audit.registrarAccion(ctx, 'emergencias.crear', 'emergencias', e.id, {
      sitio: e.sitio?.nombre ?? null,
      lat: e.lat,
      lng: e.lng,
      bateria: e.bateria,
    });
    await this.avisar(destinatarios, {
      tipo: 'emergencia',
      titulo: 'EMERGENCIA',
      mensaje: this.mensaje(e),
      ruta: RUTA,
      entidad: { tipo: 'emergencia', id: e.id },
      urgente: true,
    });
    await this.bitacoraC2({
      tipo: 'sos_lanzado',
      sitioId: e.sitio?.id ?? null,
      detalle: `${e.usuario.nombre}${e.bateria != null ? ` · batería ${e.bateria}%` : ''}`,
      usuarioId: user.id,
      entidad: { tipo: 'emergencia', id: e.id },
    });
    return aEmergencia(e, await this.supervisorDe(user));
  }

  /** A quién llamar desde la alerta propia: el supervisor del sitio del guardia (null si no tiene). */
  private async supervisorDe(user: AuthUser): Promise<ContactoTelefono | null> {
    if (user.rol !== ROLES.GUARDIA) return null;
    const id = (await this.repo.sitioDe(user.id, hoyISO()))?.supervisorId;
    return id ? this.repo.contactoDe(id) : null;
  }

  /** La activa del propio usuario (para que vea su estado), o null. */
  async mia(user: AuthUser): Promise<Emergencia | null> {
    const e = await this.repo.activaDe(user.id);
    return e && aEmergencia(e, await this.supervisorDe(user));
  }

  /** Quien la lanzó dice de qué se trata (después de enviar). Solo él. */
  async fijarTipo(id: number, { tipo }: EmergenciaTipoInput, user: AuthUser, ctx: AccionCtx): Promise<Emergencia> {
    await this.propia(id, user);
    await this.repo.fijarTipo(id, tipo);
    await this.audit.registrarAccion(ctx, 'emergencias.tipo', 'emergencias', id, { tipo });
    return aEmergencia((await this.repo.findById(id))!);
  }

  /**
   * Quien la lanzó la cierra (A-224): «Fue sin querer» (falsa alarma), «Ya pasó, estoy bien» o «Era una prueba». Se
   * avisa a quienes la recibieron. Las pruebas y las falsas alarmas no cuentan como emergencias reales.
   */
  async cancelar(
    id: number,
    { resultado = 'falsa_alarma' }: Partial<EmergenciaCancelarInput>,
    user: AuthUser,
    ctx: AccionCtx,
  ): Promise<Emergencia> {
    const e = await this.propia(id, user);
    const textos = {
      falsa_alarma: {
        nota: 'Fue sin querer (la canceló quien la lanzó)',
        detalle: 'Falsa alarma: fue sin querer (la canceló quien la lanzó)',
        atencion: 'Falsa alarma (sin querer)',
        titulo: 'Falsa alarma',
        aviso: `${e.usuario.nombre} avisó que fue sin querer`,
      },
      ya_paso: {
        nota: 'Ya pasó: quien la lanzó avisó que está bien',
        detalle: 'Ya pasó: quien la lanzó avisó que está bien',
        atencion: 'Ya pasó, todo bien',
        titulo: 'Alerta cerrada: ya pasó',
        aviso: `${e.usuario.nombre} avisó que ya pasó y está bien`,
      },
      prueba: {
        nota: 'Era una prueba (la cerró quien la lanzó)',
        detalle: 'Era una prueba (la cerró quien la lanzó)',
        atencion: 'Era una prueba',
        titulo: 'Era una prueba',
        aviso: `${e.usuario.nombre} avisó que era una prueba`,
      },
    }[resultado];
    await this.repo.cerrar(id, { cerradaEn: this.ahora(), cerradaPor: e.usuario.nombre, resultado, nota: textos.nota });
    await this.atencion.atender({ tipo: 'emergencia', id }, { porId: user.id, resultado: textos.atencion });
    await this.audit.registrarAccion(ctx, 'emergencias.cancelar', 'emergencias', id, { resultado });
    await this.bitacoraC2({
      tipo: 'sos_cerrado',
      sitioId: e.sitio?.id ?? null,
      detalle: textos.detalle,
      usuarioId: user.id,
      minutos: this.minutosDesde(e),
      entidad: { tipo: 'emergencia', id },
    });
    await this.avisar(e.destinatarios, {
      tipo: 'emergencia',
      titulo: textos.titulo,
      mensaje: textos.aviso,
      ruta: RUTA,
    });
    return aEmergencia((await this.repo.findById(id))!);
  }

  private async propia(id: number, user: AuthUser) {
    const e = await this.repo.findById(id);
    if (!e || e.usuario.id !== user.id) throw HttpError.notFound('Emergencia no encontrada');
    if (e.estado !== 'activa') throw HttpError.conflict('Esta emergencia ya se cerró');
    return e;
  }

  /**
   * A quién llamar por cada emergencia, con todos sus números (A-61): quien la lanzó y el supervisor del sitio; el C2 ve
   * además a los admin a los que se les avisó. Nunca incluye a quien consulta ni a cuentas del C2 o de clientes.
   */
  private async contactosDe(filas: EmergenciaRow[], user: AuthUser): Promise<Map<number, ContactoEmergencia[]>> {
    const esC2 = user.rol === ROLES.C2;
    const idsDe = (f: EmergenciaRow) =>
      [f.usuario.id, f.sitioSupervisorId, ...(esC2 ? f.destinatarios : [])].filter((id): id is number => id != null && id !== user.id);
    const personas = new Map((await this.repo.personasDe([...new Set(filas.flatMap(idsDe))])).map((p) => [p.id, p]));
    const cargos: Record<string, ContactoEmergencia['cargo']> = {
      [ROLES.GUARDIA]: 'guardia',
      [ROLES.SUPERVISOR]: 'supervisor',
      [ROLES.ADMIN]: 'admin',
    };
    const orden = { guardia: 0, supervisor: 1, admin: 2 };
    return new Map(
      filas.map((f) => {
        const lista: ContactoEmergencia[] = [];
        for (const id of new Set(idsDe(f))) {
          const p = personas.get(id);
          const cargo = p && cargos[p.rol];
          if (!p || !cargo) continue;
          const telefonos: ContactoEmergencia['telefonos'] = [];
          if (p.telefonoPersonal) telefonos.push({ numero: p.telefonoPersonal, etiqueta: 'personal' });
          if (p.telefono && p.telefono !== p.telefonoPersonal) telefonos.push({ numero: p.telefono, etiqueta: 'empresa' });
          if (telefonos.length) lista.push({ nombre: p.nombre, cargo, telefonos });
        }
        return [f.id, lista.sort((a, b) => orden[a.cargo] - orden[b.cargo])] as const;
      }),
    );
  }

  /** Admin y supervisor: activas o todas, lo más nuevo arriba. */
  async listar(soloActivas: boolean, user: AuthUser): Promise<EmergenciasLista> {
    const filas = (await this.repo.listar(soloActivas, 100)).filter((f) => this.visibleParaMi(f, user));
    const contactos = await this.contactosDe(filas, user);
    const respuestas = await this.respuestasDe(filas.map((f) => f.id));
    return {
      items: filas.map((f) => ({
        ...aEmergencia(f),
        paraMi: f.destinatarios.includes(user.id),
        contactos: contactos.get(f.id) ?? [],
        respuestas: respuestas.get(f.id) ?? [],
      })),
      activas: filas.filter((f) => f.estado === 'activa').length,
    };
  }

  /**
   * "Voy en camino" (supervisor o admin): queda registrado quién la recibió y se avisa a quien la lanzó y a los demás.
   * El C2 ("Estamos atendiendo") queda en la bitácora y avisa igual, pero no cuenta como quien la recibió (A-223).
   */
  async acusar(id: number, user: AuthUser, ctx: AccionCtx): Promise<Emergencia> {
    const e = await this.repo.findById(id);
    if (!e || !this.visibleParaMi(e, user)) throw HttpError.notFound('Emergencia no encontrada');
    if (e.estado !== 'activa') throw HttpError.conflict('Esta emergencia ya se cerró');
    const nombre = (await this.repo.nombreDe(user.id)) ?? 'Alguien';
    // El C2 se identifica como tal: "Ana (C2)".
    const por = user.rol === ROLES.C2 ? `${nombre} (C2)` : nombre;
    const esC2 = user.rol === ROLES.C2;
    if (esC2) {
      // El C2 solo atiende (A-223): no cuenta como «recibida» para supervisor y admin, así que a ellos no se les calla la
      // alerta ni se detiene la repetición. Lo que hace el C2 apaga solo el sonido de su sala (ya tiene respuesta).
      const yaLoHizo = (await this.respuestasDe([id])).get(id)?.some((r) => r.por === por);
      if (yaLoHizo) return aEmergencia(e);
    } else {
      if (e.acusadaPor === por) return aEmergencia(e);
      // La primera respuesta de supervisor o admin es la que queda como "quién la recibió"; las siguientes también avisan (A-61).
      if (!e.acusadaEn) {
        await this.repo.acusar(id, user.id, por, this.ahora());
        await this.atencion.atender({ tipo: 'emergencia', id }, { porId: user.id, resultado: 'En camino' });
      }
    }
    await this.audit.registrarAccion(ctx, 'emergencias.acusar', 'emergencias', id, { por });
    await this.bitacoraC2({
      tipo: 'sos_atendiendo',
      sitioId: e.sitio?.id ?? null,
      detalle: `Lo atiende ${por}`,
      usuarioId: user.id,
      usuarioNombre: por,
      entidad: { tipo: 'emergencia', id },
    });
    await this.avisar([e.usuario.id], {
      tipo: 'emergencia',
      titulo: 'Te están ayudando',
      mensaje: esC2 ? `${por} recibió tu alerta y la está atendiendo` : `${por} recibió tu alerta y va en camino`,
      ruta: null,
      urgente: true,
    });
    // Quienes también la recibieron (supervisor, admin, C2) se enteran de quién la atiende; la fila sigue en rojo hasta cerrarse.
    const otros = e.destinatarios.filter((d) => d !== user.id && d !== e.usuario.id);
    await this.avisar(otros, {
      tipo: 'emergencia',
      titulo: 'La están atendiendo',
      mensaje: `${por} atiende la emergencia de ${e.usuario.nombre}${e.sitio ? ` en ${e.sitio.nombre}` : ''}`,
      ruta: RUTA,
    });
    return aEmergencia((await this.repo.findById(id))!);
  }

  /** Cerrar con resultado: atendida, falsa alarma u otro (con nota). Admin y supervisor. */
  async cerrar(id: number, { resultado, nota }: EmergenciaCerrarInput, user: AuthUser, ctx: AccionCtx): Promise<Emergencia> {
    const e = await this.repo.findById(id);
    if (!e || !this.visibleParaMi(e, user)) throw HttpError.notFound('Emergencia no encontrada');
    if (e.estado !== 'activa') throw HttpError.conflict('Esta emergencia ya se cerró');
    const por = (await this.repo.nombreDe(user.id)) ?? 'Alguien';
    await this.repo.cerrar(id, { cerradaEn: this.ahora(), cerradaPor: por, resultado, nota: nota?.trim() || null });
    await this.atencion.atender(
      { tipo: 'emergencia', id },
      { porId: user.id, resultado: RESULTADO_EMERGENCIA_LABEL[resultado] },
    );
    await this.audit.registrarAccion(ctx, 'emergencias.cerrar', 'emergencias', id, { resultado, nota: nota ?? null });
    await this.bitacoraC2({
      tipo: 'sos_cerrado',
      sitioId: e.sitio?.id ?? null,
      detalle: `${RESULTADO_EMERGENCIA_LABEL[resultado]}${nota?.trim() ? ` · ${nota.trim()}` : ''}`,
      usuarioId: user.id,
      usuarioNombre: por,
      minutos: this.minutosDesde(e),
      entidad: { tipo: 'emergencia', id },
    });
    await this.avisar([e.usuario.id], {
      tipo: 'emergencia',
      titulo: 'Emergencia cerrada',
      mensaje: `${por} cerró tu alerta: ${RESULTADO_EMERGENCIA_LABEL[resultado]}`,
      ruta: null,
    });
    return aEmergencia((await this.repo.findById(id))!);
  }

  /**
   * El C2 registra lo que hizo con una emergencia activa (A-81): llamó al guardia, avisó al supervisor, pidió apoyo
   * externo u otra cosa. Queda en la bitácora con su nombre y la hora. Supervisor y admin (y quien la recibió) se enteran
   * de todo; quien la lanzó, solo del apoyo externo. No cierra la emergencia.
   */
  async responder(id: number, input: EmergenciaRespuestaInput, user: AuthUser, ctx: AccionCtx): Promise<{ texto: string }> {
    const e = await this.repo.findById(id);
    if (!e || !this.visibleParaMi(e, user)) throw HttpError.notFound('Emergencia no encontrada');
    if (e.estado !== 'activa') throw HttpError.conflict('Esta emergencia ya se cerró');
    const texto = textoRespuestaC2(input);
    const nombre = (await this.repo.nombreDe(user.id)) ?? 'Alguien';
    const por = user.rol === ROLES.C2 ? `${nombre} (C2)` : nombre;
    await this.audit.registrarAccion(ctx, 'emergencias.responder', 'emergencias', id, { tipo: input.tipo, texto });
    await this.bitacoraC2({
      tipo: 'sos_respuesta',
      sitioId: e.sitio?.id ?? null,
      detalle: texto,
      usuarioId: user.id,
      usuarioNombre: por,
      entidad: { tipo: 'emergencia', id },
    });
    const otros = e.destinatarios.filter((d) => d !== user.id && d !== e.usuario.id);
    await this.avisar(otros, {
      tipo: 'emergencia',
      titulo: 'Respuesta del C2',
      mensaje: `${por}: ${texto} (${e.usuario.nombre}${e.sitio ? `, ${e.sitio.nombre}` : ''})`,
      ruta: RUTA,
    });
    // A quien pidió ayuda solo le sirve saber que ya se pidió apoyo externo.
    if (input.tipo === 'apoyo_externo') {
      await this.avisar([e.usuario.id], {
        tipo: 'emergencia',
        titulo: 'Pidieron apoyo',
        mensaje: `Se pidió apoyo externo: ${input.institucion}`,
        ruta: null,
        urgente: true,
      });
    }
    return { texto };
  }

  /** Cada minuto: repite la alerta (a todos los supervisores y admin) de las que nadie ha recibido. */
  async escalar() {
    const ahora = this.ahora();
    const antes = new Date(ahora.getTime() - SEGUNDOS_ESCALAR_EMERGENCIA * 1000);
    for (const e of await this.repo.porEscalar(antes, antes)) {
      await this.repo.marcarEscalada(e.id, ahora);
      await this.audit.registrar({
        usuarioId: null,
        accion: 'emergencias.escalar',
        entidad: 'emergencias',
        entidadId: e.id,
        datos: { veces: e.escaladas + 1 },
      });
      // Se repite a los mismos y ahora también al super admin (A-65).
      const superAdmins = (await this.repo.superAdmins()).filter((id) => id !== e.usuario.id);
      // Los que apagaron «atender emergencias» no la reciben; si ninguno la tiene, se manda a todos para que no se pierda.
      const conPermiso = await this.repo.conPermiso(superAdmins, PERMISOS.EMERGENCIAS_ATENDER);
      const supers = conPermiso.length > 0 ? conPermiso : superAdmins;
      const todos = [...new Set([...e.destinatarios, ...supers])];
      if (todos.length !== e.destinatarios.length) await this.repo.guardarDestinatarios(e.id, todos);
      await this.bitacoraC2({
        tipo: 'sos_sin_respuesta',
        sitioId: e.sitio?.id ?? null,
        detalle: `Nadie la ha recibido: se repitió la alerta (${e.escaladas + 1} ${e.escaladas === 0 ? 'vez' : 'veces'})`,
        entidad: { tipo: 'emergencia', id: e.id },
      });
      await this.avisar(todos, {
        tipo: 'emergencia',
        titulo: 'SIN RESPUESTA',
        mensaje: `${this.mensaje(e)}${e.tipo ? ` (${TIPO_EMERGENCIA_LABEL[e.tipo]})` : ''}. Nadie la ha recibido`,
        ruta: RUTA,
        urgente: true,
      });
    }
  }
}
