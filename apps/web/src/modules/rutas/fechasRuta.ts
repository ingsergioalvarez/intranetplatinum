import { DIAS_SEMANA_RUTA, diaSemanaDe } from '@platinum/shared';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «Miércoles 2 de diciembre». */
export const tituloDia = (fecha: string) => {
  const [, m, d] = fecha.split('-').map(Number);
  const texto = `${DIAS_SEMANA_RUTA[diaSemanaDe(fecha)]} ${d} de ${MESES[m! - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/** «Lunes», «Martes»… para el día de la semana 1–7. */
export const nombreDiaSemana = (n: number) => (DIAS_SEMANA_RUTA[n] ?? '').replace(/^./, (c) => c.toUpperCase());
