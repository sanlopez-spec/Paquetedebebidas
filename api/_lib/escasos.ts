// El mail automático de vino súper escaso (4,7 o más en Vivino). Lo llama api/admin-cavas.ts (?action=escasos): el cron diario de Vercel,
// el "Mandar ahora" y la prueba del Panel Admin. Vive en _lib para que Vercel no lo cuente como función.
// Qué se manda: botellas con Origen "Compra club", Vivino 4,7 o más, "Mail de vino escaso" vacío y Fecha de ingreso en el mes en curso o el
// anterior (los vinos viejos de la base nunca disparan nada). Un mail por persona, a los socios con mail de esa cava, con todos sus vinos
// pendientes juntos. Después de mandar se marca "Mail de vino escaso" con la fecha de hoy (Argentina); si Resend no pudo mandar ninguno de
// esa cava, no se marca (sale al día siguiente). Como sólo manda lo pendiente y lo marca, llamarlo de más no repite nada.
// La prueba manda el mail como saldría hoy (mandados o no) sólo al mail del Admin, con "PRUEBA · " en el asunto, y no marca nada.
import { FLD, TBL, listar, mandarMailsConIds } from './sesion.js';
import { escribir } from './panel.js';
import { destinatarios } from './destinatarios.js';
import { armarMailEscaso, type VinoEscaso } from './mailEscaso.js';

export const VIVINO_ESCASO = 4.7;
export const F_ESC = { vivino: 'fldWS6koVIWrXerQv', mail: 'fldjh8EXc4sIYKyd6', region: 'fldB48PO4izRD88LR' } as const;
const ORIGEN = 'Compra club';
const APP = () => (process.env.APP_URL || 'https://edb.com.ar').replace(/\/$/, '');
const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();
const num = (v: any) => Number(Array.isArray(v) ? v[0] : v) || 0;

// hoy en Argentina: AAAA-MM-DD
export function hoyAR(): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const mesAnteriorDe = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
export const esEscaso = (v: number) => v >= VIVINO_ESCASO - 1e-9;
// la botella entra en la ventana del mail: Compra club, 4,7 o más, ingresó el mes en curso o el anterior
export function enVentana(fecha: string, vivino: number, origen: string, mesHoy: string) {
  const m = fecha.slice(0, 7);
  return origen === ORIGEN && esEscaso(vivino) && (m === mesHoy || m === mesAnteriorDe(mesHoy));
}

// los socios de una cava: en una grupal, los de su grupo (los mismos que reciben la invitación a la juntada); en una individual, su dueño
export function sociosDeCava(cava: any, membresias: any[]): string[] {
  const grupo = txt(cava?.fields[FLD.cGrupo]);
  if (grupo) return [...new Set(membresias.filter(m => ((m.fields[FLD.mGrupo] ?? []) as string[]).includes(grupo)).flatMap(m => (m.fields[FLD.mUsuario] ?? []) as string[]))];
  return ((cava?.fields[FLD.cUsuario] ?? []) as string[]).slice(0, 1);
}

export interface ResultadoCava { cava: string; nombre: string; vinos: number; botellas: number; socios: number; mails: number; marcadas: number; error?: string;
  ids: string[];      // los id de Resend de los mails aceptados
  para?: string[];    // sólo en la prueba: el mail del Admin (a quién fue)
}

