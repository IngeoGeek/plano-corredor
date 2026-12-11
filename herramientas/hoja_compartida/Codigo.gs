/**
 * Vidal RB · hoja compartida de la maqueta 3D.
 * Guarda los puntos de la propuesta de exploración (pozos, trincheras y alternativas) que se editan desde el visor,
 * el historial de cambios y el registro de quién entra a revisar.
 * Va pegado en Extensiones > Apps Script de una hoja de cálculo de Google (ver COMO_ACTIVAR.txt).
 */

// 1. Cambia esta clave antes de implementar. Es la que se pide en el visor para editar puntos.
const CLAVE_EDICION = 'CAMBIA-ESTA-CLAVE';

// Archivos publicados con los que se llena la hoja la primera vez (función inicializar).
const DATOS_PUBLICADOS = 'https://ingeogeek.github.io/plano-corredor/vidal-rb/propuesta/';

const CAPAS = {
  pozos: { hoja: 'Pozos propuestos', clave: 'pozo', archivo: 'pozos_propuestos.csv',
    columnas: ['pozo', 'x', 'y', 'z', 'prof_m', 'n_mantos', 'bloques_cortados', 'cruza_falla', 'ganancia_m3', 'mantos'] },
  trincheras: { hoja: 'Trincheras propuestas', clave: 'trinchera', archivo: 'trincheras_propuestas.csv',
    columnas: ['trinchera', 'bloque', 'manto', 'x', 'y', 'long_afloramiento_m', 'en_restriccion', 'en_bosque_despejado'] },
  alternativas: { hoja: 'Alternativas de trinchera', clave: 'alternativa', archivo: 'alternativas_trincheras.csv',
    columnas: ['trinchera', 'alternativa', 'bloque', 'manto', 'x', 'y', 'dist_original_m', 'dist_borde_pit_m', 'en_talud_del_pit'] }
};
const HOJA_HISTORIAL = 'Historial de cambios';
const COL_HISTORIAL = ['Fecha', 'Quién', 'Capa', 'Acción', 'Id', 'Antes', 'Después'];
const HOJA_REVISIONES = 'Revisiones';
const COL_REVISIONES = ['Recibido', 'Fecha en el equipo', 'Proyecto', 'Evento', 'Nombre', 'Cargo o entidad', 'Nota de la anotación',
  'Vista', 'Equipo', 'Navegador', 'Pantalla', 'Zona horaria', 'Sesión', 'Sin internet al registrar', 'Página'];

/* ---------- Entrada ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.accion === 'csv') return ContentService.createTextOutput(aCSV(p.capa)).setMimeType(ContentService.MimeType.CSV);
    return json({ ok: true, datos: todo(), actualizado: actualizado() });
  } catch (err) { return json({ ok: false, error: String(err.message || err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!d.accion || d.accion === 'registro') { registro(d); return ContentService.createTextOutput('ok'); }
    if (String(d.clave || '') !== CLAVE_EDICION) return json({ ok: false, error: 'clave' });
    if (d.accion === 'probar') return json({ ok: true });
    const capa = CAPAS[d.capa];
    if (!capa) return json({ ok: false, error: 'capa' });
    let resumen;
    if (d.accion === 'guardar') resumen = guardar(d.capa, d.filas || [], d.modo === 'reemplazar', d.autor);
    else if (d.accion === 'borrar') resumen = borrar(d.capa, d.ids || [], d.autor);
    else return json({ ok: false, error: 'accion' });
    marcarActualizado();
    return json({ ok: true, resumen: resumen, datos: todo(), actualizado: actualizado() });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Lectura ---------- */
function todo() { const o = {}; Object.keys(CAPAS).forEach((k) => { o[k] = leerCapa(k); }); return o; }

function leerCapa(id) {
  const c = CAPAS[id], h = hojaDe(id), v = h.getDataRange().getValues();
  const cab = v.shift().map((x) => String(x).trim()), iK = cab.indexOf(c.clave);
  return v.filter((r) => texto(r[iK]) !== '').map((r) => {
    const o = {}; c.columnas.forEach((k) => { const i = cab.indexOf(k); o[k] = i < 0 ? '' : texto(r[i]); }); return o;
  });
}

