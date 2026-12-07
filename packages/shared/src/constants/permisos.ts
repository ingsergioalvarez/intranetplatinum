import { ROLES, type Rol } from './roles';

/** Catálogo de permisos granulares. Clave = `<modulo>.<accion>`. */
export const PERMISOS = {
  USUARIOS_VER: 'usuarios.ver',
  USUARIOS_CREAR: 'usuarios.crear',
  USUARIOS_EDITAR: 'usuarios.editar',
  USUARIOS_BAJA: 'usuarios.baja',
  CLIENTES_VER: 'clientes.ver',
  CLIENTES_CREAR: 'clientes.crear',
  CLIENTES_EDITAR: 'clientes.editar',
  CLIENTES_BAJA: 'clientes.baja',
  REPORTES_VER_TODOS: 'reportes.ver_todos',
  REPORTES_VER_PROPIOS: 'reportes.ver_propios',
  REPORTES_CREAR: 'reportes.crear',
  REPORTES_SEGUIMIENTO: 'reportes.seguimiento',
  REPORTES_NOTIFICAR: 'reportes.notificar',
  REPORTES_ESTATUS: 'reportes.estatus',
  CATALOGOS_ADMINISTRAR: 'catalogos.administrar',
  GRUPOS_ADMINISTRAR: 'grupos.administrar',
  AUDITORIA_VER: 'auditoria.ver',
  ASISTENCIA_MARCAR: 'asistencia.marcar',
  ASISTENCIA_VER: 'asistencia.ver',
  ASISTENCIA_ROSTROS: 'asistencia.rostros',
  /** Revisar rostros (A-207): aprobar o rechazar los registros, ver los pendientes, las incidencias de rostro y la pantalla Rostros. Registrar sigue siendo `asistencia.rostros`. */
  ASISTENCIA_REVISAR_ROSTROS: 'asistencia.revisar_rostros',
  C2_VER: 'c2.ver',
  C2_ACTUAR: 'c2.actuar',
  C2_BITACORA: 'c2.bitacora',
  DOCUMENTOS_VER: 'documentos.ver',
  DOCUMENTOS_CREAR: 'documentos.crear',
  DOCUMENTOS_EMITIR: 'documentos.emitir',
  // A-88: lo que antes dependía del rol ahora es un permiso, para poder administrarlo desde Roles y permisos.
  ASISTENCIA_GESTIONAR: 'asistencia.gestionar',
  ASISTENCIA_ELIMINAR_ROSTROS: 'asistencia.eliminar_rostros',
  COBERTURAS_GESTIONAR: 'coberturas.gestionar',
  /** Coordinar la cobertura de todos los sitios, no solo los suyos (A-222): ve todos los clientes y sitios, arma puestos y asigna guardias, cubre huecos y decide solicitudes. No da incidencias, ausencias ni horas extra de otros sitios. Ningún rol lo trae: se da por persona. */
  COBERTURAS_TODOS_LOS_SITIOS: 'coberturas.todos_los_sitios',
  BITACORA_GESTIONAR: 'bitacora.gestionar',
  /** Solo leer la bitácora de incidencias de asistencia (RH, A-196); decidir y confirmar sigue siendo `bitacora.gestionar`. */
  BITACORA_VER: 'bitacora.ver',
  BITACORA_REVERTIR: 'bitacora.revertir',
  INFORMES_ADMINISTRAR: 'informes.administrar',
  HORARIOS_ADMINISTRAR: 'horarios.administrar',
  AUSENCIAS_USAR: 'ausencias.usar',
  /** Ver las ausencias de los guardias ya resueltas, sin pedir ni resolver (RH, A-196). */
  AUSENCIAS_VER: 'ausencias.ver',
  AUSENCIAS_RESOLVER: 'ausencias.resolver',
  CAMBIOS_USAR: 'cambios.usar',
  EMERGENCIAS_LANZAR: 'emergencias.lanzar',
  EMERGENCIAS_ATENDER: 'emergencias.atender',
  EMERGENCIAS_CERRAR: 'emergencias.cerrar',
  QUEJAS_VER: 'quejas.ver',
  QUEJAS_CREAR: 'quejas.crear',
  QUEJAS_GESTIONAR: 'quejas.gestionar',
  PRIVACIDAD_VER: 'privacidad.ver',
  CLIENTES_ACCESOS: 'clientes.accesos',
  USUARIOS_DISPOSITIVOS: 'usuarios.dispositivos',
  /** Abrir el perfil de una persona y la pantalla de Usuarios (A-165): administradores y RH. */
  USUARIOS_PERFIL: 'usuarios.perfil',
  PORTAL_CLIENTE: 'portal.cliente',
  DATOS_ELIMINAR_DEFINITIVO: 'datos.eliminar_definitivo',
  DOCUMENTOS_ELIMINAR: 'documentos.eliminar',
  INICIO_VER: 'inicio.ver',
  ZONAS_GESTIONAR: 'zonas.gestionar',
  ASISTENCIA_CHECAR_ZONA: 'asistencia.checar_zona',
  ASISTENCIA_VER_CHECADAS_ZONA: 'asistencia.ver_checadas_zona',
  /** Sin uso desde A-202 (sigue en el catálogo para no tocar roles ya guardados): las horas extra del personal las decide `horas_extra.decidir`. */
  ASISTENCIA_HORAS_EXTRA_PERSONAL: 'asistencia.horas_extra_personal',
  /** Aprobar o rechazar solo lo que le toca decidir (A-202): supervisor y administrador. No ve historial, totales ni reporte. */
  HORAS_EXTRA_DECIDIR: 'horas_extra.decidir',
  /** Decidir las horas extra que llevan 12 h sin respuesta (A-202): RH. */
  HORAS_EXTRA_DESATORAR: 'horas_extra.desatorar',
  /** Revisar tiempo extraordinario: agregar el anexo de jornada extraordinaria a un reporte de asistencia y bajarlo (A-204). */
  INFORMES_TIEMPO_EXTRA: 'informes.tiempo_extra',
  RUTAS_GESTIONAR: 'rutas.gestionar',
  RUTAS_HACER: 'rutas.hacer',
  // Escáner PDR (A-171): entrar a ese sistema con la sesión de Platinum. Apagados para todos; se asignan en Roles y permisos.
  ESCANER_INSPECCIONAR: 'escaner.inspeccionar',
  ESCANER_ADMINISTRAR: 'escaner.administrar',
} as const;

