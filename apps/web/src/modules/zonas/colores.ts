/** Colores de las zonas (A-117): el siguiente de la lista según su posición, sin que nadie tenga que elegirlo. */
export const COLORES_ZONA = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#4f46e5'] as const;

export const colorZona = (orden: number) => COLORES_ZONA[orden % COLORES_ZONA.length];

/** Color de un sitio que no cae en ninguna zona. */
export const COLOR_SIN_ZONA = '#64748b';