function aCSV(id) {
  const c = CAPAS[id] || CAPAS.pozos, filas = leerCapa(id in CAPAS ? id : 'pozos');
  const q = (s) => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  return [c.columnas.join(',')].concat(filas.map((f) => c.columnas.map((k) => q(f[k])).join(','))).join('\n');
}

/* ---------- Escritura ---------- */
function guardar(id, filas, reemplazar, autor) {
  const c = CAPAS[id], h = hojaDe(id), v = h.getDataRange().getValues();
  let cab = v.shift().map((x) => String(x).trim());
  c.columnas.forEach((k) => { if (cab.indexOf(k) < 0) cab.push(k); });
  const iK = cab.indexOf(c.clave);
  let datos = v.filter((r) => texto(r[iK]) !== '').map((r) => cab.map((_, i) => (i < r.length ? r[i] : '')));
  const hist = [], antesPorId = {};
  datos.forEach((r) => { antesPorId[texto(r[iK])] = r; });
  let nuevos = 0, cambiados = 0, borrados = 0;
  const vistos = {};
  filas.forEach((f) => {
    const idN = limpiar(f[c.clave]);
    if (!idN) return;
    if (!numero(f.x) || !numero(f.y)) throw new Error('Faltan coordenadas válidas en ' + idN);
    const previo = limpiar(f.__antes) || idN;
    let fila = antesPorId[previo];
    const antes = fila ? objeto(cab, fila) : null;
    if (!fila) {
      if (antesPorId[idN]) throw new Error('Ya existe ' + idN);
      fila = cab.map(() => ''); datos.push(fila); nuevos++;
    } else if (previo !== idN) {
      if (antesPorId[idN]) throw new Error('Ya existe ' + idN);
      delete antesPorId[previo];
    }
    c.columnas.forEach((k) => { if (k in f) fila[cab.indexOf(k)] = valor(f[k]); });
    antesPorId[idN] = fila; vistos[idN] = true;
    const despues = objeto(cab, fila);
    if (antes && JSON.stringify(antes) === JSON.stringify(despues)) return;
    if (antes) cambiados++;
    hist.push([new Date(), limpiar(autor), c.hoja, antes ? (previo !== idN ? 'cambia id' : 'modifica') : 'agrega', idN,
      antes ? JSON.stringify(antes) : '', JSON.stringify(despues)]);
  });
  if (reemplazar) {
    datos = datos.filter((r) => {
      const k = texto(r[iK]);
      if (vistos[k]) return true;
      borrados++; hist.push([new Date(), limpiar(autor), c.hoja, 'borra (reemplazo)', k, JSON.stringify(objeto(cab, r)), '']);
      return false;
    });
  }
  escribir(h, cab, datos);
  historial(hist);
  return { nuevos: nuevos, cambiados: cambiados, borrados: borrados };
}

function borrar(id, ids, autor) {
  const c = CAPAS[id], h = hojaDe(id), v = h.getDataRange().getValues();
  const cab = v.shift().map((x) => String(x).trim()), iK = cab.indexOf(c.clave);
  const quitar = {}; ids.forEach((x) => { quitar[limpiar(x)] = true; });
  const hist = [];
  const datos = v.filter((r) => texto(r[iK]) !== '').filter((r) => {
    const k = texto(r[iK]);
    if (!quitar[k]) return true;
    hist.push([new Date(), limpiar(autor), c.hoja, 'borra', k, JSON.stringify(objeto(cab, r)), '']);
    return false;
  });
  escribir(h, cab, datos);
  historial(hist);
  return { borrados: hist.length };
}