export type Permiso = (typeof PERMISOS)[keyof typeof PERMISOS];

export const PERMISO_DESCRIPCIONES: Record<Permiso, string> = {
  'usuarios.ver': 'Ver usuarios',
  'usuarios.crear': 'Crear usuarios',
  'usuarios.editar': 'Editar usuarios y asignar roles',
  'usuarios.baja': 'Dar de baja / reactivar usuarios',
  'clientes.ver': 'Ver clientes',
  'clientes.crear': 'Crear clientes',
  'clientes.editar': 'Editar clientes, contactos y sitios',
  'clientes.baja': 'Dar de baja clientes',
  'reportes.ver_todos': 'Ver todos los reportes',
  'reportes.ver_propios': 'Ver reportes de sus sitios / cliente',
  'reportes.crear': 'Crear reportes',
  'reportes.seguimiento': 'Agregar seguimiento a reportes',
  'reportes.notificar': 'Notificar reportes al cliente',
  'reportes.estatus': 'Cambiar el estatus de reportes',
  'catalogos.administrar': 'Administrar categorías y catálogos',
  'grupos.administrar': 'Administrar grupos de guardias',
  'auditoria.ver': 'Ver bitácora de auditoría',
  'asistencia.marcar': 'Marcar entrada, comida y salida',
  'asistencia.ver': 'Ver las marcas de asistencia de todos los guardias',
  'asistencia.rostros': 'Registrar el rostro de los guardias',
  'asistencia.revisar_rostros': 'Revisar rostros: aprobar o rechazar los registros, ver los pendientes y las incidencias de rostro',
  'c2.ver': 'Ver la pantalla de monitoreo del C2',
  'c2.actuar': 'Anotar, avisar al supervisor y reportar desde la pantalla del C2',
  'c2.bitacora': 'Ver la bitácora y la actividad del C2 (de sus sitios)',
  'documentos.ver': 'Ver los documentos membretados',
  'documentos.crear': 'Crear y editar borradores de documentos',
  'documentos.emitir': 'Emitir documentos (folio y PDF) y corregirlos',
  'asistencia.gestionar': 'Ver el tablero del día, cerrar jornadas, decidir retardos, y vista previa de ausencias',
  'asistencia.eliminar_rostros': 'Borrar el rostro registrado de un guardia',
  'coberturas.gestionar': 'Coberturas: calendario, asignar quién cubre, casos y solicitudes de cobertura',
  'coberturas.todos_los_sitios': 'Cobertura de todos los sitios: ver todos los clientes y sitios, armar sus puestos y guardias, cubrir huecos y decidir solicitudes de cobertura (de otros supervisores solo ve la cobertura)',
  'bitacora.gestionar': 'Bitácora de incidencias de asistencia: ver, decidir, confirmar faltas y comentar',
  'bitacora.ver': 'Ver la bitácora de incidencias de asistencia, solo lectura (sin decidir ni confirmar)',
  'bitacora.revertir': 'Revertir una decisión ya tomada en la bitácora',
  'informes.administrar': 'Reportes oficiales de asistencia: generarlos, verlos y descargarlos',
  'horarios.administrar': 'Generar el horario de guardias en PDF',
  'ausencias.usar': 'Solicitar o gestionar ausencias (el guardia las pide; supervisor y admin las ven y las registran)',
  'ausencias.ver': 'Ver las ausencias de los guardias ya resueltas, solo lectura (sin pedir ni resolver)',
  'ausencias.resolver': 'Resolver las solicitudes de ausencia',
  'cambios.usar': 'Pedir y resolver cambios de turno',
  'emergencias.lanzar': 'Lanzar el botón SOS',
  'emergencias.atender': 'Recibir las emergencias y responder "estamos atendiendo"',
  'emergencias.cerrar': 'Cerrar una emergencia y ver todas',
  'quejas.ver': 'Ver los reportes de los clientes (quejas)',
  'quejas.crear': 'Levantar un reporte como cliente',
  'quejas.gestionar': 'Atender los reportes de los clientes',
  'privacidad.ver': 'Ver quién aceptó el aviso de privacidad (todo el personal que checa; es de RH y administradores)',
  'clientes.accesos': 'Dar acceso a la intranet a los contactos de un cliente y definir sus avisos',
  'usuarios.dispositivos': 'Ver y quitar los celulares de un guardia',
  'usuarios.perfil': 'Abrir el perfil de una persona (datos, rostro y bitácora)',
  'portal.cliente': 'Entrar al portal del cliente (ver sus guardias y sitios)',
  'datos.eliminar_definitivo': 'Eliminar definitivamente usuarios, sitios y clientes (no se puede deshacer)',
  'documentos.eliminar': 'Eliminar documentos membretados',
  'inicio.ver': 'Ver la pantalla de Inicio (tablero)',
  'zonas.gestionar': 'Crear y editar las zonas donde checan supervisores y administradores, y verlas en el mapa',
  'asistencia.checar_zona': 'Checar entrada, comida y salida en zonas (supervisores y administradores), sin sitio ni turno',
  'asistencia.horas_extra_personal': 'Sin uso (la jornada extraordinaria del personal la decide «Decidir la jornada extraordinaria»)',
  'horas_extra.decidir': 'Decidir la jornada extraordinaria: aprobar o rechazar la que le toca (la de sus guardias o de sus supervisores), sin ver historial ni reportes',
  'horas_extra.desatorar': 'Decidir la jornada extraordinaria que lleva más de 12 horas sin respuesta (RH)',
  'informes.tiempo_extra': 'Reporte de jornada extraordinaria: agregar el anexo a los reportes de asistencia y bajarlo (RH)',
  'rutas.gestionar': 'Planear las rutas: a qué sitios va cada persona cada día de la semana, ver el avance del día en el mapa y pasar un día a otro supervisor',
  'rutas.hacer': 'Recorrer una ruta de sitios: aparecer en la planeación de rutas, ver sus sitios del día y marcar su llegada',
  'escaner.inspeccionar': 'Entrar al Escáner PDR como inspector (solo la app de inspección)',
  'escaner.administrar': 'Entrar al Escáner PDR como administrador del cliente Platinum (panel y app)',
  'asistencia.ver_checadas_zona': 'Ver quién checó dónde (supervisores, administradores y guardias en las oficinas) y ajustar el horario base',
};

