import {
  HOJAS_CARGA,
  ROLES,
  correoDeEmpresaDeNombre,
  esCorreoDeEmpresa,
  MENSAJE_CORREO_DE_EMPRESA,
  DOMINIO_CORREO_EMPRESA,
  normalizarTelefono,
  parseCoordenadas,
  puntoEnZona,
  type DatosCarga,
  type ErrorCampoCarga,
  type EstadoFilaCarga,
  type FilaCarga,
  type HojaCarga,
  type ResultadoFilaCarga,
  type Rol,
  type ValidacionCarga,
} from '@platinum/shared';

// ---------- Lo que ya hay en el sistema ----------

type ZonaConocida = { nombre: string } & Parameters<typeof puntoEnZona>[0];

/** Lo que el sistema ya tiene, para no duplicarlo y para ligar lo que se carga con lo que existe. */
export interface ContextoCarga {
  clientes: { id: number; nombre: string; rfc: string | null }[];
  sitios: { id: number; nombre: string; clienteId: number; clienteNombre: string; supervisorId?: number | null }[];
  /** Todos los usuarios, también los dados de baja (el correo es único en toda la tabla). */
  usuarios: { id: number; nombre: string; email: string; rol: Rol; activo: boolean }[];
  zonas: ZonaConocida[];
}

// ---------- Lo que se creará, ya normalizado ----------

/** A qué cosa apunta una liga: algo que ya existe (id) o una fila del archivo que se creará. */
export type Ref = { id: number } | { fila: number };

export interface PlanCliente {
  fila: number;
  nombreComercial: string;
  razonSocial: string;
  rfc: string | null;
  giro: string | null;
  direccionFiscal: string | null;
  telefono: string | null;
  email: string | null;
  contacto: { nombre: string; puesto: string; telefono: string; email: string };
}

export interface PlanUsuario {
  fila: number;
  nombre: string;
  rol: Rol;
  telefono: string | null;
  telefonoPersonal: string | null;
  email: string;
  /** Guardia fijo: su sitio. */
  sitio: Ref | null;
  /** Guardia comodín: su supervisor. */
  supervisor: Ref | null;
  esComodin: boolean;
}

export interface PlanSitio {
  fila: number;
  cliente: Ref;
  supervisor: Ref | null;
  nombre: string;
  lat: number;
  lng: number;
  calle: string | null;
  numExterior: string | null;
  numInterior: string | null;
  colonia: string | null;
  codigoPostal: string | null;
  municipio: string | null;
  estado: string | null;
  referencias: string | null;
}

export interface PlanCarga {
  clientes: PlanCliente[];
  supervisores: PlanUsuario[];
  sitios: PlanSitio[];
  guardias: PlanUsuario[];
}

export interface Revision {
  validacion: ValidacionCarga;
  plan: PlanCarga;
}

// ---------- Utilidades ----------

/** Para comparar nombres: sin acentos, sin mayúsculas, sin signos ni espacios de más. */
export const clave = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const esMarcaDeDuda = (s: string) => s.trim().startsWith('¿');
const correoValido = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

/** Distancia de edición entre dos textos cortos (para sugerir "Luis Mora" cuando escribieron "Luis Moraa"). */
function distancia(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 3) return 99;
  let previa = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const actual = [i];
    for (let j = 1; j <= n; j++) {
      actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = actual;
  }
  return previa[n];
}

/** El nombre más parecido de una lista, si hay alguno razonablemente cerca. */
function sugerir(valor: string, opciones: string[]): string | undefined {
  const v = clave(valor);
  if (!v) return undefined;
  let mejor: { nombre: string; d: number } | undefined;
  for (const o of opciones) {
    const c = clave(o);
    const d = c.includes(v) || v.includes(c) ? 1 : distancia(v, c);
    if (d <= Math.max(2, Math.floor(v.length / 4)) && (!mejor || d < mejor.d)) mejor = { nombre: o, d };
  }
  return mejor?.nombre;
}

