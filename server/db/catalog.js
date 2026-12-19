/**
 * Catálogo de ejemplo para un MINIMARKET (productos variados de consumo diario en Perú).
 *
 * Lo usan:
 *  - db/init.js            -> demo de una instalación nueva (npm run db:reset)
 *  - scripts/cargar-catalogo.js -> agrega lo que falte a una base que ya está en uso (npm run catalogo)
 *
 * El stock indicado es el stock con el que queda cada producto. Las bebidas conservan
 * los códigos del catálogo anterior, así no se duplican en bases que ya las tienen.
 * Precios referenciales en soles; el cliente los ajusta desde Productos.
 */

/** Categorías: nombre, color (para chips y etiquetas) y peso de venta en la demo. */
const CATEGORIES = [
  { name: 'Abarrotes',            color: '#b45309', weight: 6 },
  { name: 'Lácteos y huevos',     color: '#0284c7', weight: 5 },
  { name: 'Gaseosas',             color: '#2563eb', weight: 5 },
  { name: 'Aguas',                color: '#0891b2', weight: 3 },
  { name: 'Jugos y refrescos',    color: '#ea580c', weight: 2 },
  { name: 'Energizantes',         color: '#7c3aed', weight: 1.5 },
  { name: 'Cervezas',             color: '#d97706', weight: 4 },
  { name: 'Licores',              color: '#9f1239', weight: 0.8 },
  { name: 'Snacks y golosinas',   color: '#e11d48', weight: 4 },
  { name: 'Galletas y panadería', color: '#a16207', weight: 4 },
  { name: 'Embutidos',            color: '#be123c', weight: 2 },
  { name: 'Frutas y verduras',    color: '#16a34a', weight: 3 },
  { name: 'Limpieza',             color: '#0e7490', weight: 1.5 },
  { name: 'Cuidado personal',     color: '#9333ea', weight: 1.5 },
  { name: 'Bebés',                color: '#db2777', weight: 0.6 },
  { name: 'Mascotas',             color: '#65a30d', weight: 0.6 },
  { name: 'Otros',                color: '#64748b', weight: 1 },
];

/** Proveedores de ejemplo (ficticios). */
const SUPPLIERS = [
  { key: 'bebidas',   name: 'Distribuidora Andina de Bebidas S.A.C.',      ruc: '20601234561', phone: '01 456 7788', email: 'ventas@andinabebidas.pe', address: 'Av. Argentina 2450, Callao', contact: 'Carlos Ramírez' },
  { key: 'cerveza',   name: 'Cervecera Distribuciones del Norte E.I.R.L.', ruc: '20509876542', phone: '987 654 321', email: 'pedidos@cervenorte.pe',   address: 'Jr. Los Pinos 120, Los Olivos, Lima', contact: 'María Torres' },
  { key: 'aguas',     name: 'Comercial Aguas y Más S.R.L.',                ruc: '20481112223', phone: '01 334 5566', email: 'contacto@aguasymas.pe',   address: 'Av. Universitaria 880, San Miguel', contact: 'Luis Paredes' },
  { key: 'abarrotes', name: 'Comercial Abarrotes del Centro S.A.C.',       ruc: '20605553331', phone: '01 425 1100', email: 'pedidos@abarrotescentro.pe', address: 'Jr. Huallaga 640, Cercado de Lima', contact: 'Rosa Quispe' },
  { key: 'dulces',    name: 'Distribuidora Dulce Hogar S.R.L.',            ruc: '20554443332', phone: '976 300 200', email: 'ventas@dulcehogar.pe',    address: 'Av. Próceres 1550, San Juan de Lurigancho', contact: 'Jorge Huamán' },
  { key: 'mercado',   name: 'Puesto 14 - Mercado Mayorista',               ruc: null,          phone: '955 120 450', email: null,                       address: 'Mercado Mayorista de Santa Anita', contact: 'Don Víctor' },
];

