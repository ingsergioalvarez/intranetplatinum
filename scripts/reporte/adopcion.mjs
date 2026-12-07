/**
 * Vuelve PDF el JSON de `apps/api/prisma/reporte-adopcion.ts` (A-220): el resumen de adopción para la junta, de dos páginas
 * (más una si hay muchos sitios), y una hoja de nombres en CSV solo para quien presenta.
 *
 * Uso: node scripts/reporte/adopcion.mjs <reporte-adopcion.json> [carpeta-de-salida]
 * Salida: `reporte-adopcion-<desde>-a-<hasta>.pdf` y `nombres-uso-interno-<desde>-a-<hasta>.csv` (por omisión, junto al JSON).
 * Con `--html` solo deja la página HTML y muestra su ruta.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const soloHtml = process.argv.includes('--html');
if (!args[0]) {
  console.error('Uso: node scripts/reporte/adopcion.mjs <reporte-adopcion.json> [carpeta-de-salida]');
  process.exit(1);
}
const entrada = resolve(args[0]);
const salida = resolve(args[1] ?? dirname(entrada));
const d = JSON.parse(readFileSync(entrada, 'utf8'));

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fecha = (iso) => {
  const [, m, dd] = iso.split('-').map(Number);
  return `${dd} ${MESES[m - 1]}`;
};
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const ROL = { guardia: 'Guardias', supervisor: 'Supervisores', rh: 'Recursos Humanos', admin: 'Administradores' };
const [s1, s2] = d.semanas;
const etiquetaS = [`Semana 1 · ${fecha(s1.desde)} al ${fecha(s1.hasta)}`, `Semana 2 · ${fecha(s2.desde)} al ${fecha(s2.hasta)}`];

/** Una celda con porcentaje grande, «n de total» chico y una barra. */
const celda = (n, total, color = 'var(--azul)') =>
  `<td class="num"><div class="barra"><i style="width:${pct(n, total)}%;background:${color}"></i></div><b>${pct(n, total)}%</b><span>${n} de ${total}</span></td>`;

// ---------- Cifras de arriba
const eG = d.embudo.find((e) => e.rol === 'guardia');
const totalPersonal = d.personal.total;
const sum = (campo, i) => d.embudo.reduce((t, e) => t + e.semanas[i][campo], 0);
const cuentas = (i) => sum('conCuenta', i);
const rostrosPorRevisar = d.rostros.hoy.reduce((t, r) => t + r.porRevisar, 0);
const kpis = [
  { t: 'Personal con rostro aprobado', n: sum('aprobado', 1), de: cuentas(1), c: 'var(--azul)' },
  { t: 'Checaron su entrada en la semana 2', n: sum('checo', 1), de: cuentas(1), c: 'var(--verde)' },
  { t: 'Con aviso de privacidad aceptado', n: sum('privacidad', 1), de: cuentas(1), c: 'var(--azul)' },
];

const kpiHtml = kpis
  .map(
    (k) =>
      `<div class="kpi"><div class="kpi-n" style="color:${k.c}">${pct(k.n, k.de)}%</div><div class="kpi-t">${k.t}</div><div class="kpi-s">${k.n} de ${k.de} personas</div></div>`,
  )
  .join('');
const kpiCola = `<div class="kpi"><div class="kpi-n" style="color:var(--ambar)">${rostrosPorRevisar}</div><div class="kpi-t">Rostros en cola para revisar</div><div class="kpi-s">La pantalla de revisión de RH está disponible desde el 6 dic</div></div>`;

// ---------- Línea de tiempo (lo que se fue habilitando); se edita aquí si cambia el calendario
const HITOS = [
  [
    'Zonas con mapa y checadas de supervisores en zonas (23-24 nov)',
    'Guardia con sitio fijo y guardia comodín (25 nov)',
    'Carga de clientes, sitios y personal desde Excel (25 nov)',
    'Rol de Recursos Humanos (27 nov)',
  ],
  [
    'Platinum pasa al servidor nuevo (30 nov)',
    'Aviso de privacidad para todo el personal (5 dic)',
    'Checador por fases y detector de pantalla sin falsas acusaciones (5 dic)',
    'Pantalla de RH y asistencia de todo el personal en una tabla (5 dic)',
    'Roles y permisos, y jornada extraordinaria (6 dic)',
    'Módulo de Rostros para RH, Inicio de RH y mapas de sitios (6 dic)',
  ],
];
const tiempoHtml = HITOS.map(
  (h, i) =>
    `<div class="col"><h4>${etiquetaS[i]}</h4><ul>${h.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`,
).join('');

