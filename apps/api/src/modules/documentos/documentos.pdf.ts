import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import {
  TIPO_DOCUMENTO_LABEL,
  oficinasDelDocumento,
  type FirmaDocumento,
  type NodoDocumento,
  type OficinasDocumento,
  type TipoDocumento,
  type ContenidoDocumento,
} from '@platinum/shared';
import {
  ALTO_PIE_MEMBRETE,
  MARCA,
  dibujarCabeceraLigera,
  dibujarEncabezadoOficial,
  dibujarMarcaDeAgua,
  dibujarPieOficial,
} from '../../core/marca/marca';
import { COLORES_PDF as C, MARGEN, pieInfo } from '../informes/pdf';
import { env } from '../../config/env';

/** Lo que hace falta de un documento emitido para dibujar su PDF. */
export interface DocumentoPdf {
  folio: string;
  codigo: string;
  titulo: string;
  tipo: TipoDocumento;
  contenido: ContenidoDocumento;
  firmas: FirmaDocumento[];
  oficinas: OficinasDocumento;
  emitidoEn: Date;
  emitidoPor: string | null;
  reemplaza: string | null;
}

type Doc = InstanceType<typeof PDFDocument>;

const TAMANO = { chico: 9, normal: 10.5, grande: 13 } as const;
const FAMILIAS = {
  sans: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'],
  serif: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'],
  mono: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'],
} as const;
type Familia = keyof typeof FAMILIAS;

const TOP_SIGUIENTES = 66;
const BOTTOM_TODAS = 52 + ALTO_PIE_MEMBRETE + 6;
const COLOR_TEXTO = '#1f2937';

const fuente = (familia: Familia, negrita: boolean, cursiva: boolean) =>
  FAMILIAS[familia][(negrita ? 1 : 0) + (cursiva ? 2 : 0)];

