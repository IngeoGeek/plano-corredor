/* Vidal RB · maqueta 3D del pozo PAD1 y los mantos de más de 1 m. Único archivo que se edita a mano. */
self.PLANO = {
  version: 9,
  titulo: 'Vidal RB · Pozo PAD1',
  subtitulo: 'Mantos de carbón de más de 1 m · línea de sección L-0 · predio Vidal (Río Blanco), contrato FHD-161',
  color: '#014f7d',
  hoja: { ancho_mm: 818.22, alto_mm: 822.13 },
  marco: { x_mm: 0, y_mm: 0, ancho_mm: 818.22, alto_mm: 822.13,
    E_min: 1031220.681, E_max: 1032857.130, N_min: 1206391.831, N_max: 1208036.099 },
  relieve: { imagen: 'relieve.png', z_min: -110.0, z_max: 274.0, exageracion: 1 },
  // EPSG:3116 · MAGNA-SIRGAS / Colombia Bogotá zone
  proyeccion: { lat_0: 4.59620041666667, lon_0: -74.0775079166667, k: 1, x_0: 1000000, y_0: 1000000, elipsoide: 'GRS80' },
  archivos: { modelo: 'plano_relieve.glb', modelo_iphone: 'plano_relieve.usdz', plano2d: 'plano.jpg', poster: '' },
  etiquetas: [
    { archivo: 'etiquetas/mantos.csv', campo: 'nombre', grupo: 'Subafloramiento de mantos > 1 m', color: '#1c252b' },
    { archivo: 'etiquetas/pozos.csv', campo: 'nombre', grupo: 'Pozos', color: '#b23a1c' },
    { archivo: 'etiquetas/pozos_propuestos.csv', campo: 'nombre', grupo: 'Pozos propuestos', color: '#1559a8' },
    { archivo: 'etiquetas/trincheras_propuestas.csv', campo: 'nombre', grupo: 'Trincheras propuestas', color: '#b85400' },
    { archivo: 'etiquetas/alternativas_trincheras.csv', campo: 'nombre', grupo: 'Alternativas de trinchera', color: '#7a3d00' }
  ],
  // Tablas del rótulo: se leen de los CSV de la carpeta propuesta/. Para actualizar, reemplaza el CSV con las mismas columnas.
  tablas: [
    { titulo: 'Pozos propuestos', archivo: 'propuesta/pozos_propuestos.csv', clave: 'pozo', encabezado: 'Pozo', color: '#1559a8',
      columnas: [['prof_m', 'Prof.', 'n'], ['n_mantos', 'Mantos', 'n'], ['bloques_cortados', 'Bloques'], ['ganancia_m3', 'Gan. (m³)', 'n']],
      detalle: 'mantos', detalle_prefijo: 'Corta: ',
      nota: 'Prof. en metros. Z1.3→Z1.2: el pozo cruza una falla y pasa de un bloque a otro. VF-05 (reubicado), VF-09 y VF-10 aún no tienen mantos ni ganancia en los datos.' },
    { titulo: 'Trincheras propuestas', archivo: 'propuesta/trincheras_propuestas.csv', clave: 'trinchera', encabezado: 'Id', color: '#b85400',
      columnas: [['manto', 'Manto'], ['bloque', 'Bloque'], ['long_afloramiento_m', 'Aflor.', 'n'], ['en_restriccion', 'Restr.'], ['en_bosque_despejado', 'Bosque']],
      nota: 'Aflor.: longitud del afloramiento del manto, en metros. Restr.: dentro de zona de restricción. Bosque: en bosque despejado.' },
    { titulo: 'Alternativas de trinchera', archivo: 'propuesta/alternativas_trincheras.csv', clave: 'alternativa', encabezado: 'Alt.', color: '#7a3d00',
      columnas: [['manto', 'Manto'], ['dist_original_m', 'A orig. (m)', 'n'], ['dist_borde_pit_m', 'Al pit (m)', 'n'], ['en_talud_del_pit', 'En talud']],
      nota: 'Opciones para las trincheras T-01 (M230) y T-04 (M240). La distancia a la original se mide a la primera ubicación propuesta. T-01a cae en el talud del pit.' }
  ],
  ficha: [
    ['Escala', '1:2 000, sin exageración vertical'],
    ['Bloque', '1,38 × 0,94 km cortado por la línea L-0, base a −110 m s. n. m.'],
    ['Cara L-0', 'Sección con el PAD1 y los mantos que corta'],
    ['Mitad NE', 'Terreno transparente: se ven M120, M100, M90 y M80 como planos'],
    ['Mantos', 'Rumbo N33–43E, buzamiento 45–46° al SE (trazas GDB y sección L-0)'],
    ['Límites', 'Predio Vidal en amarillo y licencia ambiental en fucsia'],
    ['Pozos propuestos', '10 (VF-01 a VF-10), en azul; de 100 m, salvo VF-05 y VF-09 de 120 m'],
    ['Trincheras propuestas', '12 (T-01 a T-12), en naranja; alternativas de T-01 y T-04 en cuadro naranja hueco'],
    ['Terreno', 'Curvas c/2 m (GDB FHD-161) y DSM del vuelo donde no hay curvas'],
    ['Curvas en el plano 2D', 'Cada 2 m, índice cada 10 m, del vuelo del 24 nov. 2026'],
    ['Ortomosaico', 'DJI Terra, 24 nov. 2026, 1 321 fotos con RTK FIX'],
    ['Sistema', 'MAGNA-SIRGAS / Colombia Bogotá (EPSG:3116)']
  ],
  elaboro: {
    nombre: 'Msc. Ing. Osney Izaquita',
    titulos: [
      ['Ingeniero Geólogo', 'Universidad Pedagógica y Tecnológica de Colombia'],
      ['Especialista en Aplicación de TIC para la Enseñanza', 'Universidad de Santander'],
      ['Magíster en Gestión de Cuencas Hidrográficas', 'Universidad Santo Tomás'],
      ['Candidato a Magíster en Recursos Digitales Aplicados a la Educación', 'Universidad de Cartagena'],
      ['Piloto de drones', '']
    ]
  },
  pie: { logo: 'logo_invercoal.png', texto: 'Grupo Invercoal' },
  // Registro de quién revisa. Pega en «url» la dirección de la aplicación web de Google Apps Script
  // (termina en /exec). Mientras esté vacía, el visor pide el nombre pero no envía nada.
  registro: { url: '', pedir_nombre: true }
};
