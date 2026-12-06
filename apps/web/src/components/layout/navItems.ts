import type { LucideIcon } from 'lucide-react';
import {
  Hourglass,
  Building2,
  CarFront,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Clock,
  History,
  Eye,
  Home,
  Mail,
  CalendarOff,
  MessageSquareWarning,
  ScanFace,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  MapPin,
  FileUp,
  ListChecks,
  MapPinned,
  Navigation,
  Route,
  MonitorDot,
  Tags,
  Timer,
  UserCog,
  Users,
  UsersRound,
} from 'lucide-react';
import { MENU_POR_ROL, PERMISOS, ROLES, type Permiso, type Rol } from '@platinum/shared';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Si se define, solo lo ven usuarios con ese permiso (admin ve todo). */
  permiso?: Permiso;
  /** Si se define, lo ve quien tenga al menos uno de estos permisos. */
  algunPermiso?: Permiso[];
  /** Si se define, solo lo ven estos roles. Desde A-88 casi todo se decide por permiso y no por rol. */
  roles?: Rol[];
  /** Solo lo ve quien NO tiene este permiso (la Bitácora C2 del supervisor: el admin ya la lee dentro de C2). */
  sinPermiso?: Permiso;
  /** Solo el super admin (A-65). */
  superAdmin?: boolean;
}

/** Todas las opciones del menú. El orden por rol (barra de abajo, "Más" y barra de escritorio) está en `MENU_POR_ROL`. */
export const navItems: NavItem[] = [
  // El guardia entra directo al Checador, así que no tiene Inicio (DA-51).
  { label: 'Inicio', to: '/', icon: Home, permiso: PERMISOS.INICIO_VER },
  {
    label: 'Checador',
    to: '/marcar',
    icon: Timer,
    permiso: PERMISOS.ASISTENCIA_MARCAR,
  },
  {
    label: 'Mis sitios',
    to: '/mis-sitios',
    icon: MapPin,
    permiso: PERMISOS.ASISTENCIA_MARCAR,
  },
  // Portal del cliente (A-38): los guardias asignados a sus sitios.
  {
    label: 'Guardias',
    to: '/guardias',
    icon: ShieldCheck,
    permiso: PERMISOS.PORTAL_CLIENTE,
  },
  {
    label: 'Ausencias',
    to: '/mis-ausencias',
    icon: CalendarOff,
    permiso: PERMISOS.ASISTENCIA_MARCAR,
  },
  // Monitoreo de sitios para el C2 (A-61).
  { label: 'C2', to: '/c2', icon: MonitorDot, permiso: PERMISOS.C2_VER },
  // El supervisor lee lo que hace el C2 sobre sus sitios (A-82); el admin lo ve dentro de C2.
  { label: 'Bitácora C2', to: '/bitacora-c2', icon: History, permiso: PERMISOS.C2_BITACORA, sinPermiso: PERMISOS.C2_VER },
  { label: 'Reportes', to: '/reportes', icon: ClipboardList, permiso: PERMISOS.REPORTES_VER_PROPIOS },
  // Lo que el cliente reporta del servicio o de un guardia (A-59).
  { label: 'Reportar', to: '/reportes-cliente', icon: MessageSquareWarning, permiso: PERMISOS.QUEJAS_CREAR },
  { label: 'Quejas', to: '/reportes-cliente', icon: MessageSquareWarning, permiso: PERMISOS.QUEJAS_GESTIONAR },
  // Quién aceptó el aviso de privacidad por el uso del rostro (A-68).
  { label: 'Privacidad', to: '/privacidad', icon: ScrollText, permiso: PERMISOS.PRIVACIDAD_VER },
  { label: 'Asistencia', to: '/asistencia', icon: ClipboardCheck, permiso: PERMISOS.ASISTENCIA_VER },
  // Recursos Humanos (A-195): rostros, alertas e incidencias de rostro. Administradores y supervisores llegan a Rostros e
  // Incidencias desde Asistencia; aquí van en el menú de RH.
  { label: 'Rostros', to: '/asistencia/rostros', icon: ScanFace, permiso: PERMISOS.ASISTENCIA_ROSTROS, roles: [ROLES.RH] },
  // Las personas con checadas que pasaron con «Verificación baja» o «Posible pantalla» y nadie ha revisado (A-195).
  { label: 'Alertas', to: '/alertas-rostro', icon: Eye, permiso: PERMISOS.USUARIOS_PERFIL, roles: [ROLES.RH, ROLES.ADMIN] },
  { label: 'Incidencias de rostro', to: '/asistencia/incidencias', icon: ShieldAlert, permiso: PERMISOS.ASISTENCIA_ROSTROS, roles: [ROLES.RH] },
  // Supervisores y administradores checan en zonas, sin sitio ni turno (A-119a).
  { label: 'Checador', to: '/checar', icon: Timer, permiso: PERMISOS.ASISTENCIA_CHECAR_ZONA },
  // Los sitios que me tocan hoy y marcar mi llegada (A-132).
  { label: 'Mi ruta', to: '/mi-ruta', icon: Navigation, permiso: PERMISOS.RUTAS_HACER },
  // Dónde pueden checar supervisores y administradores (A-117).
  { label: 'Zonas', to: '/zonas', icon: MapPinned, permiso: PERMISOS.ZONAS_GESTIONAR },
  // Qué sitios recorre cada supervisor y cada cuánto (A-131).
  { label: 'Rutas', to: '/rutas', icon: Route, permiso: PERMISOS.RUTAS_GESTIONAR },
  // Quién checó dónde: supervisores, administradores y guardias en las oficinas (A-119c).
  { label: 'Checadas de zonas', to: '/checadas-zona', icon: ListChecks, permiso: PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA },
  // Horas extra de quienes checan en zonas con un turno (A-148).
  { label: 'Horas extra del personal', to: '/horas-extra-personal', icon: Hourglass, permiso: PERMISOS.ASISTENCIA_HORAS_EXTRA_PERSONAL },
  { label: 'Clientes', to: '/clientes', icon: Building2, permiso: PERMISOS.CLIENTES_VER },
  { label: 'Grupos', to: '/grupos', icon: UsersRound, permiso: PERMISOS.GRUPOS_ADMINISTRAR },
  { label: 'Usuarios', to: '/usuarios', icon: Users, permiso: PERMISOS.USUARIOS_PERFIL },
  // "Mis administradores" (/carteras) está oculto del menú desde A-150: ya no hay carteras que repartir. La pantalla y su ruta siguen
  // existiendo por si se vuelve a necesitar; se decide después si se quita.
  // Qué puede hacer cada rol (A-88): solo el super administrador.
  { label: 'Roles y permisos', to: '/roles', icon: UserCog, superAdmin: true },
  // Carga masiva de clientes, sitios, supervisores y guardias desde el Excel (A-126): solo el super administrador.
  { label: 'Cargar datos', to: '/cargar-datos', icon: FileUp, superAdmin: true },
  // Datos del servidor de correo (A-87).
  // Cartas e informes en hoja con membrete (A-91).
  { label: 'Documentos', to: '/documentos', icon: FileText, permiso: PERMISOS.DOCUMENTOS_VER },
  { label: 'Correo', to: '/correo', icon: Mail, superAdmin: true },
  {
    label: 'Turnos',
    to: '/catalogos/turnos',
    icon: Clock,
    permiso: PERMISOS.CATALOGOS_ADMINISTRAR,
  },
  { label: 'Catálogos', to: '/catalogos/categorias', icon: Tags, permiso: PERMISOS.CATALOGOS_ADMINISTRAR },
  // Entrar al Escáner PDR con la sesión de Platinum, sin otra contraseña (A-171). Va suelto, no dentro de un grupo.
  { label: 'Escáner PDR', to: '/escaner', icon: CarFront, algunPermiso: [PERMISOS.ESCANER_INSPECCIONAR, PERMISOS.ESCANER_ADMINISTRAR] },
];

