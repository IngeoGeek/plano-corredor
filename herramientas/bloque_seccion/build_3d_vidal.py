"""Vidal RB · bloque 3D cortado por la línea L-0 (GLB para model-viewer, escala 1:2000, VE 1×)."""
import json, math, io, os, struct
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
import rasterio

W = '/home/claude/v2/3d/'; os.makedirs(W, exist_ok=True)
ESC = 2000.0
ZBASE = -110.0
P = np.array([1032014.0, 1207483.0])
AZ = math.radians(135.72)
UVEC = np.array([math.sin(AZ), math.cos(AZ)])                    # hacia el SE (a lo largo de L-0)
VVEC = np.array([math.sin(AZ - math.pi / 2), math.cos(AZ - math.pi / 2)])  # hacia el NE
U0, U1, V0, VN = -480.0, 900.0, -640.0, 300.0
PX = 0.5  # m por píxel de textura
FONT = '/usr/share/fonts/truetype/ibm-plex/IBMPlexSans-SemiBold.ttf'
FONTR = '/usr/share/fonts/truetype/ibm-plex/IBMPlexSans-Regular.ttf'
ROCA, METEO, CARBON, RUST = (184, 174, 156), (222, 210, 184), (18, 18, 18), (156, 61, 31)


def en(u, v):
    return P[0] + u * UVEC[0] + v * VVEC[0], P[1] + u * UVEC[1] + v * VVEC[1]

# ---------------------------------------------------------------- MDT (curvas c/2 m; DSM del vuelo corregido donde no hay curvas)
C = np.load('/home/claude/v2/C.npy'); G = np.load('/home/claude/v2/G.npy')
GX0, GY0, GR = 1031150.0, 1208150.0, 5.0
Gc = np.where(np.isfinite(G), G - 10.7, np.nan)
D = np.where(np.isfinite(C), C, Gc)
# rellenar vacíos con el vecino más cercano y suavizar
mask = np.isnan(D)
idx = ndimage.distance_transform_edt(mask, return_distances=False, return_indices=True)
D = D[tuple(idx)]
D = ndimage.gaussian_filter(D, 1.2)


def zt(E, N):
    E = np.asarray(E, float); N = np.asarray(N, float); sh = E.shape
    fx = (E.ravel() - GX0) / GR - 0.5; fy = (GY0 - N.ravel()) / GR - 0.5
    return ndimage.map_coordinates(D, [fy, fx], order=1, mode='nearest').reshape(sh)

print('MDT en PAD1', float(zt(P[0], P[1])))

# ---------------------------------------------------------------- zona meteorizada desde la sección L-0
S = json.load(open('/home/claude/v2/sec/seccion_L0.json'))
ts = np.array(S['topo']); ms = np.array(S['meteo'])
def md(u):
    u = np.asarray(u, float)
    top = np.interp(u, ts[:, 0], ts[:, 1]); bas = np.interp(u, ms[:, 0], ms[:, 1], left=np.nan, right=np.nan)
    d = top - bas
    d = np.where(np.isnan(d), np.where(u < ms[0, 0], 28.0, 9.0), d)
    return np.clip(d, 7.0, 30.0)

# ---------------------------------------------------------------- mantos como planos
R = json.load(open('/home/claude/proj/resumen.json'))['rows']
EST = json.load(open('/home/claude/v2/estructura_trazas.json'))
KEY = ('M120', 'M100', 'M90', 'M80')
mantos = []
for r in R:
    e = EST.get(r['manto'], {'dir_buz': 128, 'buz_real': 45.5})
    dd, dip = math.radians(e['dir_buz']), math.radians(e['buz_real'])
    mantos.append(dict(nombre=r['manto'], z0=206.0 - r['techo_m'], tv=r['esp_aparente_m'], dd=dd, tan=math.tan(dip),
                       clave=r['manto'] in KEY and not (r['manto'] == 'M80' and r['techo_m'] > 291)))


def zplano(m, E, N):
    return m['z0'] - m['tan'] * ((np.asarray(E) - P[0]) * math.sin(m['dd']) + (np.asarray(N) - P[1]) * math.cos(m['dd']))