const P = PERMISOS;

/**
 * Permisos de partida de cada rol (matriz del PLAN §5). Desde A-88 el administrador ya no "tiene todo": su lista es
 * explícita, igual que la de los demás roles; solo el super administrador pasa por encima de ella. Lo que el rol no
 * trae (marcar asistencia, portal del cliente, eliminar) queda apagado hasta que alguien lo conceda.
 */
const ADMIN_PERMISOS: Permiso[] = [
  P.USUARIOS_VER,
  P.USUARIOS_CREAR,
  P.USUARIOS_EDITAR,
  P.USUARIOS_BAJA,
  P.CLIENTES_VER,
  P.CLIENTES_CREAR,
  P.CLIENTES_EDITAR,
  P.CLIENTES_BAJA,
  P.REPORTES_VER_TODOS,
  P.REPORTES_VER_PROPIOS,
  P.REPORTES_CREAR,
  P.REPORTES_SEGUIMIENTO,
  P.REPORTES_NOTIFICAR,
  P.REPORTES_ESTATUS,
  P.CATALOGOS_ADMINISTRAR,
  P.GRUPOS_ADMINISTRAR,
  P.AUDITORIA_VER,
  P.ZONAS_GESTIONAR,
  P.ASISTENCIA_CHECAR_ZONA,
  P.ASISTENCIA_VER_CHECADAS_ZONA,
  P.HORAS_EXTRA_DECIDIR,
  P.ASISTENCIA_VER,
  P.ASISTENCIA_ROSTROS,
  P.ASISTENCIA_REVISAR_ROSTROS,
  P.C2_VER,
  P.C2_ACTUAR,
  P.C2_BITACORA,
  P.DOCUMENTOS_VER,
  P.DOCUMENTOS_CREAR,
  P.DOCUMENTOS_EMITIR,
  P.ASISTENCIA_GESTIONAR,
  P.ASISTENCIA_ELIMINAR_ROSTROS,
  P.COBERTURAS_GESTIONAR,
  P.BITACORA_GESTIONAR,
  P.BITACORA_REVERTIR,
  P.INFORMES_ADMINISTRAR,
  P.HORARIOS_ADMINISTRAR,
  P.AUSENCIAS_USAR,
  P.AUSENCIAS_RESOLVER,
  P.CAMBIOS_USAR,
  P.EMERGENCIAS_LANZAR,
  P.EMERGENCIAS_ATENDER,
  P.EMERGENCIAS_CERRAR,
  P.QUEJAS_VER,
  P.QUEJAS_GESTIONAR,
  P.PRIVACIDAD_VER,
  P.CLIENTES_ACCESOS,
  P.USUARIOS_DISPOSITIVOS,
  P.USUARIOS_PERFIL,
  P.INICIO_VER,
  // Escáner PDR como administrador del cliente Platinum (A-212).
  P.ESCANER_ADMINISTRAR,
];

