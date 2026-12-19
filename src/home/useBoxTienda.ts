import { useEffect, useState } from 'react';

// Nombre, precio e imagen de las EDB Box, en vivo desde la tienda (api/tienda.ts).
// Arranca con los datos de datos.ts (nombre e imagen, sin precio); con la respuesta pisa nombre, precio e imagen
// y saca la box que venga sin stock. La respuesta se guarda 30 minutos en sessionStorage.
// Si la función falla o tarda más de 6 segundos, las tarjetas quedan sin precio: nunca un precio viejo ni un cartel de error.

export type BoxBase = { slug: string; nombre: string; imagen: string };
export type Box = BoxBase & { precio: number | null; imagenLocal: string };

type ProductoTienda = { slug: string; nombre: string; precio: number; disponible: boolean; imagen: string };
type Respuesta = { productos: ProductoTienda[]; al: string };

const VIGENCIA_MS = 30 * 60 * 1000;
const TOPE_MS = 6000;
const clave = (slugs: string) => `edb-home-box:${slugs}`;

function guardada(slugs: string): Respuesta | null {
  try {
    const g = JSON.parse(sessionStorage.getItem(clave(slugs)) ?? 'null');
    if (g && typeof g.guardada === 'number' && Date.now() - g.guardada < VIGENCIA_MS && Array.isArray(g.respuesta?.productos)) return g.respuesta;
  } catch { /* sin sessionStorage: se pide de nuevo */ }
  return null;
}

function guardar(slugs: string, respuesta: Respuesta) {
  try { sessionStorage.setItem(clave(slugs), JSON.stringify({ guardada: Date.now(), respuesta })); } catch { /* lleno o bloqueado: no pasa nada */ }
}

function mezclar(base: BoxBase[], respuesta: Respuesta | null): Box[] {
  const por = new Map((respuesta?.productos ?? []).map(p => [p.slug, p]));
  return base
    .filter(b => por.get(b.slug)?.disponible !== false)
    .map(b => {
      const p = por.get(b.slug);
      return {
        slug: b.slug,
        nombre: p?.nombre || b.nombre,
        precio: p && Number.isFinite(p.precio) ? p.precio : null,
        imagen: p?.imagen || b.imagen,
        imagenLocal: b.imagen,
      };
    });
}

export const textoPrecio = (precio: number) => `$${precio.toLocaleString('es-AR')}`;

export function useBoxTienda(base: BoxBase[]): Box[] {
  const slugs = base.map(b => b.slug).join(',');
  const [respuesta, setRespuesta] = useState<Respuesta | null>(() => guardada(slugs));

  useEffect(() => {
    if (respuesta) return;
    const ctrl = new AbortController();
    const tope = window.setTimeout(() => ctrl.abort(), TOPE_MS);
    fetch(`/api/tienda?slugs=${slugs}`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then((d: Respuesta | null) => {
        if (!d || !Array.isArray(d.productos)) return;
        guardar(slugs, d);
        setRespuesta(d);
      })
      .catch(() => { /* caída o más de 6 s: quedan sin precio */ })
      .finally(() => window.clearTimeout(tope));
    return () => { window.clearTimeout(tope); ctrl.abort(); };
  }, [slugs]); // eslint-disable-line react-hooks/exhaustive-deps

  return mezclar(base, respuesta);
}
