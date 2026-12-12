/* Vidal RB · maqueta 3D del pozo PAD1 y los mantos de más de 1 m. Único archivo que se edita a mano. */
self.PLANO = {
  version: 1,
  titulo: 'Vidal RB · Pozo PAD1',
  subtitulo: 'Mantos de carbón de más de 1 m · línea de sección L-0 · predio Vidal (Río Blanco), contrato FHD-161',
  color: '#0959a8',
  hoja: { ancho_mm: 818.22, alto_mm: 822.13 },
  marco: { x_mm: 0, y_mm: 0, ancho_mm: 818.22, alto_mm: 822.13,
    E_min: 1031220.681, E_max: 1032857.130, N_min: 1206391.831, N_max: 1208036.099 },
  relieve: { imagen: 'relieve.png', z_min: -110.0, z_max: 274.0, exageracion: 1 },
  // EPSG:3116 · MAGNA-SIRGAS / Colombia Bogotá zone
  proyeccion: { lat_0: 4.59620041666667, lon_0: -74.0775079166667, k: 1, x_0: 1000000, y_0: 1000000, elipsoide: 'GRS80' },
  archivos: { modelo: 'plano_relieve.glb', modelo_iphone: 'plano_relieve.usdz', plano2d: 'plano.jpg', poster: '' },
  etiquetas: [
    { archivo: 'etiquetas/mantos.csv', campo: 'nombre', grupo: 'Subafloramiento de mantos > 1 m', color: '#1c252b' },
    { archivo: 'etiquetas/pozos.csv', campo: 'nombre', grupo: 'Pozos', color: '#b23a1c' }
  ],
  // Hoja de Google compartida (Apps Script publicado como app web). Con la URL vacía el visor usa los CSV de propuesta/.
  servicio: { url: 'https://script.google.com/macros/s/AKfycbxhBwLbrpbTDAkwmW7Y9_AuLKWygmgE41XpP6_Db-JttjroP5JNiEEl6RWoOoDAIrFV3Q/exec' },
  // Puntos que se editan desde el visor. Columnas = encabezados de la hoja y de los CSV.
  // tipo: n = número, sino = Sí/No; obligatorio = true. simbolo: circulo, cuadro o cuadro-hueco.
  capas_editables: [
    { id: 'pozos', titulo: 'Pozos propuestos', archivo: 'propuesta/pozos_propuestos.csv', clave: 'pozo', color: '#1559a8', simbolo: 'circulo',
      etiqueta: '{pozo}', profundidad: 'prof_m',
      campos: [['pozo', 'Pozo', '', true], ['x', 'Este (X)', 'n', true], ['y', 'Norte (Y)', 'n', true], ['z', 'Cota del collar (m s. n. m.)', 'n'],
        ['prof_m', 'Profundidad (m)', 'n'], ['n_mantos', 'Número de mantos', 'n'], ['bloques_cortados', 'Bloques que corta (ej.: Z1.3 → Z1.2)'],
        ['cruza_falla', 'Cruza falla', 'sino'], ['ganancia_m3', 'Ganancia (m³)', 'n'], ['mantos', 'Mantos que corta, separados por espacio']],
      alias: { hole_id: 'pozo', max_depth: 'prof_m', profundidad: 'prof_m' },
      columnas: [['prof_m', 'Prof.', 'n'], ['n_mantos', 'Mantos', 'n'], ['bloques_cortados', 'Bloques'], ['ganancia_m3', 'Gan. (m³)', 'n']],
      detalle: 'mantos', detalle_prefijo: 'Corta: ',
      nota: 'Prof. en metros. Z1.3→Z1.2: el pozo cruza una falla y pasa de un bloque a otro.' },
    { id: 'trincheras', titulo: 'Trincheras propuestas', archivo: 'propuesta/trincheras_propuestas.csv', clave: 'trinchera', clave_alterna: 'manto',
      color: '#b85400', simbolo: 'cuadro', etiqueta: '{trinchera} · {manto}', prefijo_id: 'T-',
      agrupar: { distancia: 45, mismo: 'bloque', campo: 'manto', texto: 'Trincheras {min}–{max}' },
      campos: [['trinchera', 'Trinchera (Id)', '', true], ['bloque', 'Bloque'], ['manto', 'Manto'], ['x', 'Este (X)', 'n', true], ['y', 'Norte (Y)', 'n', true],
        ['long_afloramiento_m', 'Longitud del afloramiento (m)', 'n'], ['en_restriccion', 'En zona de restricción', 'sino'], ['en_bosque_despejado', 'En bosque despejado', 'sino']],
      columnas: [['manto', 'Manto'], ['bloque', 'Bloque'], ['long_afloramiento_m', 'Aflor.', 'n'], ['en_restriccion', 'Restr.'], ['en_bosque_despejado', 'Bosque']],
      nota: 'Aflor.: longitud del afloramiento del manto, en metros. Restr.: dentro de zona de restricción. Bosque: en bosque despejado.' },
    { id: 'alternativas', titulo: 'Alternativas de trinchera', archivo: 'propuesta/alternativas_trincheras.csv', clave: 'alternativa',
      color: '#7a3d00', simbolo: 'cuadro-hueco', etiqueta: '{alternativa} (alt. {manto})',
      campos: [['alternativa', 'Alternativa (Id)', '', true], ['trinchera', 'Trinchera a la que reemplaza'], ['bloque', 'Bloque'], ['manto', 'Manto'],
        ['x', 'Este (X)', 'n', true], ['y', 'Norte (Y)', 'n', true], ['dist_original_m', 'Distancia a la original (m)', 'n'],
        ['dist_borde_pit_m', 'Distancia al borde del pit (m)', 'n'], ['en_talud_del_pit', 'En el talud del pit', 'sino']],
      columnas: [['manto', 'Manto'], ['dist_original_m', 'A orig. (m)', 'n'], ['dist_borde_pit_m', 'Al pit (m)', 'n'], ['en_talud_del_pit', 'En talud']],
      nota: 'Opciones para trincheras existentes. La distancia a la original se mide a la primera ubicación propuesta.' }
  ],
  ficha: [
    ['Escala', '1:2 000, sin exageración vertical'],
    ['Bloque', '1,38 × 0,94 km cortado por la línea L-0, base a −110 m s. n. m.'],
    ['Cara L-0', 'PAD1 de 300 m. El manto M120 subaflora a 6 m.'],
    ['Mitad NE', 'Terreno transparente: se ven M120, M100, M90 y M80 como planos'],
    ['Mantos', 'Rumbo N33–43E, buzamiento 45–46° al SE (trazas GDB y sección L-0)'],
    ['Límites', 'Predio Vidal en amarillo y licencia ambiental en fucsia'],
    ['Pozos propuestos', 'En azul, con su profundidad dibujada en la maqueta'],
    ['Puntos editables', 'Pozos, trincheras y alternativas se leen de la hoja compartida y se editan desde el panel'],
    ['Trincheras propuestas', 'En naranja; las alternativas, en cuadro naranja hueco'],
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
  // (termina en /exec). La consulta es libre. La edición solicita el nombre y la clave.
  registro: { url: '', pedir_nombre: false }
};
