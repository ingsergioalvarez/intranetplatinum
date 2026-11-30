import ExcelJS from 'exceljs';
import {
  COLUMNAS_CARGA,
  HOJAS_CARGA,
  HOJA_CARGA_NOMBRE,
  ROL_DESCRIPCIONES,
  type ArchivoDescargable,
  type DatosCarga,
  type Rol,
  type ValidacionCarga,
} from '@platinum/shared';

const NAVY = 'FF121D38';
const CAB = 'FF253B70';
const ROJO = 'FFFEE2E2';
const relleno = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });

const encabezado = (ws: ExcelJS.Worksheet, fila: number, titulos: string[]) => {
  titulos.forEach((t, i) => {
    const c = ws.getRow(fila).getCell(i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    c.fill = relleno(CAB);
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  ws.getRow(fila).height = 24;
};

const aBase64 = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
const fecha = () => new Date().toISOString().slice(0, 10);

export interface Credencial {
  nombre: string;
  rol: Rol;
  correo: string;
  password: string;
  /** Solo guardias: su sitio (los comodines no tienen) y su supervisor, para repartir el archivo por supervisor. */
  sitio?: string | null;
  supervisor?: string | null;
}

/** Nombre de hoja válido en Excel (máximo 31 letras, sin \ / ? * [ ] :) y sin repetirse. */
function nombreDeHoja(base: string, usados: Set<string>): string {
  const limpio = base.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Hoja';
  let nombre = limpio;
  for (let i = 2; usados.has(nombre.toLowerCase()); i++) nombre = `${limpio.slice(0, 31 - String(i).length - 1)} ${i}`;
  usados.add(nombre.toLowerCase());
  return nombre;
}

/** Una hoja de credenciales: aviso de confidencialidad, encabezado y una fila por persona. */
function hojaDeCredenciales(wb: ExcelJS.Workbook, nombre: string, titulo: string, filas: Credencial[], conUbicacion: boolean) {
  const columnas = conUbicacion ? 6 : 4;
  const ws = wb.addWorksheet(nombre);
  ws.columns = [{ width: 34 }, { width: 16 }, { width: 40 }, { width: 22 }, ...(conUbicacion ? [{ width: 30 }, { width: 34 }] : [])];
  ws.mergeCells(1, 1, 1, columnas);
  const t = ws.getCell(1, 1);
  t.value = titulo;
  t.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  t.fill = relleno(NAVY);
  ws.getRow(1).height = 26;
  ws.mergeCells(2, 1, 2, columnas);
  ws.getCell(2, 1).value = 'Cada persona debe cambiar su contraseña al entrar por primera vez. Este archivo no se vuelve a generar: guárdalo en un lugar seguro y bórralo cuando ya las hayas entregado.';
  ws.getCell(2, 1).font = { bold: true, size: 10, color: { argb: 'FF991B1B' } };
  ws.getCell(2, 1).fill = relleno(ROJO);
  ws.getCell(2, 1).alignment = { wrapText: true, vertical: 'top' };
  ws.getRow(2).height = 32;
  encabezado(ws, 4, ['Nombre', 'Rol', 'Correo (para entrar)', 'Contraseña temporal', ...(conUbicacion ? ['Sitio', 'Supervisor'] : [])]);
  filas.forEach((c, i) => {
    const r = ws.getRow(5 + i);
    r.getCell(1).value = c.nombre;
    r.getCell(2).value = ROL_DESCRIPCIONES[c.rol] ?? c.rol;
    r.getCell(3).value = c.correo;
    r.getCell(4).value = c.password;
    r.getCell(4).font = { name: 'Consolas', size: 11 };
    if (conUbicacion) {
      r.getCell(5).value = c.sitio ?? (c.rol === 'guardia' ? 'Comodín' : '');
      r.getCell(6).value = c.supervisor ?? '';
    }
  });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
}

/**
 * Las contraseñas temporales de lo que se acaba de crear: se entrega una sola vez. La primera hoja trae a todos; después, una
 * hoja con el personal (para quien reparte los accesos del equipo) y una por cada supervisor con sus guardias, para que cada
 * quien reciba solo las filas que le tocan repartir.
 */
export async function excelDeCredenciales(credenciales: Credencial[]): Promise<ArchivoDescargable> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Platinum';
  const usados = new Set<string>();
  hojaDeCredenciales(wb, nombreDeHoja('Credenciales', usados), 'GRUPO Platinum · Credenciales de acceso (CONFIDENCIAL)', credenciales, true);

  const personal = credenciales.filter((c) => c.rol !== 'guardia');
  if (personal.length > 0) hojaDeCredenciales(wb, nombreDeHoja('Personal', usados), 'Personal, supervisores y RH · Credenciales de acceso (CONFIDENCIAL)', personal, false);

  const guardias = credenciales.filter((c) => c.rol === 'guardia');
  const porSupervisor = new Map<string, Credencial[]>();
  for (const g of guardias) {
    const clave = g.supervisor ?? '';
    porSupervisor.set(clave, [...(porSupervisor.get(clave) ?? []), g]);
  }
  for (const [supervisor, filas] of [...porSupervisor.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'))) {
    const nombre = supervisor ? `Guardias de ${supervisor}` : 'Guardias sin supervisor';
    hojaDeCredenciales(wb, nombreDeHoja(nombre, usados), `${nombre} · Credenciales de acceso (CONFIDENCIAL)`, filas, true);
  }
  return { nombreArchivo: `credenciales-${fecha()}.xlsx`, base64: await aBase64(wb) };
}

/** Las filas con error, con el motivo al final, para corregirlas y volver a subirlas. */
export async function excelDeErrores(datos: DatosCarga, validacion: ValidacionCarga): Promise<ArchivoDescargable> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Platinum';
  let hayErrores = false;
  for (const hoja of HOJAS_CARGA) {
    const conError = validacion.hojas[hoja].filter((r) => r.estado === 'error');
    if (conError.length === 0) continue;
    hayErrores = true;
    const columnas = COLUMNAS_CARGA[hoja];
    const ws = wb.addWorksheet(HOJA_CARGA_NOMBRE[hoja].slice(0, 31));
    ws.columns = [{ width: 10 }, ...columnas.map((c) => ({ width: Math.max(14, Math.round((c.ancho ?? 140) / 7)) })), { width: 70 }];
    encabezado(ws, 1, ['Fila original', ...columnas.map((c) => c.titulo), 'Qué hay que corregir']);
    conError.forEach((r, i) => {
      const f = datos[hoja].find((x) => x.fila === r.fila);
      const row = ws.getRow(2 + i);
      row.getCell(1).value = r.fila;
      columnas.forEach((c, n) => (row.getCell(n + 2).value = f?.[c.clave] || null));
      row.getCell(columnas.length + 2).value = r.errores.map((e) => `${e.mensaje}${e.sugerencia ? ` (¿${e.sugerencia}?)` : ''}`).join(' · ');
      row.getCell(columnas.length + 2).fill = relleno(ROJO);
      for (const e of r.errores) {
        const n = columnas.findIndex((c) => c.clave === e.campo);
        if (n >= 0) row.getCell(n + 2).fill = relleno(ROJO);
      }
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  if (!hayErrores) wb.addWorksheet('Sin errores').getCell(1, 1).value = 'No hay filas con error.';
  return { nombreArchivo: `filas-con-error-${fecha()}.xlsx`, base64: await aBase64(wb) };
}