# ---------------------------------------------------------------- textura superior (ortomosaico + trazos)
TW, TH = int((U1 - U0) / PX), int((VN - V0) / PX)
uu = U0 + (np.arange(TW) + 0.5) * PX; vv = VN - (np.arange(TH) + 0.5) * PX
UU, VV = np.meshgrid(uu, vv)
EE, NN = en(UU, VV)
with rasterio.open('/home/claude/out/Vidal_RB/datos/ortomosaico_vidal_2026-11-24.tif') as src:
    O = src.read(); tr = src.transform
cols = ((EE - tr.c) / tr.a).astype(int); rows = ((NN - tr.f) / tr.e).astype(int)
ok = (cols >= 0) & (cols < O.shape[2]) & (rows >= 0) & (rows < O.shape[1])
top = np.zeros((TH, TW, 3), np.uint8); top[:] = (205, 202, 192)
r_, c_ = np.clip(rows, 0, O.shape[1] - 1), np.clip(cols, 0, O.shape[2] - 1)
alpha = O[3][r_, c_] > 0
sel = ok & alpha
for b in range(3):
    top[..., b][sel] = O[b][r_, c_][sel]
# color vivo: un poco más de contraste y saturación que el ortomosaico crudo
f = top.astype(np.float32); g = f.mean(axis=2, keepdims=True)
f = g + (f - g) * 1.12; f = (f - 128) * 1.08 + 128
top = np.clip(f, 0, 255).astype(np.uint8)
img = Image.fromarray(top); dr = ImageDraw.Draw(img)


def topx(E, N):
    d = np.array([E - P[0], N - P[1]])
    u, v = d @ UVEC, d @ VVEC
    return (u - U0) / PX, (VN - v) / PX

def draw_layer(name, color, width, filt=None):
    for f in json.load(open(W + 'gj/' + name + '.geojson'))['features']:
        if filt and not filt(f['properties']): continue
        g = f['geometry']
        if g is None: continue
        t = g['type']; c = g['coordinates']
        parts = [c] if t == 'LineString' else (c if t in ('MultiLineString', 'Polygon') else [r for poly in c for r in poly])
        for p in parts:
            pts = [topx(x, y) for x, y in p]
            if len(pts) > 1: dr.line(pts, fill=color, width=width, joint='curve')
def draw_dashed(name, color, width, on=26, off=12):
    for f in json.load(open(W + 'gj/' + name + '.geojson'))['features']:
        c = f['geometry']['coordinates']; rings = c if f['geometry']['type'] == 'Polygon' else [r for poly in c for r in poly]
        for ring in rings:
            pts = [np.array(topx(x, y)) for x, y in ring]; acc = 0.0; pen = True
            for p0, p1 in zip(pts[:-1], pts[1:]):
                L = float(np.hypot(*(p1 - p0))); t = 0.0
                while t < L:
                    lim = (on if pen else off) - acc; step = min(lim, L - t)
                    if pen: dr.line([tuple(p0 + (p1 - p0) * t / L), tuple(p0 + (p1 - p0) * (t + step) / L)], fill=color, width=width)
                    t += step; acc += step
                    if acc >= (on if pen else off) - 1e-6: acc = 0.0; pen = not pen
