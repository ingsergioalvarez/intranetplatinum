import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PERMISOS, ROLES } from '@platinum/shared';
import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../core/auth/ProtectedRoute';
import { AccesoRapidoPage } from '../modules/auth/AccesoRapidoPage';
import { MisGuardiasPage } from '../modules/guardias/MisGuardiasPage';
import { CambiarPasswordPage } from '../modules/auth/CambiarPasswordPage';
import { LoginPage } from '../modules/auth/LoginPage';
import { InicioPage } from '../modules/inicio/InicioPage';
import { MisSitiosPage } from '../modules/inicio/MisSitiosPage';
import { UsuariosPage } from '../modules/usuarios/UsuariosPage';
import { ClienteDetallePage } from '../modules/clientes/ClienteDetallePage';
import { ClientesPage } from '../modules/clientes/ClientesPage';
import { CategoriasPage } from '../modules/catalogos/CategoriasPage';
import { TurnosPage } from '../modules/catalogos/TurnosPage';
import { ZonasPage } from '../modules/zonas/ZonasPage';
import { EscanerEntrarPage } from '../modules/escaner/EscanerEntrarPage';
import { MiRutaPage } from '../modules/rutas/MiRutaPage';
import { PanelRutasPage } from '../modules/rutas/PanelRutasPage';
import { PlaneacionRutasPage } from '../modules/rutas/PlaneacionRutasPage';
import { TableroChecadasPage } from '../modules/checadas/TableroChecadasPage';
import { ChecadaZonaPage } from '../modules/checadas/ChecadaZonaPage';
import { ChecadaOficinaPage } from '../modules/checadas/ChecadaOficinaPage';
import { GruposPage } from '../modules/grupos/GruposPage';
import { RutaNuevoReporte } from '../modules/reportes/RutaNuevoReporte';
import { ReporteDetallePage } from '../modules/reportes/ReporteDetallePage';
import { ReportesPage } from '../modules/reportes/ReportesPage';
import { PrivacidadPage } from '../modules/privacidad/PrivacidadPage';
import { ReportesClientePage } from '../modules/reportes-cliente/ReportesClientePage';
import { NotFoundPage } from '../modules/shared/PendientePage';
import { AsistenciaGuardiaPage } from '../modules/asistencia/AsistenciaGuardiaPage';
import { AsistenciaPage } from '../modules/asistencia/AsistenciaPage';
import { RostrosModuloPage } from '../modules/rostros/RostrosModuloPage';
import { RedirigirAlerta } from '../modules/rostros/RedirigirAlerta';
import { IncidenciasPage } from '../modules/asistencia/IncidenciasPage';
import { MarcarPage } from '../modules/asistencia/MarcarPage';
import { CambiosTurnoPage } from '../modules/cambios/CambiosTurnoPage';
import { CasosPage } from '../modules/casos/CasosPage';
import { SolicitudesPage } from '../modules/solicitudes/SolicitudesPage';
import { CarterasPage } from '../modules/carteras/CarterasPage';
import { RolesPage } from '../modules/roles/RolesPage';
import { CargarDatosPage } from '../modules/carga/CargarDatosPage';
import { CorreoPage } from '../modules/correo/CorreoPage';
import { EmergenciasPage } from '../modules/emergencias/EmergenciasPage';
import { AusenciasPage } from '../modules/ausencias/AusenciasPage';
import { CalendarioPage } from '../modules/cobertura/CalendarioPage';
import { HorasExtraPage } from '../modules/horas-extra/HorasExtraPage';
import { HorasExtraPersonalPage } from '../modules/horas-extra-personal/HorasExtraPersonalPage';
import { DocumentoPage } from '../modules/documentos/DocumentoPage';
import { DocumentosPage } from '../modules/documentos/DocumentosPage';
import { InformeVerPage } from '../modules/informes/InformeVerPage';
import { ReportesEmitidosPage } from '../modules/informes/ReportesEmitidosPage';
import { VerificarPage } from '../modules/documentos/VerificarDocumentoPage';
import { MisMarcasPage } from '../modules/asistencia/MisMarcasPage';
import { BitacoraC2Page } from '../modules/c2/BitacoraC2Page';
import { C2Page } from '../modules/c2/C2Page';

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  // Pública: la abre el QR del reporte de asistencia (DA-52).
  { path: '/verificar/:folio', element: <VerificarPage /> },
  {
    path: '/cambiar-password',
    element: (
      <ProtectedRoute allowTemporaryPassword>
        <CambiarPasswordPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <InicioPage /> },
      // Ayuda (A-69): el manual viaja con la app, pero se carga solo al abrirla.
      { path: 'ayuda', lazy: async () => ({ Component: (await import('../modules/ayuda/AyudaPage')).AyudaPage }) },
      {
        path: 'acceso-rapido',
        element: (
          <ProtectedRoute>
            <AccesoRapidoPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'guardias',
        element: (
          <ProtectedRoute permiso={PERMISOS.PORTAL_CLIENTE}>
            <MisGuardiasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'mis-sitios',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_MARCAR}>
            <MisSitiosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'oficinas',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_MARCAR} roles={[ROLES.GUARDIA]}>
            <ChecadaOficinaPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'marcar',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_MARCAR}>
            <MarcarPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_VER}>
            <AsistenciaPage />
          </ProtectedRoute>
        ),
      },
      // Rostros (A-217): un solo módulo con tres pestañas (registros, incidencias y alertas); `?pestana=` elige la que abre.
      {
        path: 'rostros',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_REVISAR_ROSTROS}>
            <RostrosModuloPage />
          </ProtectedRoute>
        ),
      },
      // Enlaces de antes (avisos ya guardados y manuales): llevan a la pestaña que corresponde.
      { path: 'asistencia/rostros', element: <Navigate to="/rostros?pestana=registros" replace /> },
      { path: 'alertas-rostro', element: <Navigate to="/rostros?pestana=alertas" replace /> },
      { path: 'alertas-rostro/:id', element: <RedirigirAlerta /> },
      {
        path: 'asistencia/incidencias',
        element: (
          <ProtectedRoute algunPermiso={[PERMISOS.ASISTENCIA_REVISAR_ROSTROS, PERMISOS.BITACORA_VER, PERMISOS.BITACORA_GESTIONAR]}>
            <IncidenciasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/cambios',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_GESTIONAR}>
            <CambiosTurnoPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/casos',
        element: (
          <ProtectedRoute permiso={PERMISOS.COBERTURAS_GESTIONAR}>
            <CasosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/ausencias',
        element: (
          <ProtectedRoute algunPermiso={[PERMISOS.ASISTENCIA_GESTIONAR, PERMISOS.AUSENCIAS_VER]}>
            <AusenciasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'mis-ausencias',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_MARCAR}>
            <AusenciasPage propias />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/emergencias',
        element: (
          <ProtectedRoute permiso={PERMISOS.EMERGENCIAS_CERRAR}>
            <EmergenciasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/solicitudes',
        element: (
          <ProtectedRoute permiso={PERMISOS.COBERTURAS_GESTIONAR}>
            <SolicitudesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/calendario',
        element: (
          <ProtectedRoute permiso={PERMISOS.COBERTURAS_GESTIONAR}>
            <CalendarioPage />
          </ProtectedRoute>
        ),
      },
      // Horas extra de supervisores, administradores y RH con turno (A-148).
      {
        path: 'horas-extra-personal',
        element: (
          <ProtectedRoute algunPermiso={[PERMISOS.HORAS_EXTRA_DECIDIR, PERMISOS.HORAS_EXTRA_DESATORAR]}>
            <HorasExtraPersonalPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/horas-extra',
        element: (
          <ProtectedRoute algunPermiso={[PERMISOS.HORAS_EXTRA_DECIDIR, PERMISOS.HORAS_EXTRA_DESATORAR]}>
            <HorasExtraPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/reportes',
        element: (
          <ProtectedRoute permiso={PERMISOS.INFORMES_ADMINISTRAR}>
            <ReportesEmitidosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/reportes/:id',
        element: (
          <ProtectedRoute permiso={PERMISOS.INFORMES_ADMINISTRAR}>
            <InformeVerPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'asistencia/guardias/:id',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_VER}>
            <AsistenciaGuardiaPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'marcar/historial',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_MARCAR}>
            <MisMarcasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'reportes',
        element: (
          <ProtectedRoute permiso={PERMISOS.REPORTES_VER_PROPIOS}>
            <ReportesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'reportes/nuevo',
        element: (
          <ProtectedRoute permiso={PERMISOS.REPORTES_CREAR}>
            <RutaNuevoReporte />
          </ProtectedRoute>
        ),
      },
      // El servidor decide si puede verlo (todos / sus sitios).
      { path: 'reportes/:id', element: <ReporteDetallePage /> },
      // Monitoreo del C2 (A-61).
      {
        path: 'c2',
        element: (
          <ProtectedRoute permiso={PERMISOS.C2_VER}>
            <C2Page />
          </ProtectedRoute>
        ),
      },
      // El supervisor lee lo que hace el C2 sobre sus sitios (A-82).
      {
        path: 'bitacora-c2',
        element: (
          <ProtectedRoute permiso={PERMISOS.C2_BITACORA}>
            <BitacoraC2Page />
          </ProtectedRoute>
        ),
      },
      {
        path: 'privacidad',
        element: (
          <ProtectedRoute permiso={PERMISOS.PRIVACIDAD_VER}>
            <PrivacidadPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'reportes-cliente',
        element: (
          <ProtectedRoute permiso={PERMISOS.QUEJAS_VER}>
            <ReportesClientePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'grupos',
        element: (
          <ProtectedRoute permiso={PERMISOS.GRUPOS_ADMINISTRAR}>
            <GruposPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'catalogos/categorias',
        element: (
          <ProtectedRoute permiso={PERMISOS.CATALOGOS_ADMINISTRAR}>
            <CategoriasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'checar',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_CHECAR_ZONA}>
            <ChecadaZonaPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'checadas-zona',
        element: (
          <ProtectedRoute permiso={PERMISOS.ASISTENCIA_VER_CHECADAS_ZONA}>
            <TableroChecadasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'rutas',
        element: (
          <ProtectedRoute permiso={PERMISOS.RUTAS_GESTIONAR}>
            <PanelRutasPage />
          </ProtectedRoute>
        ),
      },
      {
        // Entrar al Escáner PDR con la sesión de Platinum (A-171); la API decide si tiene el permiso.
        path: 'escaner',
        element: (
          <ProtectedRoute>
            <EscanerEntrarPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'mi-ruta',
        element: (
          <ProtectedRoute permiso={PERMISOS.RUTAS_HACER}>
            <MiRutaPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'rutas/persona/:supervisorId?',
        element: (
          <ProtectedRoute permiso={PERMISOS.RUTAS_GESTIONAR}>
            <PlaneacionRutasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'zonas',
        element: (
          <ProtectedRoute permiso={PERMISOS.ZONAS_GESTIONAR}>
            <ZonasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'catalogos/turnos',
        element: (
          <ProtectedRoute permiso={PERMISOS.CATALOGOS_ADMINISTRAR}>
            <TurnosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'clientes',
        element: (
          <ProtectedRoute permiso={PERMISOS.CLIENTES_VER}>
            <ClientesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'clientes/:id',
        element: (
          <ProtectedRoute permiso={PERMISOS.CLIENTES_VER}>
            <ClienteDetallePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'cargar-datos',
        element: (
          <ProtectedRoute superAdmin>
            <CargarDatosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'roles',
        element: (
          <ProtectedRoute superAdmin>
            <RolesPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'carteras',
        element: (
          <ProtectedRoute superAdmin>
            <CarterasPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'documentos',
        element: (
          <ProtectedRoute permiso={PERMISOS.DOCUMENTOS_VER}>
            <DocumentosPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'documentos/:id',
        element: (
          <ProtectedRoute permiso={PERMISOS.DOCUMENTOS_VER}>
            <DocumentoPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'correo',
        element: (
          <ProtectedRoute superAdmin>
            <CorreoPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'usuarios',
        element: (
          <ProtectedRoute permiso={PERMISOS.USUARIOS_PERFIL}>
            <UsuariosPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
