import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  CATEGORIAS_INCIDENCIA,
  PERMISOS_POR_ROL,
  ROLES,
  contarHuecos,
  documentoCrearSchema,
  textoDeContenido,
  type ContenidoDocumento,
  type Rol,
} from '@platinum/shared';
import { PDFDocument } from 'pdf-lib';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/core';
import { createDocumentosModule } from '../src/modules/documentos';
import {
  DocumentosRepository,
  type CambiosDocumentoRow,
  type DocumentoRow,
  type FiltroDocumentos,
  type FirmarDocumento,
  type NuevoDocumentoRow,
} from '../src/modules/documentos/documentos.repository';
import { plantilla } from '../src/modules/documentos/documentos.plantillas';
import { hashDocumento, type AnexosInformes } from '../src/modules/documentos/documentos.service';
import { limpiarTexto, unirPdf } from '../src/modules/documentos/documentos.pdf';
import { MemoryAuditLogger } from './helpers/memoryAudit';

class Memoria extends DocumentosRepository {
  filas: DocumentoRow[] = [];
  /** Reportes de asistencia que existen (para el anexo). */
  informes = new Map<number, { folio: string; hash: string }>([[7, { folio: 'ASIS-2026-000007', hash: 'a'.repeat(64) }]]);

  private anexoDe(id: number | null | undefined) {
    const i = id ? this.informes.get(id) : undefined;
    return id && i ? { id, ...i } : null;
  }
  private sig = 1;

  private conRelaciones(r: DocumentoRow): DocumentoRow {
    const sust = this.filas.find((x) => x.reemplaza?.id === r.id && x.estado === 'emitido');
    return { ...r, reemplazadoPor: sust ? { id: sust.id, folio: sust.folio } : null };
  }

  async crear(d: NuevoDocumentoRow) {
    const previo = d.reemplazaId ? this.filas.find((x) => x.id === d.reemplazaId) : undefined;
    const r: DocumentoRow = {
      id: this.sig++,
      folio: null,
      tipo: d.tipo,
      titulo: d.titulo,
      estado: 'borrador',
      contenido: d.contenido,
      original: d.contenido,
      editado: false,
      firmas: d.firmas,
      oficinas: d.oficinas,
      enviarCliente: d.enviarCliente ?? false,
      clienteDescarga: d.clienteDescarga ?? false,
      hash: null,
      creadoPorId: d.creadoPorId,
      creadoPor: `Usuario ${d.creadoPorId}`,
      emitidoPorId: null,
      emitidoPor: null,
      emitidoEn: null,
      reemplaza: previo ? { id: previo.id, folio: previo.folio } : null,
      reemplazadoPor: null,
      motivoCorreccion: d.motivoCorreccion ?? null,
      anexo: this.anexoDe(d.anexoInformeId),
      createdAt: new Date('2026-11-17T10:00:00Z'),
      updatedAt: new Date('2026-11-17T10:00:00Z'),
    };
    this.filas.push(r);
    return this.conRelaciones(r);
  }
  async findById(id: number) {
    const r = this.filas.find((x) => x.id === id);
    return r ? this.conRelaciones(r) : null;
  }
  async findByFolio(folio: string) {
    const r = this.filas.find((x) => x.folio === folio);
    return r ? this.conRelaciones(r) : null;
  }
  async listar(f: FiltroDocumentos) {
    const items = this.filas
      .filter((r) => (f.creadoPorId ? r.creadoPorId === f.creadoPorId : true))
      .filter((r) => (f.tipo ? r.tipo === f.tipo : true))
      .filter((r) => (f.estado ? r.estado === f.estado : true));
    return { items: items.slice(f.skip, f.skip + f.take).map((r) => this.conRelaciones(r)), total: items.length };
  }
  async actualizar(id: number, c: CambiosDocumentoRow) {
    const r = this.filas.find((x) => x.id === id)!;
    const { anexoInformeId, ...resto } = c;
    Object.assign(r, resto);
    if (anexoInformeId !== undefined) r.anexo = this.anexoDe(anexoInformeId);
    return this.conRelaciones(r);
  }
  async eliminar(id: number) {
    this.filas = this.filas.filter((x) => x.id !== id);
  }
  async emitir(id: number, emitidoPorId: number, firmar: FirmarDocumento) {
    const r = this.filas.find((x) => x.id === id)!;
    const en = new Date('2026-11-17T12:00:00Z');
    const { folio, hash } = firmar(id, en);
    Object.assign(r, { estado: 'emitido', folio, hash, emitidoPorId, emitidoPor: `Usuario ${emitidoPorId}`, emitidoEn: en });
    return this.conRelaciones(r);
  }
}