draw_layer('licencia_ambiental', (255, 255, 255), 9); draw_layer('licencia_ambiental', (229, 0, 126), 5)
# el título minero no se dibuja: solo el límite de la licencia ambiental
draw_layer('predio_vidal', (25, 25, 25), 9); draw_layer('predio_vidal', (255, 210, 0), 5)
draw_layer('fallas', (150, 50, 40), 4)
draw_layer('trazas_mantos', (60, 60, 60), 2, lambda p: p.get('mayor_1m_pad1') == 0)
draw_layer('trazas_mantos', (255, 255, 255), 9, lambda p: p.get('mayor_1m_pad1') == 1)
draw_layer('trazas_mantos', (10, 10, 10), 5, lambda p: p.get('mayor_1m_pad1') == 1)
draw_layer('linea_L0', (255, 255, 255), 6); draw_layer('linea_L0', (25, 25, 25), 3)
px0, py0 = topx(*P); dr.ellipse([px0 - 9, py0 - 9, px0 + 9, py0 + 9], fill=RUST, outline=(255, 255, 255), width=3)
# propuesta de exploración: desde dic. 2026 la dibuja el visor en vivo desde la hoja compartida; HORNEAR_PROPUESTA=True la pinta en la textura
HORNEAR_PROPUESTA = False
# propuesta de exploración: trincheras (cuadros naranja) y pozos propuestos (círculos azules)
import csv as _csv
PROP = '/home/claude/v2/propuesta/'
POZP = list(_csv.DictReader(open(PROP + 'pozos_propuestos.csv', encoding='utf-8-sig')))
TRIP = list(_csv.DictReader(open(PROP + 'trincheras_propuestas.csv', encoding='utf-8-sig')))
AZUL, NARANJA = (21, 89, 168), (184, 84, 0)
for r in (TRIP if HORNEAR_PROPUESTA else []):
    x, y = topx(float(r['x']), float(r['y'])); dr.rectangle([x - 6, y - 6, x + 6, y + 6], fill=NARANJA, outline=(255, 255, 255), width=2)
ALTP = list(_csv.DictReader(open(PROP + 'alternativas_trincheras.csv', encoding='utf-8-sig')))
for r in (ALTP if HORNEAR_PROPUESTA else []):   # alternativas: cuadro naranja hueco
    x, y = topx(float(r['x']), float(r['y'])); dr.rectangle([x - 7, y - 7, x + 7, y + 7], fill=(255, 255, 255), outline=NARANJA, width=4)
for r in (POZP if HORNEAR_PROPUESTA else []):
    x, y = topx(float(r['x']), float(r['y'])); dr.ellipse([x - 7, y - 7, x + 7, y + 7], fill=AZUL, outline=(255, 255, 255), width=3)
img.save(W + 'tex_superficie.jpg', quality=88)
TEXTOP = img

# ---------------------------------------------------------------- caras laterales con la geología
fnt = ImageFont.truetype(FONT, 26); fnts = ImageFont.truetype(FONTR, 20)


def wall_texture(A, B, nombre, es_L0=False):
    """A, B en (u, v). Devuelve imagen y zmax para la cara vertical de A a B."""
    L = math.hypot(B[0] - A[0], B[1] - A[1]); n = int(L / PX)
    t = (np.arange(n) + 0.5) * PX / L
    u = A[0] + t * (B[0] - A[0]); v = A[1] + t * (B[1] - A[1]); E, N = en(u, v)
    Zt = zt(E, N); Zm = Zt - md(u)
    zmax = float(Zt.max()) + 4
    H = int((zmax - ZBASE) / PX)
    z = zmax - (np.arange(H) + 0.5) * PX
    Z = z[:, None]
    im = np.zeros((H, n, 3), np.uint8); im[:] = ROCA
    im[(Z <= Zt[None]) & (Z > Zm[None])] = METEO
    im[Z > Zt[None]] = (245, 243, 238)
    # estratificación tenue paralela a los mantos (cada 6 m)
    ref = zplano(mantos[0], E, N)
    band = ((ref[None] - Z) % 6.0) < 0.5
    im[band & (Z <= Zm[None])] = (174, 164, 146)
    for m in mantos:
        zt_ = zplano(m, E, N); zb_ = zt_ - max(m['tv'], 2.0)
        msk = (Z <= zt_[None]) & (Z >= zb_[None]) & (Z <= Zm[None])
        im[msk] = CARBON
    imgw = Image.fromarray(im); d = ImageDraw.Draw(imgw)
    d.line([(0, int((zmax - Zt[0]) / PX))] + [(i, int((zmax - Zt[i]) / PX)) for i in range(0, n, 4)], fill=(40, 40, 40), width=3)
    if es_L0:
        i0 = int((0 - A[0]) / (B[0] - A[0]) * n)
        zc = float(zt(*P)); y0 = int((zmax - zc) / PX); y1 = int((zmax - (206 - 300)) / PX)
        d.line([(i0, y0 - 20), (i0, y1)], fill=RUST, width=8)
        d.text((i0 + 14, y0 - 46), 'PAD1', font=fnt, fill=RUST)
        for m in mantos:
            if m['clave']:
                yy = int((zmax - m['z0']) / PX)
                r = [q for q in R if q['manto'] == m['nombre']][0]
                txt = f"{m['nombre']}  {r['esp_aparente_m']:.2f} m".replace('.', ',')
                off = {'M120': 0, 'M100': -34, 'M90': 0, 'M80': 34}[m['nombre']]
                d.line([(i0 + 6, yy), (i0 + 40, yy + off)], fill=(40, 40, 40), width=2)
                d.text((i0 + 46, yy + off - 14), txt, font=fnt, fill=(15, 15, 15))
        # distancia de subafloramiento
        sub = json.load(open('/home/claude/v2/resumen_v2.json'))['subaf']
        for k, a in enumerate(sorted(sub, key=lambda a: -a['dist_pad1_m'])):
            if a['manto'] == 'M120': continue
            xs = int((-a['dist_pad1_m'] - A[0]) / (B[0] - A[0]) * n); yb = int((zmax - a['cota_subaf']) / PX)
            d.ellipse([xs - 6, yb - 6, xs + 6, yb + 6], fill=(15, 15, 15))
        d.text((int((-262 - A[0]) / (B[0] - A[0]) * n) - 10, int((zmax - 150) / PX)), 'M80 · M90 · M100\nsubafloran a 262, 257 y 246 m del PAD1', font=fnts, fill=(25, 25, 25))
    d.text((24, H - 40), nombre, font=fnts, fill=(90, 90, 90))
    return imgw, zmax, (u, v, E, N, Zt)