/** Las fuentes estándar del PDF solo dibujan texto latino: lo demás (emojis, etc.) se cambia por "?". */
const EXTRAS = new Set([0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x20ac, 0x0a]);
const dibujable = (c: number) => (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRAS.has(c);
export const limpiarTexto = (t: string) => Array.from(t, (ch) => (dibujable(ch.codePointAt(0)!) ? ch : '?')).join('');

interface Run {
  texto: string;
  negrita: boolean;
  cursiva: boolean;
  subrayado: boolean;
  tam: number;
  familia: Familia;
}

/** Tramos de texto de un párrafo con su formato; `hardBreak` es un salto de línea. */
function tramos(p: NodoDocumento, base: { tam: number; negrita: boolean; color?: string }): Run[] {
  const out: Run[] = [];
  for (const n of p.content ?? []) {
    if (n.type === 'hardBreak') {
      out.push({ texto: '\n', negrita: base.negrita, cursiva: false, subrayado: false, tam: base.tam, familia: 'sans' });
      continue;
    }
    if (n.type !== 'text' || !n.text) continue;
    const m = n.marks ?? [];
    const estilo = m.find((x) => x.type === 'textStyle')?.attrs ?? {};
    const tamClave = typeof estilo.tamano === 'string' && estilo.tamano in TAMANO ? (estilo.tamano as keyof typeof TAMANO) : null;
    const fam = typeof estilo.fuente === 'string' && estilo.fuente in FAMILIAS ? (estilo.fuente as Familia) : 'sans';
    out.push({
      texto: limpiarTexto(n.text),
      negrita: base.negrita || m.some((x) => x.type === 'bold'),
      cursiva: m.some((x) => x.type === 'italic'),
      subrayado: m.some((x) => x.type === 'underline'),
      // En un título el tamaño lo da el nivel; en el texto, el que se haya elegido.
      tam: base.negrita && base.tam > TAMANO.normal ? base.tam : tamClave ? TAMANO[tamClave] : base.tam,
      familia: fam,
    });
  }
  return out;
}

const alineacion = (n: NodoDocumento): 'left' | 'center' | 'right' | 'justify' => {
  const a = n.attrs?.textAlign;
  return a === 'center' || a === 'right' || a === 'justify' ? a : 'left';
};

/** Escribe un párrafo (o título) en `x` con ancho `w`. */
function escribirParrafo(
  doc: Doc,
  p: NodoDocumento,
  x: number,
  w: number,
  base: { tam: number; negrita: boolean; color: string; despues: number },
) {
  const runs = tramos(p, base);
  if (runs.length === 0) {
    doc.font('Helvetica').fontSize(base.tam);
    doc.y += doc.currentLineHeight(true) + base.despues;
    return;
  }
  const align = alineacion(p);
  runs.forEach((r, i) => {
    doc.font(fuente(r.familia, r.negrita, r.cursiva)).fontSize(r.tam).fillColor(base.color);
    const ultimo = i === runs.length - 1;
    doc.text(r.texto, i === 0 ? x : undefined, i === 0 ? doc.y : undefined, {
      width: w,
      align,
      underline: r.subrayado,
      continued: !ultimo,
      lineGap: 2,
    });
  });
  doc.y += base.despues;
}

function escribirBloque(doc: Doc, n: NodoDocumento, x: number, w: number) {
  switch (n.type) {
    case 'paragraph':
      escribirParrafo(doc, n, x, w, { tam: TAMANO.normal, negrita: false, color: COLOR_TEXTO, despues: 5 });
      break;
    case 'heading': {
      const nivel = Number(n.attrs?.level ?? 1);
      const tam = nivel === 1 ? 15 : nivel === 2 ? 12.5 : 11;
      doc.y += nivel === 1 ? 4 : 2;
      escribirParrafo(doc, n, x, w, { tam, negrita: true, color: MARCA.azul, despues: 5 });
      break;
    }
    case 'bulletList':
    case 'orderedList': {
      const numerada = n.type === 'orderedList';
      (n.content ?? []).forEach((item, k) => {
        const marcador = numerada ? `${k + 1}.` : '•';
        const hijos = item.content ?? [];
        hijos.forEach((h, j) => {
          if (j === 0 && (h.type === 'paragraph' || h.type === 'heading')) {
            const yMarca = doc.y;
            doc.font('Helvetica').fontSize(TAMANO.normal).fillColor(COLOR_TEXTO);
            doc.text(marcador, x, yMarca, { width: 16, lineBreak: false });
            doc.y = yMarca;
          }
          escribirBloque(doc, h, x + 16, w - 16);
        });
        if (hijos.length === 0) doc.y += 14;
      });
      break;
    }
    case 'horizontalRule':
      doc.y += 4;
      doc.moveTo(x, doc.y).lineTo(x + w, doc.y).lineWidth(0.7).strokeColor(C.linea).stroke();
      doc.y += 8;
      break;
    default:
      break;
  }
}

function firmas(doc: Doc, lista: FirmaDocumento[]) {
  if (lista.length === 0) return;
  const W = doc.page.width;
  const cw = W - MARGEN * 2;
  const alto = 72;
  const limite = doc.page.height - BOTTOM_TODAS;
  const porFila = Math.min(lista.length, 3);
  const gap = 26;
  const w = (cw - gap * (porFila - 1)) / porFila;
  for (let f = 0; f < lista.length; f += 3) {
    if (doc.y + alto + 8 > limite) doc.addPage();
    doc.y += 8;
    const y = doc.y;
    lista.slice(f, f + 3).forEach((fi, i) => {
      const x = MARGEN + i * (w + gap);
      doc.moveTo(x, y + 40).lineTo(x + w, y + 40).lineWidth(0.8).strokeColor(MARCA.azul).stroke();
      doc.font('Helvetica-Bold').fontSize(9).fillColor(MARCA.azul).text(limpiarTexto(fi.rol), x, y + 45, { width: w, align: 'center', lineBreak: false });
      if (fi.leyenda) {
        doc.font('Helvetica').fontSize(7.5).fillColor(C.suave).text(limpiarTexto(fi.leyenda), x, y + 57, { width: w, align: 'center', lineBreak: false });
      }
    });
    doc.y = y + alto;
  }
}

const fechaHora = (d: Date) =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone: env.APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(/\./g, '');

/** PDF del documento emitido: membrete oficial, texto del editor, firmas, folio y QR de verificación. */
export async function generarDocumentoPdf(d: DocumentoPdf, url: string): Promise<Buffer> {
  const qr = await QRCode.toBuffer(url, { margin: 0, width: 240, errorCorrectionLevel: 'M', color: { dark: C.navy, light: '#ffffff' } });
  const doc = new PDFDocument({
    size: 'LETTER',
    margins: { top: TOP_SIGUIENTES, bottom: BOTTOM_TODAS, left: MARGEN, right: MARGEN },
    bufferPages: true,
    info: {
      Title: `${d.titulo} (${d.folio})`,
      Author: 'Grupo Platinum',
      Subject: TIPO_DOCUMENTO_LABEL[d.tipo],
      Keywords: `${d.folio}, ${d.codigo}`,
      Creator: 'Intranet Platinum',
    },
  });
  const trozos: Buffer[] = [];
  doc.on('data', (t: Buffer) => trozos.push(t));
  const fin = new Promise<Buffer>((ok, ko) => {
    doc.on('end', () => ok(Buffer.concat(trozos)));
    doc.on('error', ko);
  });

  dibujarMarcaDeAgua(doc);
  doc.on('pageAdded', () => dibujarMarcaDeAgua(doc));

  const W = doc.page.width;
  const H = doc.page.height;
  const cw = W - MARGEN * 2;
  const oficinas = oficinasDelDocumento(d.oficinas);

  // Contenido: empieza debajo de la franja con los datos del documento (primera hoja).
  const yFranja = dibujarEncabezadoOficial(doc, MARGEN) + 8;
  doc.y = yFranja + 82;
  for (const n of d.contenido.content) escribirBloque(doc, n, MARGEN, cw);
  firmas(doc, d.firmas);

  // Franja de la primera hoja, cabeceras de las demás y pie en todas (con el total de hojas).
  const { start, count } = doc.bufferedPageRange();
  for (let p = 0; p < count; p++) {
    doc.switchToPage(start + p);
    const margenes = doc.page.margins;
    const bottom = margenes.bottom;
    margenes.bottom = 0;
    if (p === 0) {
      const y0 = yFranja;
      const wi = W - MARGEN * 2 - 270;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(MARCA.azul).text(limpiarTexto(d.titulo).toUpperCase(), MARGEN, y0, { width: wi, height: 28 });
      doc.font('Helvetica').fontSize(8.5).fillColor(C.suave).text(TIPO_DOCUMENTO_LABEL[d.tipo], MARGEN, y0 + 32, { width: wi, lineBreak: false });
      const xq = W - MARGEN - 58;
      const xt = xq - 12 - 200;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(C.navy).text(d.folio, xt, y0, { width: 200, align: 'right', lineBreak: false });
      doc.font('Helvetica').fontSize(8).fillColor(C.suave);
      doc.text(`Código de verificación: ${d.codigo}`, xt, y0 + 15, { width: 200, align: 'right', lineBreak: false });
      doc.text(`Emitido: ${fechaHora(d.emitidoEn)}`, xt, y0 + 26, { width: 200, align: 'right', lineBreak: false });
      if (d.emitidoPor) doc.text(`Emitió: ${limpiarTexto(d.emitidoPor)}`, xt, y0 + 37, { width: 200, align: 'right', lineBreak: false });
      if (d.reemplaza) {
        doc.font('Helvetica-Bold').fillColor('#b45309').text(`Reemplaza al folio ${d.reemplaza}`, xt, y0 + 48, { width: 200, align: 'right', lineBreak: false });
      }
      doc.image(qr, xq, y0, { width: 58, height: 58 });
      doc.font('Helvetica').fontSize(5.8).fillColor(C.suave).text('Escanea para verificar', xq - 6, y0 + 60, { width: 70, align: 'center', lineBreak: false });
      doc.moveTo(MARGEN, y0 + 76).lineTo(W - MARGEN, y0 + 76).lineWidth(0.6).strokeColor(C.linea).stroke();
    } else {
      dibujarCabeceraLigera(doc, MARGEN, {
        negrita: d.folio,
        lineas: [limpiarTexto(d.titulo).slice(0, 40), `Código: ${d.codigo}`],
      });
    }
    dibujarPieOficial(doc, MARGEN, oficinas);
    pieInfo(
      doc,
      H - ALTO_PIE_MEMBRETE - 4,
      {
        negrita: `${d.folio}  ·  ${d.codigo}`,
        lineas: ['Documento emitido por Grupo Platinum.', `Verifica su autenticidad en ${url.split('?')[0]}`],
      },
      p + 1,
      count,
    );
    margenes.bottom = bottom;
  }
  doc.end();
  return fin;
}

/** Une PDF en uno solo, en orden. Cada parte conserva su diseño, su numeración y su QR. */
export async function unirPdf(partes: Buffer[]): Promise<Buffer> {
  const { PDFDocument } = await import('pdf-lib');
  const salida = await PDFDocument.create();
  for (const parte of partes) {
    const origen = await PDFDocument.load(parte);
    const paginas = await salida.copyPages(origen, origen.getPageIndices());
    paginas.forEach((pg) => salida.addPage(pg));
  }
  return Buffer.from(await salida.save());
}
