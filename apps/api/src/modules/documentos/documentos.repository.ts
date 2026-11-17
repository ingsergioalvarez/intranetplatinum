import type {
  ContenidoDocumento,
  EstadoDocumento,
  FirmaDocumento,
  OficinasDocumento,
  TipoDocumento,
} from '@platinum/shared';
import { getPrisma } from '../../core/data/prisma';
import type { Prisma } from '../../generated/prisma/client';

export interface DocumentoRow {
  id: number;
  folio: string | null;
  tipo: TipoDocumento;
  titulo: string;
  estado: EstadoDocumento;
  contenido: ContenidoDocumento;
  original: ContenidoDocumento;
  editado: boolean;
  firmas: FirmaDocumento[];
  oficinas: OficinasDocumento;
  enviarCliente: boolean;
  clienteDescarga: boolean;
  hash: string | null;
  creadoPorId: number | null;
  creadoPor: string | null;
  emitidoPorId: number | null;
  emitidoPor: string | null;
  emitidoEn: Date | null;
  reemplaza: { id: number; folio: string | null } | null;
  /** Documento emitido que lo sustituye (si hay). */
  reemplazadoPor: { id: number; folio: string | null } | null;
  motivoCorreccion: string | null;
  /** Reporte de asistencia anexado (con su hash para el código de verificación). */
  anexo: { id: number; folio: string; hash: string } | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NuevoDocumentoRow {
  tipo: TipoDocumento;
  titulo: string;
  contenido: ContenidoDocumento;
  firmas: FirmaDocumento[];
  oficinas: OficinasDocumento;
  creadoPorId: number;
  reemplazaId?: number | null;
  motivoCorreccion?: string | null;
  enviarCliente?: boolean;
  clienteDescarga?: boolean;
  anexoInformeId?: number | null;
}

export interface CambiosDocumentoRow {
  titulo?: string;
  contenido?: ContenidoDocumento;
  firmas?: FirmaDocumento[];
  oficinas?: OficinasDocumento;
  enviarCliente?: boolean;
  clienteDescarga?: boolean;
  anexoInformeId?: number | null;
}

export interface FiltroDocumentos {
  q?: string;
  tipo?: TipoDocumento;
  estado?: EstadoDocumento;
  /** Supervisor: solo los que creó él. */
  creadoPorId?: number;
  skip: number;
  take: number;
}

/** Folio y hash oficiales; dependen del id y la hora de emisión. */
export type FirmarDocumento = (id: number, emitidoEn: Date) => { folio: string; hash: string };

export abstract class DocumentosRepository {
  abstract crear(data: NuevoDocumentoRow): Promise<DocumentoRow>;
  abstract findById(id: number): Promise<DocumentoRow | null>;
  abstract findByFolio(folio: string): Promise<DocumentoRow | null>;
  abstract listar(f: FiltroDocumentos): Promise<{ items: DocumentoRow[]; total: number }>;
  abstract actualizar(id: number, cambios: CambiosDocumentoRow): Promise<DocumentoRow>;
  abstract eliminar(id: number): Promise<void>;
  abstract emitir(id: number, emitidoPorId: number, firmar: FirmarDocumento): Promise<DocumentoRow>;
}

const select = {
  id: true,
  folio: true,
  tipo: true,
  titulo: true,
  estado: true,
  contenido: true,
  original: true,
  editado: true,
  firmas: true,
  oficinas: true,
  enviarCliente: true,
  clienteDescarga: true,
  hash: true,
  creadoPorId: true,
  emitidoPorId: true,
  emitidoEn: true,
  motivoCorreccion: true,
  createdAt: true,
  updatedAt: true,
  creadoPor: { select: { nombre: true } },
  emitidoPor: { select: { nombre: true } },
  reemplaza: { select: { id: true, folio: true } },
  anexoInforme: { select: { id: true, folio: true, hash: true } },
  reemplazadoPor: {
    where: { estado: 'emitido' as const },
    orderBy: { id: 'desc' as const },
    take: 1,
    select: { id: true, folio: true },
  },
} satisfies Prisma.DocumentoSelect;

type Fila = Prisma.DocumentoGetPayload<{ select: typeof select }>;

const aRow = (r: Fila): DocumentoRow => ({
  id: r.id,
  folio: r.folio,
  tipo: r.tipo,
  titulo: r.titulo,
  estado: r.estado,
  contenido: r.contenido as unknown as ContenidoDocumento,
  original: r.original as unknown as ContenidoDocumento,
  editado: r.editado,
  firmas: r.firmas as unknown as FirmaDocumento[],
  oficinas: r.oficinas as unknown as OficinasDocumento,
  enviarCliente: r.enviarCliente,
  clienteDescarga: r.clienteDescarga,
  hash: r.hash,
  creadoPorId: r.creadoPorId,
  creadoPor: r.creadoPor?.nombre ?? null,
  emitidoPorId: r.emitidoPorId,
  emitidoPor: r.emitidoPor?.nombre ?? null,
  emitidoEn: r.emitidoEn,
  reemplaza: r.reemplaza,
  reemplazadoPor: r.reemplazadoPor[0] ?? null,
  motivoCorreccion: r.motivoCorreccion,
  anexo: r.anexoInforme && r.anexoInforme.folio ? { id: r.anexoInforme.id, folio: r.anexoInforme.folio, hash: r.anexoInforme.hash } : null,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

const json = (v: unknown) => v as Prisma.InputJsonValue;

export class PrismaDocumentosRepository extends DocumentosRepository {
  async crear(d: NuevoDocumentoRow) {
    const r = await getPrisma().documento.create({
      data: {
        tipo: d.tipo,
        titulo: d.titulo,
        contenido: json(d.contenido),
        original: json(d.contenido),
        firmas: json(d.firmas),
        oficinas: json(d.oficinas),
        creadoPorId: d.creadoPorId,
        reemplazaId: d.reemplazaId ?? null,
        motivoCorreccion: d.motivoCorreccion ?? null,
        enviarCliente: d.enviarCliente ?? false,
        clienteDescarga: d.clienteDescarga ?? false,
        anexoInformeId: d.anexoInformeId ?? null,
      },
      select,
    });
    return aRow(r);
  }

  async findById(id: number) {
    const r = await getPrisma().documento.findUnique({ where: { id }, select });
    return r && aRow(r);
  }

  async findByFolio(folio: string) {
    const r = await getPrisma().documento.findUnique({ where: { folio }, select });
    return r && aRow(r);
  }

  async listar({ q, tipo, estado, creadoPorId, skip, take }: FiltroDocumentos) {
    const where: Prisma.DocumentoWhereInput = {
      ...(tipo ? { tipo } : {}),
      ...(estado ? { estado } : {}),
      ...(creadoPorId ? { creadoPorId } : {}),
      ...(q ? { OR: [{ titulo: { contains: q } }, { folio: { contains: q } }] } : {}),
    };
    const db = getPrisma();
    const [rows, total] = await Promise.all([
      db.documento.findMany({ where, orderBy: { updatedAt: 'desc' }, skip, take, select }),
      db.documento.count({ where }),
    ]);
    return { items: rows.map(aRow), total };
  }

  async actualizar(id: number, c: CambiosDocumentoRow) {
    const r = await getPrisma().documento.update({
      where: { id },
      data: {
        ...(c.titulo !== undefined ? { titulo: c.titulo } : {}),
        ...(c.contenido !== undefined ? { contenido: json(c.contenido) } : {}),
        ...(c.firmas !== undefined ? { firmas: json(c.firmas) } : {}),
        ...(c.oficinas !== undefined ? { oficinas: json(c.oficinas) } : {}),
        ...(c.enviarCliente !== undefined ? { enviarCliente: c.enviarCliente } : {}),
        ...(c.clienteDescarga !== undefined ? { clienteDescarga: c.clienteDescarga } : {}),
        ...(c.anexoInformeId !== undefined ? { anexoInformeId: c.anexoInformeId } : {}),
      },
      select,
    });
    return aRow(r);
  }

  async eliminar(id: number) {
    await getPrisma().documento.delete({ where: { id } });
  }

  async emitir(id: number, emitidoPorId: number, firmar: FirmarDocumento) {
    const emitidoEn = new Date();
    const { folio, hash } = firmar(id, emitidoEn);
    const r = await getPrisma().documento.update({
      where: { id },
      data: { estado: 'emitido', folio, hash, emitidoPorId, emitidoEn },
      select,
    });
    return aRow(r);
  }
}
