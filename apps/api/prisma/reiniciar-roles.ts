/**
 * Reinicio de los permisos de todos los roles a lo recomendado (A-212), sin tocar a un super administrador (el tuyo), y opcionalmente
 * baja a otro super administrador a administrador. También limpia los ajustes por persona de todos menos de quien se conserva.
 *
 * Es lo mismo que «Restablecer a lo recomendado» de Roles y permisos, pero para los seis roles juntos, con una copia para volver atrás.
 * Todo el informe sale por stderr; la copia de respaldo sale por stdout (solo al aplicar), para guardarla con `> archivo.json`.
 *
 * 1. Solo mirar (no cambia nada):
 *      npx tsx prisma/reiniciar-roles.ts --conservar=<id>
 * 2. Aplicar (guarda la copia en stdout):
 *      npx tsx prisma/reiniciar-roles.ts --conservar=<id> [--bajar=<id>] --aplicar > respaldo-roles.json
 * 3. Volver atrás con la copia:
 *      npx tsx prisma/reiniciar-roles.ts --restaurar < respaldo-roles.json
 *
 * Sin `--conservar` solo lista los super administradores, para elegir los ids.
 */
import { PERMISOS_POR_ROL, ROLES_EDITABLES } from '@platinum/shared';
import { createPrismaClient } from '../src/core/data/prisma';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('[reiniciar-roles] Falta DATABASE_URL');
  process.exit(1);
}
const prisma = createPrismaClient(url);

const log = (...a: unknown[]) => console.error(...a);
const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.split('=')[1];
const flag = (nombre: string) => process.argv.includes(`--${nombre}`);
const numero = (nombre: string) => {
  const v = arg(nombre);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`--${nombre} debe ser el id numérico de la persona`);
  return n;
};
const ordenar = (a: Iterable<string>) => [...a].sort();

interface Respaldo {
  version: 1;
  fecha: string;
  roles: Record<string, string[]>;
  ajustes: { usuarioId: number; permisos: { clave: string; concedido: boolean }[] }[];
  bajado: { id: number } | null;
}

async function leerEstado() {
  const roles = await prisma.rol.findMany({
    where: { clave: { in: [...ROLES_EDITABLES] } },
    select: { id: true, clave: true, nombre: true, permisos: { select: { permiso: { select: { clave: true } } } } },
  });
  const ajustes = await prisma.usuarioPermiso.findMany({
    select: {
      usuarioId: true,
      concedido: true,
      permiso: { select: { clave: true } },
      usuario: { select: { id: true, nombre: true, email: true, esSuperAdmin: true, rol: { select: { clave: true } } } },
    },
  });
  const superAdmins = await prisma.usuario.findMany({
    where: { esSuperAdmin: true, deletedAt: null },
    select: { id: true, nombre: true, email: true, activo: true, rol: { select: { clave: true } } },
    orderBy: { id: 'asc' },
  });
  return { roles, ajustes, superAdmins };
}

