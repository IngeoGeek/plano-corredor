
const C = self.PLANO;
const $ = (s) => document.querySelector(s);
const mv = $('#mv'), stage = $('#stage'), aviso = $('#aviso');
// Sin bajar la resolución automáticamente: así la captura para anotar sale completa y nítida
customElements.whenDefined('model-viewer').then(() => { const MV = customElements.get('model-viewer'); if ('minimumRenderScale' in MV) MV.minimumRenderScale = 1; });
let avisoTimer;
function avisar(t, tipo){ aviso.textContent = t; aviso.className = tipo || '';
  $('#avisoBox').hidden = !t; clearTimeout(avisoTimer);
  if (tipo !== 'mal') avisoTimer = setTimeout(()=>$('#avisoBox').hidden = true, 5200);
}
$('#avisoBox').hidden=true;
if (!C) { document.body.innerHTML = '<p style="padding:24px;font:16px sans-serif">No se pudo leer <b>config.js</b>. Revisa que esté en la misma carpeta que index.html y que no le falte una coma o una comilla.</p>'; throw new Error('config'); }

const MODO = new URLSearchParams(location.search).get('modo') === 'navegador' ? 'navegador' : 'auto';
const H = C.hoja, M = C.marco, R = C.relieve, A = C.archivos;
const ESC = (M.E_max - M.E_min) / (M.ancho_mm / 1000);
const FUERZA = (R.z_max - R.z_min) * R.exageracion / ESC;
const BASE_REL = 0.0005;
const cm = (mm) => (mm / 10).toLocaleString('es-CO', {maximumFractionDigits: 1});
const TAM = `${cm(H.ancho_mm)} × ${cm(H.alto_mm)} cm`;
let vistaActual = '3d';

/* ---------- Textos desde config.js ---------- */
document.title = `${C.titulo}, visor técnico`;
$('#titulo').textContent = C.titulo; $('#subtitulo').textContent = 'Predio Vidal · Río Blanco · FHD-161'; $('#proyecto').textContent=C.subtitulo;
if (C.color) { document.documentElement.style.setProperty('--azul', C.color); document.querySelector('meta[name="theme-color"]').content = C.color; }
mv.setAttribute('alt', `Maqueta en relieve de ${C.titulo}`);
if (A.poster) mv.setAttribute('poster', A.poster);
if (A.modelo_iphone) { mv.setAttribute('ios-src', A.modelo_iphone); $('#dl-usdz').href = A.modelo_iphone; }
mv.setAttribute('src', A.modelo);
const ficha = $('#ficha');
[...(C.ficha || []), ['Tamaño en realidad aumentada', TAM]].forEach(([t, v]) => {
  const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = t; dd.textContent = v; ficha.append(dt, dd); });
if (C.elaboro && C.elaboro.nombre) {
  $('#elaboro').hidden = false; $('#elaboro-nombre').textContent = C.elaboro.nombre;
  (C.elaboro.titulos || []).forEach(([a, b]) => { const li = document.createElement('li'); li.textContent = b ? `${a}, ${b}` : a; $('#elaboro-titulos').appendChild(li); });
}
let LOGO = null;
if (C.pie && (C.pie.logo || C.pie.texto)) {
  $('#pie').hidden = false; $('#pie-texto').textContent = C.pie.texto || '';
  if (C.pie.logo) {
    $('#pie-img').src = C.pie.logo; $('#pie-img').alt = C.pie.texto || 'Logo';
    const bl = $('#barra-logo'); bl.src = C.pie.logo; bl.alt = C.pie.texto || 'Logo'; bl.hidden = false;
    bl.onerror = () => { bl.hidden = true; }; $('#pie-img').onerror = () => { $('#pie-img').hidden = true; };
    LOGO = new Image(); LOGO.src = C.pie.logo;
  } else $('#pie-img').hidden = true;
}
mv.addEventListener('error', () => { $('#progreso').hidden=true; if (vistaActual==='3d') { cambiar('2d'); avisar('No se pudo abrir la maqueta. Puedes consultar el plano 2D.', 'mal'); }});

/* ---------- Vista 2D / 3D ---------- */
let centroPendiente=null;
let visor2d = null, overlay2d = false, PXMM = null;
function iniciar2d(){
  if (visor2d || !window.OpenSeadragon) return;
  const fuente = /\.dzi$/i.test(A.plano2d) ? A.plano2d : {type: 'image', url: A.plano2d};
  visor2d = OpenSeadragon({ element: document.getElementById('osd'), tileSources: fuente, drawer: 'canvas',
    showNavigationControl: false, maxZoomPixelRatio: 2.5, minZoomImageRatio: 0.9, visibilityRatio: 0.9,
    constrainDuringPan: true, immediateRender: false, gestureSettingsTouch: {pinchRotate: false, flickEnabled: true},
    gestureSettingsMouse: {clickToZoom: false, dblClickToZoom: true} });
  visor2d.addHandler('open', () => { PXMM = visor2d.world.getItemAt(0).getContentSize().x / H.ancho_mm; if (ultimoEN) ponerPin2d(); actualizarEscala(); pintar2d(); if(centroPendiente){centrar(...centroPendiente);centroPendiente=null;} });
  visor2d.addHandler('canvas-click', alClic2d);
  ['animation-finish','resize','open'].forEach(name=>visor2d.addHandler(name,pedirDespeje));
  visor2d.addHandler('animation', actualizarEscala); visor2d.addHandler('resize', actualizarEscala);
  visor2d.addHandler('open-failed', () => avisar(`No se pudo abrir el plano 2D «${A.plano2d}». Revisa el nombre en config.js.`, 'mal'));
}
function cambiar(v){
  vistaActual = v;
  $('#m-2d').setAttribute('aria-pressed', String(v === '2d')); $('#m-3d').setAttribute('aria-pressed', String(v === '3d'));
  $('#osd').hidden = v !== '2d'; mv.hidden = v !== '3d';
  $('#escala').hidden = v !== '2d';
  stage.classList.toggle('plano',v==='2d');
  if(window.actualizarModo) actualizarModo();
  if (v === '2d') { iniciar2d(); girarNorte(0); actualizarEscala(); }
  else { girarNorte(mv.getCameraOrbit ? mv.getCameraOrbit().theta : 0); }
}
$('#m-2d').addEventListener('click', () => cambiar('2d'));
$('#m-3d').addEventListener('click', () => cambiar('3d'));
/* ---------- Norte y escala gráfica ---------- */
// La maqueta va con x al este y z al sur: con theta = 0 la cámara mira al norte; al girar theta, el norte gira lo mismo en pantalla.
let anguloNorte = 0;
function girarNorte(rad){ anguloNorte = rad; $('#flecha-norte').style.transform = `rotate(${rad}rad)`; }
mv.addEventListener('camera-change', () => { if (vistaActual === '3d') girarNorte(mv.getCameraOrbit().theta); });
let pxPorMetro = null;
function actualizarEscala(){
  if (!visor2d || !visor2d.world.getItemAt(0)) return;
  const im = visor2d.world.getItemAt(0), P = OpenSeadragon.Point;
  const a = im.imageToViewerElementCoordinates(new P(0, 0)), b = im.imageToViewerElementCoordinates(new P(1000, 0));
  const pxImg = im.getContentSize().x / (M.E_max - M.E_min);
  pxPorMetro = (b.x - a.x) / 1000 * pxImg;
  const largo = escalaRedonda(110 / pxPorMetro);
  $('#barra-esc').style.width = `${largo * pxPorMetro}px`; $('#txt-esc').textContent = `${largo.toLocaleString('es-CO')} m`;
}
function escalaRedonda(m){ const p = Math.pow(10, Math.floor(Math.log10(m))); return [1, 2, 5, 10].map((k) => k * p).filter((v) => v <= m * 1.4).pop() || p; }

/* ---------- Del terreno (E, N) a la maqueta y al plano ---------- */
let ALT = null;
const altPromesa = new Promise((ok) => {
  const im = new Image(); im.decoding = 'async';
  im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0);
      ALT = {w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data}; } catch (e) {} ok(); };
  im.onerror = () => ok(); im.src = R.imagen;
});
function nivel(E, N){
  if (!ALT) return 0;
  const fx = (E - M.E_min) / (M.E_max - M.E_min) * (ALT.w - 1), fy = (M.N_max - N) / (M.N_max - M.N_min) * (ALT.h - 1);
  const i = Math.max(0, Math.min(ALT.w - 2, Math.floor(fx))), j = Math.max(0, Math.min(ALT.h - 2, Math.floor(fy))), a = fx - i, b = fy - j;
  const g = (ii, jj) => ALT.d[(jj * ALT.w + ii) * 4] / 255;
  return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
}
const dentro = (E, N) => E >= M.E_min && E <= M.E_max && N >= M.N_min && N <= M.N_max;
function enHoja(E, N){ return {x: M.x_mm + (E - M.E_min) / (M.E_max - M.E_min) * M.ancho_mm, y: M.y_mm + (M.N_max - N) / (M.N_max - M.N_min) * M.alto_mm}; }
function enMaqueta(E, N){ if (!dentro(E, N)) return null; const p = enHoja(E, N);
  return {x: (p.x - H.ancho_mm / 2) / 1000, y: BASE_REL + nivel(E, N) * FUERZA, z: (p.y - H.alto_mm / 2) / 1000}; }
function enPlano(E, N){ if (!dentro(E, N) || !PXMM) return null; const p = enHoja(E, N); return {x: p.x * PXMM, y: p.y * PXMM}; }
const ELIPSOIDES = {GRS80: [6378137, 1 / 298.257222101], WGS84: [6378137, 1 / 298.257223563], INTERNACIONAL: [6378388, 1 / 297]};
function aPlanas(lat, lon){
  const P = C.proyeccion, [a, f] = ELIPSOIDES[(P.elipsoide || 'GRS80').toUpperCase()] || ELIPSOIDES.GRS80, r = Math.PI / 180;
  const k0 = P.k, lat0 = P.lat_0 * r, lon0 = P.lon_0 * r, FE = P.x_0, FN = P.y_0;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), phi = lat * r, lam = lon * r;
  const Mf = (p) => a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, Cc = ep2 * Math.cos(phi) ** 2, A2 = (lam - lon0) * Math.cos(phi);
  return [FE + k0 * N * (A2 + (1 - T + Cc) * A2 ** 3 / 6 + (5 - 18 * T + T * T + 72 * Cc - 58 * ep2) * A2 ** 5 / 120),
          FN + k0 * (Mf(phi) - Mf(lat0) + N * Math.tan(phi) * (A2 * A2 / 2 + (5 - T + 9 * Cc + 4 * Cc * Cc) * A2 ** 4 / 24 + (61 - 58 * T + T * T + 600 * Cc - 330 * ep2) * A2 ** 6 / 720))];
}