def wall_mesh(A, B, nombre, es_L0=False, step=5.0):
    imgw, zmax, (u, v, E, N, Zt) = wall_texture(A, B, nombre, es_L0)
    L = math.hypot(B[0] - A[0], B[1] - A[1]); k = int(L / step) + 1
    t = np.linspace(0, 1, k)
    u = A[0] + t * (B[0] - A[0]); v = A[1] + t * (B[1] - A[1]); E, N = en(u, v); Zt = zt(E, N)
    Vt = np.c_[E, N, Zt]; Vb = np.c_[E, N, np.full(k, ZBASE)]
    V = np.r_[Vt, Vb]
    UVt = np.c_[t, (Zt - ZBASE) / (zmax - ZBASE)]; UVb = np.c_[t, np.zeros(k)]
    UV = np.r_[UVt, UVb]
    F = []
    for i in range(k - 1):
        a, b, c, dd_ = i, i + 1, k + i + 1, k + i
        F += [[a, c, b], [a, dd_, c]]
    return V, np.array(F), UV, imgw


def to_model(V):
    Ec, Nc = (BB[0] + BB[2]) / 2, (BB[1] + BB[3]) / 2
    return np.c_[(V[:, 0] - Ec) / ESC, 0.0005 + (V[:, 2] - ZBASE) / ESC, (Nc - V[:, 1]) / ESC]

# bbox del bloque completo (para la hoja del kit)
corn = [en(a, b) for a in (U0, U1) for b in (V0, VN)]
BB = (min(c[0] for c in corn), min(c[1] for c in corn), max(c[0] for c in corn), max(c[1] for c in corn))
print('bbox', BB)


def textured(V, F, UV, image, name, alpha=1.0, double=False, flip_check=None):
    if flip_check is not None:
        m = trimesh.Trimesh(V, F, process=False)
        if np.dot(m.face_normals.mean(axis=0), flip_check) < 0: F = F[:, ::-1]
    buf = io.BytesIO(); image.convert('RGB').save(buf, format='JPEG', quality=86); buf.seek(0)
    mat = trimesh.visual.material.PBRMaterial(name=name, baseColorTexture=Image.open(buf), metallicFactor=0.0, roughnessFactor=1.0,
                                              baseColorFactor=[255, 255, 255, int(255 * alpha)], alphaMode='BLEND' if alpha < 1 else 'OPAQUE', doubleSided=double)
    mesh = trimesh.Trimesh(to_model(V), F, visual=trimesh.visual.TextureVisuals(uv=UV, material=mat), process=False)
    return mesh


