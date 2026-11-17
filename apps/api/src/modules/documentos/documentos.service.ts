import { createHash } from 'node:crypto';
import {
  FIRMAS_INICIALES,
  ROLES,
  codigoInforme,
  folioDocumento,
  textoDeContenido,
  type ContenidoDocumento,
  type Documento,
  type DocumentoCorregirData,
  type DocumentoCrearData,
  type DocumentoFila,
  type DocumentoGuardarData,
  type DocumentosQuery,
  type NodoDocumento,
  type Paginated,
  type TipoDocumento,
  type VerificacionDocumento,
  TIPO_DOCUMENTO_LABEL,
} from '@platinum/shared';
import { env } from '../../config/env';
import { AuditLogger, BaseService, HttpError, type AccionCtx, type AuthUser } from '../../core';
import { canonico } from '../informes/informes.service';
import { generarDocumentoPdf } from './documentos.pdf';
import type { DocumentoRow, DocumentosRepository } from './documentos.repository';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Hash oficial: folio, hora y todo lo que se imprime. De aquí sale el código de verificación. */
export const hashDocumento = (r: Pick<DocumentoRow, 'titulo' | 'tipo' | 'contenido' | 'firmas' | 'oficinas'>, folio: string, en: Date) =>
  sha256(
    `${folio}|${en.toISOString()}|${canonico({ titulo: r.titulo, tipo: r.tipo, contenido: r.contenido, firmas: r.firmas, oficinas: r.oficinas })}`,
  );

export const urlVerificacionDocumento = (folio: string, hash: string) =>
  `${env.APP_URL.replace(/\/$/, '')}/verificar/${folio}?c=${codigoInforme(hash)}`;

const p = (texto?: string, attrs?: Record<string, unknown>): NodoDocumento => ({
  type: 'paragraph',
  ...(attrs ? { attrs } : {}),
  ...(texto ? { content: [{ type: 'text', text: texto }] } : {}),
});
const titulo = (texto: string): NodoDocumento => ({
  type: 'heading',
  attrs: { level: 1, textAlign: 'center' },
  content: [{ type: 'text', text: texto }],
});
const negrita = (texto: string): NodoDocumento => ({
  type: 'paragraph',
  content: [{ type: 'text', text: texto, marks: [{ type: 'bold' }] }],
});

/** Texto con que arranca cada tipo de documento (el usuario lo escribe encima). */
export function plantilla(tipo: TipoDocumento): { titulo: string; contenido: ContenidoDocumento } {
  switch (tipo) {
    case 'carta':
      return {
        titulo: 'Carta',
        contenido: {
          type: 'doc',
          content: [p('Lugar y fecha', { textAlign: 'right' }), p(), negrita('A quien corresponda:'), p(), p(), p('Atentamente.')],
        },
      };
    case 'incidencia':
      return {
        titulo: 'Informe de incidencia',
        contenido: {
          type: 'doc',
          content: [
            titulo('INFORME DE INCIDENCIA'),
            p('Sitio: '),
            p('Guardia: '),
            p('Fecha y hora: '),
            p(),
            negrita('Descripción de los hechos'),
            p(),
          ],
        },
      };
    case 'interno':
      return {
        titulo: 'Documento interno',
        contenido: {
          type: 'doc',
          content: [titulo('DOCUMENTO INTERNO'), p('Guardia: '), p('Fecha: '), p(), negrita('Asunto'), p()],
        },
      };
  }
}

const idem = (a: unknown, b: unknown) => canonico(a) === canonico(b);

/** Documentos membretados (A-91). Admin ve todos; el supervisor, los que creó. */
export class DocumentosService extends BaseService {
  constructor(
    private readonly repo: DocumentosRepository,
    private readonly audit: AuditLogger,
  ) {
    super();
  }

  private puedeVer(r: DocumentoRow, u: AuthUser) {
    return u.rol === ROLES.ADMIN || r.creadoPorId === u.id;
  }

  private async cargar(id: number, u: AuthUser): Promise<DocumentoRow> {
    const r = await this.repo.findById(id);
    if (!r || !this.puedeVer(r, u)) throw HttpError.notFound('Documento no encontrado');
    return r;
  }

  private fila = (r: DocumentoRow): DocumentoFila => ({
    id: r.id,
    folio: r.folio,
    titulo: r.titulo,
    tipo: r.tipo,
    estado: r.estado,
    editado: r.editado,
    enviarCliente: r.enviarCliente,
    creadoPor: r.creadoPor,
    emitidoEn: r.emitidoEn?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
  });

  private completo = (r: DocumentoRow): Documento => ({
    ...this.fila(r),
    contenido: r.contenido,
    original: r.original,
    firmas: r.firmas,
    oficinas: r.oficinas,
    clienteDescarga: r.clienteDescarga,
    codigo: r.hash ? codigoInforme(r.hash) : null,
    emitidoPor: r.emitidoPor,
    reemplaza: r.reemplaza && r.reemplaza.folio ? { id: r.reemplaza.id, folio: r.reemplaza.folio } : null,
    reemplazadoPor: r.reemplazadoPor && r.reemplazadoPor.folio ? { id: r.reemplazadoPor.id, folio: r.reemplazadoPor.folio } : null,
    motivoCorreccion: r.motivoCorreccion,
    createdAt: r.createdAt.toISOString(),
  });

