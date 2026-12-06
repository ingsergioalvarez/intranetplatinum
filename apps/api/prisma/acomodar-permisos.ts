/**
 * Acomoda los permisos de dos personas y de un rol según como trabaja cada uno (A-213):
 *  - Zamora (id 19), jefe de supervisores: centrado en supervisores, sitios, rutas y jornada extraordinaria.
 *  - Erika (id 26), jefa de la empresa: mucho acceso de administración, sin lo operativo que solo le llenaría la campanita.
 *  - Rol Recursos Humanos: se le suma lo que necesita (turnos, horario en PDF, quejas y clientes), sin quitarle nada.
 *
 * Parte de lo recomendado del rol de cada persona y guarda solo la diferencia como ajustes por persona. El informe sale por stderr y
 * la copia de respaldo por stdout (solo al aplicar).
 *
 * 1. Solo mirar (no cambia nada):  npx tsx prisma/acomodar-permisos.ts
 * 2. Aplicar:                       npx tsx prisma/acomodar-permisos.ts --aplicar > respaldo-acomodo.json
 * 3. Volver atrás:                  npx tsx prisma/acomodar-permisos.ts --restaurar < respaldo-acomodo.json
 */
import { PERMISOS, type Permiso } from '@platinum/shared';
import { createPrismaClient } from '../src/core/data/prisma';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('[acomodar-permisos] Falta DATABASE_URL');
  process.exit(1);
}
const prisma = createPrismaClient(url);
const log = (...a: unknown[]) => console.error(...a);
const P = PERMISOS;
const ordenar = (a: Iterable<string>) => [...a].sort();

interface Persona {
  id: number;
  nombre: RegExp;
  etiqueta: string;
  /** Lo que se le quita a lo que ya trae su rol. */
  quitar: Permiso[];
  /** Lo que se le suma. */
  agregar: Permiso[];
}

const ZAMORA: Persona = {
  id: 19,
  nombre: /zamora/i,
  etiqueta: 'Zamora, jefe de supervisores',
  quitar: [
    // Personal: eso es de RH y de la jefa.
    P.USUARIOS_VER, P.USUARIOS_PERFIL, P.USUARIOS_CREAR, P.USUARIOS_EDITAR, P.USUARIOS_BAJA, P.USUARIOS_DISPOSITIVOS,
    P.ASISTENCIA_REVISAR_ROSTROS, P.ASISTENCIA_ELIMINAR_ROSTROS, P.ASISTENCIA_VER_CHECADAS_ZONA, P.PRIVACIDAD_VER,
    // Lo que no es de su trabajo.
    P.DOCUMENTOS_VER, P.DOCUMENTOS_CREAR, P.DOCUMENTOS_EMITIR, P.CATALOGOS_ADMINISTRAR, P.ZONAS_GESTIONAR,
    P.C2_VER, P.C2_ACTUAR, P.C2_BITACORA,
    P.CLIENTES_CREAR, P.CLIENTES_BAJA, P.CLIENTES_ACCESOS,
  ],
  agregar: [P.RUTAS_GESTIONAR],
};

const ERIKA: Persona = {
  id: 26,
  nombre: /velazquez/i,
  etiqueta: 'Erika, jefa de la empresa',
  quitar: [
    // Emergencias y lo operativo del día a día: no le toca ni quiere los avisos.
    P.EMERGENCIAS_LANZAR, P.EMERGENCIAS_ATENDER, P.EMERGENCIAS_CERRAR,
    P.ASISTENCIA_GESTIONAR, P.COBERTURAS_GESTIONAR, P.CAMBIOS_USAR, P.AUSENCIAS_USAR, P.AUSENCIAS_RESOLVER, P.HORARIOS_ADMINISTRAR,
    P.GRUPOS_ADMINISTRAR, P.HORAS_EXTRA_DECIDIR, P.BITACORA_GESTIONAR, P.BITACORA_REVERTIR,
    // Rostros y privacidad son de RH.
    P.ASISTENCIA_REVISAR_ROSTROS, P.ASISTENCIA_ROSTROS, P.ASISTENCIA_ELIMINAR_ROSTROS, P.PRIVACIDAD_VER,
    // C2, zonas, catálogos y quejas por atender.
    P.C2_VER, P.C2_ACTUAR, P.C2_BITACORA, P.ZONAS_GESTIONAR, P.CATALOGOS_ADMINISTRAR, P.QUEJAS_GESTIONAR,
  ],
  agregar: [P.INFORMES_TIEMPO_EXTRA, P.DOCUMENTOS_ELIMINAR],
};

