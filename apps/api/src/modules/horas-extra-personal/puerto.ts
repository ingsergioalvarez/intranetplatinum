/** Lo que las checadas en zonas necesitan de las horas extra del personal (A-148); así los módulos no se importan entre sí. */
export interface HorasExtraPersonalPuerto {
  /** Se registró la salida de una jornada: si fue después de la hora de salida de su turno, quedan horas extra por aprobar. */
  alSalir(a: { entradaId: number; usuarioId: number; entradaEn: Date; salida: Date }): Promise<void>;
}

/** Para pruebas o instalaciones sin horas extra del personal. */
export const sinHorasExtraPersonal: HorasExtraPersonalPuerto = {
  alSalir: async () => undefined,
};
