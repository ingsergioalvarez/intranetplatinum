import {
  CATEGORIA_INCIDENCIA_LABEL,
  type CategoriaIncidencia,
  type ContenidoDocumento,
  type NodoDocumento,
  type TipoDocumento,
} from '@platinum/shared';

const p = (texto?: string, attrs?: Record<string, unknown>): NodoDocumento => ({
  type: 'paragraph',
  ...(attrs ? { attrs } : {}),
  ...(texto ? { content: [{ type: 'text', text: texto }] } : {}),
});
const titulo = (texto: string): NodoDocumento => ({
  type: 'heading',
  attrs: { level: 1, textAlign: 'center' },
  content: [{ type: 'text', text: texto }],
});
const negrita = (texto: string): NodoDocumento => ({
  type: 'paragraph',
  content: [{ type: 'text', text: texto, marks: [{ type: 'bold' }] }],
});
/** Renglón con etiqueta en negritas y un hueco por llenar. */
const campo = (etiqueta: string, hueco: string): NodoDocumento => ({
  type: 'paragraph',
  content: [
    { type: 'text', text: `${etiqueta}: `, marks: [{ type: 'bold' }] },
    { type: 'text', text: hueco },
  ],
});

/**
 * Texto genérico de cada categoría de incidencia. Los huecos (`[ASÍ]`) se llenan al redactar; no se copia ningún dato
 * de casos reales. Es un punto de partida: quien emite lo ajusta a lo que ocurrió.
 */
const HECHOS: Record<CategoriaIncidencia, string[]> = {
  agresion: [
    'El día [FECHA], aproximadamente a las [HORA], en las instalaciones de [SITIO], se presentó una agresión o riña entre [PERSONAS INVOLUCRADAS].',
    'El guardia [NOMBRE DEL GUARDIA], quien cubría el servicio en ese momento, [DESCRIBIR LO QUE HIZO Y CÓMO INTERVINO]. Al lugar se presentaron [PERSONAS QUE ACUDIERON].',
    'Como resultado de lo anterior, [LESIONES, DAÑOS O CONSECUENCIAS].',
  ],
  estado_inconveniente: [
    'El día [FECHA], a las [HORA], durante su servicio en [SITIO], se observó que el guardia [NOMBRE DEL GUARDIA] presentaba un estado que le impedía cumplir con sus funciones: [DESCRIBIR LO OBSERVADO].',
    'Lo anterior fue notificado por [QUIÉN LO REPORTÓ] y verificado por [QUIÉN LO VERIFICÓ] a las [HORA DE LA VERIFICACIÓN].',
    'El servicio quedó cubierto por [QUIÉN CUBRIÓ EL SERVICIO] a partir de las [HORA DE LA COBERTURA].',
  ],
  robo: [
    'El día [FECHA], a las [HORA], en [SITIO], se detectó el robo o faltante de [DESCRIPCIÓN DE LO FALTANTE], con un valor aproximado de [MONTO APROXIMADO].',
    'Según lo registrado, el último momento en que se tuvo certeza de su presencia fue [FECHA Y HORA DE LA ÚLTIMA VEZ]. El guardia en turno era [NOMBRE DEL GUARDIA].',
    'Se revisaron [CÁMARAS, BITÁCORAS Y REGISTROS REVISADOS] y se encontró que [HALLAZGOS].',
  ],
  abandono: [
    'El día [FECHA], el guardia [NOMBRE DEL GUARDIA], asignado a [SITIO] en el horario de [HORARIO DEL TURNO], [DESCRIBIR SI ABANDONÓ EL SERVICIO O NO SE PRESENTÓ].',
    'Se tuvo conocimiento a las [HORA] por medio de [CÓMO SE ENTERÓ LA EMPRESA]. Se intentó contactar al guardia por [MEDIOS DE CONTACTO] sin [RESULTADO DEL CONTACTO].',
    'El servicio fue cubierto por [QUIÉN CUBRIÓ EL SERVICIO] a partir de las [HORA DE LA COBERTURA].',
  ],
  acceso_no_autorizado: [
    'El día [FECHA], a las [HORA], en [SITIO], se registró el acceso de [PERSONA O VEHÍCULO] sin la autorización correspondiente por [ACCESO O PUERTA UTILIZADA].',
    'El guardia [NOMBRE DEL GUARDIA] [DESCRIBIR LO QUE HIZO AL DETECTARLO]. La persona manifestó [LO QUE DIJO LA PERSONA].',
    'Se dio aviso a [QUIÉN FUE NOTIFICADO] y la situación se resolvió de la siguiente forma: [RESOLUCIÓN].',
  ],
  dano: [
    'El día [FECHA], a las [HORA], en [SITIO], se detectó daño a [ÁREA O BIEN DAÑADO], consistente en [DESCRIPCIÓN DEL DAÑO].',
    'Se presume que fue ocasionado por [CAUSA O RESPONSABLE PROBABLE]. El guardia en turno, [NOMBRE DEL GUARDIA], [LO QUE OBSERVÓ Y REPORTÓ].',
    'El costo estimado de reparación es de [MONTO APROXIMADO]. Se tomaron fotografías y se resguardó [EVIDENCIA RESGUARDADA].',
  ],
  accidente: [
    'El día [FECHA], a las [HORA], en [SITIO], ocurrió un accidente en el que resultó lesionada [PERSONA LESIONADA], con [DESCRIPCIÓN DE LA LESIÓN].',
    'El guardia [NOMBRE DEL GUARDIA] [PRIMEROS AUXILIOS O ACCIONES REALIZADAS] y se solicitó apoyo a [SERVICIO DE EMERGENCIA O PERSONA QUE APOYÓ] a las [HORA DEL AVISO].',
    'La persona fue [TRASLADADA O ATENDIDA EN EL LUGAR] por [QUIÉN LA ATENDIÓ]. Estado reportado al cierre de este informe: [ESTADO ACTUAL].',
  ],
  retardos_faltas: [
    'Se hace constar que el guardia [NOMBRE DEL GUARDIA], asignado a [SITIO], acumuló [NÚMERO] retardos y [NÚMERO] faltas en el periodo del [FECHA INICIAL] al [FECHA FINAL].',
    'Las fechas y horarios registrados son: [DETALLE DE FECHAS Y HORAS]. Según el registro de asistencia, [OBSERVACIONES SOBRE LOS REGISTROS].',
    'El guardia fue enterado de esta situación el [FECHA EN QUE SE LE AVISÓ] y manifestó [LO QUE EXPLICÓ EL GUARDIA].',
  ],
  otra: ['El día [FECHA], a las [HORA], en [SITIO], ocurrió lo siguiente: [DESCRIBIR LOS HECHOS CON CLARIDAD Y EN ORDEN].'],
};