export const PERMISOS_POR_ROL: Record<Rol, Permiso[]> = {
  [ROLES.ADMIN]: ADMIN_PERMISOS,
  [ROLES.SUPERVISOR]: [
    P.USUARIOS_VER,
    P.CLIENTES_VER,
    P.CLIENTES_CREAR,
    P.CLIENTES_EDITAR,
    P.CLIENTES_BAJA,
    P.REPORTES_VER_TODOS,
    P.REPORTES_VER_PROPIOS,
    P.REPORTES_CREAR,
    P.REPORTES_SEGUIMIENTO,
    P.REPORTES_NOTIFICAR,
    P.REPORTES_ESTATUS,
    P.CATALOGOS_ADMINISTRAR,
    P.GRUPOS_ADMINISTRAR,
    P.ASISTENCIA_VER,
    P.ASISTENCIA_ROSTROS,
    P.ASISTENCIA_CHECAR_ZONA,
    // Recorre su ruta de sitios (A-131); a un administrador se le da por persona.
    P.RUTAS_HACER,
    P.DOCUMENTOS_VER,
    P.DOCUMENTOS_CREAR,
    P.DOCUMENTOS_EMITIR,
    P.ASISTENCIA_GESTIONAR,
    // Aprueba o rechaza las horas extra de sus guardias (A-202); no ve historial ni reportes.
    P.HORAS_EXTRA_DECIDIR,
    P.COBERTURAS_GESTIONAR,
    P.BITACORA_GESTIONAR,
    P.INFORMES_ADMINISTRAR,
    P.HORARIOS_ADMINISTRAR,
    P.AUSENCIAS_USAR,
    // Resuelve las ausencias de sus guardias (A-198): él sabe si puede cubrir el turno.
    P.AUSENCIAS_RESOLVER,
    P.CAMBIOS_USAR,
    P.EMERGENCIAS_LANZAR,
    P.EMERGENCIAS_ATENDER,
    P.EMERGENCIAS_CERRAR,
    P.QUEJAS_VER,
    P.QUEJAS_GESTIONAR,
    P.CLIENTES_ACCESOS,
    P.INICIO_VER,
    // Escáner PDR como inspector (A-212): el de administrar es del administrador.
    P.ESCANER_INSPECCIONAR,
  ],
  [ROLES.GUARDIA]: [
    P.REPORTES_VER_PROPIOS,
    P.REPORTES_CREAR,
    P.REPORTES_SEGUIMIENTO,
    P.ASISTENCIA_MARCAR,
    P.AUSENCIAS_USAR,
    P.CAMBIOS_USAR,
    P.EMERGENCIAS_LANZAR,
  ],
  [ROLES.CLIENTE]: [P.REPORTES_VER_PROPIOS, P.REPORTES_SEGUIMIENTO, P.ASISTENCIA_VER, P.QUEJAS_VER, P.QUEJAS_CREAR, P.PORTAL_CLIENTE, P.INICIO_VER],
  // El C2 levanta reportes (internos: solo los ven supervisor y admin) y ve los que levantó (A-80).
  [ROLES.C2]: [
    P.C2_VER,
    P.C2_ACTUAR,
    P.C2_BITACORA,
    P.REPORTES_VER_PROPIOS,
    P.REPORTES_CREAR,
    P.REPORTES_SEGUIMIENTO,
    P.EMERGENCIAS_ATENDER,
  ],
  // Recursos Humanos (A-143): por ahora solo checa en zonas, como el resto del personal de oficina.
  // Recursos Humanos: checa en zonas, revisa todas las horas extra del personal (A-148) y, con administradores, ve el perfil de
  // las personas (datos y rostro) y revisa los rostros (A-165).
  // Con su inicio (A-195) y las checadas de zonas (quién checó dónde y sus ajustes: días sin trabajo y quién no checa).
  // Asistencia en solo lectura (A-196): la tabla del día y la ficha del guardia, las incidencias de asistencia y las ausencias ya
  // resueltas, y los reportes oficiales que genera y descarga para la nómina. No decide ni toca la operación del sitio.
  [ROLES.RH]: [
    P.INICIO_VER,
    P.ASISTENCIA_VER,
    P.BITACORA_VER,
    P.AUSENCIAS_VER,
    P.INFORMES_ADMINISTRAR,
    P.ASISTENCIA_CHECAR_ZONA,
    P.ASISTENCIA_VER_CHECADAS_ZONA,
    // Horas extra (A-202): decide solo las que llevan 12 h sin respuesta y baja el anexo del reporte (A-204).
    P.HORAS_EXTRA_DESATORAR,
    P.INFORMES_TIEMPO_EXTRA,
    P.PRIVACIDAD_VER,
    P.USUARIOS_VER,
    P.USUARIOS_PERFIL,
    P.USUARIOS_EDITAR,
    // RH da de alta y de baja al personal y emite constancias y cartas (A-212).
    P.USUARIOS_CREAR,
    P.USUARIOS_BAJA,
    P.DOCUMENTOS_VER,
    P.DOCUMENTOS_CREAR,
    P.DOCUMENTOS_EMITIR,
    P.ASISTENCIA_ROSTROS,
    P.ASISTENCIA_REVISAR_ROSTROS,
    // Lo que el usuario le sumó en producción el 2026-12-06 y ya es parte de su rol (A-213): turnos y horario en PDF, ver clientes,
    // borrar rostros, celulares de un guardia, zonas y lanzar SOS.
    P.CATALOGOS_ADMINISTRAR,
    P.HORARIOS_ADMINISTRAR,
    P.CLIENTES_VER,
    P.ASISTENCIA_ELIMINAR_ROSTROS,
    P.USUARIOS_DISPOSITIVOS,
    P.ZONAS_GESTIONAR,
    P.EMERGENCIAS_LANZAR,
  ],
};

