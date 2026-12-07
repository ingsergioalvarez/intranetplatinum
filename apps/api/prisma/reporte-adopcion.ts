/**
 * Reporte de adopción del sistema (A-220). SOLO LECTURA: no crea, cambia ni borra nada y no manda avisos.
 *
 * Junta los números de dos semanas (semana 1 y semana 2, lado a lado) y los deja como JSON en la salida estándar
 * (los mensajes van a la salida de errores). `scripts/reporte/adopcion.mjs` lo vuelve PDF.
 *
 * Uso:   npx tsx prisma/reporte-adopcion.ts [--desde 2026-11-23] > reporte-adopcion.json
 *   (el periodo son 14 días desde `--desde`, que debe ser lunes; por omisión, 2026-11-23)
 * Local: npx tsx --env-file=.env prisma/reporte-adopcion.ts > reporte-adopcion.json
 *
 * Reglas: no cuentan las cuentas de prueba («PRUEBA …» o @prueba.local) ni los super administradores; el personal es el que
 * checa (guardias, supervisores, RH y administradores). Los días van en hora de México (UTC-6).
 */
import { ROLES } from '@platinum/shared';
import { createPrismaClient } from '../src/core/data/prisma';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('[reporte] Falta DATABASE_URL');
  process.exit(1);
}
const prisma = createPrismaClient(url);

const argDesde = process.argv.indexOf('--desde');
const DESDE = argDesde > 0 ? process.argv[argDesde + 1]! : '2026-11-23';
if (!/^\d{4}-\d{2}-\d{2}$/.test(DESDE)) {
  console.error('[reporte] --desde debe ser AAAA-MM-DD');
  process.exit(1);
}

/** Medianoche local (UTC-6) del día `AAAA-MM-DD` más `n` días. */
const inicio = (f: string, n = 0) => new Date(new Date(`${f}T00:00:00-06:00`).getTime() + n * 86_400_000);
const diaISO = (d: Date) => new Date(d.getTime() - 6 * 3_600_000).toISOString().slice(0, 10);

const SEMANAS = [
  { desde: inicio(DESDE, 0), hasta: inicio(DESDE, 7) },
  { desde: inicio(DESDE, 7), hasta: inicio(DESDE, 14) },
];
const PERIODO = { desde: inicio(DESDE, 0), hasta: inicio(DESDE, 14) };
const enSemana = (d: Date, i: number) => d >= SEMANAS[i]!.desde && d < SEMANAS[i]!.hasta;
const dosSemanas = <T>(f: (i: number) => T): [T, T] => [f(0), f(1)];

const ROLES_PERSONAL = [ROLES.GUARDIA, ROLES.SUPERVISOR, ROLES.RH, ROLES.ADMIN] as const;
const esPrueba = (nombre: string, email: string) => /^PRUEBA\b/i.test(nombre) || email.endsWith('@prueba.local');
/** Alertas de una checada que hablan del rostro (no es una checada «limpia»). */
const ALERTAS_ROSTRO = new Set([
  'rostro_no_coincide',
  'posible_pantalla',
  'sin_rostro_registrado',
  'rostro_pendiente',
  'rostro_rechazado',
]);
const alertasDe = (j: unknown): string[] => (Array.isArray(j) ? j.filter((x): x is string => typeof x === 'string') : []);