const token = (id: number, rol: Rol) =>
  `Bearer ${signAccessToken({ id, email: 'x@x.mx', rol, permisos: PERMISOS_POR_ROL[rol] })}`;
const ADMIN = token(1, ROLES.ADMIN);
const SUPER = `Bearer ${signAccessToken({ id: 1, email: 'x@x.mx', rol: ROLES.ADMIN, permisos: PERMISOS_POR_ROL[ROLES.ADMIN], esSuperAdmin: true })}`;
const SUP = token(2, ROLES.SUPERVISOR);
const OTRO_SUP = token(3, ROLES.SUPERVISOR);
const GUARDIA = token(9, ROLES.GUARDIA);

const texto = (t: string): ContenidoDocumento => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: t, marks: [{ type: 'bold' }] }] }],
});

describe('documentos membretados (A-91)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    app = createApp([createDocumentosModule({ repo, audit })]);
  });

  const crear = async (auth = SUP, tipo = 'carta') => (await request(app).post('/api/documentos').set('Authorization', auth).send({ tipo })).body.data;

  it('un guardia no entra al módulo', async () => {
    expect((await request(app).get('/api/documentos').set('Authorization', GUARDIA)).status).toBe(403);
    expect((await request(app).get('/api/documentos')).status).toBe(401);
  });

  it('crea un borrador con la plantilla del tipo y lo audita', async () => {
    const r = await request(app).post('/api/documentos').set('Authorization', SUP).send({ tipo: 'incidencia' });
    expect(r.status).toBe(201);
    expect(r.body.data.estado).toBe('borrador');
    expect(r.body.data.folio).toBeNull();
    expect(r.body.data.titulo).toBe('Informe de incidencia');
    expect(r.body.data.firmas).toHaveLength(2);
    expect(r.body.data.oficinas).toEqual({ modo: 'ambas' });
    expect(audit.acciones().includes('documentos.crear')).toBe(true);
  });

  it('guarda texto, firmas y otra dirección; rechaza formato que no existe', async () => {
    const d = await crear();
    const ok = await request(app)
      .patch(`/api/documentos/${d.id}`)
      .set('Authorization', SUP)
      .send({
        titulo: 'Carta a cliente',
        contenido: texto('Hola'),
        firmas: [{ rol: 'Director', leyenda: 'Autorizó' }],
        oficinas: { modo: 'otra', otra: { lugar: 'Bodega', direccion1: 'Calle 1', direccion2: '', telefono: '' } },
      });
    expect(ok.status).toBe(200);
    expect(ok.body.data.firmas).toEqual([{ rol: 'Director', leyenda: 'Autorizó' }]);
    expect(ok.body.data.oficinas.modo).toBe('otra');

    const mal = await request(app)
      .patch(`/api/documentos/${d.id}`)
      .set('Authorization', SUP)
      .send({ contenido: { type: 'doc', content: [{ type: 'script' }] } });
    expect(mal.status).toBe(400);
    const sinDir = await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ oficinas: { modo: 'otra' } });
    expect(sinDir.status).toBe(400);
  });

  it('no emite un documento vacío; al emitir asigna folio y código, y ya no se edita', async () => {
    const d = await crear();
    const vacio = await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ contenido: { type: 'doc', content: [{ type: 'paragraph' }] } });
    expect(vacio.status).toBe(200);
    expect((await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP)).status).toBe(400);

    await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ contenido: texto('Texto real') });
    const em = await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP);
    expect(em.status).toBe(200);
    expect(em.body.data.estado).toBe('emitido');
    expect(em.body.data.folio).toMatch(/^DOC-2026-\d{6}$/);
    expect(em.body.data.codigo).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(audit.acciones().includes('documentos.emitir')).toBe(true);

    expect((await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ titulo: 'Otro' })).status).toBe(409);
    expect((await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP)).status).toBe(409);
  });

  it('el PDF solo existe del emitido, es un PDF y se audita la descarga', async () => {
    const d = await crear();
    await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ contenido: texto('Contenido') });
    expect((await request(app).get(`/api/documentos/${d.id}/pdf`).set('Authorization', SUP)).status).toBe(409);
    await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP);
    const pdf = await request(app).get(`/api/documentos/${d.id}/pdf`).set('Authorization', SUP).buffer(true).parse((res, cb) => {
      const t: Buffer[] = [];
      res.on('data', (c: Buffer) => t.push(c));
      res.on('end', () => cb(null, Buffer.concat(t)));
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    expect(audit.acciones().includes('documentos.descargar')).toBe(true);
  });

  it('corregir abre un borrador con motivo; al emitirlo, el anterior queda reemplazado', async () => {
    const d = await crear();
    await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ contenido: texto('v1') });
    const e1 = (await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP)).body.data;

    expect((await request(app).post(`/api/documentos/${d.id}/corregir`).set('Authorization', SUP).send({ motivo: 'ya' })).status).toBe(400);
    const c = await request(app).post(`/api/documentos/${d.id}/corregir`).set('Authorization', SUP).send({ motivo: 'Faltó un dato' });
    expect(c.status).toBe(201);
    expect(c.body.data.estado).toBe('borrador');
    expect(c.body.data.motivoCorreccion).toBe('Faltó un dato');
    expect(c.body.data.reemplaza.id).toBe(d.id);

    await request(app).post(`/api/documentos/${c.body.data.id}/emitir`).set('Authorization', SUP);
    const ver = await request(app).get(`/api/documentos/verificar/${e1.folio}?c=${e1.codigo}`);
    expect(ver.body.data.vigente).toBe(false);
    expect(ver.body.data.reemplazadoPor).toMatch(/^DOC-/);
    expect((await request(app).post(`/api/documentos/${d.id}/corregir`).set('Authorization', SUP).send({ motivo: 'Otra vez' })).status).toBe(409);
  });

  it('un supervisor solo ve lo suyo; el admin ve todo', async () => {
    const mio = await crear(SUP);
    expect((await request(app).get(`/api/documentos/${mio.id}`).set('Authorization', OTRO_SUP)).status).toBe(404);
    expect((await request(app).get(`/api/documentos/${mio.id}`).set('Authorization', ADMIN)).status).toBe(200);
    const lista = await request(app).get('/api/documentos').set('Authorization', OTRO_SUP);
    expect(lista.body.data.total).toBe(0);
    const todo = await request(app).get('/api/documentos').set('Authorization', ADMIN);
    expect(todo.body.data.total).toBe(1);
  });

  it('la verificación pública confirma el código y rechaza uno falso o un folio inexistente', async () => {
    const d = await crear();
    await request(app).patch(`/api/documentos/${d.id}`).set('Authorization', SUP).send({ contenido: texto('x') });
    const e = (await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP)).body.data;
    const bien = await request(app).get(`/api/documentos/verificar/${e.folio}?c=${e.codigo}`);
    expect(bien.body.data.codigoValido).toBe(true);
    expect(bien.body.data.vigente).toBe(true);
    expect(JSON.stringify(bien.body)).not.toContain('Usuario');
    expect((await request(app).get(`/api/documentos/verificar/${e.folio}?c=0000-0000`)).body.data.codigoValido).toBe(false);
    expect((await request(app).get('/api/documentos/verificar/DOC-2026-999999')).status).toBe(404);
  });
});