/*
 * Productos por categoría.
 * Fila: [nombre, marca, presentación, compra, venta, stock, mínimo, días para vencer | null, código?]
 */
const P = {
  Abarrotes: { supplier: 'abarrotes', rows: [
    ['Arroz Costeño Extra 1 kg',        'Costeño',    'Bolsa 1 kg',      3.90,  4.80, 40, 15, 360],
    ['Arroz Costeño Extra 5 kg',        'Costeño',    'Bolsa 5 kg',     19.50, 23.50, 12,  4, 360],
    ['Azúcar rubia Dulfina 1 kg',       'Dulfina',    'Bolsa 1 kg',      3.60,  4.50, 35, 12, 360],
    ['Azúcar blanca Cartavio 1 kg',     'Cartavio',   'Bolsa 1 kg',      4.10,  5.00, 18,  8, 360],
    ['Aceite Primor 900 ml',            'Primor',     'Botella 900 ml',  8.40,  9.90, 24, 10, 300],
    ['Aceite Cil 1 L',                  'Cil',        'Botella 1 L',     7.60,  8.90, 15,  8, 300],
    ['Fideos Don Vittorio Spaghetti 450 g', 'Don Vittorio', 'Bolsa 450 g', 2.70,  3.50, 30, 12, 300],
    ['Fideos Molitalia Tallarín 500 g', 'Molitalia',  'Bolsa 500 g',     2.60,  3.30, 25, 10, 300],
    ['Fideos Lavaggi Canuto 250 g',     'Lavaggi',    'Bolsa 250 g',     1.10,  1.50, 30, 10, 300],
    ['Atún Florida en trozos 150 g',    'Florida',    'Lata 150 g',      5.20,  6.50, 28, 10, 720],
    ['Atún Campomar filete 140 g',      'Campomar',   'Lata 140 g',      4.10,  5.20, 20, 10, 720],
    ['Sal de mesa Emsal 1 kg',          'Emsal',      'Bolsa 1 kg',      1.20,  1.80, 20,  6, 720],
    ['Lentejas Costeño 500 g',          'Costeño',    'Bolsa 500 g',     4.20,  5.20, 14,  6, 360],
    ['Frejol canario Costeño 500 g',    'Costeño',    'Bolsa 500 g',     5.80,  7.00, 10,  6, 360],
    ['Avena Quaker 300 g',              'Quaker',     'Bolsa 300 g',     2.90,  3.80, 18,  8, 300],
    ['Café Altomayo instantáneo 50 g',  'Altomayo',   'Frasco 50 g',     6.40,  8.20, 12,  6, 400],
    ['Nescafé Kirma 50 g',              'Nescafé',    'Frasco 50 g',     6.80,  8.50,  5,  6, 400],
    ['Filtrante té McColins x25',       'McColins',   'Caja 25 sobres',  2.20,  3.00, 16,  6, 500],
    ['Filtrante manzanilla Herbi x25',  'Herbi',      'Caja 25 sobres',  2.40,  3.20, 10,  6, 500],
    ['Mayonesa Alacena 190 g',          'Alacena',    'Doypack 190 g',   4.60,  5.80, 22,  8, 180],
    ['Ketchup Alacena 100 g',           'Alacena',    'Doypack 100 g',   1.90,  2.50, 18,  8, 180],
    ['Sillao Kikko 160 ml',             'Kikko',      'Botella 160 ml',  1.40,  2.00, 12,  6, 360],
    ['Ají panca Tarí 85 g',             'Tarí',       'Sobre 85 g',      1.10,  1.60, 15,  6, 180],
    ['Sibarita sazonador x10',          'Sibarita',   'Sobre x10',       1.50,  2.00, 25, 10, 360],
    ['Cocoa Winter\'s 160 g',           'Winter\'s',  'Bolsa 160 g',     3.40,  4.50,  9,  5, 360],
    ['Gelatina Universal fresa 150 g',  'Universal',  'Sobre 150 g',     1.90,  2.60, 14,  6, 360],
    ['Harina Blanca Flor 1 kg',         'Blanca Flor', 'Bolsa 1 kg',     4.30,  5.30,  8,  5, 240],
    ['Leche condensada Nestlé 393 g',   'Nestlé',     'Lata 393 g',      4.70,  5.90, 10,  6, 360],
  ] },
  'Lácteos y huevos': { supplier: 'abarrotes', rows: [
    ['Leche Gloria azul 400 g',         'Gloria',     'Lata 400 g',      3.40,  4.20, 60, 24, 300],
    ['Leche Gloria Six Pack',           'Gloria',     'Pack 6 latas',   19.50, 24.00, 10,  4, 300],
    ['Leche Ideal Amanecer 395 g',      'Ideal',      'Lata 395 g',      2.80,  3.50, 30, 12, 300],
    ['Leche Laive light 1 L',           'Laive',      'Caja 1 L',        4.50,  5.60, 12,  6, 90],
    ['Yogurt Gloria fresa 1 L',         'Gloria',     'Botella 1 L',     5.40,  6.80, 14,  6, 20],
    ['Yogurt Gloria vainilla 1 L',      'Gloria',     'Botella 1 L',     5.40,  6.80,  4,  6, 9],
    ['Mantequilla Laive 200 g',         'Laive',      'Barra 200 g',     6.80,  8.50, 10,  4, 60],
    ['Queso fresco Bonlé 400 g',        'Bonlé',      'Paquete 400 g',   9.20, 11.50,  6,  4, 12],
    ['Huevos rosados x15',              'Granja',     'Bandeja x15',     8.20, 10.00, 10,  6, 25],
    ['Huevos rosados x30',              'Granja',     'Bandeja x30',    15.80, 19.00,  4,  3, 25],
    ['Margarina Dorina 200 g',          'Dorina',     'Pote 200 g',      3.30,  4.20, 12,  6, 150],
  ] },
  Gaseosas: { supplier: 'bebidas', rows: [
    ['Inca Kola 500 ml',            'Inca Kola', 'Botella 500 ml', 1.70,  2.50, 96, 24, 160, '7751271001019'],
    ['Inca Kola 1.5 L',             'Inca Kola', 'Botella 1.5 L',  4.20,  6.00, 40, 12, 150, '7751271001026'],
    ['Inca Kola 3 L',               'Inca Kola', 'Botella 3 L',    7.80, 11.00, 18,  8, 140, '7751271001033'],
    ['Inca Kola Lata 355 ml',       'Inca Kola', 'Lata 355 ml',    1.80,  2.80, 60, 24, 200, '7751271001040'],
    ['Coca-Cola 500 ml',            'Coca-Cola', 'Botella 500 ml', 1.70,  2.50, 88, 24, 170, '7750182001017'],
    ['Coca-Cola 1.5 L',             'Coca-Cola', 'Botella 1.5 L',  4.20,  6.00,  9, 12, 155, '7750182001024'],
    ['Coca-Cola 3 L',               'Coca-Cola', 'Botella 3 L',    7.80, 11.00, 14,  8, 145, '7750182001031'],
    ['Coca-Cola Sin Azúcar 500 ml', 'Coca-Cola', 'Botella 500 ml', 1.80,  2.70, 30, 12, 180, '7750182001048'],
    ['Sprite 500 ml',               'Sprite',    'Botella 500 ml', 1.60,  2.30, 36, 12, 175, '7750182002014'],
    ['Fanta Naranja 500 ml',        'Fanta',     'Botella 500 ml', 1.60,  2.30,  0, 12, null, '7750182003011'],
    ['Pepsi 500 ml',                'Pepsi',     'Botella 500 ml', 1.40,  2.20, 42, 12, 165, '7750670001012'],
    ['Pepsi 3 L',                   'Pepsi',     'Botella 3 L',    6.50,  9.50, 10,  6, 135, '7750670001029'],
    ['Guaraná 500 ml',              'Guaraná',   'Botella 500 ml', 1.40,  2.20, 28, 12, 160, '7750885001015'],
    ['Kola Real 3 L',               'Kola Real', 'Botella 3 L',    4.80,  7.00, 16,  6, 120, '7750885002012'],
  ] },
  Aguas: { supplier: 'aguas', rows: [
    ['San Luis Sin Gas 625 ml', 'San Luis',  'Botella 625 ml', 0.90, 1.50, 80, 24, 300, '7750885101012'],
    ['San Luis Con Gas 625 ml', 'San Luis',  'Botella 625 ml', 0.95, 1.60, 24, 12, 300, '7750885101029'],
    ['San Luis 2.5 L',          'San Luis',  'Bidón 2.5 L',    2.40, 3.80, 18,  8, 300, '7750885101036'],
    ['Cielo 625 ml',            'Cielo',     'Botella 625 ml', 0.70, 1.20, 64, 24, 280, '7751493001014'],
    ['San Mateo 600 ml',        'San Mateo', 'Botella 600 ml', 1.00, 1.80, 11, 12, 290, '7751493001021'],
  ] },
  'Jugos y refrescos': { supplier: 'bebidas', rows: [
    ['Frugos Durazno 1 L',      'Frugos',  'Caja 1 L',       3.20, 4.80, 20,  8, 25, '7750182601013'],
    ['Pulp Durazno 315 ml',     'Pulp',    'Botella 315 ml', 1.10, 1.80, 36, 12, 60, '7750182601020'],
    ['Cifrut Citrus 500 ml',    'Cifrut',  'Botella 500 ml', 0.90, 1.50, 30, 12, 90],
    ['Gatorade Mandarina 500 ml', 'Gatorade', 'Botella 500 ml', 2.20, 3.20, 20, 10, 150],
    ['Chicha Gloria 1 L',       'Gloria',  'Caja 1 L',       3.00, 4.20, 10,  6, 60],
  ] },
  Energizantes: { supplier: 'bebidas', rows: [
    ['Volt Maca 300 ml',      'Volt',     'Botella 300 ml', 1.20, 2.00, 50, 24, 190, '7751493101011'],
    ['Volt Ginseng 300 ml',   'Volt',     'Botella 300 ml', 1.20, 2.00, 44, 24, 190, '7751493101028'],
    ['Red Bull 250 ml',       'Red Bull', 'Lata 250 ml',    4.50, 6.50, 15, 12, 240, '9002490100070'],
    ['Monster Energy 473 ml', 'Monster',  'Lata 473 ml',    5.20, 7.50,  4, 10, 230, '7750182501012'],
  ] },
  Cervezas: { supplier: 'cerveza', rows: [
    ['Pilsen Callao 630 ml',      'Pilsen',     'Botella 630 ml',  4.60,  6.50, 120, 48,  90, '7750243001015'],
    ['Pilsen Callao Lata 355 ml', 'Pilsen',     'Lata 355 ml',     3.00,  4.20,  72, 24, 110, '7750243001022'],
    ['Cristal 650 ml',            'Cristal',    'Botella 650 ml',  4.50,  6.50, 104, 48,  85, '7750243002012'],
    ['Cristal Lata 355 ml',       'Cristal',    'Lata 355 ml',     2.90,  4.00,  20, 24, 100, '7750243002029'],
    ['Cusqueña Dorada 620 ml',    'Cusqueña',   'Botella 620 ml',  5.40,  7.50,  60, 24,  95, '7750243003019'],
    ['Cusqueña Negra 620 ml',     'Cusqueña',   'Botella 620 ml',  5.60,  8.00,  22, 12,  20, '7750243003026'],
    ['Cusqueña Trigo 310 ml',     'Cusqueña',   'Botella 310 ml',  3.60,  5.00,   6, 12,  12, '7750243003033'],
    ['Arequipeña 620 ml',         'Arequipeña', 'Botella 620 ml',  4.40,  6.00,  30, 12,  80, '7750243004016'],
    ['Corona 355 ml',             'Corona',     'Botella 355 ml',  4.80,  7.00,  48, 24, 130, '7501064191015'],
    ['Heineken Lata 355 ml',      'Heineken',   'Lata 355 ml',     4.20,  6.00,  36, 24, 125, '8714800001015'],
    ['Pilsen Six Pack Lata',      'Pilsen',     'Pack 6 latas',   17.00, 23.00,  12,  6, 110, '7750243005013'],
  ] },
  Licores: { supplier: 'cerveza', rows: [
    ['Pisco Queirolo Quebranta 750 ml', 'Queirolo', 'Botella 750 ml', 26.00, 34.00, 6, 3, null],
    ['Vino Tabernero Borgoña 750 ml',   'Tabernero', 'Botella 750 ml', 14.50, 19.00, 10, 4, null],
    ['Ron Cartavio Black 750 ml',       'Cartavio',  'Botella 750 ml', 24.00, 31.00,  4, 3, null],
    ['Four Loko Sandía 473 ml',         'Four Loko', 'Lata 473 ml',     6.50,  9.00, 18, 8, 200],
  ] },
  'Snacks y golosinas': { supplier: 'dulces', rows: [
    ['Papas Lay\'s clásicas 42 g',  'Lays',       'Bolsa 42 g',   1.50, 2.20, 40, 15, 120],
    ['Doritos queso 45 g',          'Doritos',    'Bolsa 45 g',   1.60, 2.30, 36, 15, 120],
    ['Cuates picantes 66 g',        'Cuates',     'Bolsa 66 g',   0.90, 1.30, 30, 12, 120],
    ['Chifles Inka Chips 90 g',     'Inka Chips', 'Bolsa 90 g',   2.80, 3.80, 15,  6, 120],
    ['Maní salado Karinto 90 g',    'Karinto',    'Bolsa 90 g',   2.00, 2.80, 20,  8, 150],
    ['Chocolate Sublime 30 g',      'Sublime',    'Barra 30 g',   1.10, 1.70, 60, 24, 240],
    ['Chocolate Triángulo 30 g',    'Triángulo',  'Barra 30 g',   1.10, 1.70, 40, 20, 240],
    ['Princesa 30 g',               'Princesa',   'Barra 30 g',   0.80, 1.20, 35, 15, 240],
    ['Caramelos Halls menta',       'Halls',      'Barra x9',     0.80, 1.20, 50, 20, 360],
    ['Chicle Trident x5',           'Trident',    'Sobre x5',     1.00, 1.50, 30, 12, 360],
    ['Gomitas Ambrosoli 100 g',     'Ambrosoli',  'Bolsa 100 g',  1.80, 2.60, 18,  8, 300],
    ['Chupetines Globo Pop x24',    'Globo Pop',  'Bolsa x24',    5.50, 7.50,  6,  3, 360],
  ] },
  'Galletas y panadería': { supplier: 'dulces', rows: [
    ['Galleta Soda Field x6',            'Field',     'Paquete x6',     1.60, 2.20, 30, 12, 200],
    ['Galleta Casino menta',             'Casino',    'Paquete 43 g',   0.60, 1.00, 60, 24, 200],
    ['Galleta Oreo 36 g',                'Oreo',      'Paquete 36 g',   0.70, 1.00, 48, 24, 200],
    ['Galleta Morochas',                 'Morochas',  'Paquete 30 g',   0.70, 1.00, 40, 20, 200],
    ['Galleta Ritz x6',                  'Ritz',      'Paquete x6',     2.30, 3.20,  2, 10, 200],
    ['Pan de molde Bimbo blanco 560 g',  'Bimbo',     'Bolsa 560 g',    6.40, 7.90, 10,  5,  8],
    ['Pan de molde Unión integral',      'Unión',     'Bolsa 500 g',    6.10, 7.50,  6,  4,  6],
    ['Panetón D\'Onofrio 900 g',         'D\'Onofrio', 'Caja 900 g',   22.00, 28.00,  8,  3, 90],
    ['Keke Bimbo marmoleado',            'Bimbo',     'Paquete 50 g',   1.20, 1.80, 20,  8, 20],
    ['Tostadas Bimbo 240 g',             'Bimbo',     'Bolsa 240 g',    4.60, 5.90,  8,  4, 90],
  ] },
  Embutidos: { supplier: 'abarrotes', rows: [
    ['Hot dog San Fernando 250 g',     'San Fernando', 'Paquete 250 g',  5.80,  7.20, 12, 6, 25],
    ['Jamonada Laive 200 g',           'Laive',        'Paquete 200 g',  5.20,  6.50,  8, 5, 18],
    ['Jamón inglés Otto Kunz 200 g',   'Otto Kunz',    'Paquete 200 g',  9.50, 11.90,  5, 4, 15],
    ['Chorizo parrillero Braedt 400 g','Braedt',       'Paquete 400 g', 12.00, 14.90,  6, 3, 30],
  ] },
  'Frutas y verduras': { supplier: 'mercado', rows: [
    ['Plátano de seda (unidad)',  'Mercado', 'Unidad',       0.30, 0.50, 80, 30, 6],
    ['Limón (bolsa 1/2 kg)',      'Mercado', 'Bolsa 500 g',  2.20, 3.50, 15,  6, 10],
    ['Papa amarilla (bolsa 1 kg)', 'Mercado', 'Bolsa 1 kg',  3.80, 5.00, 12,  6, 15],
    ['Cebolla roja (bolsa 1 kg)', 'Mercado', 'Bolsa 1 kg',   2.40, 3.50, 12,  6, 20],
    ['Tomate (bolsa 1 kg)',       'Mercado', 'Bolsa 1 kg',   2.80, 4.00,  3,  6, 7],
    ['Manzana delicia (unidad)',  'Mercado', 'Unidad',       0.60, 1.00, 40, 20, 12],
    ['Palta fuerte (unidad)',     'Mercado', 'Unidad',       1.50, 2.50, 20, 10, 5],
    ['Ajos (malla)',              'Mercado', 'Bolsa malla',  1.20, 2.00, 15,  6, 40],
  ] },
  Limpieza: { supplier: 'abarrotes', rows: [
    ['Detergente Bolívar 750 g',        'Bolívar',  'Bolsa 750 g',   8.20, 10.50, 14, 6, null],
    ['Detergente Opal 450 g',           'Opal',     'Bolsa 450 g',   4.10,  5.30, 16, 6, null],
    ['Lejía Clorox 1 L',                'Clorox',   'Botella 1 L',   3.20,  4.30, 18, 6, null],
    ['Lavavajilla Ayudín 360 g',        'Ayudín',   'Pote 360 g',    3.60,  4.70, 12, 6, null],
    ['Jabón de ropa Bolívar',           'Bolívar',  'Barra 190 g',   2.10,  2.90, 24, 8, null],
    ['Papel higiénico Suave x4',        'Suave',    'Paquete x4',    4.90,  6.20, 20, 8, null],
    ['Papel toalla Elite x2',           'Elite',    'Paquete x2',    4.30,  5.50,  8, 4, null],
    ['Bolsas de basura 140 L x10',      'Genérico', 'Paquete x10',   2.80,  4.00, 10, 4, null],
    ['Esponja verde Virutex x3',        'Virutex',  'Paquete x3',    1.90,  2.80, 12, 5, null],
    ['Ambientador Glade lavanda',       'Glade',    'Lata 360 ml',   8.90, 11.50,  2, 3, null],
  ] },
  'Cuidado personal': { supplier: 'abarrotes', rows: [
    ['Shampoo Head & Shoulders 375 ml', 'Head & Shoulders', 'Frasco 375 ml', 15.50, 19.90, 6, 3, 720],
    ['Shampoo Sedal sachet',            'Sedal',     'Sobre 10 ml',   0.40,  0.70, 60, 24, 720],
    ['Jabón Protex 110 g',              'Protex',    'Barra 110 g',   2.60,  3.50, 24, 10, 720],
    ['Jabón Camay 125 g',               'Camay',     'Barra 125 g',   2.20,  3.00, 18,  8, 720],
    ['Pasta dental Colgate 75 ml',      'Colgate',   'Caja 75 ml',    3.40,  4.50, 20,  8, 720],
    ['Cepillo dental Colgate',          'Colgate',   'Unidad',        2.40,  3.50, 12,  6, null],
    ['Desodorante Rexona roll-on',      'Rexona',    'Frasco 50 ml',  7.20,  9.50,  8,  4, 720],
    ['Toallas higiénicas Nosotras x10', 'Nosotras',  'Paquete x10',   3.80,  5.00, 14,  6, 720],
    ['Alcohol medicinal 70° 250 ml',    'Genérico',  'Botella 250 ml', 2.80,  4.00,  0,  6, 720],
  ] },
  Bebés: { supplier: 'abarrotes', rows: [
    ['Pañales Huggies M x10',     'Huggies',   'Paquete x10', 13.50, 16.90, 6, 3, null],
    ['Pañales Babysec G x10',     'Babysec',   'Paquete x10', 11.20, 14.50, 5, 3, null],
    ['Toallitas húmedas Huggies x48', 'Huggies', 'Paquete x48', 5.40, 7.00, 8, 3, 720],
  ] },
  Mascotas: { supplier: 'abarrotes', rows: [
    ['Ricocan adulto 1 kg',   'Ricocan',   'Bolsa 1 kg',   7.80, 9.90, 8, 3, 300],
    ['Mimaskot adulto 1 kg',  'Mimaskot',  'Bolsa 1 kg',   8.40, 10.50, 6, 3, 300],
    ['Ricocat adulto 500 g',  'Ricocat',   'Bolsa 500 g',  5.60, 7.20, 5, 3, 300],
  ] },
  Otros: { supplier: 'bebidas', rows: [
    ['Hielo en cubos 3 kg',         'Hielo',    'Bolsa 3 kg',     2.50,  4.00, 10, 5, null],
    ['Vasos descartables x50',      'Vasos',    'Paquete x50',    3.20,  5.00, 12, 4, null],
    ['Carbón vegetal 3 kg',         'Carbón',   'Bolsa 3 kg',     6.00,  9.00,  8, 3, null],
    ['Pilas Duracell AA x2',        'Duracell', 'Paquete x2',     5.50,  7.50, 10, 4, null],
    ['Fósforos Inti x10',           'Inti',     'Paquete x10',    0.90,  1.50, 15, 5, null],
    ['Recarga de gas 10 kg (vale)', 'Genérico', 'Unidad',        36.00, 42.00,  5, 2, null],
  ] },
};

/** Lista plana de productos con su categoría y proveedor; asigna código interno si no tiene. */
function catalogProducts() {
  const out = [];
  CATEGORIES.forEach((cat, ci) => {
    const group = P[cat.name];
    if (!group) return;
    group.rows.forEach((r, i) => {
      const [name, brand, presentation, purchase, sale, stock, min, expiryDays, code] = r;
      out.push({
        code: code || `20${String(ci + 1).padStart(2, '0')}${String(i + 1).padStart(4, '0')}`,
        name, brand, presentation,
        purchase_price: purchase, sale_price: sale, stock, min_stock: min,
        expiry_days: expiryDays ?? null,
        category: cat.name, supplier: group.supplier,
      });
    });
  });
  return out;
}

module.exports = { CATEGORIES, SUPPLIERS, catalogProducts };
