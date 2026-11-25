import ExcelJS from 'exceljs';
import {
  COLUMNAS_CARGA,
  HOJAS_CARGA,
  HOJA_CARGA_NOMBRE,
  MAX_FILAS_CARGA,
  normalizarEncabezado,
  type DatosCarga,
  type FilaCarga,
  type HojaCarga,
} from '@platinum/shared';
import { HttpError } from '../../core';

/** El texto de una celda, venga como venga (texto, número, enlace, fórmula…). */
function textoDe(valor: ExcelJS.CellValue | undefined): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor.trim();
  if (typeof valor === 'number') return Number.isInteger(valor) ? String(valor) : String(valor);
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor === 'object') {
    if ('richText' in valor) return valor.richText.map((r) => r.text).join('').trim();
    if ('result' in valor) return textoDe(valor.result as ExcelJS.CellValue);
    if ('text' in valor) return textoDe(valor.text as ExcelJS.CellValue);
    if ('error' in valor) return '';
  }
  return '';
}

const archivoInvalido = (mensaje: string) => HttpError.badRequest(mensaje, [{ path: 'archivo', message: mensaje }]);

/**
 * Lee el Excel de carga (A-125): una hoja por tema, con los títulos en la primera fila. Los títulos se reconocen aunque cambien
 * los asteriscos o los paréntesis; las filas de ejemplo ("EJEMPLO…") y las vacías se saltan.
 */
export async function leerExcelDeCarga(buffer: Buffer): Promise<DatosCarga> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  } catch {
    throw archivoInvalido('No se pudo leer el archivo: sube el Excel de carga (.xlsx)');
  }

  const datos: DatosCarga = { clientes: [], supervisores: [], sitios: [], guardias: [] };
  for (const hoja of HOJAS_CARGA) {
    const nombreHoja = HOJA_CARGA_NOMBRE[hoja];
    const ws = wb.worksheets.find((w) => normalizarEncabezado(w.name) === normalizarEncabezado(nombreHoja));
    if (!ws) throw archivoInvalido(`Falta la hoja "${nombreHoja}": usa el Excel de carga sin cambiar el nombre de las hojas`);

    // Qué columna del Excel es cada campo.
    const porEncabezado = new Map(COLUMNAS_CARGA[hoja].map((c) => [c.encabezado, c.clave]));
    const columnas = new Map<number, string>();
    let columnaNota = 0;
    ws.getRow(1).eachCell((cell, n) => {
      const h = normalizarEncabezado(textoDe(cell.value));
      const clave = porEncabezado.get(h);
      if (clave && !Array.from(columnas.values()).includes(clave)) columnas.set(n, clave);
      if (h === 'dudas' || h === 'notas') columnaNota = n;
    });
    const faltan = COLUMNAS_CARGA[hoja].filter((c) => c.obligatoria && !Array.from(columnas.values()).includes(c.clave));
    if (faltan.length > 0) {
      throw archivoInvalido(`A la hoja "${nombreHoja}" le falta la columna "${faltan[0].titulo}": usa el Excel de carga sin borrar columnas`);
    }

    const filas: FilaCarga[] = [];
    ws.eachRow((row, numero) => {
      if (numero === 1) return;
      const nota = columnaNota ? textoDe(row.getCell(columnaNota).value) : '';
      if (nota.toUpperCase().startsWith('EJEMPLO')) return;
      const fila: FilaCarga = { fila: numero };
      let conDatos = false;
      for (const [n, clave] of columnas) {
        const t = textoDe(row.getCell(n).value);
        fila[clave] = t;
        if (t) conDatos = true;
      }
      if (conDatos) filas.push(fila);
    });
    if (filas.length > MAX_FILAS_CARGA) {
      throw archivoInvalido(`La hoja "${nombreHoja}" trae ${filas.length} filas y el máximo es ${MAX_FILAS_CARGA}: carga el archivo por partes`);
    }
    datos[hoja as HojaCarga] = filas;
  }
  return datos;
}