/**
 * Nombre de una persona con su rol entre paréntesis, tomado del nombre del rol: «Luis Adrián (Administrador)». Sin rol conocido,
 * solo el nombre. Así los textos no dicen «guardia» cuando la persona es otra cosa y un rol nuevo sale solo (A-187).
 */
export function nombreConRol(nombre: string, rol?: string | null): string {
  const descripcion = rol ? (ROL_DESCRIPCIONES as Record<string, string | undefined>)[rol] : undefined;
  return descripcion ? `${nombre} (${descripcion})` : nombre;
}

export const ROL_DESCRIPCIONES: Record<Rol, string> = {
  [ROLES.ADMIN]: 'Administrador',
  [ROLES.SUPERVISOR]: 'Supervisor',
  [ROLES.GUARDIA]: 'Guardia',
  [ROLES.CLIENTE]: 'Cliente',
  [ROLES.C2]: 'Operador C2',
  [ROLES.RH]: 'Recursos Humanos',
};

// ---------- Roles y permisos (A-88) ----------

/** Módulos en que se agrupan los permisos en la pantalla de Roles y permisos, en este orden. */
export const MODULOS_PERMISOS = [
  'Usuarios',
  'Clientes y sitios',
  'Reportes',
  'Quejas de clientes',
  'Asistencia',
  'Jornada extraordinaria',
  'Bitácora de incidencias',
  'Emergencias (SOS)',
  'C2',
  'Documentos',
  'Catálogos y grupos',
  'Zonas',
  'Rutas',
  'Escáner PDR',
  'Sistema',
] as const;
export type ModuloPermiso = (typeof MODULOS_PERMISOS)[number];