export async function mandarEscasos(op: { cava?: string; prueba?: boolean; admin?: { email: string; nombre: string } | null }): Promise<{ hoy: string; cavas: ResultadoCava[] }> {
  const hoy = hoyAR(), mesHoy = hoy.slice(0, 7);
  const bs = await listar(TBL.botellas, [FLD.bVino, FLD.bBodega, FLD.bAnada, F_ESC.region, FLD.bCava, FLD.bFecha, FLD.bOrigen, F_ESC.vivino, F_ESC.mail, FLD.bComprada]);
  const elegibles = bs.filter(b => {
    if (!enVentana(String(b.fields[FLD.bFecha] ?? ''), num(b.fields[F_ESC.vivino]), txt(b.fields[FLD.bOrigen]), mesHoy)) return false;
    if (!op.prueba && String(b.fields[F_ESC.mail] ?? '').trim()) return false;          // ya mandado: nunca dos veces
    const cava = ((b.fields[FLD.bCava] ?? []) as string[])[0];
    return !!cava && (!op.cava || cava === op.cava);
  });
  const porCava = new Map<string, any[]>();
  for (const b of elegibles) { const c = (b.fields[FLD.bCava] as string[])[0]; porCava.set(c, [...(porCava.get(c) ?? []), b]); }
  const out: ResultadoCava[] = [];
  if (!porCava.size) return { hoy, cavas: out };
  const cavas = await listar(TBL.cavas, [FLD.cNombre, FLD.cGrupo, FLD.cUsuario]);
  const membresias = cavas.some(c => porCava.has(c.id) && txt(c.fields[FLD.cGrupo])) && !op.prueba ? await listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]) : [];
  for (const [cavaId, lineas] of porCava) {
    const cava = cavas.find(c => c.id === cavaId);
    const nombre = String(cava?.fields[FLD.cNombre] ?? '').trim() || 'Tu cava';
    // los vinos: la misma etiqueta (vino y añada) en varias líneas suma sus botellas
    const vinos = new Map<string, VinoEscaso>();
    for (const b of lineas) {
      const vino = String(b.fields[FLD.bVino] ?? '').trim(), anada = num(b.fields[FLD.bAnada]) || null;
      const k = `${vino.toLowerCase()}|${anada ?? ''}`;
      const ya = vinos.get(k), bot = Math.round(num(b.fields[FLD.bComprada]));
      if (ya) { ya.botellas += bot; ya.vivino = Math.max(ya.vivino, num(b.fields[F_ESC.vivino])); }
      else vinos.set(k, { vino, anada, bodega: txt(b.fields[FLD.bBodega]), region: txt(b.fields[F_ESC.region]), vivino: num(b.fields[F_ESC.vivino]), botellas: bot });
    }
    const lista = [...vinos.values()].filter(v => v.botellas > 0);
    const r: ResultadoCava = { cava: cavaId, nombre, vinos: lista.length, botellas: lista.reduce((t, v) => t + v.botellas, 0), socios: 0, mails: 0, marcadas: 0, ids: [] };
    out.push(r);
    if (!lista.length) continue;
    const para = op.prueba ? (op.admin?.email ? [{ email: op.admin.email }] : []) : await destinatarios(sociosDeCava(cava, membresias));
    r.socios = para.length;
    if (op.prueba) r.para = para.map(x => x.email);
    if (!para.length) continue;                                            // sin nadie con mail: no se marca
    const m = armarMailEscaso(nombre, lista, { app: APP(), prueba: op.prueba });
    try { r.ids = await mandarMailsConIds(para.map(x => ({ para: x.email, ...m }))); r.mails = para.length; }
    catch (e) { r.error = e instanceof Error ? e.message.slice(0, 200) : 'No pudimos mandar el mail.'; console.error('[escasos] resend', cavaId, String(e).slice(0, 300)); continue; }
    if (op.prueba) continue;                                               // la prueba no marca nada
    await escribir(TBL.botellas, 'PATCH', lineas.map(b => ({ id: b.id, fields: { [F_ESC.mail]: hoy } })));
    r.marcadas = lineas.length;
  }
  return { hoy, cavas: out };
}

// para el renglón del panel: cuántos socios con mail tiene la cava y su nombre
export async function sociosConMail(cavaId: string): Promise<{ socios: number; cava: string }> {
  const c = (await listar(TBL.cavas, [FLD.cNombre, FLD.cGrupo, FLD.cUsuario], `RECORD_ID()='${cavaId}'`))[0];
  const ms = txt(c?.fields[FLD.cGrupo]) ? await listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]) : [];
  return { socios: (await destinatarios(sociosDeCava(c, ms))).length, cava: String(c?.fields[FLD.cNombre] ?? '').trim() };
}
