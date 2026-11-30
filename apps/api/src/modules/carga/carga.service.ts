import {
  ROLES,
  type ArchivoDescargable,
  type CargaInput,
  type DatosCarga,
  type FilaFallidaCarga,
  type HojaCarga,
  type LecturaCarga,
  type ResultadoCarga,
  type ValidacionCarga,
} from '@platinum/shared';
import { AuditLogger, BaseService, HttpError, generateTemporaryPassword, hashPassword, type AccionCtx } from '../../core';
import type { AvisarUsuarios } from '../avisos/avisar';
import { sinAvisos } from '../avisos/avisar';
import { excelDeCredenciales, excelDeErrores, type Credencial } from './carga.archivos';
import { leerExcelDeCarga } from './carga.parser';
import type { CargaRepository } from './carga.repository';
import { revisarCarga, type Ref } from './carga.validador';

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Error inesperado');

/**
 * Carga masiva de clientes, sitios, supervisores y guardias desde el Excel de carga (A-126). La revisión es una función pura
 * que la pantalla repite cada vez que se corrige una celda; al cargar solo se crea lo válido, en orden (clientes,
 * supervisores, sitios, guardias), y lo que ya existe se salta: subir dos veces lo mismo no duplica nada.
 */
export class CargaService extends BaseService {
  constructor(
    private readonly repo: CargaRepository,
    private readonly audit: AuditLogger,
    private readonly avisar: AvisarUsuarios = sinAvisos,
    private readonly generarPassword: () => string = generateTemporaryPassword,
    private readonly hash: (p: string) => Promise<string> = hashPassword,
  ) {
    super();
  }

  private async exigirAdministrador(id: number) {
    const admin = await this.repo.administrador(id);
    if (!admin) throw HttpError.badRequest('Datos inválidos', [{ path: 'administradorId', message: 'Elige un administrador activo' }]);
    return admin;
  }

  async leer(buffer: Buffer, administradorId: number): Promise<LecturaCarga> {
    await this.exigirAdministrador(administradorId);
    const datos = await leerExcelDeCarga(buffer);
    return { datos, validacion: await this.validar({ administradorId, datos } as CargaInput) };
  }

  async validar({ administradorId, datos }: CargaInput): Promise<ValidacionCarga> {
    await this.exigirAdministrador(administradorId);
    return revisarCarga(datos as DatosCarga, await this.repo.contexto()).validacion;
  }

  async errores({ administradorId, datos }: CargaInput): Promise<ArchivoDescargable> {
    await this.exigirAdministrador(administradorId);
    const { validacion } = revisarCarga(datos as DatosCarga, await this.repo.contexto());
    return excelDeErrores(datos as DatosCarga, validacion);
  }