/** A qué módulo pertenece cada permiso y si es delicado (borra, da de baja o revierte): se marca en rojo y pide confirmar. */
export const PERMISOS_META: Record<Permiso, { modulo: ModuloPermiso; delicado?: boolean }> = {
  'usuarios.ver': { modulo: 'Usuarios' },
  'usuarios.crear': { modulo: 'Usuarios' },
  'usuarios.editar': { modulo: 'Usuarios' },
  'usuarios.baja': { modulo: 'Usuarios', delicado: true },
  'usuarios.dispositivos': { modulo: 'Usuarios' },
  'usuarios.perfil': { modulo: 'Usuarios' },
  'clientes.ver': { modulo: 'Clientes y sitios' },
  'clientes.crear': { modulo: 'Clientes y sitios' },
  'clientes.editar': { modulo: 'Clientes y sitios' },
  'clientes.baja': { modulo: 'Clientes y sitios', delicado: true },
  'clientes.accesos': { modulo: 'Clientes y sitios' },
  'reportes.ver_todos': { modulo: 'Reportes' },
  'reportes.ver_propios': { modulo: 'Reportes' },
  'reportes.crear': { modulo: 'Reportes' },
  'reportes.seguimiento': { modulo: 'Reportes' },
  'reportes.notificar': { modulo: 'Reportes' },
  'reportes.estatus': { modulo: 'Reportes' },
  'quejas.ver': { modulo: 'Quejas de clientes' },
  'quejas.crear': { modulo: 'Quejas de clientes' },
  'quejas.gestionar': { modulo: 'Quejas de clientes' },
  'asistencia.marcar': { modulo: 'Asistencia' },
  'asistencia.ver': { modulo: 'Asistencia' },
  'asistencia.gestionar': { modulo: 'Asistencia' },
  'asistencia.rostros': { modulo: 'Asistencia' },
  'asistencia.revisar_rostros': { modulo: 'Asistencia' },
  'asistencia.eliminar_rostros': { modulo: 'Asistencia', delicado: true },
  'ausencias.usar': { modulo: 'Asistencia' },
  'ausencias.ver': { modulo: 'Asistencia' },
  'ausencias.resolver': { modulo: 'Asistencia' },
  'cambios.usar': { modulo: 'Asistencia' },
  'coberturas.gestionar': { modulo: 'Asistencia' },
  'coberturas.todos_los_sitios': { modulo: 'Asistencia' },
  'horarios.administrar': { modulo: 'Asistencia' },
  'informes.administrar': { modulo: 'Asistencia' },
  'privacidad.ver': { modulo: 'Asistencia' },
  'bitacora.gestionar': { modulo: 'Bitácora de incidencias' },
  'bitacora.ver': { modulo: 'Bitácora de incidencias' },
  'bitacora.revertir': { modulo: 'Bitácora de incidencias', delicado: true },
  'emergencias.lanzar': { modulo: 'Emergencias (SOS)' },
  'emergencias.atender': { modulo: 'Emergencias (SOS)' },
  'emergencias.cerrar': { modulo: 'Emergencias (SOS)' },
  'c2.ver': { modulo: 'C2' },
  'c2.actuar': { modulo: 'C2' },
  'c2.bitacora': { modulo: 'C2' },
  'documentos.ver': { modulo: 'Documentos' },
  'documentos.crear': { modulo: 'Documentos' },
  'documentos.emitir': { modulo: 'Documentos' },
  'documentos.eliminar': { modulo: 'Documentos', delicado: true },
  'catalogos.administrar': { modulo: 'Catálogos y grupos' },
  'grupos.administrar': { modulo: 'Catálogos y grupos' },
  'auditoria.ver': { modulo: 'Sistema' },
  'inicio.ver': { modulo: 'Sistema' },
  'zonas.gestionar': { modulo: 'Zonas' },
  'rutas.gestionar': { modulo: 'Rutas' },
  'rutas.hacer': { modulo: 'Rutas' },
  'escaner.inspeccionar': { modulo: 'Escáner PDR' },
  'escaner.administrar': { modulo: 'Escáner PDR' },
  'asistencia.checar_zona': { modulo: 'Asistencia' },
  'asistencia.ver_checadas_zona': { modulo: 'Asistencia' },
  'asistencia.horas_extra_personal': { modulo: 'Asistencia' },
  'horas_extra.decidir': { modulo: 'Jornada extraordinaria' },
  'horas_extra.desatorar': { modulo: 'Jornada extraordinaria' },
  'informes.tiempo_extra': { modulo: 'Jornada extraordinaria' },
  'portal.cliente': { modulo: 'Sistema' },
  'datos.eliminar_definitivo': { modulo: 'Sistema', delicado: true },
};

