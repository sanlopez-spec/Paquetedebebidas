// Nombre, precio, stock e imagen de productos de la tienda (Tiendanube), para el carrusel de EDB Box de la home.
//
//   GET /api/tienda?slugs=box-spritz,box-whisky-irlandes,…   (entre 1 y 12 slugs)
//   → { productos: [{ slug, nombre, precio, disponible, imagen }], al: <ISO> }
//
// Por cada slug pide https://www.estaciondebebidas.com/productos/<slug>/ (siempre ese host), en paralelo y con 5 s de tope,
// y lee el JSON-LD "Product" de la página: name, offers.price, offers.availability (disponible si termina en InStock) e image.
// Responde solo con los que pudo leer. Con al menos uno, la CDN de Vercel lo guarda 30 minutos; con ninguno, 502 sin caché.
// Sin variables de entorno.

const TIENDA = 'https://www.estaciondebebidas.com';
const HOST = 'www.estaciondebebidas.com';
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const TOPE_MS = 5000;
const MAX_SLUGS = 12;

export type ProductoTienda = { slug: string; nombre: string; precio: number; disponible: boolean; imagen: string };

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'Método no permitido' });
  }
  const crudo = req.query?.slugs;
  const texto = Array.isArray(crudo) ? crudo.join(',') : String(crudo ?? '');
  const lista = texto.split(',');
  if (!texto || lista.length > MAX_SLUGS || !lista.every(s => SLUG.test(s))) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: `slugs: entre 1 y ${MAX_SLUGS}, separados por comas` });
  }
  const slugs = [...new Set(lista)];
  const leidos = await Promise.all(slugs.map(leerProducto));
  const productos = leidos.filter((p): p is ProductoTienda => p !== null);
  const al = new Date().toISOString();
  if (!productos.length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'No se pudo leer la tienda', productos: [], al });
  }
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
  return res.status(200).json({ productos, al });
}

async function leerProducto(slug: string): Promise<ProductoTienda | null> {
  try {
    const r = await fetch(`${TIENDA}/productos/${slug}/`, {
      headers: { 'User-Agent': 'edb.com.ar (home)', Accept: 'text/html' },
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (!r.ok) return null;
    if (r.url && new URL(r.url).hostname !== HOST) return null;
    return productoDeHtml(slug, await r.text());
  } catch {
    return null; // tope de tiempo, red, página rara: ese producto no viene
  }
}

// El producto del JSON-LD de la página, o null si no hay uno con nombre y precio.
// Toma el bloque "@type": "Product"; si hubiera más de uno (productos relacionados), el de ese slug.
export function productoDeHtml(slug: string, html: string): ProductoTienda | null {
  const bloques = /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
  const candidatos: Candidato[] = [];
  for (const m of html.matchAll(bloques)) juntarProductos(leerJson(m[1]), candidatos, 0, true);
  const primeraOferta = (p: any) => (Array.isArray(p.offers) ? p.offers[0] : p.offers);
  const suUrl = new RegExp(`/productos/${slug}(?:[/?#]|$)`); // el slug ya pasó por SLUG: solo letras, números y guiones
  const esDeEsteSlug = (p: any) => [p['@id'], p.url, primeraOferta(p)?.url].some(u => typeof u === 'string' && suUrl.test(u));
  const p = (candidatos.find(c => esDeEsteSlug(c.p)) ?? candidatos.find(c => c.principal) ?? candidatos[0])?.p;
  if (!p) return null;
  const oferta = primeraOferta(p);
  const nombre = decodificar(String(p.name ?? '')).replace(/\s+/g, ' ').trim();
  const precio = Number(oferta?.price);
  if (!nombre || !Number.isFinite(precio) || precio <= 0) return null;
  return {
    slug,
    nombre,
    precio,
    disponible: String(oferta?.availability ?? '').endsWith('InStock'),
    imagen: imagenDe(p.image),
  };
}

function leerJson(texto: string): unknown {
  try { return JSON.parse(texto); } catch { /* sigue */ }
  try { return JSON.parse(texto.replace(/[\u0000-\u001F]+/g, ' ')); } catch { return null; } // saltos de renglón dentro de textos
}

// Los objetos "@type": "Product" de un bloque. "principal": el bloque mismo, o dentro de @graph o mainEntity (no en listas de relacionados).
type Candidato = { p: any; principal: boolean };
function juntarProductos(d: any, lista: Candidato[], prof: number, principal: boolean): void {
  if (!d || typeof d !== 'object' || prof > 8) return;
  if (Array.isArray(d)) { for (const x of d) juntarProductos(x, lista, prof + 1, principal); return; }
  const tipo = d['@type'];
  if (tipo === 'Product' || (Array.isArray(tipo) && tipo.includes('Product'))) { lista.push({ p: d, principal }); return; }
  for (const [k, v] of Object.entries(d)) juntarProductos(v, lista, prof + 1, principal && (k === '@graph' || k === 'mainEntity'));
}

// La imagen, siempre con https (Tiendanube la escribe a veces como //cdn…)
function imagenDe(img: any): string {
  const u = Array.isArray(img) ? img[0] : img;
  const s = typeof u === 'string' ? u : typeof u?.url === 'string' ? u.url : '';
  const https = s.startsWith('//') ? `https:${s}` : s.replace(/^http:\/\//i, 'https://');
  return /^https:\/\/[^\s"'<>]+$/.test(https) ? https : '';
}

function decodificar(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}
