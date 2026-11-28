export const ROLES = {
  ADMIN: 'admin',
  SUPERVISOR: 'supervisor',
  GUARDIA: 'guardia',
  CLIENTE: 'cliente',
  /** Operador del C2 (A-61): monitorea que los sitios tengan guardia y recibe los SOS. */
  C2: 'c2',
  /** Recursos Humanos (A-143): por ahora solo checa en zonas; su pantalla propia llega después (A-135, A-139). */
  RH: 'rh',
} as const;

export type Rol = (typeof ROLES)[keyof typeof ROLES];