/* ---------- Etiquetas 3D desde CSV de QGIS ---------- */
function leerCSV(txt){
  txt = txt.replace(/^﻿/, ''); const filas = []; let fila = [], campo = '', comillas = false;
  const sep = (txt.split('\n')[0].split(';').length > txt.split('\n')[0].split(',').length) ? ';' : ',';
  for (let i = 0; i < txt.length; i++){ const ch = txt[i];
    if (comillas){ if (ch === '"'){ if (txt[i + 1] === '"'){ campo += '"'; i++; } else comillas = false; } else campo += ch; }
    else if (ch === '"') comillas = true; else if (ch === sep){ fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r'){ if (ch === '\r' && txt[i + 1] === '\n') i++; fila.push(campo); campo = ''; if (fila.some((c) => c !== '')) filas.push(fila); fila = []; }
    else campo += ch; }
  if (campo !== '' || fila.length){ fila.push(campo); filas.push(fila); }
  return filas;
}
function crearCapa(g, color){
  const b = document.createElement('button'); b.className = 'capa'; b.type = 'button'; b.setAttribute('aria-pressed', 'true');
  b.style.setProperty('--c', color); b.dataset.grupo = g.grupo;
  b.innerHTML = '<i></i><span></span><small></small><em></em>';
  b.querySelector('span').textContent = ({'Subafloramiento de mantos > 1 m':'Mantos > 1 m','Pozos':'Pozos existentes','Alternativas de trinchera':'Alternativas de trinchera'})[g.grupo] || g.grupo;
  b.title=g.grupo;
  b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
    mv.querySelectorAll(`.et[data-grupo="${CSS.escape(g.grupo)}"]`).forEach((e) => { e.hidden = !on; }); pintar2d(); if(window.estadoCapas)estadoCapas(); pedirDespeje(); dibujarPozos3d(); });
  $('#capas').appendChild(b); $('#bloque-capas').hidden = false;
}
let nEt = 0;
async function cargarEtiquetas(){
  await altPromesa; const malos = [];
  for (const g of (C.etiquetas || [])){
    try {
      const r = await fetch(g.archivo); if (!r.ok) throw 0; const filas = leerCSV(await r.text()); const cab = filas.shift().map((c) => c.trim());
      const iX = cab.findIndex((c) => c.toUpperCase() === 'X'), iY = cab.findIndex((c) => c.toUpperCase() === 'Y'), iN = cab.indexOf(g.campo);
      if (iX < 0 || iY < 0 || iN < 0) throw 0;
      const porNombre = new Map();
      filas.forEach((f) => { const n = (f[iN] || '').trim(), E = parseFloat(f[iX]), N = parseFloat(f[iY]);
        if (!n || !isFinite(E) || !isFinite(N) || !dentro(E, N) || (ALT && nivel(E, N) < 0.3)) return; (porNombre.get(n) || porNombre.set(n, []).get(n)).push([E, N]); });
      if (!porNombre.size) throw 0;
      const color = g.color || '#c62828'; crearCapa(g, color);
      porNombre.forEach((pts, n) => {
        const mE = pts.reduce((s, p) => s + p[0], 0) / pts.length, mN = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        const [E, N] = pts.reduce((m, p) => Math.hypot(p[0] - mE, p[1] - mN) < Math.hypot(m[0] - mE, m[1] - mN) ? p : m);
        const q = enMaqueta(E, N), b = document.createElement('button');
        b.className = 'et'; b.slot = `hotspot-et-${nEt++}`; b.dataset.grupo = g.grupo; b.tabIndex = -1; b.style.setProperty('--c', color);
        if (/^#(f[0-9a-f]|e[89a-f]|ff)/i.test(color)) b.style.setProperty('--t', '#1c252b');
        b.dataset.position = `${q.x}m ${q.y + 0.003}m ${q.z}m`; b.dataset.normal = '0m 1m 0m'; b.dataset.visibilityAttribute = 'visible';
        const t = document.createElement('span'); t.textContent = n;
        if(n.startsWith('PAD1 (')){b.classList.add('principal');b.title=n;t.textContent='PAD1 · 300 m';}
        b.appendChild(t); mv.appendChild(b);
      });
    } catch (e) { malos.push(g.archivo); }
  }
  if (malos.length) avisar(`No se pudieron leer estas etiquetas: ${malos.join(', ')}. Revisa el nombre del archivo, la columna del nombre y que el CSV tenga columnas X e Y.`, 'mal');
  setTimeout(pedirDespeje, 500);
}
const ETIQUETAS_LISTAS = cargarEtiquetas();

/* ---------- Tablas de la propuesta desde CSV (config.js → tablas) ---------- */
async function cargarTablas(){
  const fmt = (v, tipo) => { v = (v || '').trim(); if (!v) return '—';
    if (/^(true|false)$/i.test(v)) return /^true$/i.test(v) ? 'Sí' : 'No';
    if (tipo === 'n' && isFinite(parseFloat(v))) return Number(v).toLocaleString('fr-FR', {maximumFractionDigits: 1});
    return v.replace(/\s*→\s*/g, '→'); };
  for (const t of (C.tablas || [])){
    try {
      const r = await fetch(t.archivo); if (!r.ok) throw 0; const filas = leerCSV(await r.text()); const cab = filas.shift().map((c) => c.trim());
      const ix = (c) => cab.indexOf(c), iK = ix(t.clave), iD = t.detalle ? ix(t.detalle) : -1;
      if (iK < 0) throw 0;
      const div = document.createElement('div'); div.className = 'bloque';
      const h = document.createElement('h2'); h.textContent = t.titulo; div.appendChild(h);
      const tb = document.createElement('table'); tb.className = 'tabla-p'; tb.style.setProperty('--c', t.color || 'var(--tinta)');
      const th = document.createElement('tr'); [[t.clave, t.encabezado || ''], ...t.columnas].forEach(([c, e, tipo]) => {
        const x = document.createElement('th'); x.textContent = e; if (tipo === 'n') x.className = 'n'; th.appendChild(x); });
      const thead = document.createElement('thead'); thead.appendChild(th); tb.appendChild(thead);
      const body = document.createElement('tbody');
      filas.forEach((f) => { if (!(f[iK] || '').trim()) return;
        const tr = document.createElement('tr'); const td0 = document.createElement('td'); td0.className = 'id';
        td0.innerHTML = '<i></i>'; td0.append((t.prefijo || '') + f[iK].trim()); tr.appendChild(td0);
        t.columnas.forEach(([c, e, tipo]) => { const td = document.createElement('td'); td.textContent = fmt(f[ix(c)], tipo); if (tipo === 'n') td.className = 'n'; tr.appendChild(td); });
        body.appendChild(tr);
        if (iD >= 0 && (f[iD] || '').trim()){ const d = document.createElement('tr'); d.className = 'det'; const td = document.createElement('td');
          td.colSpan = t.columnas.length + 1; td.textContent = (t.detalle_prefijo || '') + f[iD].trim().split(/\s+/).join(' · '); d.appendChild(td); body.appendChild(d); }
        else tr.querySelectorAll('td').forEach((td) => td.style.borderBottom = '1px solid var(--linea-suave)');
      });
      tb.appendChild(body); div.appendChild(tb);
      if (t.nota){ const p = document.createElement('p'); p.className = 'tabla-nota'; p.textContent = t.nota; div.appendChild(p); }
      $('#tablas').appendChild(div);
    } catch (e) { avisar(`No se pudo leer la tabla «${t.archivo}». Revisa el nombre del archivo y la columna «${t.clave}».`, 'mal'); }
  }
}
cargarTablas();
let despejePendiente = false;
function despejar(){
  despejePendiente = false; const cajas = [];
  if(vistaActual==='2d'){if(window.despejar2d)despejar2d();return;}
  const lista = [...mv.querySelectorAll('.et')].filter((e) => !e.hidden && e.hasAttribute('data-visible'));
  const prioridad=e=>e.classList.contains('elegido')?2:e.classList.contains('principal')?1:0;
  lista.sort((a,b)=>prioridad(b)-prioridad(a));
  lista.forEach((e) => e.classList.remove('sin-texto'));
  for(const el of lista){
    const {left:x,top:y}=el.getBoundingClientRect();
    cajas.push({left:x-4,right:x+4,top:y-4,bottom:y+4});
  }
  cajas.push(...['.herr','.modos','#presets'].map(q=>$(q).getBoundingClientRect()));
  for (const e of lista){ const r = e.querySelector('span').getBoundingClientRect(); if (!r.width) continue;
    if (!prioridad(e) && cajas.some((c) => !(r.right + 2 < c.left || r.left - 2 > c.right || r.bottom + 2 < c.top || r.top - 2 > c.bottom))) e.classList.add('sin-texto'); else cajas.push(r); }
}
function pedirDespeje(){ if (!despejePendiente){ despejePendiente = true; requestAnimationFrame(() => requestAnimationFrame(despejar)); } }
mv.addEventListener('camera-change', pedirDespeje); mv.addEventListener('load', () => setTimeout(pedirDespeje, 300));
addEventListener('resize', pedirDespeje);

/* ---------- Pantalla completa ---------- */
const btnFull = $('#btn-full');
function marcarFull(on){
  stage.classList.toggle('full', on); document.body.classList.toggle('bloqueo', on);
  btnFull.setAttribute('aria-pressed', String(on)); btnFull.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
  $('#ico-full').innerHTML = on ? '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>' : '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>';
  mv.setAttribute('touch-action', 'none');
  setTimeout(() => { pedirDespeje(); actualizarEscala(); }, 200);
}
btnFull.addEventListener('click', async () => {
  const on = !stage.classList.contains('full'); marcarFull(on);
  try { if (on && stage.requestFullscreen) await stage.requestFullscreen({navigationUI: 'hide'});
        else if (!on && document.fullscreenElement) await document.exitFullscreen(); } catch (e) {}
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && stage.classList.contains('full')) marcarFull(false); });
function salirDeFull(){ if (stage.classList.contains('full')) marcarFull(false); if (document.fullscreenElement) { try { document.exitFullscreen().catch(() => {}); } catch (e) {} } }

/* ---------- GPS ---------- */
let posModelo = null, posPlano = null, ultimoEN = null, vigilancia = null;
function ponerPin2d(){
  if (!visor2d || !visor2d.world.getItemAt(0)) return;
  if (ultimoEN) posPlano = enPlano(...ultimoEN);
  const el = $('#yo2d');
  if (!posPlano){ if (overlay2d){ visor2d.removeOverlay(el); overlay2d = false; } el.hidden = true; return; }
  const p = visor2d.viewport.imageToViewportCoordinates(posPlano.x, posPlano.y); el.hidden = false;
  if (overlay2d) visor2d.updateOverlay(el, p, OpenSeadragon.Placement.CENTER);
  else { visor2d.addOverlay({element: el, location: p, placement: OpenSeadragon.Placement.CENTER}); overlay2d = true; }
}
function distanciaKm(E, N){ const dx = Math.max(M.E_min - E, 0, E - M.E_max), dy = Math.max(M.N_min - N, 0, N - M.N_max); return Math.hypot(dx, dy) / 1000; }
function alPosicion(p){
  const [E, N] = aPlanas(p.coords.latitude, p.coords.longitude); ultimoEN = [E, N];
  const prec = Math.round(p.coords.accuracy || 0);
  posModelo = enMaqueta(E, N); posPlano = enPlano(E, N);
  if (posModelo && mv.updateHotspot){ mv.updateHotspot({name: 'hotspot-yo', position: `${posModelo.x}m ${posModelo.y + 0.002}m ${posModelo.z}m`}); $('#yo').hidden = false; }
  else $('#yo').hidden = true;
  ponerPin2d();
  if (dentro(E, N)) avisar(`Usted está aquí: E ${Math.round(E).toLocaleString('es-CO')}, N ${Math.round(N).toLocaleString('es-CO')} (±${prec} m).`, 'ok');
  else avisar(`Estás fuera del área del plano, a unos ${distanciaKm(E, N).toFixed(1).replace('.', ',')} km del borde.`);
  if (window.__pinAR) window.__pinAR();
}
function alError(e){ if(e.code===1)gps(false); avisar(e.code === 1 ? 'Para marcar tu ubicación, permite el acceso a la ubicación en el navegador.' : 'Todavía no hay señal de GPS. Si estás bajo techo, sal al aire libre.'); }

async function gps(on){
  $('#btn-gps').setAttribute('aria-pressed', String(on)); $('#xr-gps').setAttribute('aria-pressed', String(on));
  if (!on){ if (vigilancia !== null) navigator.geolocation.clearWatch(vigilancia); vigilancia = null; posModelo = null; posPlano = null; ultimoEN = null;
    $('#yo').hidden = true; ponerPin2d(); if (window.__pinAR) window.__pinAR(); avisar('Ubicación desactivada.'); return; }
  await altPromesa;
  if ($('#btn-gps').getAttribute('aria-pressed') !== 'true')return;
  if (!('geolocation' in navigator)){ gps(false); avisar('Este navegador no permite usar la ubicación.'); return; }
  avisar('Buscando tu posición con el GPS…');
  vigilancia = navigator.geolocation.watchPosition(alPosicion, alError, {enableHighAccuracy: true, maximumAge: 5000, timeout: 30000});
}
$('#btn-gps').addEventListener('click', () => gps($('#btn-gps').getAttribute('aria-pressed') !== 'true'));
$('#xr-gps').addEventListener('click', () => gps($('#xr-gps').getAttribute('aria-pressed') !== 'true'));

/* ---------- Realidad aumentada ---------- */
function cargarScript(src, attrs){ return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src;
  Object.entries(attrs || {}).forEach(([k, v]) => s.setAttribute(k, v)); s.onload = ok; s.onerror = mal; document.head.appendChild(s); }); }