async function informe(conservar: number | undefined, bajar: number | undefined) {
  const { roles, ajustes, superAdmins } = await leerEstado();

  log('\n== Super administradores ==');
  for (const s of superAdmins) log(`  id ${s.id} · ${s.nombre} · ${s.email}${s.activo ? '' : ' (inactivo)'}`);

  log('\n== Roles: lo que cambiaría ==');
  for (const r of roles) {
    const hoy = new Set(r.permisos.map((p) => p.permiso.clave));
    const meta = new Set<string>(PERMISOS_POR_ROL[r.clave as keyof typeof PERMISOS_POR_ROL]);
    const agregan = ordenar([...meta].filter((p) => !hoy.has(p)));
    const quitan = ordenar([...hoy].filter((p) => !meta.has(p)));
    log(`\n  ${r.nombre} (${r.clave}): hoy ${hoy.size} → recomendado ${meta.size}`);
    log(`    se agregan (${agregan.length}): ${agregan.join(', ') || '—'}`);
    log(`    se quitan (${quitan.length}): ${quitan.join(', ') || '—'}`);
  }

  log('\n== Ajustes por persona ==');
  const porPersona = new Map<number, typeof ajustes>();
  for (const a of ajustes) porPersona.set(a.usuarioId, [...(porPersona.get(a.usuarioId) ?? []), a]);
  if (porPersona.size === 0) log('  Nadie tiene ajustes por persona.');
  for (const [id, filas] of porPersona) {
    const u = filas[0].usuario;
    const se = id === conservar ? ' → SE CONSERVA' : ' → se limpia';
    const agregados = filas.filter((f) => f.concedido).map((f) => f.permiso.clave).sort();
    const quitados = filas.filter((f) => !f.concedido).map((f) => f.permiso.clave).sort();
    log(`  id ${id} · ${u.nombre} (${u.rol.clave}${u.esSuperAdmin ? ', super admin' : ''})${se}`);
    if (agregados.length) log(`      agregados: ${agregados.join(', ')}`);
    if (quitados.length) log(`      quitados: ${quitados.join(', ')}`);
  }

  if (bajar !== undefined) {
    const s = superAdmins.find((x) => x.id === bajar);
    log(`\n== Bajar a administrador ==\n  ${s ? `id ${s.id} · ${s.nombre} · ${s.email}` : `id ${bajar}: NO es un super administrador activo`}`);
  }
  return { roles, ajustes, superAdmins };
}