def colored(V, F, rgba, name, double=False, flip_check=None):
    if flip_check is not None:
        m = trimesh.Trimesh(V, F, process=False)
        if np.dot(m.face_normals.mean(axis=0), flip_check) < 0: F = F[:, ::-1]
    mat = trimesh.visual.material.PBRMaterial(name=name, baseColorFactor=rgba, metallicFactor=0.0, roughnessFactor=1.0,
                                              alphaMode='BLEND' if rgba[3] < 255 else 'OPAQUE', doubleSided=double)
    return trimesh.Trimesh(to_model(V), F, visual=trimesh.visual.TextureVisuals(material=mat), process=False)

meshes = []
# superficie del bloque sólido (SW) y piel transparente (NE)
def surface(vmin, vmax, step=5.0, alpha=1.0, name='superficie'):
    us = np.arange(U0, U1 + 0.1, step); vs = np.arange(vmin, vmax + 0.1, step)
    UU_, VV_ = np.meshgrid(us, vs)
    E, N = en(UU_, VV_); Z = zt(E, N)
    V = np.c_[E.ravel(), N.ravel(), Z.ravel()]
    UV = np.c_[(UU_.ravel() - U0) / (U1 - U0), (VV_.ravel() - V0) / (VN - V0)]
    nu = len(us); F = []
    for j in range(len(vs) - 1):
        for i in range(nu - 1):
            a = j * nu + i; F += [[a, a + 1, a + nu + 1], [a, a + nu + 1, a + nu]]
    return textured(V, np.array(F), UV, TEXTOP, name, alpha, double=alpha < 1, flip_check=np.array([0, 1, 0]))
meshes.append(surface(V0, 0.0, name='terreno'))
meshes.append(surface(0.0, VN, alpha=0.32, name='terreno_transparente'))

# caras: L-0 (v=0), SW (v=V0), NW (u=U0), SE (u=U1)
for A, B, nom, l0, out in [((U1, 0.0), (U0, 0.0), 'Cara L-0 · vista desde el NE', True, VVEC),
                           ((U0, V0), (U1, V0), 'Cara SW', False, -VVEC),
                           ((U0, 0.0), (U0, V0), 'Cara NW', False, -UVEC),
                           ((U1, V0), (U1, 0.0), 'Cara SE', False, UVEC)]:
    V, F, UV, im = wall_mesh(A, B, nom, l0)
    if l0: im.save(W + 'tex_cara_L0.jpg', quality=88)
    o3 = to_model(np.array([[P[0] + out[0], P[1] + out[1], 0], [P[0], P[1], 0]]))
    meshes.append(textured(V, F, UV, im, 'cara_' + nom.split()[1], flip_check=o3[0] - o3[1]))
# base
cb = [en(*c) for c in ((U0, V0), (U1, V0), (U1, 0.0), (U0, 0.0))]
Vb = np.array([[c[0], c[1], ZBASE] for c in cb])
meshes.append(colored(Vb, np.array([[0, 2, 1], [0, 3, 2]]), [70, 68, 64, 255], 'base', flip_check=np.array([0, -1, 0])))

# mantos clave en la mitad NE (sin roca encima, debajo de la piel transparente)
COL = {'M120': [34, 34, 34, 255], 'M100': [28, 28, 28, 255], 'M90': [28, 28, 28, 255], 'M80': [28, 28, 28, 255]}
for m in mantos:
    if not m['clave']: continue
    us = np.arange(U0, U1 + 0.1, 5.0); vs = np.arange(0.0, VN + 0.1, 5.0)
    UU_, VV_ = np.meshgrid(us, vs); E, N = en(UU_, VV_)
    Zp = zplano(m, E, N); lim = zt(E, N) - md(UU_)
    Zc = np.clip(Zp, ZBASE, None)
    valid = (Zp <= lim) & (Zp >= ZBASE)
    nu = len(us)
    for k, off in enumerate((0.0, -max(m['tv'], 1.5))):
        V = np.c_[E.ravel(), N.ravel(), np.maximum(Zc + off, ZBASE).ravel()]
        F = []
        for j in range(len(vs) - 1):
            for i in range(nu - 1):
                a = j * nu + i
                if valid[j, i] and valid[j, i + 1] and valid[j + 1, i] and valid[j + 1, i + 1]:
                    F += [[a, a + 1, a + nu + 1], [a, a + nu + 1, a + nu]] if k == 0 else [[a, a + nu + 1, a + 1], [a, a + nu, a + nu + 1]]
        if F:
            mm = colored(V, np.array(F), COL[m['nombre']], f"manto_{m['nombre']}_{k}", double=True)
            mm.remove_unreferenced_vertices(); meshes.append(mm)