async function cargarMotor(){
  if (!window.THREE){ await cargarScript('lib/three/three.min.js'); await cargarScript('lib/three/GLTFLoader.js'); }
  if (!window.XR8){
    await new Promise((ok, mal) => { window.addEventListener('xrloaded', ok, {once: true});
      cargarScript('lib/8thwall/xr.js', {'data-preload-chunks': 'slam'}).catch(mal); setTimeout(() => mal(new Error('tiempo')), 60000); });
  }
  if (XR8.loadChunk) { try { await XR8.loadChunk('slam'); } catch (e) {} }
}
const estado = $('#estado');
let enRA = false;
function escenaRA(){
  let soporte = null, colocado = false, listo = false, pin = null;
  function colocar(p, cam){ soporte.position.set(p.x, 0.004, p.z);
    soporte.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z); soporte.visible = true; colocado = true;
    estado.textContent = `Maqueta a ${TAM}. Toca el piso para moverla; arrastra un dedo para girarla.`; }
  window.__pinAR = () => { if (!pin) return; pin.visible = !!posModelo; if (posModelo) pin.position.set(posModelo.x, posModelo.y, posModelo.z); };
  return {
    name: 'maqueta-plano',
    onStart: () => {
      const {scene, camera, renderer} = XR8.Threejs.xrScene();
      renderer.outputEncoding = THREE.sRGBEncoding;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x7d776c, 0.55));
      const sol = new THREE.DirectionalLight(0xfff6e8, 0.6); sol.position.set(-1, 3, 1.5); scene.add(sol);
      camera.position.set(0, 1.4, 0);
      XR8.XrController.updateCameraProjectionMatrix({origin: camera.position, facing: camera.quaternion});
      soporte = new THREE.Group(); soporte.visible = false; scene.add(soporte);
      const sombra = new THREE.Mesh(new THREE.PlaneGeometry(H.ancho_mm / 1000 + 0.08, H.alto_mm / 1000 + 0.08), new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false}));
      sombra.rotation.x = -Math.PI / 2; sombra.position.y = -0.0035; soporte.add(sombra);
      pin = new THREE.Group();
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.035, 8), new THREE.MeshBasicMaterial({color: 0xffffff}));
      palo.position.y = 0.0175; pin.add(palo);
      const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.007, 16, 12), new THREE.MeshBasicMaterial({color: 0xd2382b}));
      cabeza.position.y = 0.037; pin.add(cabeza); pin.visible = false; soporte.add(pin); window.__pinAR();
      estado.textContent = 'Cargando la maqueta…';
      new THREE.GLTFLoader().load(A.modelo, (g) => { soporte.add(g.scene); if (!colocado) estado.textContent = 'Apunta al piso y mueve el celular despacio de lado a lado…'; },
        undefined, () => { estado.textContent = 'No se pudo cargar la maqueta.'; });
      const piso = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), rayo = new THREE.Raycaster(), v = new THREE.Vector2();
      const lienzo = $('#camerafeed'); let x0 = null, giro0 = 0, movio = false;
      lienzo.ontouchstart = (e) => { if (e.touches.length === 1){ x0 = e.touches[0].clientX; giro0 = soporte.rotation.y; movio = false; } };
      lienzo.ontouchmove = (e) => { if (x0 !== null && colocado){ const dx = e.touches[0].clientX - x0; if (Math.abs(dx) > 8) movio = true; soporte.rotation.y = giro0 + dx * 0.01; } };
      lienzo.ontouchend = (e) => { const t = e.changedTouches[0], fue = movio; x0 = null; if (fue) return;
        v.set((t.clientX / innerWidth) * 2 - 1, -(t.clientY / innerHeight) * 2 + 1); rayo.setFromCamera(v, camera);
        const p = new THREE.Vector3(); if (rayo.ray.intersectPlane(piso, p)) colocar(p, camera); };
    },
    onUpdate: ({processCpuResult}) => {
      const r = processCpuResult && processCpuResult.reality; if (!r) return;
      if (r.trackingStatus === 'NORMAL' && !listo){ listo = true;
        if (!colocado){ const {camera} = XR8.Threejs.xrScene(); const d = new THREE.Vector3(); camera.getWorldDirection(d); d.y = 0; d.normalize();
          const p = camera.position.clone().addScaledVector(d, 1.2); colocar(p, camera); } }
    },
    onCameraStatusChange: (ev) => { if (ev.status === 'failed') estado.textContent = 'No se pudo abrir la cámara. Revisa los permisos del navegador.'; },
  };
}
function ajustarLienzo(){ const c = $('#camerafeed'), dpr = Math.min(devicePixelRatio || 1, 2); c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr); }
async function raNavegador(){
  const permisos = [];
  if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) permisos.push(DeviceMotionEvent.requestPermission().catch(() => {}));
  if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) permisos.push(DeviceOrientationEvent.requestPermission().catch(() => {}));
  salirDeFull();
  $('#xr').hidden = false; document.body.classList.add('bloqueo'); estado.textContent = 'Cargando el motor de realidad aumentada…';
  await Promise.all(permisos);
  try { await cargarMotor(); } catch (e) { estado.textContent = 'No se pudo cargar el motor de realidad aumentada. Revisa la conexión.'; return; }
  mv.removeAttribute('src');
  ajustarLienzo(); addEventListener('resize', ajustarLienzo);
  XR8.XrController.configure({scale: 'absolute'});
  XR8.addCameraPipelineModules([XR8.XrController.pipelineModule(), XR8.GlTextureRenderer.pipelineModule(), XR8.Threejs.pipelineModule(), escenaRA()]);
  XR8.run({canvas: $('#camerafeed')}); enRA = true;
  setTimeout(() => { if (enRA && /Apunta|Cargando/.test(estado.textContent)) estado.textContent = 'Si la maqueta no aparece, sigue moviendo el celular o toca el piso para colocarla.'; }, 15000);
}
$('#xr-salir').addEventListener('click', () => {
  if (window.XR8 && enRA){ XR8.stop(); XR8.clearCameraPipelineModules(); }
  enRA = false; window.__pinAR = null; removeEventListener('resize', ajustarLienzo);
  $('#xr').hidden = true; document.body.classList.remove('bloqueo'); mv.setAttribute('src', A.modelo);
});
const ES_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let XR_NATIVO = false;
if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-ar').then((v) => { XR_NATIVO = v; }).catch(() => {});
$('#btn-ra').addEventListener('click', () => {
  registrar('realidad aumentada');
  if (MODO === 'auto' && (ES_IOS || XR_NATIVO) && mv.canActivateAR) { salirDeFull(); mv.activateAR(); return; }
  raNavegador();
});
if (ES_IOS && A.modelo_iphone) $('#dl-usdz').hidden = false;
// El botón de realidad aumentada solo tiene sentido en celulares y tabletas
if (ES_IOS || navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches) $('#btn-ra').hidden = false;

/* ---------- Modo anotación ---------- */
const lz = $('#lz'), cx = lz.getContext('2d'), zona = $('#an-zona'), cajaTexto = $('#lz-texto');
let fondo = null, trazos = [], actual = null, herramienta = 'lapiz', color = '#d32f2f', grosor = 6, vistaCapturada = '3d', nortePeso = 0, metrosPorPx = null;
function ajustarLienzoAn(){
  if (!fondo) return;
  const W = zona.clientWidth - 24, Hh = zona.clientHeight - 24, k = Math.min(W / fondo.width, Hh / fondo.height, 1.5);
  lz.style.width = `${Math.floor(fondo.width * k)}px`; lz.style.height = `${Math.floor(fondo.height * k)}px`;
}
const razon = () => lz.width / lz.getBoundingClientRect().width;
function aLienzo(e){ const r = lz.getBoundingClientRect(), k = lz.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; }
function dibujar(t, c = cx){
  c.save(); c.strokeStyle = c.fillStyle = t.c; c.lineWidth = t.w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.shadowColor = t.c === '#ffffff' ? 'rgb(0 0 0 / .6)' : 'rgb(255 255 255 / .85)'; c.shadowBlur = t.w * 0.9;
  if (t.t === 'lapiz'){ c.beginPath(); t.p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); if (t.p.length === 1) c.lineTo(t.p[0][0] + 0.1, t.p[0][1]); c.stroke(); }
  else if (t.t === 'flecha'){ const [x0, y0] = t.a, [x1, y1] = t.b, ang = Math.atan2(y1 - y0, x1 - x0), L = t.w * 4.5;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - L * Math.cos(ang - 0.45), y1 - L * Math.sin(ang - 0.45)); c.lineTo(x1 - L * Math.cos(ang + 0.45), y1 - L * Math.sin(ang + 0.45)); c.closePath(); c.fill(); }
  else if (t.t === 'circulo'){ const [x0, y0] = t.a, [x1, y1] = t.b; c.beginPath(); c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2 + 0.1, Math.abs(y1 - y0) / 2 + 0.1, 0, 0, 2 * Math.PI); c.stroke(); }
  else if (t.t === 'texto'){ c.font = `600 ${t.s}px "IBM Plex Sans", system-ui, sans-serif`; c.textBaseline = 'middle';
    c.shadowBlur = 0; c.lineWidth = t.s * 0.22; c.strokeStyle = t.c === '#ffffff' ? '#1c252b' : '#ffffff'; c.strokeText(t.txt, t.x, t.y); c.fillText(t.txt, t.x, t.y); }
  c.restore();
}
function redibujar(){ cx.clearRect(0, 0, lz.width, lz.height); if (fondo) cx.drawImage(fondo, 0, 0); trazos.forEach((t) => dibujar(t)); if (actual) dibujar(actual); }
lz.addEventListener('pointerdown', (e) => {
  if (herramienta === 'texto') return;
  e.preventDefault(); lz.setPointerCapture(e.pointerId); const p = aLienzo(e), w = grosor * razon();
  actual = herramienta === 'lapiz' ? {t: 'lapiz', c: color, w, p: [p]} : {t: herramienta, c: color, w, a: p, b: p}; redibujar();
});
lz.addEventListener('pointermove', (e) => { if (!actual) return; const p = aLienzo(e); if (actual.t === 'lapiz') actual.p.push(p); else actual.b = p; redibujar(); });
function terminarTrazo(){ if (!actual) return; trazos.push(actual); actual = null; redibujar(); }
lz.addEventListener('pointerup', terminarTrazo); lz.addEventListener('pointercancel', terminarTrazo);
let textoEn = null;
lz.addEventListener('click', (e) => {
  if (herramienta !== 'texto') return;
  const r = lz.getBoundingClientRect(), z = zona.getBoundingClientRect(); textoEn = aLienzo(e);
  cajaTexto.hidden = false; cajaTexto.value = ''; cajaTexto.style.left = `${e.clientX - z.left}px`; cajaTexto.style.top = `${e.clientY - z.top - 18}px`;
  cajaTexto.style.color = color; cajaTexto.focus();
});
function fijarTexto(){ if (cajaTexto.hidden) return; const s = cajaTexto.value.trim(); cajaTexto.hidden = true;
  if (s && textoEn) { trazos.push({t: 'texto', c: color, s: 22 * razon(), x: textoEn[0], y: textoEn[1], txt: s}); redibujar(); } textoEn = null; }