export interface MenuOrdenado {
  /** Las que van en la barra de abajo del celular. */
  barra: NavItem[];
  /** Lo demás, ordenado y con título (sin título: opciones nuevas que aún no tienen lugar). */
  grupos: { titulo: string; items: NavItem[] }[];
  /** Todas, en el orden en que se muestran (barra de escritorio). */
  todos: NavItem[];
}

/** Ordena las opciones que puede ver el rol según su plan (`MENU_POR_ROL`). Lo que el plan no menciona va al final. */
export function ordenarMenu(rol: Rol, visibles: NavItem[]): MenuOrdenado {
  const plan = MENU_POR_ROL[rol];
  const porRuta = new Map(visibles.map((i) => [i.to, i]));
  const usadas = new Set<string>();
  const tomar = (rutas: readonly string[]) =>
    rutas.flatMap((r) => {
      const item = porRuta.get(r);
      if (!item || usadas.has(r)) return [];
      usadas.add(r);
      return [item];
    });
  const barra = tomar(plan.barra);
  const grupos = plan.mas.map((g) => ({ titulo: g.titulo, items: tomar(g.rutas) })).filter((g) => g.items.length > 0);
  const sueltas = visibles.filter((i) => !usadas.has(i.to));
  if (sueltas.length > 0) grupos.push({ titulo: '', items: sueltas });
  return { barra, grupos, todos: [...barra, ...grupos.flatMap((g) => g.items)] };
}
