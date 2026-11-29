// Catálogo de vinos del Panel Admin: un renglón por vino (Vino + Bodega + Añada + Formato) con el total en guarda y el reparto por cava, y la
// ficha editable (se corrige en todas las filas del vino). Sin precios ni datos personales. Sólo lo llama api/admin-cavas.ts, que ya validó al Admin.
import { FLD, TBL, listar } from './sesion.js';
import { B, Mal, norm, opcionesDe } from './compras-admin.js';
import { cargarBase, escribir } from './panel.js';

const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();
const CAMPOS = [B.vino, B.bodega, B.anada, B.cepa, B.tipo, B.region, B.provincia, B.formato, B.vivino, B.linea, B.icono, B.cava, B.enGuarda, B.fecha, FLD.bRevisar];

export const claveDe = (f: Record<string, any>) => `${norm(txt(f[B.vino]))}~${norm(txt(f[B.bodega]))}~${Number(f[B.anada]) || ''}~${norm(txt(f[B.formato]))}`;
const filas = () => listar(TBL.botellas, CAMPOS);

export async function catalogo() {
  const [todas, base] = await Promise.all([filas(), cargarBase()]);
  const cavas = new Map(base.cavas.map(c => [c.id, c]));
  const grupos = new Map<string, any[]>();
  for (const b of todas) { if (!txt(b.fields[B.vino])) continue; const k = claveDe(b.fields); (grupos.get(k) ?? grupos.set(k, []).get(k)!).push(b); }
  const primero = (rs: any[], c: string) => rs.map(r => txt(r.fields[c])).find(Boolean) ?? '';
  const vinos = [];
  for (const [clave, rs] of grupos) {
    const revisar = rs.filter(r => r.fields[FLD.bRevisar]);
    const porCava = new Map<string, number>();
    for (const r of rs) { const n = Number(r.fields[B.enGuarda]) || 0, id = ((r.fields[B.cava] ?? []) as string[])[0]; if (id) porCava.set(id, (porCava.get(id) ?? 0) + n); }
    const total = [...porCava.values()].reduce((s, n) => s + n, 0);
    if (total <= 0 && !revisar.length) continue;
    const viv = rs.map(r => Number(r.fields[B.vivino]) || 0).find(Boolean) ?? 0;
    vinos.push({
      clave, vino: txt(rs[0].fields[B.vino]), bodega: primero(rs, B.bodega), anada: Number(rs[0].fields[B.anada]) || null,
      cepa: primero(rs, B.cepa), tipo: primero(rs, B.tipo), region: primero(rs, B.region), provincia: primero(rs, B.provincia), formato: primero(rs, B.formato),
      vivino: viv || null, linea: primero(rs, B.linea), icono: rs.some(r => r.fields[B.icono]), revisar: revisar.length > 0,
      cargado: revisar.map(r => String(r.fields[B.fecha] ?? '').slice(0, 10)).filter(Boolean).sort().pop() ?? '', total,
      cavas: [...porCava].filter(([, n]) => n > 0).map(([id, enGuarda]) => ({ id, numero: cavas.get(id)?.numero ?? '', nombre: cavas.get(id)?.nombre ?? '', tipo: cavas.get(id)?.tipo ?? '', enGuarda }))
        .sort((a, z) => a.numero.localeCompare(z.numero)),
    });
  }
  vinos.sort((a, z) => Number(z.revisar) - Number(a.revisar) || a.vino.localeCompare(z.vino, 'es') || (a.anada ?? 0) - (z.anada ?? 0));
  return { vinos, porCompletar: vinos.filter(v => v.revisar).length, opciones: opcionesDe(todas) };
}

const max = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
export async function updateVino(d: any) {
  const clave = typeof d.clave === 'string' ? d.clave : '';
  const todas = await filas();
  const rs = todas.filter(b => txt(b.fields[B.vino]) && claveDe(b.fields) === clave);
  if (!rs.length) throw new Mal('No encontramos ese vino.', 404);
  const c = d.campos && typeof d.campos === 'object' ? d.campos : {};
  const op = opcionesDe(todas), f: Record<string, unknown> = {};
  if ('vino' in c) { const v = max(c.vino, 120); if (!v) throw new Mal('Falta el nombre del vino.'); f[B.vino] = v; }
  if ('bodega' in c) { const v = max(c.bodega, 120); if (!v) throw new Mal('Falta la bodega.'); f[B.bodega] = v; }
  if ('anada' in c) {
    if (c.anada === null || c.anada === '') f[B.anada] = null;
    else { const a = Number(c.anada); if (!Number.isInteger(a) || a < 1900 || a > 2100) throw new Mal('La añada no es válida.'); f[B.anada] = a; }
  }
  for (const [k, campo] of [['cepa', B.cepa], ['tipo', B.tipo], ['formato', B.formato]] as const) {
    if (!(k in c)) continue;
    const v = max(c[k], 80);
    if (v && !(op[k] as string[]).includes(v)) throw new Mal(`${k[0].toUpperCase()}${k.slice(1)}: elegí una opción de la lista.`);
    f[campo] = v || null;
  }
  // región y provincia / país admiten una nueva (Airtable la crea al guardar)
  if ('region' in c) f[B.region] = max(c.region, 80) || null;
  if ('provincia' in c) f[B.provincia] = max(c.provincia, 80) || null;
  if ('vivino' in c) {
    if (c.vivino === null || c.vivino === '') f[B.vivino] = null;
    else { const v = Number(String(c.vivino).replace(',', '.')); if (!(v > 0 && v <= 5)) throw new Mal('El Vivino tiene que ser un número entre 0 y 5.'); f[B.vivino] = Math.round(v * 10) / 10; }
  }
  if ('linea' in c) f[B.linea] = max(c.linea, 120) || null;
  if ('icono' in c) f[B.icono] = c.icono === true;
  if (!Object.keys(f).length) throw new Mal('No hay nada para guardar.');
  // ¿queda completo? cepa, tipo y región con dato (en el grupo, ya con el cambio) → se destilda "Datos por revisar" en todas las filas
  const quedan = (campo: string) => (campo in f ? f[campo] : rs.map(r => txt(r.fields[campo])).find(Boolean)) ? 1 : 0;
  const completo = quedan(B.cepa) && quedan(B.tipo) && quedan(B.region);
  const patch = rs.map(r => ({ id: r.id, fields: { ...f, ...(completo && r.fields[FLD.bRevisar] ? { [FLD.bRevisar]: false } : {}) } }));
  await escribir(TBL.botellas, 'PATCH', patch);
  const nueva = claveDe({ ...rs[0].fields, ...f });
  return { ok: true, clave: nueva };
}
