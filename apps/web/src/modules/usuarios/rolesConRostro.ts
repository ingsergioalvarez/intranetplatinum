import { ROLES } from '@platinum/shared';

/** Quienes checan: tienen rostro que registrar (los de C2 y los clientes no, A-165). */
export const ROLES_CON_ROSTRO: readonly string[] = [ROLES.GUARDIA, ROLES.SUPERVISOR, ROLES.ADMIN, ROLES.RH];