describe('texto para el PDF', () => {
  it('cambia lo que las fuentes estándar no dibujan', () => {
    expect(limpiarTexto('Año “nuevo” — 😀 ok')).toBe('Año “nuevo” — ? ok');
  });
});

describe('borradores de incidencia por categoría', () => {
  it('cada categoría trae texto genérico con datos por llenar', () => {
    for (const c of CATEGORIAS_INCIDENCIA) {
      const { titulo, contenido } = plantilla('incidencia', c);
      expect(titulo.length).toBeGreaterThan(5);
      expect(contarHuecos(contenido)).toBeGreaterThanOrEqual(6);
      expect(textoDeContenido(contenido)).toContain('[FECHA');
    }
  });

  it('llenar un hueco lo descuenta', () => {
    const { contenido } = plantilla('incidencia', 'robo');
    const antes = contarHuecos(contenido);
    const texto = JSON.stringify(contenido).replace('[NOMBRE DEL SITIO]', 'Plaza Centro');
    expect(contarHuecos(JSON.parse(texto) as ContenidoDocumento)).toBe(antes - 1);
  });

  it('el esquema de creación acepta la categoría y rechaza una inventada', () => {
    expect(documentoCrearSchema.safeParse({ tipo: 'incidencia', categoria: 'dano' }).success).toBe(true);
    expect(documentoCrearSchema.safeParse({ tipo: 'incidencia', categoria: 'inventada' }).success).toBe(false);
  });
});