  async cargar({ administradorId, datos }: CargaInput, ctx: AccionCtx): Promise<ResultadoCarga> {
    await this.exigirAdministrador(administradorId);
    const db = await this.repo.contexto();
    const { plan } = revisarCarga(datos as DatosCarga, db);

    const creados: Record<HojaCarga, number> = { clientes: 0, supervisores: 0, sitios: 0, guardias: 0 };
    const fallidos: FilaFallidaCarga[] = [];
    const credenciales: Credencial[] = [];
    const clienteDeFila = new Map<number, number>();
    const supervisorDeFila = new Map<number, number>();
    const sitioDeFila = new Map<number, number>();
    // Nombres para ordenar el Excel de credenciales por supervisor y sitio.
    const nombreDeUsuario = new Map<number, string>(db.usuarios.map((u) => [u.id, u.nombre]));
    const nombreDeSitio = new Map<number, string>(db.sitios.map((s) => [s.id, s.nombre]));
    const idDe = (ref: Ref | null, deFila: Map<number, number>): number | null | undefined =>
      ref === null ? null : 'id' in ref ? ref.id : deFila.get(ref.fila);

    // 1. Clientes, con su contacto y sin acceso a la intranet.
    for (const c of plan.clientes) {
      try {
        clienteDeFila.set(c.fila, await this.repo.crearCliente(c, administradorId));
        creados.clientes++;
      } catch (e) {
        fallidos.push({ hoja: 'clientes', fila: c.fila, mensaje: mensajeDe(e) });
      }
    }

    // 2. Administradores y supervisores. Los administradores quedan a cargo de quien carga; los supervisores, del dueño elegido.
    for (const u of plan.supervisores) {
      try {
        const password = this.generarPassword();
        const id = await this.repo.crearUsuario({
          nombre: u.nombre,
          email: u.email,
          telefono: u.telefono,
          telefonoPersonal: u.telefonoPersonal,
          rol: u.rol,
          propietarioId: u.rol === ROLES.ADMIN ? ctx.actorId : administradorId,
          sitioId: null,
          esComodin: false,
          supervisorId: null,
          passwordHash: await this.hash(password),
        });
        nombreDeUsuario.set(id, u.nombre);
        if (u.rol === ROLES.SUPERVISOR || u.rol === ROLES.ADMIN) supervisorDeFila.set(u.fila, id);
        credenciales.push({ nombre: u.nombre, rol: u.rol, correo: u.email, password });
        creados.supervisores++;
      } catch (e) {
        fallidos.push({ hoja: 'supervisores', fila: u.fila, mensaje: mensajeDe(e) });
      }
    }

    // 3. Sitios, cada uno con su puesto "General" sin horario.
    const supervisorDelSitio = new Map<number, number | null>();
    for (const s of plan.sitios) {
      const clienteId = idDe(s.cliente, clienteDeFila);
      const supervisorId = idDe(s.supervisor, supervisorDeFila);
      if (!clienteId) {
        fallidos.push({ hoja: 'sitios', fila: s.fila, mensaje: 'No se pudo crear el cliente de este sitio' });
        continue;
      }
      if (s.supervisor && !supervisorId) {
        fallidos.push({ hoja: 'sitios', fila: s.fila, mensaje: 'No se pudo crear el supervisor de este sitio' });
        continue;
      }
      try {
        const { cliente: _c, supervisor: _s, fila: _f, ...resto } = s;
        const id = await this.repo.crearSitio({ ...resto, clienteId, supervisorId: supervisorId ?? null });
        sitioDeFila.set(s.fila, id);
        nombreDeSitio.set(id, s.nombre);
        supervisorDelSitio.set(id, supervisorId ?? null);
        creados.sitios++;
      } catch (e) {
        fallidos.push({ hoja: 'sitios', fila: s.fila, mensaje: mensajeDe(e) });
      }
    }

    // 4. Guardias: fijos con su sitio, comodines con su supervisor. Sin turno: su supervisor se lo asigna en la app.
    const nuevosPorSupervisor = new Map<number, { fijos: number; comodines: number }>();
    for (const g of plan.guardias) {
      const sitioId = idDe(g.sitio, sitioDeFila);
      const supervisorId = idDe(g.supervisor, supervisorDeFila);
      if (!g.esComodin && !sitioId) {
        fallidos.push({ hoja: 'guardias', fila: g.fila, mensaje: 'No se pudo crear el sitio de este guardia' });
        continue;
      }
      if (g.esComodin && !supervisorId) {
        fallidos.push({ hoja: 'guardias', fila: g.fila, mensaje: 'No se pudo crear el supervisor de este guardia' });
        continue;
      }
      try {
        const password = this.generarPassword();
        await this.repo.crearUsuario({
          nombre: g.nombre,
          email: g.email,
          telefono: g.telefono,
          telefonoPersonal: g.telefonoPersonal,
          rol: ROLES.GUARDIA,
          propietarioId: administradorId,
          sitioId: g.esComodin ? null : (sitioId ?? null),
          esComodin: g.esComodin,
          supervisorId: g.esComodin ? (supervisorId ?? null) : null,
          passwordHash: await this.hash(password),
        });
        const quien = g.esComodin ? supervisorId : sitioId ? (supervisorDelSitio.get(sitioId) ?? db.supervisorDeSitio.get(sitioId) ?? null) : null;
        credenciales.push({
          nombre: g.nombre,
          rol: ROLES.GUARDIA,
          correo: g.email,
          password,
          sitio: !g.esComodin && sitioId ? (nombreDeSitio.get(sitioId) ?? null) : null,
          supervisor: quien ? (nombreDeUsuario.get(quien) ?? null) : null,
        });
        creados.guardias++;
        if (quien) {
          const n = nuevosPorSupervisor.get(quien) ?? { fijos: 0, comodines: 0 };
          if (g.esComodin) n.comodines++;
          else n.fijos++;
          nuevosPorSupervisor.set(quien, n);
        }
      } catch (e) {
        fallidos.push({ hoja: 'guardias', fila: g.fila, mensaje: mensajeDe(e) });
      }
    }

    // Un solo aviso por supervisor, no uno por guardia.
    for (const [supervisorId, n] of nuevosPorSupervisor) {
      const partes = [n.fijos > 0 && `${n.fijos} guardia${n.fijos === 1 ? '' : 's'} en tus sitios, pendiente${n.fijos === 1 ? '' : 's'} de turno`, n.comodines > 0 && `${n.comodines} guardia${n.comodines === 1 ? '' : 's'} comodín a tu cargo`].filter(Boolean);
      await this.avisar([supervisorId], { tipo: 'asignacion', titulo: 'Guardias nuevos a tu cargo', mensaje: `Se cargaron ${partes.join(' y ')}.`, ruta: '/usuarios' });
    }

    await this.audit.registrarAccion(ctx, 'carga.cargar', 'carga', 0, { administradorId, creados, fallidos: fallidos.length });
    return { creados, fallidos, credenciales: credenciales.length ? await excelDeCredenciales(credenciales) : null };
  }
}
