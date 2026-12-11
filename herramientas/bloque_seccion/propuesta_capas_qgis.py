"""Vidal RB · propuesta de exploración (pozos VF y trincheras) en el GeoPackage y en el proyecto QGIS.
Uso: python3 propuesta_capas.py  (lee los CSV de /home/claude/v2/propuesta y actualiza datos/Vidal_RB.gpkg y Vidal_RB.qgz)
También se puede ejecutar dentro de build_qgis_v3.py con exec(), donde ya existen proj y G."""
import os, csv
os.environ.setdefault('QT_QPA_PLATFORM', 'offscreen')
from osgeo import ogr, osr

PROP = '/home/claude/v2/propuesta/'
AZUL, NARANJA = '#1559a8', '#b85400'
GRUPOS = {'M115': 'M115–M120', 'M118': 'M115–M120', 'M119': 'M115–M120', 'M120': 'M115–M120', 'M80': 'M80–M90', 'M90': 'M80–M90'}


def escribir_gpkg(gpkg):
    ds = ogr.Open(gpkg, 1); srs = osr.SpatialReference(); srs.ImportFromEPSG(3116)
    for nombre in ('pozos_propuestos', 'trincheras_propuestas', 'alternativas_trincheras'):
        if ds.GetLayerByName(nombre) is not None: ds.DeleteLayer(nombre)
    # pozos
    lp = ds.CreateLayer('pozos_propuestos', srs, ogr.wkbPoint)
    for n, t in [('pozo', ogr.OFTString), ('z', ogr.OFTReal), ('prof_m', ogr.OFTReal), ('n_mantos', ogr.OFTInteger),
                 ('bloques_cortados', ogr.OFTString), ('cruza_falla', ogr.OFTString), ('ganancia_m3', ogr.OFTInteger64), ('mantos', ogr.OFTString)]:
        lp.CreateField(ogr.FieldDefn(n, t))
    for r in csv.DictReader(open(PROP + 'pozos_propuestos.csv', encoding='utf-8-sig')):
        f = ogr.Feature(lp.GetLayerDefn())
        for k in ('pozo', 'bloques_cortados', 'mantos'): f.SetField(k, r[k].strip())
        f.SetField('z', float(r['z'])); f.SetField('prof_m', float(r['prof_m']))
        if r['n_mantos'].strip(): f.SetField('n_mantos', int(r['n_mantos']))
        f.SetField('cruza_falla', 'Sí' if r['cruza_falla'].strip() == 'True' else 'No')
        if r['ganancia_m3'].strip(): f.SetField('ganancia_m3', int(float(r['ganancia_m3'])))
        f.SetGeometry(ogr.CreateGeometryFromWkt(f"POINT ({r['x']} {r['y']})")); lp.CreateFeature(f)
    # trincheras (etiqueta: una sola por grupo de trincheras vecinas del mismo bloque)
    lt = ds.CreateLayer('trincheras_propuestas', srs, ogr.wkbPoint)
    for n, t in [('trinchera', ogr.OFTString), ('bloque', ogr.OFTString), ('manto', ogr.OFTString), ('long_afloramiento_m', ogr.OFTReal),
                 ('en_restriccion', ogr.OFTString), ('en_bosque_despejado', ogr.OFTString), ('etiqueta', ogr.OFTString)]:
        lt.CreateField(ogr.FieldDefn(n, t))
    vistos = set()
    for r in csv.DictReader(open(PROP + 'trincheras_propuestas.csv', encoding='utf-8-sig')):
        f = ogr.Feature(lt.GetLayerDefn()); g = GRUPOS.get(r['manto'], r['manto'])
        f.SetField('trinchera', r['trinchera']); f.SetField('bloque', r['bloque']); f.SetField('manto', r['manto']); f.SetField('long_afloramiento_m', float(r['long_afloramiento_m']))
        f.SetField('en_restriccion', 'Sí' if r['en_restriccion'].strip() == 'True' else 'No')
        f.SetField('en_bosque_despejado', 'Sí' if r['en_bosque_despejado'].strip() == 'True' else 'No')
        f.SetField('etiqueta', None if g in vistos else (('T ' + g) if r['manto'] in GRUPOS else f"{r['trinchera']} {r['manto']}")); vistos.add(g)
        f.SetGeometry(ogr.CreateGeometryFromWkt(f"POINT ({r['x']} {r['y']})")); lt.CreateFeature(f)
    # alternativas de trinchera
    la = ds.CreateLayer('alternativas_trincheras', srs, ogr.wkbPoint)
    for n, t in [('trinchera', ogr.OFTString), ('alternativa', ogr.OFTString), ('bloque', ogr.OFTString), ('manto', ogr.OFTString),
                 ('dist_original_m', ogr.OFTReal), ('dist_borde_pit_m', ogr.OFTReal), ('en_talud_del_pit', ogr.OFTString)]:
        la.CreateField(ogr.FieldDefn(n, t))
    for r in csv.DictReader(open(PROP + 'alternativas_trincheras.csv', encoding='utf-8-sig')):
        f = ogr.Feature(la.GetLayerDefn())
        for k in ('trinchera', 'alternativa', 'bloque', 'manto'): f.SetField(k, r[k])
        f.SetField('dist_original_m', float(r['dist_original_m'])); f.SetField('dist_borde_pit_m', float(r['dist_borde_pit_m']))
        f.SetField('en_talud_del_pit', 'Sí' if r['en_talud_del_pit'].strip() == 'True' else 'No')
        f.SetGeometry(ogr.CreateGeometryFromWkt(f"POINT ({r['x']} {r['y']})")); la.CreateFeature(f)
    ds = None