async function main() {
  const hoy = new Date();
  const usuarios = await prisma.usuario.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      nombre: true,
      email: true,
      activo: true,
      esSuperAdmin: true,
      createdAt: true,
      ultimoAcceso: true,
      sitioId: true,
      rol: { select: { clave: true } },
      aceptacionesAviso: { select: { aceptadaEn: true } },
      rostros: { select: { estado: true, createdAt: true, reemplazadoEn: true, revisadoEn: true } },
      refreshTokens: { select: { createdAt: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      grupoIntegrantes: { select: { grupoId: true } },
    },
  });
  const excluidos = new Set(
    usuarios.filter((u) => u.esSuperAdmin || esPrueba(u.nombre, u.email)).map((u) => u.id),
  );
  const personal = usuarios.filter(
    (u) => u.activo && !excluidos.has(u.id) && (ROLES_PERSONAL as readonly string[]).includes(u.rol.clave),
  );
  const idsPersonal = new Set(personal.map((u) => u.id));

  // ---- Checadas del periodo
  const [marcaciones, zonas] = await Promise.all([
    prisma.marcacion.findMany({
      where: { registradaEn: { gte: PERIODO.desde, lt: PERIODO.hasta } },
      select: { usuarioId: true, sitioId: true, tipo: true, registradaEn: true, alertas: true },
    }),
    prisma.checadaZona.findMany({
      where: { registradaEn: { gte: PERIODO.desde, lt: PERIODO.hasta } },
      select: { usuarioId: true, tipo: true, registradaEn: true },
    }),
  ]);
  const checoEntrada = [new Set<number>(), new Set<number>()];
  for (const m of [...marcaciones, ...zonas]) {
    if (m.tipo !== 'entrada' || excluidos.has(m.usuarioId)) continue;
    for (const i of [0, 1]) if (enSemana(m.registradaEn, i)) checoEntrada[i]!.add(m.usuarioId);
  }

  // ---- Embudo por rol, al cierre de cada semana
  const embudo = ROLES_PERSONAL.map((rol) => {
    const gente = personal.filter((u) => u.rol.clave === rol);
    const porSemana = dosSemanas((i) => {
      const corte = SEMANAS[i]!.hasta;
      const conCuenta = gente.filter((u) => u.createdAt < corte);
      const primeraEntrada = (u: (typeof gente)[number]) => u.refreshTokens[0]?.createdAt ?? u.ultimoAcceso;
      return {
        conCuenta: conCuenta.length,
        entro: conCuenta.filter((u) => {
          const e = primeraEntrada(u);
          return e !== null && e !== undefined && e < corte;
        }).length,
        privacidad: conCuenta.filter((u) => u.aceptacionesAviso.some((a) => a.aceptadaEn < corte)).length,
        rostro: conCuenta.filter((u) => u.rostros.some((r) => r.createdAt < corte)).length,
        aprobado: conCuenta.filter((u) =>
          u.rostros.some((r) => r.reemplazadoEn === null && r.estado === 'aprobado' && r.createdAt < corte),
        ).length,
        checo: conCuenta.filter((u) => checoEntrada[i]!.has(u.id)).length,
      };
    });
    return { rol, semanas: porSemana };
  });

  // ---- Calidad de las checadas de entrada (guardias en sitios)
  const entradas = marcaciones.filter((m) => m.tipo === 'entrada' && !excluidos.has(m.usuarioId));
  const calidad = dosSemanas((i) => {
    const e = entradas.filter((m) => enSemana(m.registradaEn, i));
    const al = e.map((m) => alertasDe(m.alertas));
    return {
      entradas: e.length,
      aTiempo: al.filter((a) => !a.includes('retardo')).length,
      conRetardo: al.filter((a) => a.includes('retardo')).length,
      limpias: al.filter((a) => !a.some((x) => ALERTAS_ROSTRO.has(x))).length,
      conAlertaRostro: al.filter((a) => a.some((x) => ALERTAS_ROSTRO.has(x))).length,
      fueraDeRango: al.filter((a) => a.includes('fuera_de_rango')).length,
      todasLasChecadas:
        marcaciones.filter((m) => !excluidos.has(m.usuarioId) && enSemana(m.registradaEn, i)).length +
        zonas.filter((m) => !excluidos.has(m.usuarioId) && enSemana(m.registradaEn, i)).length,
    };
  });

  // ---- Sitios: armado, guardias con turno y quién checó
  const vigentes = await prisma.sitioGuardia.findMany({
    where: { desde: { lte: hoy }, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: hoy } }] },
    select: { sitioId: true, usuarioId: true, grupoId: true },
  });
  const gruposDe = new Map<number, number[]>();
  for (const u of usuarios) gruposDe.set(u.id, u.grupoIntegrantes.map((g) => g.grupoId));
  const miembrosDe = new Map<number, number[]>();
  for (const u of usuarios) for (const g of gruposDe.get(u.id) ?? []) miembrosDe.set(g, [...(miembrosDe.get(g) ?? []), u.id]);
  const guardias = personal.filter((u) => u.rol.clave === ROLES.GUARDIA);
  const idsGuardia = new Set(guardias.map((u) => u.id));
  const conTurno = new Set<number>();
  const guardiasDeSitio = new Map<number, Set<number>>();
  const sumar = (sitioId: number, uid: number) => {
    if (!idsGuardia.has(uid)) return;
    guardiasDeSitio.set(sitioId, (guardiasDeSitio.get(sitioId) ?? new Set()).add(uid));
  };
  for (const a of vigentes) {
    const quienes = a.usuarioId ? [a.usuarioId] : a.grupoId ? (miembrosDe.get(a.grupoId) ?? []) : [];
    for (const uid of quienes) {
      conTurno.add(uid);
      sumar(a.sitioId, uid);
    }
  }
  for (const g of guardias) if (g.sitioId) sumar(g.sitioId, g.id);

  const aprobado = (id: number) =>
    usuarios.find((u) => u.id === id)?.rostros.some((r) => r.reemplazadoEn === null && r.estado === 'aprobado') ?? false;

  const sitiosBD = await prisma.sitio.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      nombre: true,
      lat: true,
      lng: true,
      cliente: { select: { nombreComercial: true } },
      puestos: { where: { deletedAt: null }, select: { id: true } },
    },
    orderBy: [{ cliente: { nombreComercial: 'asc' } }, { nombre: 'asc' }],
  });
  const sitios = sitiosBD
    .filter((s) => !/^PRUEBA\b/i.test(s.nombre) && !/^PRUEBA\b/i.test(s.cliente.nombreComercial))
    .map((s) => {
      const ids = [...(guardiasDeSitio.get(s.id) ?? [])];
      const checaron = dosSemanas((i) => ids.filter((id) => checoEntrada[i]!.has(id)).length);
      const porAsignar = ids.filter((id) => !conTurno.has(id)).length;
      const n = ids.length;
      const armado = s.lat !== null && s.lng !== null && s.puestos.length > 0;
      const estado =
        n === 0
          ? 'por_armar'
          : porAsignar === 0 && armado && checaron[1] === n
            ? 'al_dia'
            : checaron[1] * 2 >= n
              ? 'avanzando'
              : 'en_arranque';
      return {
        cliente: s.cliente.nombreComercial,
        sitio: s.nombre,
        armado,
        conUbicacion: s.lat !== null && s.lng !== null,
        puestos: s.puestos.length,
        guardias: n,
        conRostroAprobado: ids.filter(aprobado).length,
        porAsignar,
        checaron,
        estado,
      };
    });

  // ---- Lo demás que ya se usa, por semana
  const noExcl = { notIn: [...excluidos] };
  const contar = (f: (desde: Date, hasta: Date) => Promise<number>) =>
    Promise.all([0, 1].map((i) => f(SEMANAS[i]!.desde, SEMANAS[i]!.hasta)));
  const rango = (desde: Date, hasta: Date) => ({ gte: desde, lt: hasta });
  const [reportes, rondas, ausencias, cambios, horasGuardias, horasPersonal, sos, sosFalsas, quejas] = await Promise.all([
    contar((d, h) => prisma.reporte.count({ where: { createdAt: rango(d, h), creadoPorId: noExcl } })),
    contar((d, h) => prisma.rutaLlegada.count({ where: { registradaEn: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) => prisma.ausencia.count({ where: { createdAt: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) => prisma.cambioTurno.count({ where: { createdAt: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) => prisma.horaExtra.count({ where: { createdAt: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) => prisma.horaExtraPersonal.count({ where: { createdAt: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) => prisma.emergencia.count({ where: { createdAt: rango(d, h), usuarioId: noExcl } })),
    contar((d, h) =>
      prisma.emergencia.count({ where: { createdAt: rango(d, h), usuarioId: noExcl, resultado: 'falsa_alarma' } }),
    ),
    contar((d, h) => prisma.reporteCliente.count({ where: { createdAt: rango(d, h) } })),
  ]);

  // ---- Rostros: cómo van hoy y cuánto se movió cada semana
  const vigente = (u: (typeof personal)[number]) => u.rostros.find((r) => r.reemplazadoEn === null);
  const rostrosHoy = ROLES_PERSONAL.map((rol) => {
    const g = personal.filter((u) => u.rol.clave === rol);
    return {
      rol,
      total: g.length,
      aprobados: g.filter((u) => vigente(u)?.estado === 'aprobado').length,
      porRevisar: g.filter((u) => vigente(u)?.estado === 'pendiente').length,
      rechazados: g.filter((u) => vigente(u)?.estado === 'rechazado').length,
      sinRostro: g.filter((u) => !vigente(u)).length,
    };
  });
  const incidencias = await prisma.incidenciaRostro.findMany({
    where: { createdAt: { gte: PERIODO.desde, lt: PERIODO.hasta }, usuarioId: noExcl },
    select: { createdAt: true, revisadaEn: true, conclusion: true },
  });
  const rostrosSemana = dosSemanas((i) => ({
    registraron: personal.filter((u) => u.rostros.some((r) => enSemana(r.createdAt, i))).length,
    aprobados: personal.filter((u) => u.rostros.some((r) => r.estado === 'aprobado' && r.revisadoEn && enSemana(r.revisadoEn, i))).length,
    incidencias: incidencias.filter((x) => enSemana(x.createdAt, i)).length,
    incidenciasRevisadas: incidencias.filter((x) => enSemana(x.createdAt, i) && x.revisadaEn).length,
    falsasAlarmas: incidencias.filter((x) => enSemana(x.createdAt, i) && x.conclusion === 'falsa_alarma').length,
  }));

  // ---- Hoja de nombres (solo para quien presenta; no va en el PDF)
  const nombreSitio = new Map<number, string>();
  for (const s of sitiosBD) nombreSitio.set(s.id, `${s.cliente.nombreComercial} · ${s.nombre}`);
  const sitioDe = (id: number) =>
    [...guardiasDeSitio.entries()].filter(([, set]) => set.has(id)).map(([sid]) => nombreSitio.get(sid) ?? '').join(' / ');
  const nombres = personal.map((u) => {
    const v = vigente(u);
    return {
      nombre: u.nombre,
      rol: u.rol.clave,
      sitio: u.rol.clave === ROLES.GUARDIA ? sitioDe(u.id) : '',
      entro: Boolean(u.refreshTokens[0] ?? u.ultimoAcceso),
      privacidad: u.aceptacionesAviso.length > 0,
      rostro: v ? v.estado : 'sin rostro',
      conTurno: u.rol.clave === ROLES.GUARDIA ? conTurno.has(u.id) : null,
      checoSemana1: checoEntrada[0]!.has(u.id),
      checoSemana2: checoEntrada[1]!.has(u.id),
    };
  });

  const salida = {
    generado: diaISO(hoy),
    periodo: { desde: diaISO(PERIODO.desde), hasta: diaISO(new Date(PERIODO.hasta.getTime() - 1)) },
    semanas: SEMANAS.map((s) => ({ desde: diaISO(s.desde), hasta: diaISO(new Date(s.hasta.getTime() - 1)) })),
    excluidos: excluidos.size,
    personal: { total: personal.length, porRol: Object.fromEntries(ROLES_PERSONAL.map((r) => [r, personal.filter((u) => u.rol.clave === r).length])) },
    embudo,
    calidad,
    sitios,
    otrosUsos: { reportes, rondas, ausencias, cambiosDeTurno: cambios, horasExtraGuardias: horasGuardias, horasExtraPersonal: horasPersonal, sos, sosFalsasAlarmas: sosFalsas, quejasDeClientes: quejas },
    rostros: { hoy: rostrosHoy, porSemana: rostrosSemana },
    notas: [
      'El embudo es «al cierre de cada semana»: cuántas cuentas existían y cuántas ya habían dado cada paso. «Checó» cuenta quien marcó entrada esa semana.',
      'La primera entrada a la app sale de la primera sesión guardada; si una sesión vieja se limpió, puede faltar alguien en la semana 1.',
      'El estado del rostro (aprobado, por revisar) es el de hoy.',
    ],
    nombres,
  };
  process.stdout.write(`${JSON.stringify(salida, null, 2)}\n`);
  console.error(`[reporte] listo: ${personal.length} personas, ${sitios.length} sitios, ${excluidos.size} cuentas excluidas (prueba o super admin)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