// ---------- Embudo por rol
const PASOS = [
  ['conCuenta', 'Tienen cuenta'],
  ['entro', 'Ya entraron a la app'],
  ['privacidad', 'Aceptaron el aviso de privacidad'],
  ['rostro', 'Registraron su rostro'],
  ['aprobado', 'Rostro aprobado'],
  ['checo', 'Checaron su entrada esa semana'],
];
const roles = d.embudo.filter((e) => e.semanas[1].conCuenta > 0 || e.semanas[0].conCuenta > 0);
const embudoHtml = `<table class="embudo"><thead><tr><th rowspan="2">Paso</th>${roles
  .map((e) => `<th colspan="2">${ROL[e.rol]}</th>`)
  .join('')}</tr><tr>${roles.map(() => '<th class="sem">Sem. 1</th><th class="sem">Sem. 2</th>').join('')}</tr></thead><tbody>${PASOS.map(
  ([campo, nombre]) =>
    `<tr><td class="paso">${nombre}</td>${roles
      .map((e) =>
        e.semanas
          .map((s) =>
            campo === 'conCuenta'
              ? `<td class="num"><b class="grande">${s.conCuenta}</b></td>`
              : celda(s[campo], s.conCuenta, campo === 'checo' ? 'var(--verde)' : 'var(--azul)'),
          )
          .join(''),
      )
      .join('')}</tr>`,
).join('')}</tbody></table>
<p class="nota">Los supervisores, RH y administradores solo checan: se miden en los últimos pasos. «Checaron» cuenta a quien marcó entrada esa semana.</p>`;

// ---------- Calidad
const [c1, c2] = d.calidad;
const filaCal = (nombre, f) => `<tr><td class="paso">${nombre}</td>${[c1, c2].map((c) => `<td class="num">${f(c)}</td>`).join('')}</tr>`;
const calidadHtml = `<table class="chica"><thead><tr><th>Entradas de guardias en sus sitios</th><th class="sem">Sem. 1</th><th class="sem">Sem. 2</th></tr></thead><tbody>
${filaCal('Entradas registradas', (c) => `<b class="grande">${c.entradas}</b>`)}
${filaCal('A tiempo', (c) => `<b>${pct(c.aTiempo, c.entradas)}%</b> <span>${c.aTiempo}</span>`)}
${filaCal('Con retardo', (c) => `<b>${pct(c.conRetardo, c.entradas)}%</b> <span>${c.conRetardo}</span>`)}
${filaCal('Con verificación de rostro limpia', (c) => `<b>${pct(c.limpias, c.entradas)}%</b> <span>${c.limpias}</span>`)}
${filaCal('Con alerta de rostro', (c) => `<b>${pct(c.conAlertaRostro, c.entradas)}%</b> <span>${c.conAlertaRostro}</span>`)}
${filaCal('Todas las checadas (comida, salida, zonas)', (c) => `<b class="grande">${c.todasLasChecadas}</b>`)}
</tbody></table>`;

// ---------- Sitios
const ESTADOS = {
  al_dia: ['Al día', 'e-verde'],
  avanzando: ['Avanzando', 'e-azul'],
  en_arranque: ['En arranque', 'e-gris'],
  por_armar: ['Por armar', 'e-claro'],
};
const cuentaEstado = (e) => d.sitios.filter((s) => s.estado === e).length;
const resumenSitios = Object.entries(ESTADOS)
  .map(([k, [n, cl]]) => `<span class="chip ${cl}">${cuentaEstado(k)} ${n.toLowerCase()}</span>`)
  .join(' ');
const sitiosHtml = `<p>${resumenSitios}</p><table class="sitios"><thead><tr><th>Sitio</th><th>Guardias</th><th>Con rostro</th><th>Por asignar</th><th>Checaron S1 → S2</th><th>Estado</th></tr></thead><tbody>${d.sitios
  .map((s) => {
    const [n, cl] = ESTADOS[s.estado];
    return `<tr><td class="paso"><b>${esc(s.sitio)}</b> <span>· ${esc(s.cliente)}</span></td><td class="c">${s.guardias}</td><td class="c">${s.conRostroAprobado}</td><td class="c">${s.porAsignar}</td><td class="c">${s.checaron[0]} → ${s.checaron[1]}</td><td><span class="chip ${cl}">${n}</span></td></tr>`;
  })
  .join('')}</tbody></table>
<p class="nota"><b>Al día:</b> sitio armado (ubicación y puestos), todos sus guardias con turno y todos checaron en la semana 2. <b>Avanzando:</b> la mitad o más ya checó. <b>En arranque:</b> menos de la mitad. <b>Por armar:</b> aún sin guardias asignados. «Por asignar» son guardias que esperan su turno.</p>`;