cajaTexto.addEventListener('keydown', (e) => { if (e.key === 'Enter') fijarTexto(); if (e.key === 'Escape') { cajaTexto.hidden = true; textoEn = null; } });
cajaTexto.addEventListener('blur', fijarTexto);
document.querySelectorAll('.herr-an[data-h]').forEach((b) => b.addEventListener('click', () => {
  herramienta = b.dataset.h; document.querySelectorAll('.herr-an[data-h]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));
document.querySelectorAll('.color').forEach((b) => b.addEventListener('click', () => {
  color = b.dataset.c; document.querySelectorAll('.color').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));
document.querySelectorAll('.herr-an[data-g]').forEach((b) => b.addEventListener('click', () => {
  grosor = +b.dataset.g; document.querySelectorAll('.herr-an[data-g]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));
$('#an-deshacer').addEventListener('click', () => { trazos.pop(); redibujar(); });
$('#an-limpiar').addEventListener('click', () => { trazos = []; redibujar(); });

async function capturar(){
  if (vistaActual === '2d' && visor2d && visor2d.drawer && visor2d.drawer.canvas) {
    const src = visor2d.drawer.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.fillStyle = '#f4f6f7'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0); dibujarMarcas(x, src.width / $('#osd').clientWidth);
    if(window.anotarMedida) anotarMedida(x,src.width/$('#osd').clientWidth);
    metrosPorPx = pxPorMetro ? 1 / (pxPorMetro * (src.width / $('#osd').clientWidth)) : null; return c;
  }
  metrosPorPx = null;
  const blob = await mv.toBlob({mimeType: 'image/png', idealAspect: false});
  const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d'); x.fillStyle = getComputedStyle(stage).backgroundColor; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0); dibujarMarcas(x, bmp.width / mv.clientWidth); return c;
}
async function abrirAnotacion(){
  try {
    avisar('Preparando la vista para anotar…');
    fondo = await capturar(); vistaCapturada = vistaActual; nortePeso = vistaActual === '3d' ? anguloNorte : 0;
    salirDeFull();
    lz.width = fondo.width; lz.height = fondo.height; trazos = []; actual = null;
    $('#anota').hidden = false; document.body.classList.add('bloqueo');
    requestAnimationFrame(() => { ajustarLienzoAn(); redibujar(); });
    avisar('Vista lista para anotar.');
    if (navigator.canShare && navigator.canShare({files: [new File([''], 'a.png', {type: 'image/png'})]})) $('#an-compartir').hidden = false;
  } catch (e) { avisar('No se pudo capturar la vista. Espera a que la maqueta termine de cargar e inténtalo de nuevo.', 'mal'); }
}
$('#btn-anotar').addEventListener('click', abrirAnotacion);
$('#an-cerrar').addEventListener('click', () => { $('#anota').hidden = true; document.body.classList.remove('bloqueo'); cajaTexto.hidden = true; });
addEventListener('resize', () => { if (!$('#anota').hidden) ajustarLienzoAn(); });

function flechaNorte(x, cxN, cyN, r, ang){
  x.save(); x.translate(cxN, cyN);
  x.fillStyle = '#ffffff'; x.strokeStyle = '#1c252b'; x.lineWidth = r * 0.05; x.beginPath(); x.arc(0, 0, r, 0, 2 * Math.PI); x.fill(); x.stroke();
  x.rotate(ang); x.fillStyle = '#1c252b';
  x.beginPath(); x.moveTo(0, -r * 0.8); x.lineTo(r * 0.33, r * 0.2); x.lineTo(0, 0); x.lineTo(-r * 0.33, r * 0.2); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(0, 0); x.lineTo(r * 0.33, r * 0.2); x.lineTo(0, r * 0.8); x.lineTo(-r * 0.33, r * 0.2); x.closePath(); x.lineWidth = r * 0.04; x.stroke();
  x.rotate(-ang); x.font = `600 ${r * 0.42}px "IBM Plex Sans Condensed", system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const lx = Math.sin(ang) * r * 1.35, ly = -Math.cos(ang) * r * 1.35; x.lineWidth = r * 0.12; x.strokeStyle = '#fff'; x.strokeText('N', lx, ly); x.fillText('N', lx, ly);
  x.restore();
}
function partir(x, txt, ancho){ const pal = txt.split(/\s+/), lin = []; let l = '';
  pal.forEach((p) => { const t = l ? l + ' ' + p : p; if (x.measureText(t).width > ancho && l) { lin.push(l); l = p; } else l = t; }); if (l) lin.push(l); return lin; }
function componer(){
  const W = fondo.width, u = W / 1000, banda = Math.round(Math.max(150, 150 * u)), c = document.createElement('canvas');
  c.width = W; c.height = fondo.height + banda; const x = c.getContext('2d');
  x.drawImage(lz, 0, 0);
  // Marco y norte sobre la vista
  x.strokeStyle = 'rgb(28 37 43 / .45)'; x.lineWidth = Math.max(1, 1.2 * u); x.strokeRect(10 * u, 10 * u, W - 20 * u, fondo.height - 20 * u);
  flechaNorte(x, 52 * u, 58 * u, 26 * u, nortePeso);
  if (vistaCapturada === '2d' && metrosPorPx){
    const largo = escalaRedonda(140 * u * metrosPorPx), px = largo / metrosPorPx, x0 = 26 * u, y0 = fondo.height - 30 * u;
    x.fillStyle = 'rgb(255 255 255 / .92)'; x.fillRect(x0 - 8 * u, y0 - 30 * u, px + 16 * u, 44 * u);
    x.fillStyle = '#1c252b'; x.fillRect(x0, y0 - 8 * u, px / 2, 8 * u); x.strokeStyle = '#1c252b'; x.lineWidth = 1.2 * u; x.strokeRect(x0, y0 - 8 * u, px, 8 * u);
    x.font = `500 ${13 * u}px "IBM Plex Sans", system-ui`; x.textBaseline = 'alphabetic'; x.fillText(`0`, x0 - 3 * u, y0 - 14 * u); x.textAlign = 'right'; x.fillText(`${largo.toLocaleString('es-CO')} m`, x0 + px + 4 * u, y0 - 14 * u); x.textAlign = 'left';
  }
  // Rótulo inferior
  const y = fondo.height; x.fillStyle = '#ffffff'; x.fillRect(0, y, W, banda);
  x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--azul').trim() || '#0959a8'; x.fillRect(0, y, W, 5 * u);
  x.strokeStyle = '#c4cdd3'; x.lineWidth = Math.max(1, u);
  const pad = 22 * u, col1 = W * 0.2, col3 = W * 0.27; let xx = pad;
  if (LOGO && LOGO.complete && LOGO.naturalWidth){ const h = banda * 0.42, w = Math.min(col1 - 2 * pad, LOGO.naturalWidth * h / LOGO.naturalHeight);
    x.drawImage(LOGO, xx, y + (banda - w * LOGO.naturalHeight / LOGO.naturalWidth) / 2, w, w * LOGO.naturalHeight / LOGO.naturalWidth); }
  x.beginPath(); x.moveTo(col1, y + 18 * u); x.lineTo(col1, y + banda - 16 * u); x.moveTo(W - col3, y + 18 * u); x.lineTo(W - col3, y + banda - 16 * u); x.stroke();
  xx = col1 + pad; const anchoCentro = W - col3 - col1 - 2 * pad;
  x.fillStyle = '#1c252b'; x.textBaseline = 'top'; x.font = `600 ${24 * u}px "IBM Plex Sans Condensed", system-ui`; x.fillText(C.titulo, xx, y + 22 * u, anchoCentro);
  x.fillStyle = '#56626b'; x.font = `400 ${14 * u}px "IBM Plex Sans", system-ui`; x.fillText(C.subtitulo || '', xx, y + 54 * u, anchoCentro);
  const nota = $('#an-nota').value.trim();
  if (nota){ x.fillStyle = '#1c252b'; x.font = `500 ${16 * u}px "IBM Plex Sans", system-ui`; partir(x, `Nota: ${nota}`, anchoCentro).slice(0, 3).forEach((l, i) => x.fillText(l, xx, y + 82 * u + i * 21 * u)); }
  const ahora = new Date(), fecha = ahora.toLocaleDateString('es-CO', {day: 'numeric', month: 'long', year: 'numeric'}), hora = ahora.toLocaleTimeString('es-CO', {hour: '2-digit', minute: '2-digit'});
  xx = W - col3 + pad; x.textBaseline = 'top';
  const filas = [['Fecha', `${fecha}, ${hora}`], ['Vista', vistaCapturada === '2d' ? 'Plano 2D, norte arriba' : 'Maqueta 3D en perspectiva, sin escala'], ['Elaboró', (C.elaboro && C.elaboro.nombre) || ''], ['Revisó', REVISOR ? [REVISOR.nombre, REVISOR.entidad].filter(Boolean).join(', ') : '']].filter(([k, v]) => v);
  filas.forEach(([k, v], i) => { const yy = y + 16 * u + i * 33 * u; x.fillStyle = '#56626b'; x.font = `400 ${12 * u}px "IBM Plex Sans", system-ui`; x.fillText(k, xx, yy);
    x.fillStyle = '#1c252b'; x.font = `500 ${14 * u}px "IBM Plex Sans", system-ui`; x.fillText(v, xx, yy + 15 * u, col3 - 2 * pad); });
  return c;
}
function nombreArchivo(){ const d = new Date(), z = (n) => String(n).padStart(2, '0');
  const base = (C.titulo || 'vista').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `${base}_anotacion_${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.png`; }
const aBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
$('#an-descargar').addEventListener('click', async () => { fijarTexto(); registrar('anotación descargada', {nota: $('#an-nota').value.trim(), vista: vistaCapturada}); const b = await aBlob(componer()), u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = nombreArchivo(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); });
$('#an-compartir').addEventListener('click', async () => { fijarTexto(); registrar('anotación compartida', {nota: $('#an-nota').value.trim(), vista: vistaCapturada}); const b = await aBlob(componer()), f = new File([b], nombreArchivo(), {type: 'image/png'});
  try { await navigator.share({files: [f], title: C.titulo, text: $('#an-nota').value.trim() || C.titulo}); } catch (e) {} });
$('#an-imprimir').addEventListener('click', async () => { fijarTexto(); registrar('anotación impresa', {nota: $('#an-nota').value.trim(), vista: vistaCapturada}); const b = await aBlob(componer()), u = URL.createObjectURL(b), img = $('#imp-img');
  img.onload = () => { document.body.classList.add('imprimiendo'); setTimeout(() => { window.print(); document.body.classList.remove('imprimiendo'); URL.revokeObjectURL(u); }, 100); }; img.src = u; });


/* ---------- Registro de quién revisa (opcional: config.js → registro.url) ---------- */
let trasNombre=null;
const REG = Object.assign({}, C.registro || {}), CLAVE = 'vidalrb3-revisor', COLA = 'vidalrb3-registro-pendiente';
if (!REG.url && C.servicio && C.servicio.url) REG.url = C.servicio.url;
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let REVISOR = leer(CLAVE, null);
const SESION = (() => { try { let s = sessionStorage.getItem('vidalrb3-sesion'); if (!s) { s = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('vidalrb3-sesion', s); } return s; }
  catch (e) { return Math.random().toString(36).slice(2, 10); } })();
function equipo(){
  const ua = navigator.userAgent;
  const tipo = /iPad|Tablet/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'tableta' : (/Mobi|Android|iPhone/i.test(ua) ? 'celular' : 'computador');
  const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'otro';
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'otro';
  return {tipo, so, nav};
}
function registrar(evento, extra){
  if (!REG.url) return;
  const e = equipo(), ahora = new Date();
  const fila = Object.assign({proyecto: C.titulo, evento, nombre: REVISOR ? REVISOR.nombre : '', entidad: REVISOR ? REVISOR.entidad : '',
    fecha: ahora.toISOString(), fecha_local: ahora.toLocaleString('es-CO'), vista: vistaActual === '2d' ? 'plano 2D' : 'maqueta 3D', nota: '',
    dispositivo: `${e.tipo} · ${e.so}`, navegador: e.nav, pantalla: `${screen.width}×${screen.height}`,
    zona: (Intl.DateTimeFormat().resolvedOptions().timeZone) || '', sesion: SESION, pagina: location.href.split('#')[0], sin_internet: !navigator.onLine}, extra || {});
  if (fila.vista === '2d') fila.vista = 'plano 2D'; else if (fila.vista === '3d') fila.vista = 'maqueta 3D';
  const cola = leer(COLA, []); cola.push(fila); guardar(COLA, cola.slice(-300)); enviarCola();
}
let enviando = false;
async function enviarCola(){
  if (!REG.url || enviando || !navigator.onLine) return;
  enviando = true;
  try {
    let cola = leer(COLA, []);
    while (cola.length) {
      // text/plain evita la consulta previa de CORS; Google Apps Script lee el JSON del cuerpo
      await fetch(REG.url, {method: 'POST', mode: 'no-cors', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(cola[0])});
      cola.shift(); guardar(COLA, cola);
    }
  } catch (e) {} finally { enviando = false; }
}
addEventListener('online', enviarCola);
function mostrarRevisor(){
  $('#bloque-revisor').hidden = !REVISOR; $('#perfil span').textContent=REVISOR?REVISOR.nombre:'Revisor';
  if (REVISOR) $('#revisor-nombre').textContent = [REVISOR.nombre, REVISOR.entidad].filter(Boolean).join(' · ');
}
function pedirNombre(){
  if (C.pie && C.pie.logo) { $('#q-logo').src = C.pie.logo; $('#q-logo').hidden = false; }
  if (REVISOR) { $('#q-nombre').value = REVISOR.nombre || ''; $('#q-entidad').value = REVISOR.entidad || ''; }
  $('#quien').hidden = false; document.body.classList.add('bloqueo'); setTimeout(() => $('#q-nombre').focus(), 50);
}
$('#q-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const nombre = $('#q-nombre').value.replace(/\s+/g, ' ').trim(), entidad = $('#q-entidad').value.replace(/\s+/g, ' ').trim();
  if (!nombre) { $('#q-nombre').focus(); return; }
  const cambio = REVISOR && REVISOR.nombre !== nombre;
  REVISOR = {nombre, entidad}; guardar(CLAVE, REVISOR);
  $('#quien').hidden = true; document.body.classList.remove('bloqueo'); mostrarRevisor();
  registrar(cambio ? 'cambio de revisor' : 'entrada'); const despues=trasNombre; trasNombre=null; if(despues)despues();
  try { sessionStorage.setItem('vidalrb3-entrada', '1'); } catch (e) {}
});
$('#btn-revisor').addEventListener('click', pedirNombre);
if (REG.pedir_nombre !== false && !REVISOR) pedirNombre();
else {
  mostrarRevisor();
  let ya = false; try { ya = sessionStorage.getItem('vidalrb3-entrada') === '1'; sessionStorage.setItem('vidalrb3-entrada', '1'); } catch (e) {}
  if (!ya) registrar('entrada');
}
enviarCola();

/* ---------- Sin internet ---------- */
const btnOff = $('#btn-offline'), MARCA = `vidalrb3-marca-v${C.version}`;
function marcarGuardado(fechaIso){
  const f = fechaIso ? new Date(fechaIso).toLocaleDateString('es-CO', {day: 'numeric', month: 'short'}) : '';
  btnOff.textContent = `Guardado${f ? ' el ' + f : ''}: disponible sin internet ✓`; btnOff.disabled = true;
}
async function revisarGuardado(){ try { const r = await caches.match(MARCA); if (r) marcarGuardado(await r.text()); } catch (e) {} }
if ('serviceWorker' in navigator && 'caches' in window && location.protocol !== 'file:'){
  navigator.serviceWorker.register('sw.js').catch(() => {});
  revisarGuardado(); navigator.serviceWorker.ready.then(() => setTimeout(revisarGuardado, 800));
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'guardado'){ marcarGuardado(new Date().toISOString()); avisar('Listo. La próxima vez esta página abre aunque no tengas conexión.', 'ok'); }
    if (typeof e.data === 'string' && e.data.startsWith('error')){ btnOff.disabled = false; btnOff.textContent = 'Guardar para usar sin internet';
      const det = e.data.slice(6); avisar(det && !/fetch|network/i.test(det) ? `No se pudo guardar: faltan estos archivos: ${det}.` : 'No se pudo guardar todo. Inténtalo de nuevo con buena conexión.', 'mal'); }
  });
  btnOff.addEventListener('click', async () => {
    btnOff.disabled = true; btnOff.textContent = 'Guardando… (puede tardar unos minutos, no cierres la página)';
    try {const reg = await Promise.race([navigator.serviceWorker.ready,new Promise((_,f)=>setTimeout(()=>f(Error()),8000))]); reg.active.postMessage('guardarTodo');}
    catch {btnOff.disabled=false;btnOff.textContent='Guardar para usar sin internet';avisar('No se pudo activar el modo sin conexión. Recarga la página.','mal');}
  });
} else { btnOff.hidden = true; }
let pedidoInstalar = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; $('#btn-instalar').hidden = false; });
$('#btn-instalar').addEventListener('click', async () => { if (!pedidoInstalar) return; pedidoInstalar.prompt();
  const r = await pedidoInstalar.userChoice; pedidoInstalar = null; $('#btn-instalar').hidden = true;
  if (r.outcome === 'accepted') avisar('Listo: abre el visor desde el ícono de tu pantalla principal, también sin internet.', 'ok'); });

/* ---------- Puntos editables: hoja de Google compartida (config.js → servicio, capas_editables) ---------- */
const SRV = (C.servicio && C.servicio.url) || '';
const CAPAS_ED = C.capas_editables || [];
const LS_PUNTOS = 'vidalrb3-puntos', SS_CLAVE = 'vidalrb3-clave-edicion';
let DATOS = {}, ORIGEN = {tipo: '', fecha: ''}, EDITANDO = false, eligiendo = null;
let CLAVE_ED = (() => { try { return sessionStorage.getItem(SS_CLAVE) || ''; } catch (e) { return ''; } })();
const num = (v) => { const t = String(v === undefined || v === null ? '' : v).trim().replace(/\s/g, '');
  if (t === '') return NaN; return /^-?\d+,\d+$/.test(t) ? parseFloat(t.replace(',', '.')) : Number(t); };
const plantilla = (t, f) => t.replace(/\{(\w+)\}/g, (_, k) => String(f[k] === undefined ? '' : f[k]).trim());
const crear = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const sino = (v) => /^(true|s[ií]|si|yes|1|verdadero)$/i.test(String(v).trim()) ? 'True' : /^(false|no|0|falso)$/i.test(String(v).trim()) ? 'False' : String(v || '').trim();
const fechaCorta = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('es-CO', {day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}); };
const r1 = (v) => Math.round(v * 100) / 100;
function normalizarFila(k, f){ const o = {}; k.campos.forEach(([c, , tipo]) => { let v = f[c] === undefined || f[c] === null ? '' : String(f[c]).trim();
  if (tipo === 'sino' && v) v = sino(v); if (tipo === 'n' && v && isFinite(num(v))) v = String(num(v)); o[c] = v; }); return o; }
function ponerDatos(d){ DATOS = {}; CAPAS_ED.forEach((k) => { DATOS[k.id] = (d[k.id] || []).map((f) => normalizarFila(k, f)).filter((f) => f[k.clave]); }); }

async function cargarPuntos(){
  await altPromesa; try { await ETIQUETAS_LISTAS; } catch (e) {} let d = null;
  if (SRV){
    const control=new AbortController(), limite=setTimeout(()=>control.abort(),7000);
    try { const r = await fetch(`${SRV}${SRV.includes('?') ? '&' : '?'}accion=leer&t=${Date.now()}`, {cache: 'no-store',signal:control.signal}); const j = await r.json();
      if (j && j.ok && j.datos){ d = j.datos; ORIGEN = {tipo: 'hoja', fecha: j.actualizado || ''}; guardar(LS_PUNTOS, {datos: d, fecha: j.actualizado || '', leido: new Date().toISOString()}); } } catch (e) {}
    clearTimeout(limite);
    if (!d){ const c = leer(LS_PUNTOS, null); if (c && c.datos){ d = c.datos; ORIGEN = {tipo: 'copia', fecha: c.leido}; } }
  }
  if (!d){ d = {};
    for (const k of CAPAS_ED){ try { const r = await fetch(k.archivo); if (!r.ok) throw 0; const filas = leerCSV(await r.text()); const cab = filas.shift().map((c) => c.trim());
        d[k.id] = filas.map((f) => Object.fromEntries(cab.map((c, i) => [c, (f[i] || '').trim()]))); } catch (e) { d[k.id] = []; } }
    ORIGEN = {tipo: SRV ? 'archivo-sin-hoja' : 'archivo', fecha: ''}; }
  ponerDatos(d); pintarPuntos();
}

/* Etiquetas: una por punto, o una por grupo de puntos vecinos (config → agrupar) */
function etiquetasDe(k){
  const pts = (DATOS[k.id] || []).map((f) => ({f, E: num(f.x), N: num(f.y)})).filter((p) => isFinite(p.E) && isFinite(p.N));
  pts.forEach((p) => { p.txt = plantilla(k.etiqueta || `{${k.clave}}`, p.f).replace(/\s*·\s*$/, ''); });
  const g = k.agrupar; if (!g) return pts;
  const usado = new Set();
  pts.forEach((p, i) => { if (usado.has(i)) return; const grupo = [i]; usado.add(i);
    for (let a = 0; a < grupo.length; a++) pts.forEach((q, j) => { if (usado.has(j)) return; const r = pts[grupo[a]];
      if ((!g.mismo || q.f[g.mismo] === r.f[g.mismo]) && Math.hypot(q.E - r.E, q.N - r.N) <= g.distancia){ grupo.push(j); usado.add(j); } });
    if (grupo.length < 2) return;
    const nro = (s) => parseFloat(String(s).replace(/[^\d.]+/g, '')) || 0;
    const vals = grupo.map((j) => pts[j].f[g.campo]).filter(Boolean).sort((a, b) => nro(a) - nro(b));
    const mE = grupo.reduce((s, j) => s + pts[j].E, 0) / grupo.length, mN = grupo.reduce((s, j) => s + pts[j].N, 0) / grupo.length;
    const rep = grupo.reduce((m, j) => Math.hypot(pts[j].E - mE, pts[j].N - mN) < Math.hypot(pts[m].E - mE, pts[m].N - mN) ? j : m);
    grupo.forEach((j) => { pts[j].txt = j === rep ? plantilla(g.texto, {min: vals[0] || '', max: vals[vals.length - 1] || ''}) : ''; });
  });
  return pts;
}
const enBloque = (E, N) => dentro(E, N) && (!ALT || nivel(E, N) >= 0.3);

/* Maqueta 3D: hotspots y profundidad de los pozos */
const capasCreadas = new Set(), svg3 = $('#pozos3d'); let nPt = 0, pozos3d = [];
const botonCapa = (titulo) => [...$('#capas').querySelectorAll('.capa')].find((b) => b.dataset.grupo === titulo);
function pintar3d(){
  mv.querySelectorAll('.et-din').forEach((e) => e.remove()); pozos3d = [];
  for (const k of CAPAS_ED){
    if (!capasCreadas.has(k.id)){ crearCapa({grupo: k.titulo}, k.color); capasCreadas.add(k.id); }
    const bc = botonCapa(k.titulo), visible = !bc || bc.getAttribute('aria-pressed') !== 'false';
    etiquetasDe(k).forEach((p) => {
      if (!enBloque(p.E, p.N)) return;
      const q = enMaqueta(p.E, p.N), b = crear('button', `et et-din ${k.simbolo || ''}${p.txt ? '' : ' solo-punto'}`), slot = `hotspot-pt-${nPt++}`;
      b.dataset.id=p.f[k.clave]; b.slot = slot; b.type = 'button'; b.dataset.grupo = k.titulo; b.tabIndex = -1; b.style.setProperty('--c', k.color); b.hidden = !visible;
      b.dataset.position = `${q.x}m ${q.y + 0.003}m ${q.z}m`; b.dataset.normal = '0m 1m 0m'; b.dataset.visibilityAttribute = 'visible';
      b.appendChild(crear('span', '', p.txt || p.f[k.clave])); mv.appendChild(b);
      const prof = k.profundidad ? num(p.f[k.profundidad]) : NaN;
      if (isFinite(prof) && prof > 0){
        const fondo = crear('span', 'et-din pf'); fondo.slot = `hotspot-pt-${nPt++}`;
        fondo.dataset.position = `${q.x}m ${Math.max(BASE_REL, q.y - prof * R.exageracion / ESC)}m ${q.z}m`; fondo.dataset.normal = '0m 1m 0m';
        mv.appendChild(fondo); pozos3d.push({arriba: slot, abajo: fondo.slot, el: b, color: k.color});
      }
    });
  }
  setTimeout(() => { pedirDespeje(); dibujarPozos3d(); }, 350);
}
function lineasPozos(k){
  if (!mv.queryHotspot || !mv.loaded || stage.classList.contains('corte')) return [];
  return pozos3d.filter((p) => !p.el.hidden).map((p) => { const a = mv.queryHotspot(p.arriba), b = mv.queryHotspot(p.abajo);
    return a && b ? {x1: a.canvasPosition.x * k, y1: a.canvasPosition.y * k, x2: b.canvasPosition.x * k, y2: b.canvasPosition.y * k, color: p.color} : null; }).filter(Boolean);
}
function dibujarPozos3d(){
  if (!svg3) return;
  if (vistaActual !== '3d'){ svg3.innerHTML = ''; return; }
  svg3.innerHTML = lineasPozos(1).map((l) => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="#fff" stroke-opacity=".75" stroke-width="5" stroke-linecap="round"/>`
    + `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${l.color}" stroke-width="2.4" stroke-linecap="round"/>`
    + `<circle cx="${l.x2}" cy="${l.y2}" r="3.2" fill="${l.color}" stroke="#fff" stroke-width="1.5"/>`).join('');
}
mv.addEventListener('camera-change', () => requestAnimationFrame(dibujarPozos3d));
mv.addEventListener('load', () => setTimeout(dibujarPozos3d, 400));
addEventListener('resize', () => requestAnimationFrame(dibujarPozos3d));
$('#m-2d').addEventListener('click', dibujarPozos3d); $('#m-3d').addEventListener('click', () => setTimeout(dibujarPozos3d, 50));

/* Plano 2D: marcas sobre la imagen */
let overlays2d = [];
function pintar2d(){
  if (!visor2d || !PXMM) return;
  overlays2d.forEach((el) => { try { visor2d.removeOverlay(el); } catch (e) {} }); overlays2d = [];
  for (const k of CAPAS_ED) if (botonCapa(k.titulo)?.getAttribute('aria-pressed')!=='false') etiquetasDe(k).forEach((p) => {
    const q = enPlano(p.E, p.N); if (!q) return;
    const el = crear('div', `pt2d ${k.simbolo || ''}`); el.style.setProperty('--c', k.color); el.dataset.grupo = k.titulo;
    el.dataset.id=p.f[k.clave]; el.appendChild(crear('i')); if (p.txt) el.appendChild(crear('span', '', p.txt));
    visor2d.addOverlay({element: el, location: visor2d.viewport.imageToViewportCoordinates(q.x, q.y), placement: OpenSeadragon.Placement.TOP_LEFT});
    overlays2d.push(el);
  }); pedirDespeje();
}

/* Panel: estado, acciones y tablas */
function fmtCelda(v, tipo){ v = String(v === undefined || v === null ? '' : v).trim(); if (!v) return '—';
  if (tipo === 'sino' || /^(true|false)$/i.test(v)) return sino(v) === 'True' ? 'Sí' : sino(v) === 'False' ? 'No' : v;
  if (tipo === 'n' && isFinite(num(v))) return num(v).toLocaleString('fr-FR', {maximumFractionDigits: 1});
  return v.replace(/\s*→\s*/g, '→'); }
function textoOrigen(){
  const f = fechaCorta(ORIGEN.fecha);
  return {hoja: `Datos de la hoja compartida${f ? ' (último cambio: ' + f + ')' : ''}.`,
    copia: `Sin conexión con la hoja compartida: se muestra la última copia${f ? ' (leída el ' + f + ')' : ''}.`,
    archivo: 'Datos publicados con el visor. Para editarlos desde aquí falta conectar la hoja de Google compartida.',
    'archivo-sin-hoja': 'No se pudo leer la hoja compartida; se muestran los datos publicados con el visor.',
    local: 'Vista previa sin guardar: los cambios solo se ven en este equipo hasta que se guarden en la hoja compartida.'}[ORIGEN.tipo] || '';
}
function pintarPanel(){
  $('#pt-origen').textContent = textoOrigen();
  $('#pt-origen').className = 'pt-origen' + (ORIGEN.tipo === 'local' || ORIGEN.tipo === 'copia' || ORIGEN.tipo === 'archivo-sin-hoja' ? ' alerta' : '');
  $('#pt-editar').textContent = EDITANDO ? 'Terminar edición' : 'Editar puntos';
  $('#pt-editar').setAttribute('aria-pressed', String(EDITANDO));
  $('#pt-quien').hidden = !EDITANDO; if (EDITANDO) $('#pt-quien').textContent = `Editando como ${REVISOR && REVISOR.nombre ? REVISOR.nombre : 'revisor sin nombre'}. Toca una fila para modificarla o borrarla; cada cambio queda en el historial de la hoja.`;
  const cont = $('#pt-tablas'); cont.innerHTML = '';
  for (const k of CAPAS_ED){
    const filas = DATOS[k.id] || [], div = crear('div', 'bloque');
    const h = crear('h2', '', k.titulo); h.appendChild(crear('span', 'cuenta', ` · ${filas.length}`)); div.appendChild(h);
    const tb = crear('table', `tabla-p ${k.simbolo || ''}`); tb.style.setProperty('--c', k.color);
    const trh = crear('tr'); [[k.clave, k.campos.find((c) => c[0] === k.clave)[1].replace(/\s*\(.*\)/, '')], ...k.columnas].forEach(([c, e, tipo]) => { const x = crear('th', tipo === 'n' ? 'n' : '', e); trh.appendChild(x); });
    const thead = crear('thead'); thead.appendChild(trh); tb.appendChild(thead);
    const body = crear('tbody');
    if (!filas.length){ const tr = crear('tr'), td = crear('td', 'vacio', 'Sin puntos.'); td.colSpan = k.columnas.length + 2; tr.appendChild(td); body.appendChild(tr); }
    filas.forEach((f) => {
      const tr = crear('tr', 'pt-fila' + (EDITANDO ? ' editable' : '')); tr.title = EDITANDO ? `Modificar o borrar ${f[k.clave]}` : 'Ver en el visor'; tr.tabIndex = 0;
      const td0 = crear('td', 'id'); td0.appendChild(crear('i')); td0.append(f[k.clave]); tr.appendChild(td0);
      k.columnas.forEach(([c, , tipo]) => tr.appendChild(crear('td', tipo === 'n' ? 'n' : '', fmtCelda(f[c], tipo))));
      const ir = () => EDITANDO ? abrirFormulario(k, f) : centrar(k, f); tr.addEventListener('click', ir); tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ir(); });
      body.appendChild(tr);
      if (k.detalle && f[k.detalle]){ const d = crear('tr', 'det'), td = crear('td', '', (k.detalle_prefijo || '') + f[k.detalle].split(/\s+/).join(' · '));
        td.colSpan = k.columnas.length + 1; d.appendChild(td); d.addEventListener('click', ir); body.appendChild(d); }
      else tr.classList.add('sin-det');
    });
    tb.appendChild(body); div.appendChild(tb);
    if (EDITANDO){ const b = crear('button', 'pt-b agregar', `+ Agregar a ${k.titulo.toLowerCase()}`); b.type = 'button'; b.addEventListener('click', () => abrirFormulario(k, null)); div.appendChild(b); }
    if (k.nota) div.appendChild(crear('p', 'tabla-nota', k.nota));
    div.dataset.layer=k.id; cont.appendChild(div);
  }
  if(window.panelListo)panelListo();
}
function pintarPuntos(){ pintar3d(); pintar2d(); pintarPanel(); }
function centrar(k, f){
  const E = num(f.x), N = num(f.y); if (!isFinite(E) || !isFinite(N)) return;
  if (matchMedia('(max-width: 999px)').matches && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({behavior: 'smooth', block: 'start'});
  if(window.elegirPunto)elegirPunto(k,f);
  const pos = `${f[k.clave]}: E ${E.toLocaleString('fr-FR', {maximumFractionDigits: 1})}, N ${N.toLocaleString('fr-FR', {maximumFractionDigits: 1})}.`;
  if (vistaActual === '2d'){
    if(!PXMM){centroPendiente=[k,f];return;}
    const q = enPlano(E, N); if (!q){ avisar(`${pos} Queda fuera del plano.`); return; }
    const vp = visor2d.viewport; vp.panTo(vp.imageToViewportCoordinates(q.x, q.y)); if (vp.getZoom() < vp.getHomeZoom() * 3) vp.zoomTo(vp.getHomeZoom() * 3.5);
    avisar(pos); return;
  }
  if (!enBloque(E, N)){ if(dentro(E,N)){cambiar('2d');centrar(k,f);}else avisar(pos+' Fuera del plano.'); return; }
  const q = enMaqueta(E, N); if(mv.loaded){const orbit=mv.getCameraOrbit();mv.cameraOrbit=orbit.theta+'rad '+orbit.phi+'rad '+Math.min(orbit.radius,1.1)+'m';} mv.cameraTarget = `${q.x}m ${q.y}m ${q.z}m`; avisar(pos);
}

/* Ventana de edición */
function abrirModal(titulo, cuerpo, botones){
  $('#ed-tit').textContent = titulo; const c = $('#ed-cuerpo'); c.innerHTML = ''; c.append(...[].concat(cuerpo));
  const b = $('#ed-botones'); b.innerHTML = '';
  botones.forEach((x) => { const e = crear('button', `ed-btn ${x.clase || ''}`, x.t); e.type = 'button'; e.addEventListener('click', x.fn); if (x.id) e.id = x.id; b.appendChild(e); });
  $('#ed').hidden = false; document.body.classList.add('bloqueo');
  setTimeout(() => { const f = c.querySelector('input,select'); if (f) f.focus(); }, 50);
}
function cerrarModal(){ $('#ed').hidden = true; if ($('#quien').hidden && $('#anota').hidden) document.body.classList.remove('bloqueo'); }
$('#ed').addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarModal(); });
function mensaje(titulo, txt){ abrirModal(titulo, crear('p', 'ed-txt', txt), [{t: 'Entendido', clase: 'prim', fn: cerrarModal}]); }
function textoError(e){ const m = String((e && e.message) || e);
  return m === 'clave' ? 'La clave de edición no es correcta o cambió. Vuelve a entrar con la clave nueva.'
    : m === 'sin-conexion' ? 'No hay conexión a internet. El cambio no se guardó. Vuelve a intentarlo cuando recuperes la señal.'
    : /^Ya existe/.test(m) ? `${m}: elige otro Id.` : /coordenadas/.test(m) ? m + '.' : `No se pudo guardar en la hoja compartida (${m}). Revisa la conexión e inténtalo de nuevo.`; }
async function enviar(cuerpo){
  if (!navigator.onLine) throw new Error('sin-conexion');
  let j;
  try { const r = await fetch(SRV, {method: 'POST', body: JSON.stringify(Object.assign({clave: CLAVE_ED, autor: REVISOR ? [REVISOR.nombre, REVISOR.entidad].filter(Boolean).join(' · ') : ''}, cuerpo))});
    j = await r.json(); } catch (e) { throw new Error('sin respuesta del servicio'); }
  if (!j.ok){ if (j.error === 'clave'){ CLAVE_ED = ''; EDITANDO = false; try { sessionStorage.removeItem(SS_CLAVE); } catch (e) {} } throw new Error(j.error || 'error'); }
  if (j.datos){ ponerDatos(j.datos); ORIGEN = {tipo: 'hoja', fecha: j.actualizado || new Date().toISOString()};
    guardar(LS_PUNTOS, {datos: j.datos, fecha: j.actualizado || '', leido: new Date().toISOString()}); pintarPuntos(); }
  return j;
}
function pedirClave(luego){
  if(!REVISOR){trasNombre=()=>pedirClave(luego);pedirNombre();return;}
  const inp = crear('input'); inp.type = 'password'; inp.autocomplete = 'current-password'; inp.id = 'ed-clave';
  const lab = crear('label', 'ed-campo', 'Clave de edición'); lab.appendChild(inp);
  const err = crear('p', 'ed-error'); err.hidden = true;
  const entrar = async () => {
    const v = inp.value.trim(); if (!v){ inp.focus(); return; }
    $('#ed-ok').disabled = true; err.hidden = true;
    try { const r = await fetch(SRV, {method: 'POST', body: JSON.stringify({accion: 'probar', clave: v})}); const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      CLAVE_ED = v; try { sessionStorage.setItem(SS_CLAVE, v); } catch (e) {} EDITANDO = true; cerrarModal(); pintarPanel();
      avisar('Modo edición: toca una fila para modificarla o borrarla, o usa «+ Agregar».', 'ok'); if (luego) luego();
    } catch (e) { err.textContent = e.message === 'clave' ? 'La clave no es correcta.' : 'No se pudo conectar con la hoja compartida. Revisa la conexión.'; err.hidden = false; $('#ed-ok').disabled = false; }
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') entrar(); });
  abrirModal('Editar los puntos de la propuesta', [crear('p', 'ed-txt', 'Escribe la clave que te dio el administrador del proyecto. Los cambios quedan guardados en la hoja compartida, con tu nombre, y los ve todo el que abra el visor.'), lab, err],
    [{t: 'Cancelar', fn: cerrarModal}, {t: 'Entrar', clase: 'prim', id: 'ed-ok', fn: entrar}]);
}
function alternarEdicion(){
  if (EDITANDO){ EDITANDO = false; CLAVE_ED=''; try{sessionStorage.removeItem(SS_CLAVE)}catch{} pintarPanel(); avisar('Edición terminada.'); return; }
  if (!SRV){ mensaje('La hoja compartida no está conectada', 'Para guardar cambios desde el visor falta conectar la hoja de Google compartida (ver COMO_ACTIVAR.txt en la carpeta del proyecto). Mientras tanto puedes cargar un Excel para ver los puntos aquí, sin guardarlos.'); return; }
  if (CLAVE_ED){ EDITANDO = true; pintarPanel(); avisar('Modo edición: toca una fila para modificarla o borrarla, o usa «+ Agregar».', 'ok'); return; }
  pedirClave();
}
function siguienteId(k){
  const ids = (DATOS[k.id] || []).map((f) => f[k.clave]), m = ids.map((s) => /^(.*?)(\d+)$/.exec(s)).filter(Boolean);
  if (!m.length) return k.prefijo_id || '';
  const pref = m[m.length - 1][1], ancho = m[m.length - 1][2].length, max = Math.max(...m.filter((x) => x[1] === pref).map((x) => +x[2]));
  return pref + String(max + 1).padStart(ancho, '0');
}

/* Formulario de un punto */
function abrirFormulario(k, f, borrador){
  const nuevo = !f, d = borrador || (f ? Object.assign({}, f) : Object.assign(Object.fromEntries(k.campos.map(([c]) => [c, ''])), {[k.clave]: siguienteId(k)}));
  const form = crear('div', 'ed-form'), inputs = {};
  k.campos.forEach(([c, t, tipo, req]) => {
    const lab = crear('label', 'ed-campo' + (c === 'x' || c === 'y' ? ' media' : ''), t + (req ? ' *' : ''));
    let inp;
    if (tipo === 'sino'){ inp = crear('select'); [['', '—'], ['True', 'Sí'], ['False', 'No']].forEach(([v, x]) => { const o = crear('option', '', x); o.value = v; inp.appendChild(o); }); inp.value = sino(d[c]) || ''; }
    else { inp = crear('input'); inp.value = d[c] || ''; if (tipo === 'n'){ inp.inputMode = 'decimal'; inp.autocomplete = 'off'; } }
    inp.name = c; inputs[c] = inp; lab.appendChild(inp); form.appendChild(lab);
    if (c === 'y'){
      const fila = crear('div', 'ed-coord');
      const bm = crear('button', 'pt-b', 'Marcar en el plano o la maqueta'); bm.type = 'button';
      const bg = crear('button', 'pt-b', 'Usar mi GPS'); bg.type = 'button';
      const nota = crear('p', 'ed-nota'); fila.append(bm, bg, nota); form.appendChild(fila);
      const leerForm = () => { const o = Object.assign({}, d); Object.entries(inputs).forEach(([kk, i]) => { o[kk] = i.value.trim(); }); return o; };
      const revisar = () => { const E = num(inputs.x.value), N = num(inputs.y.value);
        nota.textContent = isFinite(E) && isFinite(N) ? (dentro(E, N) ? (enBloque(E, N) ? '' : 'Queda fuera de la maqueta 3D; se verá en el plano 2D.') : 'Queda fuera del plano y de la maqueta: revisa las coordenadas (MAGNA-SIRGAS Bogotá).') : ''; };
      inputs.x.addEventListener('input', revisar); inputs.y.addEventListener('input', revisar); setTimeout(revisar, 0);
      bm.addEventListener('click', () => { const o = leerForm(); elegirEnVista((E, N) => { o.x = String(r1(E)); o.y = String(r1(N)); abrirFormulario(k, f, o); }, () => abrirFormulario(k, f, o)); });
      bg.addEventListener('click', () => {
        if (!navigator.geolocation){ nota.textContent = 'Este navegador no da la ubicación.'; return; }
        nota.textContent = 'Buscando señal de GPS…';
        navigator.geolocation.getCurrentPosition((p) => { const [E, N] = aPlanas(p.coords.latitude, p.coords.longitude);
          inputs.x.value = r1(E); inputs.y.value = r1(N); revisar(); nota.textContent = `Ubicación del GPS, precisión ±${Math.round(p.coords.accuracy)} m. ` + nota.textContent; },
          (e) => { nota.textContent = e.code === 1 ? 'Permite el acceso a la ubicación en el navegador.' : 'No hay señal de GPS todavía; inténtalo al aire libre.'; },
          {enableHighAccuracy: true, timeout: 25000, maximumAge: 5000});
      });
    }
  });
  const err = crear('p', 'ed-error'); err.hidden = true; form.appendChild(err);
  const guardarFila = async () => {
    const o = {}; k.campos.forEach(([c, t, tipo, req]) => { o[c] = inputs[c].value.trim(); });
    const falta = k.campos.filter(([c, , , req]) => req && !o[c]).map(([, t]) => t);
    const malos = k.campos.filter(([c, , tipo]) => tipo === 'n' && o[c] && !isFinite(num(o[c]))).map(([, t]) => t);
    const idDup = (DATOS[k.id] || []).some((x) => x[k.clave] === o[k.clave] && (nuevo || x[k.clave] !== f[k.clave]));
    const msg = falta.length ? `Falta: ${falta.join(', ')}.` : malos.length ? `Deben ser números: ${malos.join(', ')}.` : idDup ? `Ya existe ${o[k.clave]}: elige otro Id.` : '';
    if (msg){ err.textContent = msg; err.hidden = false; return; }
    k.campos.forEach(([c, , tipo]) => { if (tipo === 'n' && o[c]) o[c] = String(num(o[c])); });
    if ('cruza_falla' in o && !o.cruza_falla && o.bloques_cortados) o.cruza_falla = o.bloques_cortados.includes('→') ? 'True' : 'False';
    if (!nuevo && f[k.clave] !== o[k.clave]) o.__antes = f[k.clave];
    await aplicar(k, [o], false, `${o[k.clave]} ${nuevo ? 'agregado' : 'guardado'}`, err);
  };
  const botones = [{t: 'Cancelar', fn: cerrarModal}, {t: nuevo ? 'Agregar' : 'Guardar', clase: 'prim', id: 'ed-ok', fn: guardarFila}];
  if (!nuevo) botones.unshift({t: 'Borrar', clase: 'peligro', fn: () => confirmarBorrado(k, f)});
  abrirModal(nuevo ? `Agregar a ${k.titulo.toLowerCase()}` : `Modificar ${f[k.clave]}`, form, botones);
}
async function aplicar(k, filas, reemplazar, okTxt, err){
  const ok = $('#ed-ok'); if (ok) ok.disabled = true;
  try {
    if (SRV && EDITANDO){ const j = await enviar({accion: 'guardar', capa: k.id, filas, modo: reemplazar ? 'reemplazar' : 'actualizar'}); cerrarModal(); avisar(`${okTxt} en la hoja compartida.`, 'ok'); return j; }
    // Sin hoja conectada: solo en este equipo
    const lista = DATOS[k.id].slice();
    filas.forEach((o) => { const clave = o.__antes || o[k.clave], i = lista.findIndex((x) => x[k.clave] === clave);
      const limpio = normalizarFila(k, Object.assign({}, i >= 0 ? lista[i] : {}, o)); if (i >= 0) lista[i] = limpio; else lista.push(limpio); });
    DATOS[k.id] = reemplazar ? lista.filter((x) => filas.some((o) => o[k.clave] === x[k.clave])) : lista;
    ORIGEN = {tipo: 'local', fecha: ''}; pintarPuntos(); cerrarModal(); avisar(`${okTxt} (vista previa sin guardar).`, 'ok');
  } catch (e) { if (err){ err.textContent = textoError(e); err.hidden = false; } else mensaje('No se guardó', textoError(e)); if (ok) ok.disabled = false; if (e.message === 'clave') pintarPanel(); }
}
function confirmarBorrado(k, f){
  const id = f[k.clave];
  abrirModal(`¿Borrar ${id}?`, crear('p', 'ed-txt', SRV && EDITANDO ? `${id} sale del visor y de la hoja compartida para todos. Queda una copia en la pestaña «Historial de cambios» de la hoja, por si hay que recuperarlo.` : `${id} sale de esta vista previa.`),
    [{t: 'Cancelar', fn: cerrarModal}, {t: 'Borrar', clase: 'peligro', id: 'ed-ok', fn: async () => {
      $('#ed-ok').disabled = true;
      try { if (SRV && EDITANDO){ await enviar({accion: 'borrar', capa: k.id, ids: [id]}); avisar(`${id} borrado de la hoja compartida.`, 'ok'); }
        else { DATOS[k.id] = DATOS[k.id].filter((x) => x[k.clave] !== id); ORIGEN = {tipo: 'local', fecha: ''}; pintarPuntos(); avisar(`${id} quitado de la vista previa.`, 'ok'); }
        cerrarModal(); } catch (e) { mensaje('No se borró', textoError(e)); } }}]);
}

/* Marcar un punto tocando el plano 2D o la maqueta 3D */
function elegirEnVista(ok, cancelar){ if(window.prepararSeleccion) prepararSeleccion(); eligiendo = {ok, cancelar}; cerrarModal(); $('#elegir').hidden = false; stage.classList.add('eligiendo');
  if (matchMedia('(max-width: 999px)').matches) stage.scrollIntoView({behavior: 'smooth', block: 'start'});
  avisar('Toca el lugar del punto en el plano 2D o sobre la maqueta. Puedes acercar y mover la vista antes de tocar.'); }
function terminarEleccion(E, N){ const e = eligiendo; eligiendo = null; $('#elegir').hidden = true; stage.classList.remove('eligiendo'); if (!e) return;
  if (E === undefined) e.cancelar(); else e.ok(E, N); }
$('#elegir-no').addEventListener('click', () => terminarEleccion());
const deHoja = (xmm, ymm) => [M.E_min + (xmm - M.x_mm) / M.ancho_mm * (M.E_max - M.E_min), M.N_max - (ymm - M.y_mm) / M.alto_mm * (M.N_max - M.N_min)];
function alClic2d(ev){
  if(!eligiendo && ev.quick && PXMM && window.tomarMedida && tomarMedida(ev)) return;
  if (!ev.quick || !PXMM) return; ev.preventDefaultAction = true;
  const im = visor2d.viewport.viewportToImageCoordinates(visor2d.viewport.pointFromPixel(ev.position));
  const [E, N] = deHoja(im.x / PXMM, im.y / PXMM); if (dentro(E, N)) {if(eligiendo) terminarEleccion(E, N);else avisar('EPSG:3116 · E '+r1(E)+' m · N '+r1(N)+' m');}
}
mv.addEventListener('click', (ev) => {
  if (!eligiendo || !mv.positionAndNormalFromPoint) return;
  const h = mv.positionAndNormalFromPoint(ev.clientX, ev.clientY); if (!h) return;
  const [E, N] = deHoja(h.position.x * 1000 + H.ancho_mm / 2, h.position.z * 1000 + H.alto_mm / 2); if (dentro(E, N)) terminarEleccion(E, N);
});

/* Excel: cargar y descargar */
async function cargarXLSX(){ if (!window.XLSX) await cargarScript('lib/xlsx.full.min.js'); }
const normCab = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const ALIAS = Object.assign({este: 'x', coord_x: 'x', coordenada_x: 'x', x_m: 'x', norte: 'y', coord_y: 'y', coordenada_y: 'y', y_m: 'y', cota: 'z'},
  ...CAPAS_ED.map((k) => k.alias || {}));
function capaDeColumnas(cab){
  let mejor = null, puntos = 0;
  CAPAS_ED.forEach((k) => { if (!cab.includes(k.clave) && !(k.clave_alterna && cab.includes(k.clave_alterna))) return;
    const p = k.campos.filter(([c]) => cab.includes(c)).length + (cab.includes(k.clave) ? 2 : 0); if (p > puntos){ puntos = p; mejor = k; } });
  return mejor && cab.includes('x') && cab.includes('y') ? mejor : null;
}
function analizarHoja(nombre, filasExcel){
  if (!filasExcel.length) return {nombre, error: 'está vacía'};
  const cabOrig = Object.keys(filasExcel[0]), mapa = {}; cabOrig.forEach((c) => { const n = normCab(c); mapa[c] = ALIAS[n] || n; });
  const cab = Object.values(mapa), k = capaDeColumnas(cab);
  if (!k) return {nombre, error: 'no se reconoció: necesita una columna de Id (pozo, trinchera o alternativa) y las columnas x e y'};
  const usadas = k.campos.map(([c]) => c).filter((c) => cab.includes(c)), ignoradas = cabOrig.filter((c) => !/^__EMPTY/.test(c) && !k.campos.some(([x]) => x === mapa[c]));
  const existentes = new Map((DATOS[k.id] || []).map((f) => [f[k.clave], f])), porAlterna = new Map((DATOS[k.id] || []).map((f) => [f[k.clave_alterna], f]));
  const filas = [], cambios = [], nuevos = [], movidos = [], sinCoord = []; let iguales = 0; const vistos = new Set(); let sig = null;
  filasExcel.forEach((fx) => {
    const o = {}; Object.entries(fx).forEach(([c, v]) => { const m = mapa[c]; if (usadas.includes(m)) o[m] = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim(); });
    if (!o[k.clave] && k.clave_alterna && o[k.clave_alterna]){ const p = porAlterna.get(o[k.clave_alterna]);
      if (p) o[k.clave] = p[k.clave]; else { sig = sig ? sig.replace(/\d+$/, (d) => String(+d + 1).padStart(d.length, '0')) : siguienteId(k); o[k.clave] = sig; } }
    if (!o[k.clave]) return;
    if (!isFinite(num(o.x)) || !isFinite(num(o.y))){ sinCoord.push(o[k.clave]); return; }
    if (vistos.has(o[k.clave])) return; vistos.add(o[k.clave]);
    k.campos.forEach(([c, , tipo]) => { if (tipo === 'n' && o[c] && isFinite(num(o[c]))) o[c] = String(num(o[c])); if (tipo === 'sino' && o[c]) o[c] = sino(o[c]); });
    if (usadas.includes('bloques_cortados') && !usadas.includes('cruza_falla') && k.campos.some(([c]) => c === 'cruza_falla')) o.cruza_falla = (o.bloques_cortados || '').includes('→') ? 'True' : 'False';
    const ant = existentes.get(o[k.clave]);
    if (!ant){ nuevos.push(o[k.clave]); filas.push(o); return; }
    const dm = Math.hypot(num(o.x) - num(ant.x), num(o.y) - num(ant.y));
    const dif = Object.keys(o).filter((c) => c !== k.clave && c !== 'x' && c !== 'y' && String(ant[c] || '') !== String(o[c] || '') && !(isFinite(num(ant[c])) && isFinite(num(o[c])) && Math.abs(num(ant[c]) - num(o[c])) < 1e-6));
    if (!dif.length && dm <= 0.05){ iguales++; filas.push(o); return; }
    if (dm > 5) movidos.push(`${o[k.clave]} (${Math.round(dm)} m)`);
    const nom = (c) => (k.campos.find((x) => x[0] === c) || [c, c])[1].replace(/,.*$/, '');
    cambios.push(`${o[k.clave]}${o[k.clave_alterna] && k.clave_alterna ? ' (' + o[k.clave_alterna] + ')' : ''}: ` + dif.map((c) => `${nom(c)} ${fmtCelda(ant[c], (k.campos.find((x) => x[0] === c) || [])[2])} → ${fmtCelda(o[c], (k.campos.find((x) => x[0] === c) || [])[2])}`).concat(dm > 0.05 ? [`se mueve ${dm < 1 ? dm.toFixed(2) : Math.round(dm)} m`] : []).join('; '));
    filas.push(o);
  });
  const faltan = k.campos.map(([c]) => c).filter((c) => !usadas.includes(c) && !(c === 'cruza_falla' && usadas.includes('bloques_cortados')));
  const sobran = [...existentes.keys()].filter((id) => !vistos.has(id));
  return {nombre, k, filas, cambios, nuevos, movidos, sinCoord, iguales, ignoradas, faltan, sobran};
}
async function cargarArchivo(file){
  avisar(`Leyendo «${file.name}»…`);
  try { await cargarXLSX(); } catch (e) { mensaje('No se pudo abrir el archivo', 'Falta la biblioteca para leer Excel. Revisa la conexión e inténtalo de nuevo.'); return; }
  let libro; try { libro = XLSX.read(await file.arrayBuffer(), {type: 'array', cellDates: true}); } catch (e) { mensaje('No se pudo abrir el archivo', 'El archivo no es un Excel (.xlsx o .xls) ni un CSV que se pueda leer.'); return; }
  const hojas = libro.SheetNames.map((n) => analizarHoja(n, XLSX.utils.sheet_to_json(libro.Sheets[n], {defval: '', raw: true})));
  const buenas = hojas.filter((h) => !h.error && h.filas.length);
  const cuerpo = [crear('p', 'ed-txt', `Archivo «${file.name}». Revisa lo que cambia antes de guardar.`)], reemplazos = new Map();
  hojas.forEach((h) => {
    const sec = crear('div', 'imp');
    if (h.error){ sec.appendChild(crear('p', 'imp-tit', `Hoja «${h.nombre}»: ${h.error}.`)); cuerpo.push(sec); return; }
    sec.appendChild(crear('p', 'imp-tit', `Hoja «${h.nombre}» → ${h.k.titulo}`));
    sec.appendChild(crear('p', '', `${h.filas.length} puntos: ${h.nuevos.length} nuevos${h.nuevos.length ? ' (' + h.nuevos.join(', ') + ')' : ''}, ${h.cambios.length} con cambios, ${h.iguales} iguales.`));
    if (h.cambios.length){ const ul = crear('ul', 'imp-lista'); h.cambios.slice(0, 15).forEach((c) => ul.appendChild(crear('li', '', c))); if (h.cambios.length > 15) ul.appendChild(crear('li', '', `… y ${h.cambios.length - 15} más.`)); sec.appendChild(ul); }
    if (h.movidos.length && h.faltan.length) sec.appendChild(crear('p', 'imp-alerta', `Se movieron ${h.movidos.join(', ')}. El archivo no trae ${h.faltan.join(', ')}: esos datos se conservan del registro anterior y pueden ya no corresponder. Revísalos después con ✎.`));
    if (h.sinCoord.length) sec.appendChild(crear('p', 'imp-alerta', `Sin coordenadas válidas, no se cargan: ${h.sinCoord.join(', ')}.`));
    if (h.ignoradas.length) sec.appendChild(crear('p', 'imp-nota', `Columnas que no se usan: ${h.ignoradas.join(', ')}.`));
    if (h.sobran.length){ const lab = crear('label', 'imp-check'), cb = crear('input'); cb.type = 'checkbox'; lab.append(cb, ` Borrar de la capa ${h.sobran.length === 1 ? 'el punto que no está' : 'los ' + h.sobran.length + ' puntos que no están'} en esta hoja (${h.sobran.slice(0, 8).join(', ')}${h.sobran.length > 8 ? '…' : ''})`); reemplazos.set(h, cb); sec.appendChild(lab); }
    cuerpo.push(sec);
  });
  const err = crear('p', 'ed-error'); err.hidden = true; cuerpo.push(err);
  if (!buenas.length){ abrirModal('Nada que cargar', cuerpo, [{t: 'Cerrar', clase: 'prim', fn: cerrarModal}]); avisar(''); return; }
  const ejecutar = async () => {
    const ok = $('#ed-ok'); ok.disabled = true; let n = 0;
    try { for (const h of buenas){ const rep = reemplazos.has(h) && reemplazos.get(h).checked;
        if (SRV && EDITANDO) await enviar({accion: 'guardar', capa: h.k.id, filas: h.filas, modo: rep ? 'reemplazar' : 'actualizar'});
        else { const lista = DATOS[h.k.id].slice();
          h.filas.forEach((o) => { const i = lista.findIndex((x) => x[h.k.clave] === o[h.k.clave]); const v = normalizarFila(h.k, Object.assign({}, i >= 0 ? lista[i] : {}, o)); if (i >= 0) lista[i] = v; else lista.push(v); });
          DATOS[h.k.id] = rep ? lista.filter((x) => h.filas.some((o) => o[h.k.clave] === x[h.k.clave])) : lista; ORIGEN = {tipo: 'local', fecha: ''}; }
        n += h.filas.length; }
      pintarPuntos(); cerrarModal(); avisar(SRV && EDITANDO ? `Listo: ${n} puntos guardados en la hoja compartida.` : `Vista previa con ${n} puntos del archivo, sin guardar.`, 'ok');
    } catch (e) { err.textContent = textoError(e); err.hidden = false; ok.disabled = false; }
  };
  const botones = [{t: 'Cancelar', fn: cerrarModal}];
  if (SRV && EDITANDO) botones.push({t: 'Guardar en la hoja compartida', clase: 'prim', id: 'ed-ok', fn: ejecutar});
  else if (SRV) botones.push({t:'Vista previa local',fn:ejecutar},{t: 'Entrar con la clave y guardar', clase: 'prim', id: 'ed-ok', fn: () => pedirClave(() => cargarArchivo(file))});
  else botones.push({t: 'Ver en el visor (sin guardar)', clase: 'prim', id: 'ed-ok', fn: ejecutar});
  abrirModal('Cargar puntos desde Excel', cuerpo, botones); avisar('');
}
async function descargarExcel(){
  try { await cargarXLSX(); } catch (e) { avisar('No se pudo preparar el Excel: revisa la conexión.', 'mal'); return; }
  const wb = XLSX.utils.book_new();
  CAPAS_ED.forEach((k) => { const filas = (DATOS[k.id] || []).map((f) => Object.fromEntries(k.campos.map(([c, , tipo]) => [c, tipo === 'n' && isFinite(num(f[c])) ? num(f[c]) : f[c]])));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas, {header: k.campos.map(([c]) => c)}), k.titulo.slice(0, 31)); });
  const d = new Date(), z = (n) => String(n).padStart(2, '0');
  XLSX.writeFile(wb, `Vidal_RB_puntos_${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.xlsx`);
}
$('#pt-editar').addEventListener('click', alternarEdicion);
$('#pt-cargar').addEventListener('click', () => { $('#pt-archivo').value = ''; $('#pt-archivo').click(); });
$('#pt-archivo').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) cargarArchivo(f); });
$('#pt-bajar').addEventListener('click', descargarExcel);
$('#pt-recargar').addEventListener('click', async () => { avisar('Actualizando los puntos…'); await cargarPuntos(); avisar(ORIGEN.tipo === 'hoja' ? 'Puntos actualizados desde la hoja compartida.' : textoOrigen(), ORIGEN.tipo === 'hoja' ? 'ok' : ''); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && SRV && !EDITANDO && ORIGEN.tipo!=='local' && $('#ed').hidden) cargarPuntos(); });
if (!CAPAS_ED.length) $('#puntos').hidden = true; else cargarPuntos();

