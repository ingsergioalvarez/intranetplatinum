import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISOS, PERMISOS_POR_ROL, PERMISO_DESCRIPCIONES, ROLES } from '@platinum/shared';

/** Todos los archivos .ts de un directorio, en cualquier profundidad. */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : ruta.endsWith('.ts') ? [ruta] : [];
  });
}

const modulos = archivos(join(__dirname, '..', 'src', 'modules'));

describe('rutas por permiso (A-88)', () => {
  it('ninguna ruta de los módulos exige un rol: se piden permisos, para poder administrarlos desde Roles y permisos', () => {
    const conRol = modulos.filter((f) => /\brequireRoles\(/.test(readFileSync(f, 'utf8')));
    expect(conRol.map((f) => f.split('modules')[1])).toEqual([]);
  });

  it('cada permiso tiene su descripción y alguien que lo trae o se concede aparte', () => {
    const aparte = new Set<string>([PERMISOS.DATOS_ELIMINAR_DEFINITIVO, PERMISOS.DOCUMENTOS_ELIMINAR]);
    const traidos = new Set(Object.values(PERMISOS_POR_ROL).flat());
    for (const p of Object.values(PERMISOS)) {
      expect(PERMISO_DESCRIPCIONES[p], `descripción de ${p}`).toBeTruthy();
      expect(traidos.has(p) || aparte.has(p), `${p} no lo trae ningún rol`).toBe(true);
    }
  });

  it('los permisos del guardia, del cliente y del C2 no se mezclan con los del administrador', () => {
    const admin = PERMISOS_POR_ROL[ROLES.ADMIN];
    expect(admin).not.toContain(PERMISOS.ASISTENCIA_MARCAR);
    expect(admin).not.toContain(PERMISOS.PORTAL_CLIENTE);
    expect(PERMISOS_POR_ROL[ROLES.GUARDIA]).not.toContain(PERMISOS.ASISTENCIA_GESTIONAR);
    expect(PERMISOS_POR_ROL[ROLES.CLIENTE]).not.toContain(PERMISOS.BITACORA_GESTIONAR);
    expect(PERMISOS_POR_ROL[ROLES.C2]).not.toContain(PERMISOS.ASISTENCIA_GESTIONAR);
  });
});
