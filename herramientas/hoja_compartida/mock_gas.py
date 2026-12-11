# Simulador local del Apps Script (mismo protocolo que Codigo.gs) para probar el visor.
# Uso: python3 mock_gas.py ruta/a/propuesta   → http://127.0.0.1:8766/ (GET ?accion=estado muestra datos, historial y registro)
import json, csv, io, sys, datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
CLAVE = 'prueba123'   # clave solo para pruebas locales
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'propuesta').rstrip('/') + '/'   # carpeta con los CSV publicados
CAPAS = {'pozos': ('pozo', 'pozos_propuestos.csv', ['pozo','x','y','z','prof_m','n_mantos','bloques_cortados','cruza_falla','ganancia_m3','mantos']),
         'trincheras': ('trinchera', 'trincheras_propuestas.csv', ['trinchera','bloque','manto','x','y','long_afloramiento_m','en_restriccion','en_bosque_despejado']),
         'alternativas': ('alternativa', 'alternativas_trincheras.csv', ['trinchera','alternativa','bloque','manto','x','y','dist_original_m','dist_borde_pit_m','en_talud_del_pit'])}
DATOS = {k: [{c: r.get(c, '') for c in cols} for r in csv.DictReader(open(BASE + f, encoding='utf-8-sig'))] for k, (cl, f, cols) in CAPAS.items()}
HIST, REGISTRO = [], []
ACT = datetime.datetime.now().isoformat()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _out(self, o, ctype='application/json'):
        b = (json.dumps(o) if ctype == 'application/json' else o).encode()
        self.send_response(200); self.send_header('Content-Type', ctype); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        if q.get('accion', [''])[0] == 'estado': return self._out({'datos': DATOS, 'hist': HIST, 'registro': REGISTRO})
        self._out({'ok': True, 'datos': DATOS, 'actualizado': ACT})
    def do_POST(self):
        global ACT
        d = json.loads(self.rfile.read(int(self.headers['Content-Length'])).decode() or '{}')
        if not d.get('accion') or d['accion'] == 'registro': REGISTRO.append(d); return self._out('ok', 'text/plain')
        if d.get('clave') != CLAVE: return self._out({'ok': False, 'error': 'clave'})
        if d['accion'] == 'probar': return self._out({'ok': True})
        cl, _, cols = CAPAS[d['capa']]; lista = DATOS[d['capa']]
        if d['accion'] == 'guardar':
            vistos = set()
            for f in d['filas']:
                idn = f[cl]; prev = f.get('__antes') or idn
                ex = next((r for r in lista if r[cl] == prev), None)
                if ex is None:
                    if any(r[cl] == idn for r in lista): return self._out({'ok': False, 'error': 'Ya existe ' + idn})
                    ex = {c: '' for c in cols}; lista.append(ex)
                for c in cols:
                    if c in f: ex[c] = f[c]
                vistos.add(idn); HIST.append(['guardar', d['capa'], idn, d.get('autor')])
            if d.get('modo') == 'reemplazar': DATOS[d['capa']] = [r for r in lista if r[cl] in vistos]
        elif d['accion'] == 'borrar':
            DATOS[d['capa']] = [r for r in lista if r[cl] not in d['ids']]; HIST.append(['borrar', d['capa'], d['ids'], d.get('autor')])
        ACT = datetime.datetime.now().isoformat()
        self._out({'ok': True, 'datos': DATOS, 'actualizado': ACT})
HTTPServer(('127.0.0.1', 8766), H).serve_forever()