/**
 * Lo que cada rol puede encender o apagar (A-88). Lo demás que trae el rol es su **base**: no se puede quitar. Un permiso
 * que no está ni en la base ni aquí no se puede conceder a ese rol (por ejemplo, un guardia no puede borrar usuarios).
 */
export const PERMISOS_OPCIONALES_POR_ROL: Record<Rol, Permiso[]> = {
  [ROLES.ADMIN]: [P.DATOS_ELIMINAR_DEFINITIVO, P.DOCUMENTOS_ELIMINAR, P.INFORMES_TIEMPO_EXTRA, P.HORAS_EXTRA_DESATORAR, P.ASISTENCIA_HORAS_EXTRA_PERSONAL, P.ESCANER_INSPECCIONAR, P.ESCANER_ADMINISTRAR],
  [ROLES.SUPERVISOR]: [
    P.CLIENTES_CREAR,
    P.CLIENTES_EDITAR,
    P.CLIENTES_BAJA,
    P.CATALOGOS_ADMINISTRAR,
    P.ASISTENCIA_ROSTROS,
    P.DOCUMENTOS_CREAR,
    P.DOCUMENTOS_EMITIR,
    P.INFORMES_ADMINISTRAR,
    P.INFORMES_TIEMPO_EXTRA,
    P.HORARIOS_ADMINISTRAR,
    P.PRIVACIDAD_VER,
    P.USUARIOS_CREAR,
    P.USUARIOS_EDITAR,
    P.USUARIOS_BAJA,
    P.AUDITORIA_VER,
    // Da acceso a la intranet al contacto de un cliente (A-101): encendido por defecto, se puede apagar.
    P.CLIENTES_ACCESOS,
    P.ESCANER_INSPECCIONAR,
    P.ESCANER_ADMINISTRAR,
  ],
  [ROLES.GUARDIA]: [P.ESCANER_INSPECCIONAR, P.ESCANER_ADMINISTRAR],
  [ROLES.CLIENTE]: [],
  [ROLES.C2]: [P.ESCANER_INSPECCIONAR, P.ESCANER_ADMINISTRAR],
  [ROLES.RH]: [P.ESCANER_INSPECCIONAR, P.ESCANER_ADMINISTRAR],
};

/** La base bloqueada de cada rol: lo que trae de partida menos lo opcional. */
export const PERMISOS_BASE_POR_ROL: Record<Rol, Permiso[]> = Object.fromEntries(
  (Object.values(ROLES) as Rol[]).map((r) => [r, PERMISOS_POR_ROL[r].filter((p) => !PERMISOS_OPCIONALES_POR_ROL[r].includes(p))]),
) as Record<Rol, Permiso[]>;

/** Roles cuyos permisos se administran en la pantalla (el super administrador pasa por encima de todo y no se edita). */
export const ROLES_EDITABLES: readonly Rol[] = [ROLES.ADMIN, ROLES.SUPERVISOR, ROLES.GUARDIA, ROLES.C2, ROLES.CLIENTE, ROLES.RH];