/** Las dos cifras de unas coordenadas pegadas de Google Maps ("19.43, -99.13") o de un enlace largo (`@lat,lng`), sin juzgarlas. */
export function leerPar(texto: string): [number, number] | null {
  const t = texto.trim();
  const enlace = t.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ?? t.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ?? t.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const numeros = enlace ? [enlace[1], enlace[2]] : t.match(/-?\d+(?:\.\d+)?/g);
  if (!numeros || numeros.length !== 2) return null;
  return [Number(numeros[0]), Number(numeros[1])];
}

/** Coordenadas válidas (latitud y longitud en rango) pegadas de Google Maps, o null. */
export function leerCoordenadas(texto: string): { lat: number; lng: number } | null {
  const par = leerPar(texto);
  return par ? parseCoordenadas(`${par[0]}, ${par[1]}`) : null;
}

const enMexico = (c: { lat: number; lng: number }) => c.lat >= 14 && c.lat <= 33.5 && c.lng >= -119 && c.lng <= -86;

const v = (fila: FilaCarga, campo: string) => String(fila[campo] ?? '').trim();
const vacio = (s: string) => (s === '' ? null : s);

/** Verifica el largo máximo de un campo opcional. */
function largo(errores: ErrorCampoCarga[], campo: string, valor: string, max: number) {
  if (valor.length > max) errores.push({ campo, mensaje: `Máximo ${max} caracteres` });
}

function telefonoDe(errores: ErrorCampoCarga[], campo: string, valor: string, obligatorio: boolean, mensajeVacio: string): string | null {
  if (!valor) {
    if (obligatorio) errores.push({ campo, mensaje: mensajeVacio });
    return null;
  }
  if (!/^[\d\s()+.-]+$/.test(valor) || !/^\d{10}$/.test(normalizarTelefono(valor))) {
    errores.push({ campo, mensaje: 'El teléfono debe tener 10 dígitos' });
    return null;
  }
  return normalizarTelefono(valor);
}

const estadoDe = (errores: ErrorCampoCarga[]): EstadoFilaCarga => (errores.length ? 'error' : 'crear');

interface Candidato {
  ref: Ref;
  estado: EstadoFilaCarga;
  /** Cliente al que pertenece (para distinguir dos sitios con el mismo nombre). */
  cliente: string;
  nombre: string;
  tieneSupervisor: boolean;
  /** Supervisor del sitio, para el guardia comodín que no trae el suyo. */
  supervisor: Ref | null;
  /** Cómo se llama ese supervisor (el escrito en la hoja Sitios o el que ya existe). */
  supervisorNombre: string | null;
  fila?: number;
}

// ---------- La revisión ----------

/**
 * Revisa todo el archivo contra lo que ya existe y arma lo que se creará (A-126). Es una función pura: la pantalla la
 * vuelve a pedir cada vez que se corrige una celda. El orden importa: clientes, supervisores, sitios y guardias, porque
 * cada hoja se liga con las anteriores.
 */
