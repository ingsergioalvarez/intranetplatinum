/**
 * Datos de PRUEBA para ver el reporte con anexo de jornada extraordinaria (A-204): un solo guardia ficticio con su sitio y su turno,
 * seis días de checadas y horas extra en todos los estados (aprobada, rechazada, por decidir, sin respuesta y una captura).
 * Todo se llama «PRUEBA …» y el guardia entra con `prueba_jornada@prueba.local`. No manda avisos ni toca a nadie más.
 *
 * Crear:  npx tsx prisma/prueba-jornada-extra.ts
 * Borrar: npx tsx prisma/prueba-jornada-extra.ts --borrar
 */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ROLES } from '@platinum/shared';
import { createPrismaClient } from '../src/core/data/prisma';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('[prueba] Falta DATABASE_URL');
  process.exit(1);
}
const prisma = createPrismaClient(url);

const EMAIL = 'prueba_jornada@prueba.local';
const PASSWORD = 'Prueba2026xx';
const SITIO = 'PRUEBA Sitio Jornada Extra';
const CLIENTE = 'PRUEBA Cliente Jornada Extra';
const TURNO = 'PRUEBA 12h';
const LAT = 19.4326;
const LNG = -99.1332;

const fechaDe = (f: string) => new Date(`${f}T00:00:00Z`);
/** Día local (México, UTC-6) `n` días antes de hoy. */
const dia = (n: number) => new Date(Date.now() - 6 * 3_600_000 - n * 86_400_000).toISOString().slice(0, 10);
const hora = (f: string, hhmm: string) => new Date(`${f}T${hhmm}:00-06:00`);
const minutos = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 60_000);

async function borrar() {
  const u = await prisma.usuario.findUnique({ where: { email: EMAIL } });
  const sitio = await prisma.sitio.findFirst({ where: { nombre: SITIO } });
  const cliente = await prisma.cliente.findFirst({ where: { nombreComercial: CLIENTE } });
  try {
    if (u) {
      await prisma.horaExtra.deleteMany({ where: { usuarioId: u.id } });
      await prisma.marcacion.deleteMany({ where: { usuarioId: u.id } });
      await prisma.sitioGuardia.deleteMany({ where: { usuarioId: u.id } });
      await prisma.usuario.delete({ where: { id: u.id } });
    }
    if (sitio) await prisma.sitio.delete({ where: { id: sitio.id } });
    if (cliente) await prisma.cliente.delete({ where: { id: cliente.id } });
    await prisma.turno.deleteMany({ where: { nombre: TURNO } });
    console.log('[prueba] Borrado: el guardia, su sitio, su cliente y sus registros.');
  } catch (e) {
    // Si ya hay reportes emitidos de este guardia, la base no deja borrarlo: se da de baja para que no estorbe.
    console.warn('[prueba] No se pudo borrar del todo (hay reportes emitidos que lo mencionan). Se da de baja.', (e as Error).message.split('\n').at(-1));
    const ahora = new Date();
    if (u) await prisma.usuario.update({ where: { id: u.id }, data: { activo: false, deletedAt: ahora } });
    if (sitio) await prisma.sitio.update({ where: { id: sitio.id }, data: { deletedAt: ahora } });
    if (cliente) await prisma.cliente.update({ where: { id: cliente.id }, data: { deletedAt: ahora, estatus: 'suspendido' } });
  }
}