/* Marcas en la imagen que se anota (las etiquetas HTML no salen en la captura del visor) */
function dibujarMarcas(x, k){
  const o = (vistaActual === '2d' ? $('#osd') : mv).getBoundingClientRect(), fuente = getComputedStyle(document.body).getPropertyValue('--texto') || 'sans-serif';
  const marca = (cx, cy, color, forma, r) => { x.beginPath(); if (forma === 'circulo' || !forma) x.arc(cx, cy, r, 0, 2 * Math.PI); else x.rect(cx - r, cy - r, 2 * r, 2 * r);
    x.lineWidth = 2 * k; x.strokeStyle = '#fff'; x.fillStyle = forma === 'cuadro-hueco' ? '#fff' : color; x.fill(); x.stroke();
    if (forma === 'cuadro-hueco'){ x.beginPath(); x.rect(cx - r + 1.5 * k, cy - r + 1.5 * k, 2 * r - 3 * k, 2 * r - 3 * k); x.lineWidth = 2.5 * k; x.strokeStyle = color; x.stroke(); } };
  x.save(); x.textBaseline = 'middle';
  if (vistaActual === '3d'){
    lineasPozos(k).forEach((l) => { x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 5 * k; x.beginPath(); x.moveTo(l.x1, l.y1); x.lineTo(l.x2, l.y2); x.stroke();
      x.strokeStyle = l.color; x.lineWidth = 2.4 * k; x.beginPath(); x.moveTo(l.x1, l.y1); x.lineTo(l.x2, l.y2); x.stroke(); });
    if(!stage.classList.contains('corte')) mv.querySelectorAll('.et').forEach((e) => { if (e.hidden || !e.hasAttribute('data-visible')) return;
      const r = e.getBoundingClientRect(), cx = (r.left - o.left) * k, cy = (r.top - o.top) * k, color = e.style.getPropertyValue('--c') || '#c62828';
      const forma = ['cuadro', 'cuadro-hueco'].find((c) => e.classList.contains(c)) || 'circulo'; marca(cx, cy, color, forma, 5 * k);
      const s = e.querySelector('span'); if (!s || e.classList.contains('sin-texto') || e.classList.contains('solo-punto')) return;
      x.font = `600 ${11 * k}px ${fuente}`; const w = x.measureText(s.textContent).width + 10 * k, h = 17 * k;
      x.fillStyle = color; x.fillRect(cx - w / 2, cy - 9 * k - h, w, h); x.fillStyle = e.style.getPropertyValue('--t') || '#fff'; x.textAlign = 'center'; x.fillText(s.textContent, cx, cy - 9 * k - h / 2); });
  } else {
    $('#osd').querySelectorAll('.pt2d').forEach((e) => { const r = e.getBoundingClientRect(), cx = (r.left - o.left) * k, cy = (r.top - o.top) * k;
      if (cx < 0 || cy < 0 || cx > x.canvas.width || cy > x.canvas.height) return;
      const color = e.style.getPropertyValue('--c'), forma = ['cuadro', 'cuadro-hueco'].find((c) => e.classList.contains(c)) || 'circulo'; marca(cx, cy, color, forma, 6 * k);
      const s = e.querySelector('span'); if (!s || e.classList.contains('sin-texto')) return; x.font = `600 ${11 * k}px ${fuente}`; x.textAlign = 'left';
      x.lineWidth = 3 * k; x.strokeStyle = '#fff'; x.strokeText(s.textContent, cx + 10 * k, cy); x.fillStyle = color; x.fillText(s.textContent, cx + 10 * k, cy); });
  }
  x.restore();
}