def capas_propuesta(proj, G):
    """Agrega (o reemplaza) el grupo «Propuesta de exploración» arriba del árbol. Devuelve [trincheras, pozos]."""
    from qgis.core import (QgsVectorLayer, QgsMarkerSymbol, QgsSingleSymbolRenderer, QgsPalLayerSettings, QgsTextFormat,
                           QgsTextBufferSettings, QgsVectorLayerSimpleLabeling, QgsUnitTypes)
    from qgis.PyQt.QtGui import QColor, QFont
    root = proj.layerTreeRoot()
    viejo = root.findGroup('Propuesta de exploración')
    if viejo is not None:
        for l in [n.layer() for n in viejo.findLayers()]: proj.removeMapLayer(l.id())
        root.removeChildNode(viejo)
    grupo = root.insertGroup(0, 'Propuesta de exploración')

    def fmt(color, size):
        t = QgsTextFormat(); f = QFont('IBM Plex Sans'); f.setWeight(QFont.DemiBold); t.setFont(f); t.setSize(size)
        t.setSizeUnit(QgsUnitTypes.RenderPoints); t.setColor(QColor(color))
        b = QgsTextBufferSettings(); b.setEnabled(True); b.setSize(0.8); b.setColor(QColor('#ffffff')); t.setBuffer(b); return t

    def etiquetar(l, campo, t, dx):
        s = QgsPalLayerSettings(); s.fieldName = campo; s.setFormat(t)
        s.placement = QgsPalLayerSettings.OverPoint; s.quadOffset = QgsPalLayerSettings.QuadrantRight; s.xOffset = dx
        s.priority = 9; l.setLabeling(QgsVectorLayerSimpleLabeling(s)); l.setLabelsEnabled(True)

    lt = QgsVectorLayer(f'{G}|layername=trincheras_propuestas', 'Trincheras propuestas', 'ogr'); assert lt.isValid()
    lt.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple(
        {'name': 'square', 'size': '2.2', 'color': NARANJA, 'outline_color': '#ffffff', 'outline_width': '0.35'})))
    etiquetar(lt, 'etiqueta', fmt(NARANJA, 6.2), 1.2)
    la = QgsVectorLayer(f'{G}|layername=alternativas_trincheras', 'Alternativas de trinchera', 'ogr'); assert la.isValid()
    la.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple(
        {'name': 'square', 'size': '2.4', 'color': '#ffffff', 'outline_color': NARANJA, 'outline_width': '0.6'})))
    etiquetar(la, 'alternativa', fmt('#7a3d00', 6.2), 1.2)
    lp = QgsVectorLayer(f'{G}|layername=pozos_propuestos', 'Pozos propuestos', 'ogr'); assert lp.isValid()
    lp.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple(
        {'name': 'circle', 'size': '2.8', 'color': AZUL, 'outline_color': '#ffffff', 'outline_width': '0.45'})))
    etiquetar(lp, 'pozo', fmt(AZUL, 7.0), 1.5)
    for l in (lp, lt, la): proj.addMapLayer(l, False); grupo.addLayer(l)
    return [la, lt, lp]


if __name__ == '__main__':
    from qgis.core import QgsApplication, QgsProject
    QgsApplication.setPrefixPath('/usr', True); app = QgsApplication([], False); app.initQgis()
    OUT = '/home/claude/out/Vidal_RB/'; G = OUT + 'datos/Vidal_RB.gpkg'
    escribir_gpkg(G)
    proj = QgsProject.instance(); assert proj.read(OUT + 'Vidal_RB.qgz')
    capas_propuesta(proj, G)
    assert proj.write(OUT + 'Vidal_RB.qgz'); print('proyecto guardado con la propuesta')
    app.exitQgis()
