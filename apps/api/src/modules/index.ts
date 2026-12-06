import type { AppModule } from '../core';
import { adminModule } from './admin';
import { archivosModule } from './archivos';
import { asistenciaModule } from './asistencia';
import { authModule } from './auth';
import { avisosModule } from './avisos';
import { bitacoraModule } from './bitacora';
import { cambiosModule } from './cambios';
import { categoriasModule } from './categorias';
import { clientesModule } from './clientes';
import { correoModule } from './correo';
import { casosCoberturaModule } from './casos-cobertura';
import { coberturaModule } from './cobertura';
import { coberturasModule } from './coberturas';
import { gruposModule } from './grupos';
import { healthModule } from './health';
import { horasExtraModule } from './horas-extra';
import { horasExtraPersonalModule } from './horas-extra-personal';
import { documentosModule } from './documentos';
import { informesModule } from './informes';
import { horariosModule } from './horarios';
import { solicitudesCoberturaModule } from './solicitudes-cobertura';
import { ausenciasModule } from './ausencias';
import { c2Module } from './c2';
import { carterasModule } from './carteras';
import { cargaModule } from './carga';
import { checadasModule } from './checadas';
import { emergenciasModule } from './emergencias';
import { alertasRostroModule } from './alertas-rostro';
import { escanerModule } from './escaner';
import { privacidadModule } from './privacidad';
import { pushModule } from './push';
import { reportesModule } from './reportes';
import { reportesClienteModule } from './reportes-cliente';
import { rolesModule } from './roles';
import { rutasModule } from './rutas';
import { sitiosModule } from './sitios';
import { turnosModule } from './turnos';
import { usuariosModule } from './usuarios';
import { zonasModule } from './zonas';

/** Registro de módulos. Para agregar uno: crear `modules/<nombre>/index.ts` y listarlo aquí. */
export const modules: AppModule[] = [
  healthModule,
  authModule,
  usuariosModule,
  clientesModule,
  sitiosModule,
  coberturasModule,
  coberturaModule,
  casosCoberturaModule,
  cambiosModule,
  turnosModule,
  zonasModule,
  checadasModule,
  cargaModule,
  gruposModule,
  categoriasModule,
  reportesModule,
  reportesClienteModule,
  privacidadModule,
  escanerModule,
  alertasRostroModule,
  archivosModule,
  avisosModule,
  pushModule,
  asistenciaModule,
  bitacoraModule,
  informesModule,
  documentosModule,
  horariosModule,
  solicitudesCoberturaModule,
  ausenciasModule,
  emergenciasModule,
  c2Module,
  carterasModule,
  rolesModule,
  rutasModule,
  correoModule,
  horasExtraModule,
  horasExtraPersonalModule,
  adminModule,
];