# pozo PAD1
zc = float(zt(*P))
cyl = trimesh.creation.cylinder(radius=4.0, height=(zc + 14) - (206 - 300), sections=24)
cyl.apply_translation([P[0], P[1], ((zc + 14) + (206 - 300)) / 2])
cv = cyl.vertices
meshes.append(colored(cv, cyl.faces, [156, 61, 31, 255], 'pozo_PAD1'))

# pozos propuestos (VF): 100 m desde el terreno del modelo; solo los que caen dentro del bloque
for r in (POZP if HORNEAR_PROPUESTA else []):
    E_, N_ = float(r['x']), float(r['y']); d_ = np.array([E_ - P[0], N_ - P[1]])
    if not (U0 <= d_ @ UVEC <= U1 and V0 <= d_ @ VVEC <= VN): print('fuera del bloque', r['pozo']); continue
    zc_ = float(zt(E_, N_)); top_, bot_ = zc_ + 10, max(zc_ - float(r['prof_m']), ZBASE)
    cy = trimesh.creation.cylinder(radius=2.6, height=top_ - bot_, sections=20)
    cy.apply_translation([E_, N_, (top_ + bot_) / 2])
    meshes.append(colored(cy.vertices, cy.faces, [21, 89, 168, 255], 'pozo_' + r['pozo'].replace('-', '_')))

scene = trimesh.Scene()
for i, m in enumerate(meshes):
    scene.add_geometry(m, node_name=f'n{i}', geom_name=m.visual.material.name if hasattr(m.visual, 'material') else f'g{i}')
glb = scene.export(file_type='glb', include_normals=True)


def patch_glb(data):
    """KHR_materials_specular (factor 0) y muestreo CLAMP, como en la skill."""
    jlen = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + jlen]); binchunk = data[20 + jlen:]
    js.setdefault('extensionsUsed', [])
    if 'KHR_materials_specular' not in js['extensionsUsed']: js['extensionsUsed'].append('KHR_materials_specular')
    for m in js.get('materials', []):
        m.setdefault('extensions', {})['KHR_materials_specular'] = {'specularFactor': 0.0}
    for s in js.get('samplers', []):
        s['wrapS'] = 33071; s['wrapT'] = 33071
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4)
    out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + len(binchunk)) + struct.pack('<I4s', len(j), b'JSON') + j + binchunk
    return out
glb = patch_glb(glb)
open(W + 'vidal_rb.glb', 'wb').write(glb)
print('GLB MB', round(len(glb) / 1e6, 2), 'caras', sum(len(m.faces) for m in meshes))

# relieve.png (8 bits, z_min = base del bloque) y plano 2D
RW = 1200; RH = int(RW * (BB[3] - BB[1]) / (BB[2] - BB[0]))
xs = BB[0] + (np.arange(RW) + 0.5) * (BB[2] - BB[0]) / RW; ys = BB[3] - (np.arange(RH) + 0.5) * (BB[3] - BB[1]) / RH
XX, YY = np.meshgrid(xs, ys)
d = np.stack([XX - P[0], YY - P[1]], -1); uu_ = d @ UVEC; vv_ = d @ VVEC
inside = (uu_ >= U0) & (uu_ <= U1) & (vv_ >= V0) & (vv_ <= VN)
Zr = np.where(inside, zt(XX, YY), ZBASE)
ZMAX = float(np.ceil(Zr.max() + 1))
Image.fromarray(np.round((Zr - ZBASE) / (ZMAX - ZBASE) * 255).astype(np.uint8)).save(W + 'relieve.png')
json.dump({'bbox': BB, 'z_min': ZBASE, 'z_max': ZMAX, 'escala': ESC}, open(W + 'info.json', 'w'))
print('z_max', ZMAX)