/** Recursos Humanos: se le suma, no se le quita. */
const RH_AGREGAR: Permiso[] = [P.CATALOGOS_ADMINISTRAR, P.HORARIOS_ADMINISTRAR, P.QUEJAS_VER, P.CLIENTES_VER];

interface Respaldo {
  version: 1;
  fecha: string;
  ajustes: { usuarioId: number; permisos: { clave: string; concedido: boolean }[] }[];
  rhAgregados: string[];
}

async function permisosDelRol(rolId: number) {
  const f = await prisma.rolPermiso.findMany({ where: { rolId }, select: { permiso: { select: { clave: true } } } });
  return new Set(f.map((x) => x.permiso.clave));
}

async function preparar() {
  const permisos = await prisma.permiso.findMany({ select: { id: true, clave: true } });
  const permisoId = new Map(permisos.map((p) => [p.clave, p.id]));
  const planes = [];
  for (const persona of [ZAMORA, ERIKA]) {
    const u = await prisma.usuario.findUnique({
      where: { id: persona.id },
      select: { id: true, nombre: true, email: true, esSuperAdmin: true, deletedAt: true, rolId: true, rol: { select: { clave: true } }, permisosPersonales: { select: { concedido: true, permiso: { select: { clave: true } } } } },
    });
    if (!u || u.deletedAt) throw new Error(`No existe la persona con id ${persona.id}`);
    if (!persona.nombre.test(u.nombre)) throw new Error(`El id ${persona.id} es «${u.nombre}», no ${persona.etiqueta}. Me detengo.`);
    if (u.esSuperAdmin) throw new Error(`${u.nombre} es super administrador: no se le acomoda con este script.`);
    if (u.rol.clave !== 'admin') throw new Error(`${u.nombre} no es administrador (es ${u.rol.clave}).`);
    const delRol = await permisosDelRol(u.rolId);
    const meta = new Set([...delRol].filter((p) => !(persona.quitar as string[]).includes(p)));
    for (const p of persona.agregar) meta.add(p);
    const concedidos = ordenar([...meta].filter((p) => !delRol.has(p)));
    const quitados = ordenar([...delRol].filter((p) => !meta.has(p)));
    for (const p of [...concedidos, ...quitados]) if (!permisoId.has(p)) throw new Error(`Falta el permiso ${p} en la base: corre antes el seed`);
    planes.push({ persona, u, concedidos, quitados, meta });
  }
  const rh = await prisma.rol.findUniqueOrThrow({ where: { clave: 'rh' }, select: { id: true } });
  const hoyRh = await permisosDelRol(rh.id);
  const rhNuevos = RH_AGREGAR.filter((p) => !hoyRh.has(p));
  for (const p of rhNuevos) if (!permisoId.has(p)) throw new Error(`Falta el permiso ${p} en la base: corre antes el seed`);
  return { permisoId, planes, rh, rhNuevos };
}

async function informe() {
  const { planes, rhNuevos } = await preparar();
  for (const { persona, u, concedidos, quitados, meta } of planes) {
    log(`\n== ${persona.etiqueta} · id ${u.id} · ${u.nombre} ==`);
    const antesAgr = u.permisosPersonales.filter((p) => p.concedido).map((p) => p.permiso.clave).sort();
    const antesQui = u.permisosPersonales.filter((p) => !p.concedido).map((p) => p.permiso.clave).sort();
    log(`  ajustes hoy: agregados (${antesAgr.length}) ${antesAgr.join(', ') || '—'} · quitados (${antesQui.length}) ${antesQui.join(', ') || '—'}`);
    log(`  quedaría con ${meta.size} permisos`);
    log(`  se le agrega a su rol (${concedidos.length}): ${concedidos.join(', ') || '—'}`);
    log(`  se le quita de su rol (${quitados.length}): ${quitados.join(', ')}`);
  }
  log(`\n== Rol Recursos Humanos: se le suma ==\n  (${rhNuevos.length}) ${rhNuevos.join(', ') || 'ya los tiene todos'}`);
}