async function aplicar(conservar: number, bajar: number | undefined) {
  const { roles, ajustes, superAdmins } = await informe(conservar, bajar);
  if (!superAdmins.some((s) => s.id === conservar)) throw new Error(`--conservar=${conservar} no es un super administrador activo`);
  if (bajar !== undefined) {
    if (bajar === conservar) throw new Error('No se puede bajar a la persona que se conserva');
    const s = superAdmins.find((x) => x.id === bajar);
    if (!s) throw new Error(`--bajar=${bajar} no es un super administrador activo`);
    if (s.rol.clave !== 'admin') throw new Error(`--bajar=${bajar} no es administrador`);
  }

  const permisos = await prisma.permiso.findMany({ select: { id: true, clave: true } });
  const permisoId = new Map(permisos.map((p) => [p.clave, p.id]));
  for (const r of roles) {
    for (const p of PERMISOS_POR_ROL[r.clave as keyof typeof PERMISOS_POR_ROL]) {
      if (!permisoId.has(p)) throw new Error(`Falta el permiso ${p} en la base: corre antes el seed`);
    }
  }

  // Copia para volver atrás, a stdout.
  const respaldo: Respaldo = {
    version: 1,
    fecha: new Date().toISOString(),
    roles: Object.fromEntries(roles.map((r) => [r.clave, ordenar(r.permisos.map((p) => p.permiso.clave))])),
    ajustes: [...new Set(ajustes.map((a) => a.usuarioId))].map((id) => ({
      usuarioId: id,
      permisos: ajustes.filter((a) => a.usuarioId === id).map((a) => ({ clave: a.permiso.clave, concedido: a.concedido })),
    })),
    bajado: bajar !== undefined ? { id: bajar } : null,
  };
  process.stdout.write(`${JSON.stringify(respaldo, null, 2)}\n`);

  await prisma.$transaction(async (tx) => {
    for (const r of roles) {
      const meta = [...new Set<string>(PERMISOS_POR_ROL[r.clave as keyof typeof PERMISOS_POR_ROL])];
      const hoy = new Set(r.permisos.map((p) => p.permiso.clave));
      await tx.rolPermiso.deleteMany({ where: { rolId: r.id } });
      await tx.rolPermiso.createMany({ data: meta.map((p) => ({ rolId: r.id, permisoId: permisoId.get(p)! })) });
      await tx.auditoria.create({
        data: {
          usuarioId: conservar,
          accion: 'roles.permisos_restablecer',
          entidad: 'rol',
          entidadId: '0',
          datos: { rol: r.clave, origen: 'reinicio general (A-212)', agregados: ordenar(meta.filter((p) => !hoy.has(p))), quitados: ordenar([...hoy].filter((p) => !meta.includes(p))) },
        },
      });
    }
    const limpiar = [...new Set(ajustes.map((a) => a.usuarioId))].filter((id) => id !== conservar);
    if (limpiar.length > 0) {
      await tx.usuarioPermiso.deleteMany({ where: { usuarioId: { in: limpiar } } });
      for (const id of limpiar) {
        const filas = ajustes.filter((a) => a.usuarioId === id);
        await tx.auditoria.create({
          data: {
            usuarioId: conservar,
            accion: 'roles.permisos_persona',
            entidad: 'usuarios',
            entidadId: String(id),
            datos: {
              persona: filas[0].usuario.nombre,
              origen: 'reinicio general (A-212)',
              antes: { concedidos: filas.filter((f) => f.concedido).map((f) => f.permiso.clave).sort(), quitados: filas.filter((f) => !f.concedido).map((f) => f.permiso.clave).sort() },
              despues: { concedidos: [], quitados: [] },
            },
          },
        });
      }
    }
    if (bajar !== undefined) {
      await tx.usuario.update({ where: { id: bajar }, data: { esSuperAdmin: false } });
      const u = superAdmins.find((s) => s.id === bajar)!;
      await tx.auditoria.create({ data: { usuarioId: conservar, accion: 'usuarios.super_admin_quitar', entidad: 'usuarios', entidadId: String(bajar), datos: { email: u.email, origen: 'reinicio general (A-212)' } } });
    }
  });
  log('\nListo. Roles reiniciados' + (bajar !== undefined ? ', persona bajada a administrador' : '') + '. Quien tenga la sesión abierta lo nota en hasta 15 minutos.');
  log('La copia de respaldo salió por stdout: guárdala (> respaldo-roles.json) para poder volver con --restaurar.');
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
  const roles = await prisma.rol.findMany({ select: { id: true, clave: true } });
  await prisma.$transaction(async (tx) => {
    for (const [clave, claves] of Object.entries(r.roles)) {
      const rol = roles.find((x) => x.clave === clave);
      if (!rol) continue;
      await tx.rolPermiso.deleteMany({ where: { rolId: rol.id } });
      await tx.rolPermiso.createMany({ data: claves.filter((c) => permisoId.has(c)).map((c) => ({ rolId: rol.id, permisoId: permisoId.get(c)! })) });
    }
    await tx.usuarioPermiso.deleteMany({});
    for (const a of r.ajustes) {
      await tx.usuarioPermiso.createMany({
        data: a.permisos.filter((p) => permisoId.has(p.clave)).map((p) => ({ usuarioId: a.usuarioId, permisoId: permisoId.get(p.clave)!, concedido: p.concedido })),
        skipDuplicates: true,
      });
    }
    if (r.bajado) await tx.usuario.update({ where: { id: r.bajado.id }, data: { esSuperAdmin: true } });
  });
  log(`Restaurado con la copia del ${r.fecha}.`);
}

async function main() {
  if (flag('restaurar')) return restaurar();
  const conservar = numero('conservar');
  const bajar = numero('bajar');
  if (conservar === undefined) {
    const { superAdmins } = await leerEstado();
    log('Falta --conservar=<id>. Estos son los super administradores:');
    for (const s of superAdmins) log(`  id ${s.id} · ${s.nombre} · ${s.email}`);
    return;
  }
  if (!flag('aplicar')) {
    await informe(conservar, bajar);
    log('\nSolo se mostró lo que pasaría. No se cambió nada. Para aplicarlo agrega --aplicar.');
    return;
  }
  await aplicar(conservar, bajar);
}

main()
  .catch((e) => {
    console.error('[reiniciar-roles] Falló:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