/**
 * Permisos de los puestos de otros roles (A-88): marcar asistencia es del guardia, y el portal y levantar quejas son del
 * cliente. El super administrador pasa por encima de todos los permisos MENOS estos: no son un nivel de acceso sino
 * herramientas de ese puesto (quien las necesite usa una cuenta de guardia o de cliente).
 */
export const PERMISOS_DE_OTROS_ROLES: readonly Permiso[] = [P.ASISTENCIA_MARCAR, P.PORTAL_CLIENTE, P.QUEJAS_CREAR];

/** ¿Tiene este permiso por ser super administrador? Todos, salvo los de los puestos de guardia y cliente. */
export const superAdminPasa = (permiso: string) => !(PERMISOS_DE_OTROS_ROLES as readonly string[]).includes(permiso);

/** Lo que devuelve la API de roles: por rol, cuántas personas lo tienen y los permisos opcionales encendidos. */
export interface RolConPermisos {
  clave: Rol;
  nombre: string;
  personas: number;
  /** Todos los permisos que tiene hoy (base y opcionales encendidos). */
  activos: Permiso[];
}

// ---------- Permisos por persona (A-156) ----------

/**
 * Permisos que se le pueden AGREGAR a una persona sobre los de su rol: todos menos los de los puestos de guardia y cliente
 * (marcar asistencia, portal y quejas), que no son un nivel de acceso sino herramientas de ese puesto.
 */
export const PERMISOS_AGREGABLES: readonly Permiso[] = (Object.values(PERMISOS) as Permiso[]).filter(
  (p) => !(PERMISOS_DE_OTROS_ROLES as readonly string[]).includes(p),
);

/**
 * Permisos que se pueden prender o apagar en un rol (A-208): todos, salvo los de los puestos de guardia y cliente, que solo
 * puede tener el rol a quien pertenecen (marcar asistencia, portal y quejas). Ya no hay base que no se pueda quitar.
 */
export function permisosDisponibles(rol: Rol): readonly Permiso[] {
  const propios = PERMISOS_POR_ROL[rol].filter((p) => (PERMISOS_DE_OTROS_ROLES as readonly string[]).includes(p));
  return [...new Set([...PERMISOS_AGREGABLES, ...propios])];
}

/**
 * Permisos que existen en el catálogo pero que ninguna pantalla ni ruta pide hoy (A-208): no se muestran en Roles y permisos
 * hasta que tengan su función. No se borran, para no tocar los roles ya guardados.
 */
export const PERMISOS_OCULTOS: readonly Permiso[] = [P.ASISTENCIA_HORAS_EXTRA_PERSONAL, P.REPORTES_NOTIFICAR, P.AUDITORIA_VER];

/**
 * Permisos finales de una persona: los de su rol, más los que se le agregaron, menos los que se le quitaron. Lo personal
 * manda sobre el rol (si algo está en las dos listas, gana quitarlo).
 */
export function permisosEfectivos(delRol: readonly string[], concedidos: readonly string[], quitados: readonly string[]): string[] {
  const quitar = new Set(quitados);
  return [...new Set([...delRol, ...concedidos])].filter((p) => !quitar.has(p));
}

/** Una persona en la lista de «Por persona»: cuántos permisos distintos a su rol tiene. */
export interface PersonaPermisosFila {
  id: number;
  nombre: string;
  rol: Rol;
  activo: boolean;
  /** Super administrador (A-158). */
  esSuperAdmin: boolean;
  /** Agregados más quitados. */
  personalizados: number;
}

/** Los permisos de una persona: lo de su rol y lo que se le ajustó. */
export interface PersonaPermisos {
  id: number;
  nombre: string;
  rol: Rol;
  rolNombre: string;
  /** Super administrador (A-158): lo tiene todo y solo se le puede apagar. */
  esSuperAdmin: boolean;
  /** Permisos que trae su rol hoy (base y opcionales encendidos). */
  delRol: Permiso[];
  /** La parte del rol que no se le puede quitar a nadie de ese rol. */
  base: Permiso[];
  /** Agregados a esta persona (no los trae su rol). */
  concedidos: Permiso[];
  /** Quitados a esta persona (los trae su rol y son opcionales). */
  quitados: Permiso[];
  /** Los que tiene en total. */
  efectivos: Permiso[];
}
