/** Cuántas opciones caben en la barra de abajo del celular, contando el botón «Más» cuando hace falta. */
export const MAX_BARRA = 5;

export interface GrupoMas<T> {
  titulo: string;
  items: T[];
}

/**
 * Parte el menú del celular (A-217): si todas las opciones caben, van en la barra y no hay «Más»; si no, la barra lleva las primeras
 * (las de uso diario del rol) y el resto va en la hoja «Más». Lo que sobra de la barra del plan y no está en ningún grupo (por ejemplo
 * el Escáner PDR, la quinta opción de la barra del administrador y del supervisor) sale en la hoja «Más» en un grupo sin título, para
 * que no desaparezca.
 */
export function partirBarra<T extends { to: string }>(todos: T[], grupos: GrupoMas<T>[], max: number = MAX_BARRA) {
  const desborda = todos.length > max;
  const items = desborda ? todos.slice(0, max - 1) : todos;
  const resto = desborda ? todos.slice(max - 1) : [];
  const enMas = new Set(resto.map((i) => i.to));
  const gruposMas = grupos.map((g) => ({ titulo: g.titulo, items: g.items.filter((i) => enMas.has(i.to)) })).filter((g) => g.items.length > 0);
  const colocadas = new Set(gruposMas.flatMap((g) => g.items.map((i) => i.to)));
  const sobrantes = resto.filter((i) => !colocadas.has(i.to));
  if (sobrantes.length > 0) {
    const sinTitulo = gruposMas.find((g) => g.titulo === '');
    if (sinTitulo) sinTitulo.items = [...sobrantes, ...sinTitulo.items];
    else gruposMas.unshift({ titulo: '', items: sobrantes });
  }
  return { desborda, items, resto, gruposMas };
}