async function aplicar() {
  const { permisoId, planes, rh, rhNuevos } = await preparar();
  await informe();
  const respaldo: Respaldo = {
    version: 1,
    fecha: new Date().toISOString(),
    ajustes: planes.map(({ u }) => ({ usuarioId: u.id, permisos: u.permisosPersonales.map((p) => ({ clave: p.permiso.clave, concedido: p.concedido })) })),
    rhAgregados: rhNuevos,
  };
  process.stdout.write(`${JSON.stringify(respaldo, null, 2)}\n`);
  const actor = (await prisma.usuario.findFirst({ where: { esSuperAdmin: true, activo: true, deletedAt: null }, orderBy: { id: 'asc' }, select: { id: true } }))?.id ?? null;
  await prisma.$transaction(async (tx) => {
    for (const { persona, u, concedidos, quitados } of planes) {
      await tx.usuarioPermiso.deleteMany({ where: { usuarioId: u.id } });
      await tx.usuarioPermiso.createMany({
        data: [...concedidos.map((p) => ({ usuarioId: u.id, permisoId: permisoId.get(p)!, concedido: true })), ...quitados.map((p) => ({ usuarioId: u.id, permisoId: permisoId.get(p)!, concedido: false }))],
      });
      await tx.auditoria.create({
        data: {
          usuarioId: actor,
          accion: 'roles.permisos_persona',
          entidad: 'usuarios',
          entidadId: String(u.id),
          datos: {
            persona: u.nombre,
            origen: `acomodo (A-213): ${persona.etiqueta}`,
            antes: { concedidos: u.permisosPersonales.filter((p) => p.concedido).map((p) => p.permiso.clave).sort(), quitados: u.permisosPersonales.filter((p) => !p.concedido).map((p) => p.permiso.clave).sort() },
            despues: { concedidos, quitados },
          },
        },
      });
    }
    if (rhNuevos.length > 0) {
      await tx.rolPermiso.createMany({ data: rhNuevos.map((p) => ({ rolId: rh.id, permisoId: permisoId.get(p)! })), skipDuplicates: true });
      await tx.auditoria.create({ data: { usuarioId: actor, accion: 'roles.permisos_editar', entidad: 'rol', entidadId: '0', datos: { rol: 'rh', origen: 'acomodo (A-213)', agregados: ordenar(rhNuevos), quitados: [] } } });
    }
  });
  log('\nListo. Permisos acomodados. Quien tenga la sesión abierta lo nota en hasta 15 minutos.');
  log('La copia de respaldo salió por stdout: guárdala (> respaldo-acomodo.json) para poder volver con --restaurar.');
}

async function restaurar() {
  const texto = await new Promise<string>((ok) => {
    let t = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (t += c));
    process.stdin.on('end', () => ok(t));
  });
  const r = JSON.parse(texto) as Respaldo;
  if (r.version !== 1) throw new Error('Copia de respaldo no reconocida');
  const permisos = await prisma.permiso.findMany({ select: { id: true, clave: true } });
  const permisoId = new Map(permisos.map((p) => [p.clave, p.id]));
  const rh = await prisma.rol.findUniqueOrThrow({ where: { clave: 'rh' }, select: { id: true } });
  await prisma.$transaction(async (tx) => {
    for (const a of r.ajustes) {
      await tx.usuarioPermiso.deleteMany({ where: { usuarioId: a.usuarioId } });
      await tx.usuarioPermiso.createMany({ data: a.permisos.filter((p) => permisoId.has(p.clave)).map((p) => ({ usuarioId: a.usuarioId, permisoId: permisoId.get(p.clave)!, concedido: p.concedido })) });
    }
    if (r.rhAgregados.length > 0) {
      await tx.rolPermiso.deleteMany({ where: { rolId: rh.id, permisoId: { in: r.rhAgregados.filter((p) => permisoId.has(p)).map((p) => permisoId.get(p)!) } } });
    }
  });
  log(`Restaurado con la copia del ${r.fecha}.`);
}

(process.argv.includes('--restaurar') ? restaurar() : process.argv.includes('--aplicar') ? aplicar() : informe().then(() => log('\nSolo se mostró lo que pasaría. No se cambió nada. Para aplicarlo agrega --aplicar.')))
  .catch((e) => {
    console.error('[acomodar-permisos] Falló:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