async function crear() {
  if (await prisma.usuario.findUnique({ where: { email: EMAIL } })) {
    console.log('[prueba] Ya existe el guardia de prueba; no se duplica. Para empezar de nuevo: --borrar');
    return;
  }
  const rolGuardia = await prisma.rol.findUniqueOrThrow({ where: { clave: ROLES.GUARDIA } });
  // Quien «decidió» las horas aprobadas y rechazadas: el primer administrador activo (solo se muestra su nombre en el anexo).
  const jefe = await prisma.usuario.findFirst({ where: { activo: true, deletedAt: null, rol: { clave: ROLES.ADMIN } }, orderBy: { id: 'asc' } });
  if (!jefe) throw new Error('No hay un administrador activo que figure como quien decidió');

  const cliente = await prisma.cliente.create({ data: { razonSocial: `${CLIENTE} SA`, nombreComercial: CLIENTE } });
  const sitio = await prisma.sitio.create({
    data: { clienteId: cliente.id, nombre: SITIO, direccion: 'Sitio de prueba', lat: LAT, lng: LNG, radioM: 100 },
  });
  const turno = await prisma.turno.create({ data: { nombre: TURNO, horas: 12, horaEntrada: '07:00', diasTipo: 'diario' } });
  const guardia = await prisma.usuario.create({
    data: {
      nombre: 'PRUEBA Guardia Jornada Extra',
      email: EMAIL,
      passwordHash: await bcrypt.hash(PASSWORD, 12),
      rolId: rolGuardia.id,
      sitioId: sitio.id,
      debeCambiarPassword: false,
      telefono: '5550000000',
    },
  });
  await prisma.sitioGuardia.create({
    data: {
      sitioId: sitio.id,
      usuarioId: guardia.id,
      turnoId: turno.id,
      tipo: 'fija',
      turno: 't12x12',
      horas: 12,
      diasTipo: 'diario',
      horaInicio: '07:00',
      desde: fechaDe(dia(10)),
    },
  });

  // Cinco jornadas de 7:00 a 19:00 (con comida de 12:00 a 12:30); la salida real cambia para dejar tiempo extra en cada estado.
  const jornadas: { n: number; salida: string; estado?: 'aprobada' | 'rechazada' | 'por_aprobar' | 'sin_respuesta'; nota?: string }[] = [
    { n: 5, salida: '19:00' },
    { n: 4, salida: '20:30', estado: 'aprobada' },
    { n: 3, salida: '21:10', estado: 'rechazada', nota: 'Sin autorización previa' },
    { n: 2, salida: '19:50', estado: 'por_aprobar' },
    { n: 1, salida: '20:00', estado: 'sin_respuesta' },
  ];
  for (const j of jornadas) {
    const f = dia(j.n);
    const e = hora(f, '07:00');
    const programadaSalida = hora(f, '19:00');
    const base = { usuarioId: guardia.id, sitioId: sitio.id, lat: LAT, lng: LNG, precisionM: 10, alertas: [], programadaEntrada: e, programadaSalida };
    const entrada = await prisma.marcacion.create({ data: { ...base, idCliente: randomUUID(), tipo: 'entrada', registradaEn: e } });
    const marca = (tipo: 'inicio_comida' | 'fin_comida' | 'salida', cuando: Date) =>
      prisma.marcacion.create({ data: { ...base, idCliente: randomUUID(), tipo, registradaEn: cuando, entradaId: entrada.id } });
    await marca('inicio_comida', hora(f, '12:00'));
    await marca('fin_comida', hora(f, '12:30'));
    const salida = hora(f, j.salida);
    await marca('salida', salida);
    if (!j.estado) continue;
    const sin = j.estado === 'sin_respuesta';
    const decidida = j.estado === 'aprobada' || j.estado === 'rechazada';
    await prisma.horaExtra.create({
      data: {
        usuarioId: guardia.id,
        sitioId: sitio.id,
        entradaId: entrada.id,
        fecha: fechaDe(f),
        desde: programadaSalida,
        hasta: salida,
        minutos: minutos(programadaSalida, salida),
        origen: 'salida_tardia',
        estado: j.estado === 'aprobada' ? 'aprobada' : j.estado === 'rechazada' ? 'rechazada' : 'por_aprobar',
        resueltoPorId: decidida ? jefe.id : null,
        resueltoEn: decidida ? new Date(salida.getTime() + 3_600_000) : null,
        notaResolucion: decidida ? (j.nota ?? null) : null,
        escaladaEn: sin ? new Date() : null,
      },
    });
  }

  // Una captura del supervisor, ya aprobada, de hace seis días (sin checada).
  const f6 = dia(6);
  await prisma.horaExtra.create({
    data: {
      usuarioId: guardia.id,
      sitioId: sitio.id,
      fecha: fechaDe(f6),
      desde: hora(f6, '20:00'),
      hasta: hora(f6, '21:00'),
      minutos: 60,
      origen: 'captura_supervisor',
      estado: 'aprobada',
      motivo: 'Cubrió el relevo',
      resueltoPorId: jefe.id,
      resueltoEn: hora(f6, '21:30'),
    },
  });

  console.log(`[prueba] Listo. Guardia: ${guardia.nombre} (${EMAIL}). Días con checadas: ${dia(5)} a ${dia(1)}. Para verlo, emite un reporte de ese guardia (o el general) de ${dia(7)} a ${dia(0)} con el anexo.`);
}

(process.argv.includes('--borrar') ? borrar() : crear())
  .catch((e) => {
    console.error('[prueba] Falló:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
