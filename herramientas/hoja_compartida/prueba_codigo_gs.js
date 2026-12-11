// Prueba Codigo.gs fuera de Google, con hojas simuladas. Uso: node prueba_codigo_gs.js ruta/a/propuesta
const DIR = process.argv[2] || 'propuesta';
const fs = require('fs');
// ---- Simulación mínima de los servicios de Google ----
class Rango { constructor(h, r, c, nr, nc){ Object.assign(this, {h, r, c, nr, nc}); }
  setValues(v){ v.forEach((fila, i) => fila.forEach((x, j) => { const R = this.r - 1 + i; while (this.h.d.length <= R) this.h.d.push([]); this.h.d[R][this.c - 1 + j] = x; })); return this; }
  setFontWeight(){ return this; }
  clearContent(){ for (let i = 0; i < this.nr; i++) { const R = this.r - 1 + i; if (this.h.d[R]) for (let j = 0; j < this.nc; j++) this.h.d[R][this.c - 1 + j] = ''; } return this; } }
class Hoja { constructor(n){ this.n = n; this.d = []; }
  getName(){ return this.n; }
  getLastRow(){ let u = 0; this.d.forEach((f, i) => { if (f && f.some((x) => x !== '' && x !== undefined)) u = i + 1; }); return u; }
  getLastColumn(){ return Math.max(0, ...this.d.map((f) => f ? f.length : 0)); }
  getRange(r, c, nr, nc){ return new Rango(this, r, c, nr || 1, nc || 1); }
  getDataRange(){ const nr = this.getLastRow(), nc = this.getLastColumn(); return {getValues: () => this.d.slice(0, nr).map((f) => Array.from({length: nc}, (_, j) => f[j] === undefined ? '' : f[j]))}; }
  appendRow(v){ const r = this.getLastRow(); this.d[r] = v.slice(); }
  setFrozenRows(){} }
const LIBRO = {hojas: [new Hoja('Hoja 1')]};
global.SpreadsheetApp = {getActiveSpreadsheet: () => ({getSheetByName: (n) => LIBRO.hojas.find((h) => h.n === n) || null,
  insertSheet: (n) => { const h = new Hoja(n); LIBRO.hojas.push(h); return h; }, getSheets: () => LIBRO.hojas,
  deleteSheet: (h) => { LIBRO.hojas = LIBRO.hojas.filter((x) => x !== h); }})};
global.ContentService = {MimeType: {JSON: 'json', CSV: 'csv'}, createTextOutput: (t) => ({t, setMimeType(){ return this; }})};
global.LockService = {getScriptLock: () => ({waitLock(){}, releaseLock(){}})};
const PROPS = {}; global.PropertiesService = {getScriptProperties: () => ({setProperty: (k, v) => { PROPS[k] = v; }, getProperty: (k) => PROPS[k] || null})};
global.UrlFetchApp = {fetch: (u) => ({getContentText: () => fs.readFileSync(DIR + '/' + u.split('/').pop(), 'utf8')})};
global.Utilities = {parseCsv: (t) => t.trim().split(/\r?\n/).map((l) => { const o = []; let c = '', q = false; for (const ch of l){ if (ch === '"') q = !q; else if (ch === ',' && !q){ o.push(c); c = ''; } else c += ch; } o.push(c); return o; })};
let src = fs.readFileSync(__dirname + '/Codigo.gs', 'utf8');
src = src.replace("const CLAVE_EDICION = 'CAMBIA-ESTA-CLAVE';", "const CLAVE_EDICION = 'clave-prueba';");
eval(src + '\nglobal.inicializar = inicializar; global.doGet = doGet; global.doPost = doPost;');
const post = (o) => { const r = doPost({postData: {contents: JSON.stringify(o)}}); try { return JSON.parse(r.t); } catch (e) { return r.t; } };
const get = (p) => JSON.parse(doGet({parameter: p || {}}).t);
// ---- Pruebas ----
inicializar();
console.log('hojas:', LIBRO.hojas.map((h) => h.n).join(' | '));
let g = get(); console.log('leer ok:', g.ok, 'pozos', g.datos.pozos.length, 'trincheras', g.datos.trincheras.length, 'alternativas', g.datos.alternativas.length, '| VF-05:', JSON.stringify(g.datos.pozos[4]));
console.log('clave mala:', JSON.stringify(post({accion: 'probar', clave: 'x'})), '| buena:', JSON.stringify(post({accion: 'probar', clave: 'clave-prueba'})));
let r = post({accion: 'guardar', clave: 'clave-prueba', autor: 'Osney', capa: 'pozos', filas: [{pozo: 'VF-11', x: '1032100.5', y: '1207000.5', prof_m: '90', bloques_cortados: 'Z1.3', cruza_falla: 'False'}]});
console.log('agregar:', r.ok, JSON.stringify(r.resumen), r.datos.pozos.map((p) => p.pozo).join(','));
r = post({accion: 'guardar', clave: 'clave-prueba', autor: 'Osney', capa: 'pozos', filas: [{pozo: 'VF-09B', __antes: 'VF-09', x: '1032152.5', y: '1206912.5', prof_m: '130'}]});
console.log('renombrar:', r.ok, JSON.stringify(r.resumen), JSON.stringify(r.datos.pozos.find((p) => p.pozo === 'VF-09B')));
r = post({accion: 'guardar', clave: 'clave-prueba', autor: 'Osney', capa: 'pozos', filas: [{pozo: 'VF-01', x: '1', y: '2', __antes: 'VF-02'}]}); console.log('id duplicado:', JSON.stringify(r));
r = post({accion: 'guardar', clave: 'clave-prueba', capa: 'pozos', filas: [{pozo: 'VF-12', x: '', y: '5'}]}); console.log('sin coordenadas:', JSON.stringify(r));
r = post({accion: 'borrar', clave: 'clave-prueba', autor: 'Osney', capa: 'pozos', ids: ['VF-11']}); console.log('borrar:', r.ok, JSON.stringify(r.resumen), r.datos.pozos.length);
r = post({accion: 'guardar', clave: 'clave-prueba', autor: 'Osney', capa: 'alternativas', modo: 'reemplazar', filas: [{alternativa: 'T-01a', trinchera: 'T-01', x: '1032407.5', y: '1206867.5', en_talud_del_pit: 'True'}]});
console.log('reemplazar:', r.ok, JSON.stringify(r.resumen), r.datos.alternativas.map((a) => a.alternativa + ':' + a.manto).join(','));
r = post({accion: 'guardar', clave: 'clave-prueba', autor: '=HYPERLINK("x")', capa: 'trincheras', filas: [{trinchera: 'T-13', manto: '=1+1', x: '1032000', y: '1207000'}]});
console.log('formula neutralizada:', JSON.stringify(r.datos.trincheras.find((t) => t.trinchera === 'T-13')));
console.log('registro:', post({proyecto: 'Vidal RB', evento: 'entrada', nombre: 'Ana'}), '→ filas', LIBRO.hojas.find((h) => h.n === 'Revisiones').getLastRow());
const hist = LIBRO.hojas.find((h) => h.n === 'Historial de cambios'); console.log('historial filas:', hist.getLastRow() - 1, '| última:', hist.d[hist.getLastRow() - 1].slice(1, 5).join(' · '));
console.log('csv:', doGet({parameter: {accion: 'csv', capa: 'pozos'}}).t.split('\n').slice(0, 2).join(' / '));
console.log('inicializar otra vez no duplica:', (inicializar(), get().datos.trincheras.length));
