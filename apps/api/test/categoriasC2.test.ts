import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PERMISOS_POR_ROL, ROLES, categoriaCreateSchema, type AmbitoCategoria, type Categoria, type Rol } from '@platinum/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createCategoriasModule } from '../src/modules/categorias';
import { CategoriasRepository, type CategoriaCreateData } from '../src/modules/categorias/categorias.repository';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class Memoria extends CategoriasRepository {
  filas: Categoria[] = [];
  private sig = 1;
  async listar(incluirInactivas: boolean) {
    return this.filas.filter((c) => incluirInactivas || c.activo);
  }
  async findById(id: number) {
    return this.filas.find((c) => c.id === id) ?? null;
  }
  async contarHijas(id: number) {
    return this.filas.filter((c) => c.padreId === id).length;
  }
  async nombreOcupado(nombre: string, padreId: number | null) {
    return this.filas.some((c) => c.nombre === nombre && c.padreId === padreId);
  }
  async crear(d: CategoriaCreateData) {
    const c: Categoria = { id: this.sig++, padreId: d.padreId ?? null, nombre: d.nombre, icono: d.icono ?? null, orden: d.orden, activo: true, ambito: d.ambito ?? 'guardia' };
    this.filas.push(c);
    return c;
  }
  async actualizar(id: number, data: Partial<Categoria>) {
    const c = this.filas.find((x) => x.id === id)!;
    Object.assign(c, data);
    return c;
  }
}

const token = (id: number, rol: Rol) => `Bearer ${signAccessToken({ id, email: 'x@x.mx', rol, permisos: PERMISOS_POR_ROL[rol] })}`;
const nombres = (arbol: { nombre: string; hijas: { nombre: string }[] }[]) => arbol.map((n) => [n.nombre, n.hijas.map((h) => h.nombre)]);

describe('categorías por ámbito (A-98)', () => {
  let repo: Memoria;
  let app: ReturnType<typeof createApp>;

  const poner = (nombre: string, ambito: AmbitoCategoria, padreId: number | null = null) => {
    const c: Categoria = { id: repo.filas.length + 1, padreId, nombre, icono: null, orden: 0, activo: true, ambito };
    repo.filas.push(c);
    return c.id;
  };
  const ver = async (rol: Rol, query = '') => (await request(app).get(`/api/categorias${query}`).set('Authorization', token(5, rol))).body.data;

  beforeEach(() => {
    repo = new Memoria();
    app = createApp([createCategoriasModule({ repo, audit: new MemoryAuditLogger() })]);
    const luz = poner('Iluminación', 'guardia');
    poner('Lámpara fundida', 'guardia', luz);
    poner('Alguien durmiendo', 'c2');
    const seg = poner('Seguridad', 'ambos');
    poner('Acceso no autorizado', 'guardia', seg);
  });

  it('el guardia y el cliente nunca ven las categorías del C2', async () => {
    for (const rol of [ROLES.GUARDIA, ROLES.CLIENTE]) {
      expect(nombres(await ver(rol))).toEqual([
        ['Iluminación', ['Lámpara fundida']],
        ['Seguridad', ['Acceso no autorizado']],
      ]);
    }
  });

  it('el C2 solo ve las suyas y las de ambos, aunque pida otra cosa', async () => {
    const esperado = [
      ['Alguien durmiendo', []],
      ['Seguridad', ['Acceso no autorizado']],
    ];
    expect(nombres(await ver(ROLES.C2))).toEqual(esperado);
    expect(nombres(await ver(ROLES.C2, '?para=guardia'))).toEqual(esperado);
  });

  it('supervisor y admin ven todo, o lo que pidan con ?para=', async () => {
    expect(await ver(ROLES.SUPERVISOR)).toHaveLength(3);
    expect(await ver(ROLES.ADMIN)).toHaveLength(3);
    expect(nombres(await ver(ROLES.ADMIN, '?para=c2'))).toEqual([
      ['Alguien durmiendo', []],
      ['Seguridad', ['Acceso no autorizado']],
    ]);
    expect(nombres(await ver(ROLES.SUPERVISOR, '?para=guardia'))).toHaveLength(2);
  });

  it('al crear una categoría, el ámbito por omisión es guardia y solo acepta los tres válidos', async () => {
    expect(categoriaCreateSchema.parse({ nombre: 'Nueva', orden: 1 }).ambito).toBe('guardia');
    expect(categoriaCreateSchema.safeParse({ nombre: 'Nueva', ambito: 'otro' }).success).toBe(false);
    const r = await request(app).post('/api/categorias').set('Authorization', token(1, ROLES.ADMIN)).send({ nombre: 'Riesgos operativos', ambito: 'c2' });
    expect(r.status).toBe(201);
    expect(r.body.data.ambito).toBe('c2');
  });

  it('el admin puede cambiar el ámbito de una categoría', async () => {
    const id = repo.filas.find((c) => c.nombre === 'Iluminación')!.id;
    const r = await request(app).patch(`/api/categorias/${id}`).set('Authorization', token(1, ROLES.ADMIN)).send({ ambito: 'ambos' });
    expect(r.status).toBe(200);
    expect(r.body.data.ambito).toBe('ambos');
  });
});