const incidencia = (categoria: CategoriaIncidencia): ContenidoDocumento => ({
  type: 'doc',
  content: [
    titulo('INFORME DE INCIDENCIA'),
    campo('Tipo de incidencia', CATEGORIA_INCIDENCIA_LABEL[categoria]),
    campo('Sitio', '[NOMBRE DEL SITIO]'),
    campo('Guardia', '[NOMBRE DEL GUARDIA]'),
    campo('Fecha y hora', '[FECHA Y HORA]'),
    p(),
    negrita('Descripción de los hechos'),
    ...HECHOS[categoria].map((t) => p(t, { textAlign: 'justify' })),
    p(),
    negrita('Acciones tomadas'),
    p('[ACCIONES REALIZADAS, EN ORDEN Y CON HORA]', { textAlign: 'justify' }),
    p(),
    negrita('Seguimiento'),
    p('[SEGUIMIENTO O MEDIDAS PENDIENTES]', { textAlign: 'justify' }),
    p(),
    p('Se emite el presente informe para los fines administrativos que correspondan.', { textAlign: 'justify' }),
  ],
});

/** Texto con que arranca cada tipo de documento (el usuario lo escribe encima). */
export function plantilla(tipo: TipoDocumento, categoria?: CategoriaIncidencia): { titulo: string; contenido: ContenidoDocumento } {
  switch (tipo) {
    case 'carta':
      return {
        titulo: 'Carta',
        contenido: {
          type: 'doc',
          content: [p('Lugar y fecha', { textAlign: 'right' }), p(), negrita('A quien corresponda:'), p(), p(), p('Atentamente.')],
        },
      };
    case 'incidencia': {
      const c = categoria ?? 'otra';
      return {
        titulo: categoria ? `Incidencia: ${CATEGORIA_INCIDENCIA_LABEL[c]}` : 'Informe de incidencia',
        contenido: incidencia(c),
      };
    }
    case 'interno':
      return {
        titulo: 'Documento interno',
        contenido: {
          type: 'doc',
          content: [titulo('DOCUMENTO INTERNO'), p('Guardia: '), p('Fecha: '), p(), negrita('Asunto'), p()],
        },
      };
  }
}