export function revisarCarga(datos: DatosCarga, ctx: ContextoCarga): Revision {
  const resultados: Record<HojaCarga, ResultadoFilaCarga[]> = { clientes: [], supervisores: [], sitios: [], guardias: [] };
  const plan: PlanCarga = { clientes: [], supervisores: [], sitios: [], guardias: [] };

  const emailsUsados = new Set(ctx.usuarios.map((u) => u.email.toLowerCase()));
  const siguienteCorreoLibre = (nombre: string): string => {
    const base = correoDeEmpresaDeNombre(nombre).split('@')[0];
    if (!base) return '';
    let c = `${base}@${DOMINIO_CORREO_EMPRESA}`;
    for (let i = 2; emailsUsados.has(c); i++) c = `${base}${i}@${DOMINIO_CORREO_EMPRESA}`;
    return c;
  };

  // ===== 1. Clientes =====
  const clientesEnDb = new Map(ctx.clientes.map((c) => [clave(c.nombre), c]));
  const rfcsEnDb = new Set(ctx.clientes.map((c) => c.rfc?.toUpperCase()).filter((r): r is string => !!r));
  /** Cliente por nombre: ya existente (id) o de una fila del archivo, con su estado. */
  const clientesPorNombre = new Map<string, { ref: Ref; estado: EstadoFilaCarga; fila?: number; nombre: string }>();
  const rfcsEnArchivo = new Map<string, number>();

  for (const f of datos.clientes) {
    const errores: ErrorCampoCarga[] = [];
    const avisos: string[] = [];
    const nombre = v(f, 'cliente');
    if (!nombre) errores.push({ campo: 'cliente', mensaje: 'Escribe el nombre del cliente' });
    else if (esMarcaDeDuda(nombre)) errores.push({ campo: 'cliente', mensaje: 'Escribe el nombre del cliente (reemplaza el ¿?)' });
    largo(errores, 'cliente', nombre, 150);

    const k = clave(nombre);
    const existente = k ? clientesEnDb.get(k) : undefined;
    if (existente && !errores.length) {
      resultados.clientes.push({ fila: f.fila, estado: 'existe', errores: [], avisos: ['Ya existe en el sistema: no se toca.'] });
      clientesPorNombre.set(k, { ref: { id: existente.id }, estado: 'existe', nombre });
      continue;
    }
    if (k && clientesPorNombre.has(k)) {
      errores.push({ campo: 'cliente', mensaje: `Cliente repetido (ya aparece en la fila ${clientesPorNombre.get(k)!.fila})` });
    }

    const razonSocial = v(f, 'razonSocial');
    if (razonSocial.length < 2) errores.push({ campo: 'razonSocial', mensaje: 'Escribe la razón social' });
    largo(errores, 'razonSocial', razonSocial, 200);

    let rfc: string | null = null;
    const rfcTexto = v(f, 'rfc').toUpperCase();
    if (rfcTexto) {
      if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfcTexto)) errores.push({ campo: 'rfc', mensaje: 'RFC inválido (12 o 13 caracteres)' });
      else if (rfcsEnDb.has(rfcTexto)) errores.push({ campo: 'rfc', mensaje: 'Ya existe un cliente con este RFC' });
      else if (rfcsEnArchivo.has(rfcTexto)) errores.push({ campo: 'rfc', mensaje: `Este RFC ya aparece en la fila ${rfcsEnArchivo.get(rfcTexto)}` });
      else rfc = rfcTexto;
    }
    const giro = v(f, 'giro');
    largo(errores, 'giro', giro, 100);
    const dirFiscal = v(f, 'direccionFiscal');
    largo(errores, 'direccionFiscal', dirFiscal, 300);
    const telefono = telefonoDe(errores, 'telefono', v(f, 'telefono'), false, '');
    const correo = v(f, 'correo').toLowerCase();
    if (correo && !correoValido(correo)) errores.push({ campo: 'correo', mensaje: 'Correo inválido' });
    largo(errores, 'correo', correo, 160);

    const contacto = v(f, 'contacto');
    if (contacto.length < 2) errores.push({ campo: 'contacto', mensaje: 'Escribe el nombre del contacto principal' });
    largo(errores, 'contacto', contacto, 120);
    const cargo = v(f, 'cargo');
    if (cargo.length < 2) errores.push({ campo: 'cargo', mensaje: 'Escribe el cargo del contacto' });
    largo(errores, 'cargo', cargo, 100);
    const telContacto = telefonoDe(errores, 'telefonoContacto', v(f, 'telefonoContacto'), true, 'Escribe el teléfono del contacto');
    const correoContacto = v(f, 'correoContacto').toLowerCase();
    if (!correoContacto) errores.push({ campo: 'correoContacto', mensaje: 'Escribe el correo del contacto' });
    else if (!correoValido(correoContacto)) errores.push({ campo: 'correoContacto', mensaje: 'Correo inválido' });
    largo(errores, 'correoContacto', correoContacto, 160);

    const estado = estadoDe(errores);
    resultados.clientes.push({ fila: f.fila, estado, errores, avisos });
    if (k && !clientesPorNombre.has(k)) clientesPorNombre.set(k, { ref: { fila: f.fila }, estado, fila: f.fila, nombre });
    if (estado === 'crear') {
      if (rfc) rfcsEnArchivo.set(rfc, f.fila);
      plan.clientes.push({
        fila: f.fila,
        nombreComercial: nombre,
        razonSocial,
        rfc,
        giro: vacio(giro),
        direccionFiscal: vacio(dirFiscal),
        telefono,
        email: vacio(correo),
        contacto: { nombre: contacto, puesto: cargo, telefono: telContacto!, email: correoContacto },
      });
    }
  }

  // ===== 2. Administradores y supervisores =====
  const usuariosPorEmail = new Map(ctx.usuarios.map((u) => [u.email.toLowerCase(), u]));
  /** Supervisores a los que se puede ligar un sitio o un comodín: los que ya existen y los del archivo. */
  const supervisoresPorNombre = new Map<string, { ref: Ref; estado: EstadoFilaCarga; fila?: number; nombre: string }>();
  for (const u of ctx.usuarios) {
    if (u.rol === ROLES.SUPERVISOR && u.activo) supervisoresPorNombre.set(clave(u.nombre), { ref: { id: u.id }, estado: 'existe', nombre: u.nombre });
  }
  const nombresVistos = new Map<string, number>();

  /** El correo de una persona: el que traen (debe ser de la empresa) o uno generado con su nombre. */
  const correoDePersona = (errores: ErrorCampoCarga[], nombre: string, escrito: string): { correo: string; existente?: (typeof ctx.usuarios)[number] } => {
    const dado = escrito.trim().toLowerCase();
    if (dado) {
      if (!correoValido(dado)) {
        errores.push({ campo: 'correo', mensaje: 'Correo inválido', sugerencia: correoDeEmpresaDeNombre(nombre) || undefined });
        return { correo: dado };
      }
      if (!esCorreoDeEmpresa(dado)) {
        errores.push({ campo: 'correo', mensaje: MENSAJE_CORREO_DE_EMPRESA, sugerencia: correoDeEmpresaDeNombre(nombre) || undefined });
        return { correo: dado };
      }
      const otro = usuariosPorEmail.get(dado);
      if (otro && clave(otro.nombre) !== clave(nombre)) {
        errores.push({ campo: 'correo', mensaje: `Ese correo ya es de otra persona (${otro.nombre})` });
      }
      return { correo: dado, existente: otro && clave(otro.nombre) === clave(nombre) ? otro : undefined };
    }
    return { correo: '' };
  };

  for (const f of datos.supervisores) {
    const errores: ErrorCampoCarga[] = [];
    const avisos: string[] = [];
    const nombre = v(f, 'nombre');
    if (nombre.length < 3) errores.push({ campo: 'nombre', mensaje: 'Escribe el nombre completo' });
    largo(errores, 'nombre', nombre, 120);

    const rolTexto = clave(v(f, 'rol'));
    let rol: Rol | null = null;
    if (rolTexto === 'supervisor') rol = ROLES.SUPERVISOR;
    else if (rolTexto === 'administrador' || rolTexto === 'admin') rol = ROLES.ADMIN;
    else errores.push({ campo: 'rol', mensaje: 'Elige Administrador o Supervisor' });

    const telefono = telefonoDe(errores, 'telefono', v(f, 'telefono'), rol !== ROLES.ADMIN, 'Escribe el teléfono de la empresa');
    const telPersonal = telefonoDe(errores, 'telefonoPersonal', v(f, 'telefonoPersonal'), false, '');
    const { correo: escrito, existente: porCorreo } = correoDePersona(errores, nombre, v(f, 'correo'));

    const k = clave(nombre);
    const repetida = k ? nombresVistos.get(k) : undefined;
    if (repetida) errores.push({ campo: 'nombre', mensaje: `Esta persona ya aparece en la fila ${repetida}` });

    // ¿Ya existe? Por su correo o por su nombre y rol.
    const porNombre = k && rol ? ctx.usuarios.find((u) => clave(u.nombre) === k && u.rol === rol) : undefined;
    const existente = porCorreo ?? porNombre;
    if (existente && !errores.length) {
      resultados.supervisores.push({ fila: f.fila, estado: 'existe', errores: [], avisos: ['Ya existe en el sistema: no se toca.'], correo: existente.email });
      if (k) nombresVistos.set(k, f.fila);
      if (rol === ROLES.SUPERVISOR && k) supervisoresPorNombre.set(k, { ref: { id: existente.id }, estado: 'existe', fila: f.fila, nombre });
      continue;
    }

    let correo = escrito;
    if (!escrito && !errores.some((e) => e.campo === 'nombre')) {
      correo = siguienteCorreoLibre(nombre);
      if (!correo) errores.push({ campo: 'correo', mensaje: 'No se pudo armar el correo: escríbelo' });
    }
    if (correo && emailsUsados.has(correo) && !porCorreo && escrito) errores.push({ campo: 'correo', mensaje: 'Ese correo ya está en uso', sugerencia: siguienteCorreoLibre(nombre) || undefined });

    const estado = estadoDe(errores);
    resultados.supervisores.push({ fila: f.fila, estado, errores, avisos, correo: correo || undefined });
    if (k && !repetida) nombresVistos.set(k, f.fila);
    if (estado === 'crear' && rol) {
      emailsUsados.add(correo);
      plan.supervisores.push({ fila: f.fila, nombre, rol, telefono, telefonoPersonal: telPersonal, email: correo, sitio: null, supervisor: null, esComodin: false });
    }
    if (rol === ROLES.SUPERVISOR && k && !supervisoresPorNombre.has(k)) {
      supervisoresPorNombre.set(k, { ref: { fila: f.fila }, estado, fila: f.fila, nombre });
    }
  }

  /** Resuelve el nombre de un supervisor escrito en otra hoja. */
  const resolverSupervisor = (errores: ErrorCampoCarga[], campo: string, escrito: string): Ref | null => {
    const k = clave(escrito);
    const hit = supervisoresPorNombre.get(k);
    if (hit) {
      if (hit.estado === 'error') {
        errores.push({ campo, mensaje: `El supervisor "${escrito}" tiene errores en su hoja (fila ${hit.fila}): corrígelos primero` });
        return null;
      }
      return hit.ref;
    }
    const opciones = [...supervisoresPorNombre.values()].filter((s) => s.estado !== 'error').map((s) => s.nombre);
    errores.push({ campo, mensaje: `"${escrito}" no está entre los supervisores`, sugerencia: sugerir(escrito, opciones) });
    return null;
  };

  // ===== 3. Sitios =====
  const sitiosEnDb = ctx.sitios.map((s) => ({ ...s, k: clave(s.nombre), kc: clave(s.clienteNombre) }));
  const indiceSitios = new Map<string, Candidato[]>();
  const agregarCandidato = (k: string, c: Candidato) => indiceSitios.set(k, [...(indiceSitios.get(k) ?? []), c]);
  const nombreDeUsuario = new Map(ctx.usuarios.map((u) => [u.id, u.nombre]));
  for (const s of sitiosEnDb) {
    const supervisorId = s.supervisorId ?? null;
    agregarCandidato(s.k, { ref: { id: s.id }, estado: 'existe', cliente: s.clienteNombre, nombre: s.nombre, tieneSupervisor: supervisorId !== null, supervisor: supervisorId ? { id: supervisorId } : null, supervisorNombre: supervisorId ? (nombreDeUsuario.get(supervisorId) ?? null) : null });
  }
  const sitiosVistos = new Set<string>();

  for (const f of datos.sitios) {
    const errores: ErrorCampoCarga[] = [];
    const avisos: string[] = [];
    const nombre = v(f, 'sitio');
    const clienteTexto = v(f, 'cliente');
    if (!nombre) errores.push({ campo: 'sitio', mensaje: 'Escribe el nombre del sitio' });
    largo(errores, 'sitio', nombre, 150);
    const ks = clave(nombre);
    const kc = clave(clienteTexto);

    // ¿Ya existe? Con el mismo cliente o, si el cliente está sin definir, con el mismo nombre de sitio.
    const sinCliente = !clienteTexto || esMarcaDeDuda(clienteTexto);
    const yaEsta = nombre ? sitiosEnDb.find((s) => s.k === ks && (sinCliente || s.kc === kc)) : undefined;
    if (yaEsta) {
      resultados.sitios.push({ fila: f.fila, estado: 'existe', errores: [], avisos: ['Ya existe en el sistema: no se toca.'] });
      sitiosVistos.add(`${yaEsta.kc}|${ks}`);
      continue;
    }

    // Cliente
    let clienteRef: Ref | null = null;
    if (!clienteTexto) errores.push({ campo: 'cliente', mensaje: 'Elige el cliente' });
    else if (esMarcaDeDuda(clienteTexto)) errores.push({ campo: 'cliente', mensaje: 'Escribe el cliente (reemplaza el ¿?)' });
    else {
      const c = clientesPorNombre.get(kc);
      if (!c) {
        errores.push({ campo: 'cliente', mensaje: `El cliente "${clienteTexto}" no está en la hoja Clientes`, sugerencia: sugerir(clienteTexto, [...clientesPorNombre.values()].filter((x) => x.estado !== 'error').map((x) => x.nombre)) });
      } else if (c.estado === 'error') {
        errores.push({ campo: 'cliente', mensaje: `El cliente "${clienteTexto}" tiene errores en la hoja Clientes (fila ${c.fila}): corrígelos primero` });
      } else clienteRef = c.ref;
    }
    if (nombre && !sinCliente) {
      const llave = `${kc}|${ks}`;
      if (sitiosVistos.has(llave)) errores.push({ campo: 'sitio', mensaje: 'Este sitio ya aparece en otra fila' });
      sitiosVistos.add(llave);
    }

    // Supervisor del sitio (opcional)
    const supTexto = v(f, 'supervisor');
    let supervisorRef: Ref | null = null;
    if (supTexto) supervisorRef = resolverSupervisor(errores, 'supervisor', supTexto);
    else avisos.push('Sin supervisor del sitio: nadie de supervisión verá a sus guardias hasta que se lo pongan.');

    // Coordenadas (obligatorias)
    const coordTexto = v(f, 'coordenadas');
    let coord: { lat: number; lng: number } | null = null;
    if (!coordTexto) errores.push({ campo: 'coordenadas', mensaje: 'Las coordenadas son obligatorias' });
    else {
      const par = leerPar(coordTexto);
      if (!par) errores.push({ campo: 'coordenadas', mensaje: 'No se entienden: pega las dos cifras tal como las da Google Maps (19.4326, -99.1332)' });
      else {
        const directa = leerCoordenadas(coordTexto);
        const alReves = leerCoordenadas(`${par[1]}, ${par[0]}`);
        if (directa && enMexico(directa)) coord = directa;
        else if (alReves && enMexico(alReves)) {
          errores.push({ campo: 'coordenadas', mensaje: 'Parece que invirtieron la latitud y la longitud', sugerencia: `${alReves.lat}, ${alReves.lng}` });
        } else {
          errores.push({ campo: 'coordenadas', mensaje: directa ? 'Están fuera de México' : 'No son unas coordenadas válidas' });
        }
      }
    }

    // Dirección (opcional)
    for (const [campo, max] of [['calle', 120], ['numExterior', 20], ['numInterior', 20], ['colonia', 100], ['municipio', 100], ['estado', 60], ['referencias', 300]] as const) largo(errores, campo, v(f, campo), max);
    const cp = v(f, 'codigoPostal');
    if (cp && !/^\d{5}$/.test(cp)) errores.push({ campo: 'codigoPostal', mensaje: 'El C.P. lleva 5 dígitos' });

    // La zona del Excel es solo de referencia: se compara con la real.
    const zonaTexto = v(f, 'zona');
    if (coord && ctx.zonas.length > 0) {
      const dentro = ctx.zonas.filter((z) => puntoEnZona(z, coord!));
      if (zonaTexto && !dentro.some((z) => clave(z.nombre).includes(clave(zonaTexto)))) {
        avisos.push(dentro.length ? `Dice "${zonaTexto}" pero cae en ${dentro.map((z) => z.nombre).join(', ')}.` : `Dice "${zonaTexto}" pero cae fuera de todas las zonas.`);
      }
    }

    const estado = estadoDe(errores);
    resultados.sitios.push({ fila: f.fila, estado, errores, avisos });
    agregarCandidato(ks, { ref: { fila: f.fila }, estado, cliente: clienteTexto, nombre, tieneSupervisor: !!supervisorRef, supervisor: supervisorRef, supervisorNombre: supTexto || null, fila: f.fila });
    if (estado === 'crear' && clienteRef && coord) {
      plan.sitios.push({
        fila: f.fila,
        cliente: clienteRef,
        supervisor: supervisorRef,
        nombre,
        // La base guarda 7 decimales: Google Maps da hasta 15.
        lat: Number(coord.lat.toFixed(7)),
        lng: Number(coord.lng.toFixed(7)),
        calle: vacio(v(f, 'calle')),
        numExterior: vacio(v(f, 'numExterior')),
        numInterior: vacio(v(f, 'numInterior')),
        colonia: vacio(v(f, 'colonia')),
        codigoPostal: vacio(cp),
        municipio: vacio(v(f, 'municipio')),
        estado: vacio(v(f, 'estado')),
        referencias: vacio(v(f, 'referencias')),
      });
    }
  }

  // ===== 4. Guardias =====
  const guardiasVistos = new Map<string, number>();
  for (const f of datos.guardias) {
    const errores: ErrorCampoCarga[] = [];
    const avisos: string[] = [];
    const nombre = v(f, 'nombre');
    if (nombre.length < 3) errores.push({ campo: 'nombre', mensaje: 'Escribe el nombre completo' });
    largo(errores, 'nombre', nombre, 120);
    const k = clave(nombre);

    const tipoTexto = clave(v(f, 'tipo'));
    const comodin = tipoTexto === 'comodin';
    if (tipoTexto !== 'fijo' && !comodin) errores.push({ campo: 'tipo', mensaje: 'Elige Fijo o Comodín' });

    const telefono = telefonoDe(errores, 'telefono', v(f, 'telefono'), true, 'Escribe el teléfono de la empresa');
    const telPersonal = telefonoDe(errores, 'telefonoPersonal', v(f, 'telefonoPersonal'), false, '');
    const { correo: escrito, existente: porCorreo } = correoDePersona(errores, nombre, v(f, 'correo'));

    const anterior = k ? guardiasVistos.get(k) : undefined;
    // Un guardia repetido en otra fila: su otro sitio se asigna con turno desde la app. No es un error.
    if (anterior) {
      resultados.guardias.push({
        fila: f.fila,
        estado: 'aviso',
        errores: [],
        avisos: [`Ya aparece en la fila ${anterior} (ese es su sitio principal). Los demás sitios se le asignan con su turno desde la app.`],
      });
      continue;
    }

    const porNombre = k ? ctx.usuarios.find((u) => clave(u.nombre) === k && u.rol === ROLES.GUARDIA) : undefined;
    const existente = porCorreo ?? porNombre;
    if (existente && !errores.length) {
      resultados.guardias.push({ fila: f.fila, estado: 'existe', errores: [], avisos: ['Ya existe en el sistema: no se toca.'], correo: existente.email });
      if (k) guardiasVistos.set(k, f.fila);
      continue;
    }

    let sitioRef: Ref | null = null;
    let supervisorRef: Ref | null = null;
    let liga = '';
    if (comodin) {
      // Su supervisor es el que escribieron o, si no, el del sitio que pusieron (el comodín no se queda en ese sitio).
      const sup = v(f, 'supervisorComodin');
      const sitioTexto = v(f, 'sitio');
      if (sup) {
        supervisorRef = resolverSupervisor(errores, 'supervisorComodin', sup);
        if (sitioTexto) avisos.push('El comodín no lleva sitio fijo: se ignora el sitio.');
        liga = `Comodín → supervisor ${sup}`;
      } else if (!sitioTexto || esMarcaDeDuda(sitioTexto)) {
        errores.push({ campo: 'supervisorComodin', mensaje: 'El comodín lleva a su supervisor (o un sitio que ya tenga el suyo)' });
      } else {
        const candidatos = indiceSitios.get(clave(sitioTexto)) ?? [];
        const unicos = candidatos.filter((c, i) => candidatos.findIndex((d) => JSON.stringify(d.ref) === JSON.stringify(c.ref)) === i);
        if (unicos.length !== 1) {
          errores.push({ campo: 'supervisorComodin', mensaje: unicos.length === 0 ? `El sitio "${sitioTexto}" no está en la hoja Sitios: escribe el supervisor del comodín` : 'Hay varios sitios con ese nombre: escribe el supervisor del comodín' });
        } else if (unicos[0].estado === 'error') {
          errores.push({ campo: 'supervisorComodin', mensaje: `El sitio "${sitioTexto}" tiene errores en la hoja Sitios (fila ${unicos[0].fila}): corrígelos o escribe el supervisor del comodín` });
        } else if (!unicos[0].supervisor) {
          errores.push({ campo: 'supervisorComodin', mensaje: 'Ese sitio no tiene supervisor: escribe el supervisor del comodín' });
        } else {
          supervisorRef = unicos[0].supervisor;
          avisos.push(`Como comodín queda con el supervisor de ${unicos[0].nombre}${unicos[0].supervisorNombre ? ` (${unicos[0].supervisorNombre})` : ''}; no se queda en ese sitio.`);
          liga = `Comodín → supervisor ${unicos[0].supervisorNombre ?? `de ${unicos[0].nombre}`}`;
        }
      }
    } else if (tipoTexto === 'fijo') {
      if (v(f, 'supervisorComodin')) avisos.push('Para un guardia fijo se usa el supervisor de su sitio: se ignora el supervisor del comodín.');
      const sitioTexto = v(f, 'sitio');
      if (!sitioTexto) errores.push({ campo: 'sitio', mensaje: 'El guardia fijo lleva su sitio' });
      else if (esMarcaDeDuda(sitioTexto)) errores.push({ campo: 'sitio', mensaje: 'Escribe el sitio (reemplaza el ¿?)' });
      else {
        const candidatos = indiceSitios.get(clave(sitioTexto)) ?? [];
        // Si el mismo sitio aparece en la base y en el archivo (ya existe), es uno solo.
        const unicos = candidatos.filter((c, i) => candidatos.findIndex((d) => JSON.stringify(d.ref) === JSON.stringify(c.ref)) === i);
        if (unicos.length === 0) {
          const nombres = [...indiceSitios.values()].flat().filter((c) => c.estado !== 'error').map((c) => c.nombre);
          errores.push({ campo: 'sitio', mensaje: `El sitio "${sitioTexto}" no está en la hoja Sitios`, sugerencia: sugerir(sitioTexto, nombres) });
        } else if (unicos.length > 1) {
          errores.push({ campo: 'sitio', mensaje: `Hay varios sitios con ese nombre (${unicos.map((c) => c.cliente).join(', ')}): déjalo con un nombre único` });
        } else if (unicos[0].estado === 'error') {
          errores.push({ campo: 'sitio', mensaje: `El sitio "${sitioTexto}" tiene errores en la hoja Sitios (fila ${unicos[0].fila}): corrígelos primero` });
        } else {
          sitioRef = unicos[0].ref;
          if (!unicos[0].tieneSupervisor) avisos.push('Su sitio no tiene supervisor: nadie de supervisión lo verá hasta que se lo pongan.');
          liga = `${unicos[0].nombre} (${unicos[0].cliente})`;
        }
      }
    }

    let correo = escrito;
    if (!escrito && !errores.some((e) => e.campo === 'nombre')) {
      correo = siguienteCorreoLibre(nombre);
      if (!correo) errores.push({ campo: 'correo', mensaje: 'No se pudo armar el correo: escríbelo' });
    }
    if (correo && escrito && !porCorreo && emailsUsados.has(correo)) errores.push({ campo: 'correo', mensaje: 'Ese correo ya está en uso', sugerencia: siguienteCorreoLibre(nombre) || undefined });

    const estado = estadoDe(errores);
    resultados.guardias.push({ fila: f.fila, estado, errores, avisos, correo: correo || undefined, liga: liga || undefined });
    if (k) guardiasVistos.set(k, f.fila);
    if (estado === 'crear') {
      emailsUsados.add(correo);
      plan.guardias.push({ fila: f.fila, nombre, rol: ROLES.GUARDIA, telefono, telefonoPersonal: telPersonal, email: correo, sitio: sitioRef, supervisor: supervisorRef, esComodin: comodin });
    }
  }

  const resumen = Object.fromEntries(
    HOJAS_CARGA.map((h) => {
      const cuenta: Record<EstadoFilaCarga, number> = { crear: 0, existe: 0, aviso: 0, error: 0 };
      for (const r of resultados[h]) cuenta[r.estado]++;
      return [h, cuenta];
    }),
  ) as ValidacionCarga['resumen'];

  return { validacion: { hojas: resultados, resumen }, plan };
}