// ---------- Otros usos
const O = d.otrosUsos;
const filaUso = (nombre, v) => `<tr><td class="paso">${nombre}</td><td class="c">${v[0]}</td><td class="c">${v[1]}</td></tr>`;
const usosHtml = `<table class="chica"><thead><tr><th>Además del checador</th><th class="sem">Sem. 1</th><th class="sem">Sem. 2</th></tr></thead><tbody>
${filaUso('Reportes de los sitios', O.reportes)}
${filaUso('Visitas de supervisores a sitios (rondas)', O.rondas)}
${filaUso('Ausencias pedidas por la app', O.ausencias)}
${filaUso('Cambios de turno', O.cambiosDeTurno)}
${filaUso('Horas extra (guardias y personal)', O.horasExtraGuardias.map((v, i) => v + O.horasExtraPersonal[i]))}
${filaUso('Alertas SOS (falsas alarmas)', O.sos.map((v, i) => `${v} (${O.sosFalsasAlarmas[i]})`))}
${filaUso('Quejas de clientes', O.quejasDeClientes)}
</tbody></table>`;

// ---------- Rostros
const R = d.rostros;
const rostrosHtml = `<table class="chica"><thead><tr><th>Rostros hoy</th><th class="sem">Aprobados</th><th class="sem">En cola</th><th class="sem">Rechazados</th><th class="sem">Sin rostro</th></tr></thead><tbody>${R.hoy
  .filter((r) => r.total > 0)
  .map((r) => `<tr><td class="paso">${ROL[r.rol]} (${r.total})</td><td class="c">${r.aprobados}</td><td class="c">${r.porRevisar}</td><td class="c">${r.rechazados}</td><td class="c">${r.sinRostro}</td></tr>`)
  .join('')}</tbody></table>
<table class="chica"><thead><tr><th>Lo que se movió</th><th class="sem">Sem. 1</th><th class="sem">Sem. 2</th></tr></thead><tbody>
${filaUso('Personas que registraron su rostro', R.porSemana.map((x) => x.registraron))}
${filaUso('Rostros aprobados', R.porSemana.map((x) => x.aprobados))}
${filaUso('Intentos que el sistema rechazó', R.porSemana.map((x) => x.incidencias))}
${filaUso('…de ellos, falsas alarmas', R.porSemana.map((x) => x.falsasAlarmas))}
</tbody></table>`;

