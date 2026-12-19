// La hoja de ruta del proyecto (página /club/avancesapp, sólo Admin). Los datos viven en la tabla "Hoja de ruta" de Airtable, no en el repo:
// una fila por elemento (Clave = su id, Colección = a qué lista va, Datos = un objeto JSON).
import { TBL, listar } from './sesion.js';

export const HR = { clave: 'fldjrDj13WOj296Dj', coleccion: 'fldwmG2i3mxA81jGv', datos: 'fldZgIgVfYrmHnrlL' } as const;
const LISTAS = ['items', 'bloques', 'hitos', 'movimientos'] as const;

export interface HojaDeRuta { items: any[]; bloques: any[]; hitos: any[]; movimientos: any[]; meta: Record<string, unknown> | null; errores: number }

// Las filas que no sirven (sin Clave, Colección desconocida, Datos que no son un objeto JSON) se saltean y suman a `errores`.
export function armarHojaDeRuta(filas: any[]): HojaDeRuta {
  const out: HojaDeRuta = { items: [], bloques: [], hitos: [], movimientos: [], meta: null, errores: 0 };
  for (const f of filas) {
    const c = f?.fields ?? {};
    const clave = String(c[HR.clave] ?? '').trim();
    const col = String(c[HR.coleccion]?.name ?? c[HR.coleccion] ?? '').trim();
    let datos: unknown = null;
    try { datos = JSON.parse(String(c[HR.datos] ?? '')); } catch { datos = null; }
    const objeto = datos !== null && typeof datos === 'object' && !Array.isArray(datos);
    if (!clave || !objeto || !(col === 'meta' || (LISTAS as readonly string[]).includes(col))) { out.errores++; continue; }
    if (col === 'meta') { if (clave === 'estado') out.meta = datos as Record<string, unknown>; continue; }
    out[col as typeof LISTAS[number]].push({ id: clave, ...(datos as object) });
  }
  return out;
}

export async function leerHojaDeRuta(): Promise<HojaDeRuta> {
  return armarHojaDeRuta(await listar(TBL.hojaRuta, [HR.clave, HR.coleccion, HR.datos]));
}