  async listar(q: DocumentosQuery, u: AuthUser): Promise<Paginated<DocumentoFila>> {
    const { items, total } = await this.repo.listar({
      q: q.q,
      tipo: q.tipo,
      estado: q.estado,
      creadoPorId: u.rol === ROLES.ADMIN ? undefined : u.id,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    });
    return { items: items.map(this.fila), total, page: q.page, limit: q.limit };
  }

  async obtener(id: number, u: AuthUser): Promise<Documento> {
    return this.completo(await this.cargar(id, u));
  }

  async crear(d: DocumentoCrearData, ctx: AccionCtx): Promise<Documento> {
    const base = plantilla(d.tipo);
    const r = await this.repo.crear({
      tipo: d.tipo,
      titulo: d.titulo || base.titulo,
      contenido: base.contenido,
      firmas: FIRMAS_INICIALES,
      oficinas: { modo: 'ambas' },
      creadoPorId: ctx.actorId,
    });
    await this.audit.registrarAccion(ctx, 'documentos.crear', 'documento', r.id, { tipo: d.tipo, titulo: r.titulo });
    return this.completo(r);
  }

  /** Guarda el borrador. Un documento emitido ya no se edita: se corrige emitiendo otro. */
  async guardar(id: number, d: DocumentoGuardarData, u: AuthUser): Promise<Documento> {
    const actual = await this.cargar(id, u);
    if (actual.estado !== 'borrador') throw HttpError.conflict('El documento ya fue emitido y no se puede editar');
    const r = await this.repo.actualizar(id, d);
    return this.completo(r);
  }

  async emitir(id: number, ctx: AccionCtx): Promise<Documento> {
    const u = ctx.actor!;
    const actual = await this.cargar(id, u);
    if (actual.estado !== 'borrador') throw HttpError.conflict('El documento ya fue emitido');
    if (textoDeContenido(actual.contenido).trim().length === 0) {
      throw HttpError.badRequest('El documento está vacío: escribe algo antes de emitirlo');
    }
    const r = await this.repo.emitir(id, ctx.actorId, (docId, en) => {
      const folio = folioDocumento(docId, en);
      return { folio, hash: hashDocumento(actual, folio, en) };
    });
    await this.audit.registrarAccion(ctx, 'documentos.emitir', 'documento', r.id, {
      folio: r.folio,
      tipo: r.tipo,
      titulo: r.titulo,
      reemplaza: r.reemplaza?.folio ?? null,
      enviarCliente: r.enviarCliente,
      editadoDelOriginal: !idem(r.contenido, r.original),
    });
    return this.completo(r);
  }

  /** Corregir = abrir un borrador nuevo copiado del emitido, con el motivo; al emitirlo sustituye al anterior. */
  async corregir(id: number, d: DocumentoCorregirData, ctx: AccionCtx): Promise<Documento> {
    const u = ctx.actor!;
    const actual = await this.cargar(id, u);
    if (actual.estado !== 'emitido') throw HttpError.conflict('Solo se corrige un documento emitido');
    if (actual.reemplazadoPor) {
      throw HttpError.conflict(`Ya lo sustituye el folio ${actual.reemplazadoPor.folio}`);
    }
    const r = await this.repo.crear({
      tipo: actual.tipo,
      titulo: actual.titulo,
      contenido: actual.contenido,
      firmas: actual.firmas,
      oficinas: actual.oficinas,
      creadoPorId: ctx.actorId,
      reemplazaId: actual.id,
      motivoCorreccion: d.motivo,
      enviarCliente: actual.enviarCliente,
      clienteDescarga: actual.clienteDescarga,
    });
    await this.audit.registrarAccion(ctx, 'documentos.corregir', 'documento', r.id, {
      reemplaza: actual.folio,
      motivo: d.motivo,
    });
    return this.completo(r);
  }

  async pdf(id: number, ctx: AccionCtx): Promise<{ nombre: string; buffer: Buffer }> {
    const r = await this.cargar(id, ctx.actor!);
    if (r.estado !== 'emitido' || !r.folio || !r.hash || !r.emitidoEn) {
      throw HttpError.conflict('El PDF se genera al emitir el documento');
    }
    const url = urlVerificacionDocumento(r.folio, r.hash);
    const buffer = await generarDocumentoPdf(
      {
        folio: r.folio,
        codigo: codigoInforme(r.hash),
        titulo: r.titulo,
        tipo: r.tipo,
        contenido: r.contenido,
        firmas: r.firmas,
        oficinas: r.oficinas,
        emitidoEn: r.emitidoEn,
        emitidoPor: r.emitidoPor,
        reemplaza: r.reemplaza?.folio ?? null,
      },
      url,
    );
    await this.audit.registrarAccion(ctx, 'documentos.descargar', 'documento', r.id, { folio: r.folio });
    return { nombre: `${r.folio}.pdf`, buffer };
  }

  /** Verificación pública (QR): solo dice si el folio existe, si el código coincide y si sigue vigente. */
  async verificar(folio: string, codigo: string | undefined): Promise<VerificacionDocumento> {
    const r = await this.repo.findByFolio(folio);
    if (!r || r.estado !== 'emitido' || !r.hash || !r.emitidoEn) {
      throw HttpError.notFound('No existe un documento con ese folio');
    }
    return {
      folio,
      tipo: r.tipo,
      titulo: TIPO_DOCUMENTO_LABEL[r.tipo],
      emitidoEn: r.emitidoEn.toISOString(),
      codigoValido: codigo ? codigo.toUpperCase() === codigoInforme(r.hash) : null,
      vigente: !r.reemplazadoPor,
      reemplazadoPor: r.reemplazadoPor?.folio ?? null,
    };
  }
}
