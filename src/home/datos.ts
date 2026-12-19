// Lo propio de la home: links, mensajes y los datos del mosaico de la tienda.
// Los datos de los locales están en src/comun/locales.ts.

export const TIENDA = 'https://www.estaciondebebidas.com';
export const UTM = 'utm_source=edb.com.ar&utm_medium=home';   // + &utm_content=<qué se tocó>
export const WHATSAPP = '5491128833566';                      // el de la tienda. No es el del club ni el del cotizador: esos no se tocan.
export const INSTAGRAM = 'https://www.instagram.com/estaciondebebidas/';
export const FACEBOOK = 'https://www.facebook.com/estaciondebebidas';
export const BOX_TODAS = '/regalos/edb-box1/';
export const MENSAJE_DEGUSTACIONES = 'Hola, quiero que me avisen cuando empiecen las degustaciones.';
export const FOTO_LOCALES = { noche: '/home/frente-barracas.jpg', dia: '' };   // dia: vacío hasta que llegue la foto

// Link a la tienda con las tres UTM. ruta empieza con / (y puede traer ?q=...); contenido dice qué se tocó.
export const enTienda = (ruta: string, contenido: string) =>
  `${TIENDA}${ruta}${ruta.includes('?') ? '&' : '?'}${UTM}&utm_content=${encodeURIComponent(contenido)}`;

export const enWhatsApp = (mensaje?: string) =>
  `https://wa.me/${WHATSAPP}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`;

// Categorías de la tienda (los botones de abajo del buscador).
export const categorias = [
  { id: 'vinos',      nombre: 'Vinos',      ruta: '/vinos/' },
  { id: 'espumantes', nombre: 'Espumantes', ruta: '/espumantes/' },
  { id: 'whisky',     nombre: 'Whisky',     ruta: '/whisky/' },
  { id: 'destilados', nombre: 'Destilados', ruta: '/destilados/' },
  { id: 'cervezas',   nombre: 'Cervezas',   ruta: '/cervezas/' },
  { id: 'regalos',    nombre: 'Regalos',    ruta: '/regalos/' },
];

// EDB Box del carrusel: slug de la tienda (www.estaciondebebidas.com/productos/<slug>/), nombre e imagen de respaldo.
// El nombre, el precio, la imagen y el stock llegan de la tienda por /api/tienda; una box sin stock no se muestra.
export const box = [
  { slug: 'box-spritz',                  nombre: 'Box Spritz',                  imagen: '/home/box-spritz.jpg' },
  { slug: 'box-malbec-en-tres-regiones', nombre: 'Box Malbec en tres regiones', imagen: '/home/box-malbec-en-tres-regiones.jpg' },
  { slug: 'box-whisky-irlandes',         nombre: 'Box Whisky irlandés',         imagen: '/home/box-whisky-irlandes.jpg' },
  { slug: 'box-tres-trapenses',          nombre: 'Box La Trappe',               imagen: '/home/box-tres-trapenses.jpg' },
  { slug: 'box-brindis-para-dos',        nombre: 'Box Brindis para dos',        imagen: '/home/box-brindis-para-dos.jpg' },
  { slug: 'box-la-hora-del-vermut',      nombre: 'Box La hora del vermut',      imagen: '/home/box-la-hora-del-vermut.jpg' },
];

// Botellas de la fila de abajo (solo en computadora): cada una abre la búsqueda de su marca en la tienda.
// alto: % del alto de la fila. ancho y altoImg: tamaño real de la imagen.
export const botellas = [
  { id: 'angelica-zapata', nombre: 'Angélica Zapata',            busqueda: 'angelica+zapata', alto: 100, imagen: '/home/botella-angelica-zapata.jpg', ancho: 101, altoImg: 360 },
  { id: 'saint-felicien',  nombre: 'Saint Felicien Rosé',        busqueda: 'saint+felicien',  alto: 86,  imagen: '/home/botella-saint-felicien.jpg',  ancho: 234, altoImg: 580 },
  { id: 'baron-b',         nombre: 'Baron B',                    busqueda: 'baron+b',         alto: 100, imagen: '/home/botella-baron-b.jpg',         ancho: 195, altoImg: 580 },
  { id: 'bombay',          nombre: 'Bombay Sapphire',            busqueda: 'bombay',          alto: 88,  imagen: '/home/botella-bombay.jpg',          ancho: 127, altoImg: 357 },
  { id: 'johnnie-walker',  nombre: 'Johnnie Walker Black Label', busqueda: 'johnnie+walker',  alto: 92,  imagen: '/home/botella-johnnie-walker.jpg',  ancho: 155, altoImg: 579 },
  { id: 'jagermeister',    nombre: 'Jägermeister',               busqueda: 'jagermeister',    alto: 76,  imagen: '/home/botella-jagermeister.jpg',    ancho: 148, altoImg: 352 },
  { id: 'aperol',          nombre: 'Aperol',                     busqueda: 'aperol',          alto: 90,  imagen: '/home/botella-aperol.jpg',          ancho: 153, altoImg: 580 },
  { id: 'schofferhofer',   nombre: 'Schöfferhofer',              busqueda: 'schofferhofer',   alto: 82,  imagen: '/home/botella-schofferhofer.jpg',   ancho: 103, altoImg: 354 },
  { id: 'chimay',          nombre: 'Chimay',                     busqueda: 'chimay',          alto: 60,  imagen: '/home/botella-chimay.jpg',          ancho: 145, altoImg: 356 },
];