describe('reporte de asistencia anexado al informe (A-91 B3)', () => {
  let repo: Memoria;
  let audit: MemoryAuditLogger;
  let app: ReturnType<typeof createApp>;

  const unaPagina = async () => {
    const d = await PDFDocument.create();
    d.addPage();
    return Buffer.from(await d.save());
  };
  const paginas = async (b: Buffer) => (await PDFDocument.load(b)).getPageCount();

  beforeEach(() => {
    repo = new Memoria();
    audit = new MemoryAuditLogger();
    const anexos: AnexosInformes = {
      comprobar: async (id, user) => {
        const i = repo.informes.get(id);
        // El supervisor 3 no ve el reporte 7 (no es de su cartera).
        if (!i || (id === 7 && user.id === 3)) throw new Error('404');
        return { id, folio: i.folio };
      },
      pdf: async () => unaPagina(),
    };
    app = createApp([createDocumentosModule({ repo, audit, anexos })]);
  });

  const nuevo = async (tipo = 'incidencia', auth = SUP) =>
    (await request(app).post('/api/documentos').set('Authorization', auth).send({ tipo })).body.data;
  const anexar = (id: number, anexoInformeId: number | null, auth = SUP) =>
    request(app).patch(`/api/documentos/${id}`).set('Authorization', auth).send({ anexoInformeId });

  it('anexa y quita el reporte, y lo audita', async () => {
    const d = await nuevo();
    const r = await anexar(d.id, 7);
    expect(r.status).toBe(200);
    expect(r.body.data.anexo).toEqual({ id: 7, folio: 'ASIS-2026-000007' });
    expect(audit.acciones().includes('documentos.anexo_poner')).toBe(true);
    const q = await anexar(d.id, null);
    expect(q.body.data.anexo).toBeNull();
    expect(audit.acciones().includes('documentos.anexo_quitar')).toBe(true);
  });

  it('solo el informe de incidencia lleva anexo', async () => {
    const carta = await nuevo('carta');
    expect((await anexar(carta.id, 7)).status).toBe(400);
  });

  it('no deja anexar un reporte que el usuario no puede ver', async () => {
    const d = await nuevo('incidencia', OTRO_SUP);
    expect((await anexar(d.id, 7, OTRO_SUP)).status).toBeGreaterThanOrEqual(400);
    expect((await request(app).get(`/api/documentos/${d.id}`).set('Authorization', OTRO_SUP)).body.data.anexo).toBeNull();
  });

  it('el PDF emitido lleva el reporte al final y el código cambia con el anexo', async () => {
    const d = await nuevo();
    await anexar(d.id, 7);
    const em = await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP);
    expect(em.status).toBe(200);
    const pdf = await request(app)
      .get(`/api/documentos/${d.id}/pdf`)
      .set('Authorization', SUP)
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (c: Buffer) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      });
    const solo = await paginas(await unaPagina());
    expect(await paginas(pdf.body as Buffer)).toBeGreaterThan(solo);

    const base = { titulo: 't', tipo: 'incidencia' as const, contenido: texto('x'), firmas: [], oficinas: { modo: 'ambas' as const } };
    const en = new Date('2026-11-17T12:00:00Z');
    const sin = hashDocumento(base, 'DOC-2026-000001', en);
    const con = hashDocumento({ ...base, anexo: { folio: 'ASIS-2026-000007', hash: 'a'.repeat(64) } }, 'DOC-2026-000001', en);
    expect(con).not.toBe(sin);
  });

  it('la corrección arranca con el mismo anexo', async () => {
    const d = await nuevo();
    await anexar(d.id, 7);
    await request(app).post(`/api/documentos/${d.id}/emitir`).set('Authorization', SUP);
    const c = await request(app).post(`/api/documentos/${d.id}/corregir`).set('Authorization', SUP).send({ motivo: 'Faltaba un dato' });
    expect(c.body.data.anexo?.folio).toBe('ASIS-2026-000007');
  });

  it('unirPdf junta las páginas en orden', async () => {
    const una = await unaPagina();
    expect(await paginas(await unirPdf([una, una, una]))).toBe(3);
  });
});

describe('eliminar documentos (solo super admin)', () => {
  it('el super admin borra y queda en la auditoría; los demás no', async () => {
    const repo = new Memoria();
    const audit = new MemoryAuditLogger();
    const app = createApp([createDocumentosModule({ repo, audit })]);
    const nuevo = async () => (await request(app).post('/api/documentos').set('Authorization', SUP).send({ tipo: 'carta' })).body.data;
    const d = await nuevo();
    expect((await request(app).delete(`/api/documentos/${d.id}`).set('Authorization', SUP)).status).toBe(403);
    expect((await request(app).delete(`/api/documentos/${d.id}`).set('Authorization', ADMIN)).status).toBe(403);
    expect(repo.filas).toHaveLength(1);
    expect((await request(app).delete(`/api/documentos/${d.id}`).set('Authorization', SUPER)).status).toBe(204);
    expect(repo.filas).toHaveLength(0);
    expect(audit.acciones().includes('documentos.eliminar')).toBe(true);
    expect((await request(app).delete(`/api/documentos/${d.id}`).set('Authorization', SUPER)).status).toBe(404);
  });
});