function escribir(h, cab, datos) {
  h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  const ult = h.getLastRow();
  if (ult > 1) h.getRange(2, 1, ult - 1, Math.max(h.getLastColumn(), cab.length)).clearContent();
  if (datos.length) h.getRange(2, 1, datos.length, cab.length).setValues(datos);
}

function historial(filas) {
  if (!filas.length) return;
  const h = hojaSimple(HOJA_HISTORIAL, COL_HISTORIAL);
  h.getRange(h.getLastRow() + 1, 1, filas.length, COL_HISTORIAL.length).setValues(filas);
}

function registro(d) {
  const h = hojaSimple(HOJA_REVISIONES, COL_REVISIONES), v = (x) => limpiar(x).slice(0, 300);
  h.appendRow([new Date(), v(d.fecha_local), v(d.proyecto), v(d.evento), v(d.nombre), v(d.entidad), v(d.nota),
    v(d.vista), v(d.dispositivo), v(d.navegador), v(d.pantalla), v(d.zona), v(d.sesion), d.sin_internet ? 'sí' : '', v(d.pagina)]);
}

/* ---------- Utilidades ---------- */
function hojaDe(id) {
  const c = CAPAS[id], ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(c.hoja);
  if (!h) { h = ss.insertSheet(c.hoja); h.getRange(1, 1, 1, c.columnas.length).setValues([c.columnas]).setFontWeight('bold'); h.setFrozenRows(1); }
  return h;
}
function hojaSimple(nombre, cols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cols); h.setFrozenRows(1); h.getRange(1, 1, 1, cols.length).setFontWeight('bold'); }
  return h;
}
function texto(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'boolean') return x ? 'True' : 'False';
  if (typeof x === 'number') return String(x);
  if (x instanceof Date) return x.toISOString();
  return String(x).trim();
}
// Texto sin fórmulas: lo que empiece por = + - @ y no sea número se guarda como texto
function limpiar(x) { const t = texto(x); return /^[=+@]/.test(t) || (/^-/.test(t) && !numero(t)) ? "'" + t : t; }
function numero(x) { return /^-?\d+([.,]\d+)?$/.test(texto(x)); }
function valor(x) { const t = texto(x); if (numero(t)) return Number(t.replace(',', '.')); return limpiar(t); }
function objeto(cab, fila) { const o = {}; cab.forEach((k, i) => { o[k] = texto(fila[i]); }); return o; }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function marcarActualizado() { PropertiesService.getScriptProperties().setProperty('actualizado', new Date().toISOString()); }
function actualizado() { return PropertiesService.getScriptProperties().getProperty('actualizado') || ''; }

/* ---------- Ejecutar una sola vez desde el editor (botón ▶ Ejecutar con «inicializar» elegido) ---------- */
function inicializar() {
  if (CLAVE_EDICION === 'CAMBIA-ESTA-CLAVE') throw new Error('Primero cambia CLAVE_EDICION en la línea 9 y guarda.');
  Object.keys(CAPAS).forEach((id) => {
    const c = CAPAS[id], h = hojaDe(id);
    if (h.getLastRow() > 1) return;   // ya tiene datos: no se toca
    const txt = UrlFetchApp.fetch(DATOS_PUBLICADOS + c.archivo).getContentText('UTF-8').replace(/^﻿/, '');
    const filas = Utilities.parseCsv(txt), cab = filas.shift().map((x) => x.trim());
    const datos = filas.filter((r) => r.some((x) => x !== '')).map((r) => c.columnas.map((k) => { const i = cab.indexOf(k); return i < 0 ? '' : valor(r[i]); }));
    escribir(h, c.columnas, datos);
  });
  hojaSimple(HOJA_HISTORIAL, COL_HISTORIAL);
  hojaSimple(HOJA_REVISIONES, COL_REVISIONES);
  marcarActualizado();
  const vacia = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Hoja 1') || SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sheet1');
  if (vacia && vacia.getLastRow() === 0 && SpreadsheetApp.getActiveSpreadsheet().getSheets().length > 1) SpreadsheetApp.getActiveSpreadsheet().deleteSheet(vacia);
}