const siguiente = [
  'Guías de inicio por rol (RH ya lista; supervisor, guardia y administrador por entregar).',
  'Que los supervisores terminen de asignar el turno de cada guardia en su sitio.',
  'Horarios del personal de oficina (supervisores, administradores y RH).',
  'Revisar con RH la cola de rostros ahora que ya tiene su pantalla.',
];

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cómo está funcionando el sistema</title><style>
@page{size:A4;margin:12mm 12mm}
:root{--azul:#1e3a8a;--verde:#15803d;--ambar:#b45309;--gris:#64748b;--linea:#e2e8f0;--fondo:#f1f5f9;--tinta:#0f172a}
*{box-sizing:border-box}body{font-family:'Segoe UI',Arial,sans-serif;color:var(--tinta);font-size:9.4pt;line-height:1.35;margin:0}
h1{font-size:19pt;margin:0;color:var(--azul)}h2{font-size:11.5pt;margin:13px 0 5px;color:var(--azul);border-left:4px solid var(--azul);padding-left:7px}
h4{margin:0 0 3px;font-size:9.4pt}.sub{color:var(--gris);margin:2px 0 8px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}.kpi{border:1px solid var(--linea);border-radius:7px;padding:7px 8px;background:#fff}
.kpi-n{font-size:21pt;font-weight:700;line-height:1}.kpi-t{font-weight:600;margin-top:3px;font-size:8.6pt}.kpi-s{color:var(--gris);font-size:7.8pt}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:10px}.col ul{margin:0;padding-left:15px}.col li{margin:1px 0}
table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border-bottom:1px solid var(--linea);padding:3px 5px;vertical-align:middle}
th{background:var(--fondo);font-size:8pt;text-align:center;color:var(--gris);text-transform:uppercase;letter-spacing:.2px}th:first-child{text-align:left}
th.sem{font-size:7.4pt}td.paso{text-align:left}td.num,td.c{text-align:center}
td.num b{font-size:10.5pt;display:block;line-height:1.1}td.num span,.paso span,span.s{color:var(--gris);font-size:7.6pt}b.grande{font-size:11pt}
.barra{height:4px;background:var(--linea);border-radius:3px;overflow:hidden;margin-bottom:2px}.barra i{display:block;height:100%}
.embudo td.num{min-width:48px}.chica{margin-bottom:6px}.nota{color:var(--gris);font-size:7.8pt;margin:3px 0}
.chip{display:inline-block;padding:1px 7px;border-radius:9px;font-size:7.8pt;font-weight:600}
.e-verde{background:#dcfce7;color:#166534}.e-azul{background:#dbeafe;color:#1e40af}.e-gris{background:#e2e8f0;color:#334155}.e-claro{background:#f1f5f9;color:#64748b}
.sitios td{font-size:8.4pt}.sitios th{font-size:7.4pt}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:12px}.siguiente{background:var(--fondo);border-radius:7px;padding:7px 11px}.siguiente ul{margin:2px 0 0;padding-left:16px}
.pie{color:var(--gris);font-size:7.4pt;margin-top:10px;border-top:1px solid var(--linea);padding-top:4px}
h2{break-after:avoid}table,.kpi,.col,.siguiente,.dos{break-inside:avoid}
</style></head><body>
<h1>Cómo está funcionando el sistema</h1>
<div class="sub">Platinum Intranet · ${fecha(d.periodo.desde)} al ${fecha(d.periodo.hasta)} de ${d.periodo.hasta.slice(0, 4)} (dos semanas de uso) · ${totalPersonal} personas del personal que checa</div>
<div class="kpis">${kpiHtml}${kpiCola}</div>
<h2>Lo que se fue habilitando</h2><div class="cols">${tiempoHtml}</div>
<p class="nota">El sistema estuvo en pruebas durante estas dos semanas: cada paso se habilitó en la fecha indicada. Las cifras de la semana 1 son el arranque; las de la semana 2, el primer momento con casi todo disponible.</p>
<h2>Del registro a la checada</h2>${embudoHtml}
<h2>Cómo están las checadas</h2>${calidadHtml}
<h2>Los sitios</h2>${sitiosHtml}
<div class="dos"><div><h2>Lo que ya se usa además del checador</h2>${usosHtml}</div><div><h2>Rostros</h2>${rostrosHtml}<p class="nota">«En cola»: registros que esperan su revisión. La pantalla de RH para revisarlos se entregó el 6 dic.</p></div></div>
<h2>Lo que sigue</h2><div class="siguiente"><ul>${siguiente.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
<div class="pie">Generado el ${fecha(d.generado)}. No incluye cuentas de prueba ni super administradores. El estado de los rostros es el de hoy. La primera entrada a la app sale de la primera sesión guardada.</div>
</body></html>`;

function encontrarEdge() {
  const c = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  const ruta = c.find((x) => existsSync(x));
  if (!ruta) throw new Error('No se encontró Microsoft Edge. Define EDGE_PATH con la ruta de msedge.exe.');
  return ruta;
}

const sufijo = `${d.periodo.desde}-a-${d.periodo.hasta}`;
const trabajo = mkdtempSync(join(tmpdir(), 'adopcion-'));
const htmlRuta = join(trabajo, 'reporte.html');
writeFileSync(htmlRuta, html, 'utf8');

// Hoja de nombres (solo para quien presenta)
const csvCampo = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const si = (v) => (v === null ? '' : v ? 'Sí' : 'No');
const csv = [
  ['Nombre', 'Rol', 'Sitio', 'Ya entró', 'Aviso de privacidad', 'Rostro', 'Con turno', 'Checó sem. 1', 'Checó sem. 2'],
  ...d.nombres.map((n) => [n.nombre, ROL[n.rol] ?? n.rol, n.sitio, si(n.entro), si(n.privacidad), n.rostro, si(n.conTurno), si(n.checoSemana1), si(n.checoSemana2)]),
]
  .map((f) => f.map(csvCampo).join(','))
  .join('\r\n');
const csvRuta = join(salida, `nombres-uso-interno-${sufijo}.csv`);
writeFileSync(csvRuta, `\uFEFF${csv}`, 'utf8');

if (soloHtml) {
  console.log(htmlRuta);
} else {
  const pdfRuta = join(salida, `reporte-adopcion-${sufijo}.pdf`);
  const perfil = mkdtempSync(join(tmpdir(), 'edge-adopcion-'));
  try {
    execFileSync(
      encontrarEdge(),
      ['--headless=new', '--disable-gpu', `--user-data-dir=${perfil}`, '--no-pdf-header-footer', '--virtual-time-budget=5000', `--print-to-pdf=${pdfRuta}`, pathToFileURL(htmlRuta).href],
      { stdio: 'ignore', timeout: 120_000 },
    );
  } finally {
    try {
      rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    } catch {
      // Se limpia sola con la carpeta temporal del sistema.
    }
  }
  console.log(pdfRuta);
}
console.log(csvRuta);
