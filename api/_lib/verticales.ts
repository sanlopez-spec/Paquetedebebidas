// El mail automático de colección vertical. Lo llama api/admin-cavas.ts (?action=escasos): la misma corrida diaria del cron (después de los
// escasos) y, con tipo=vertical, el "Mandar ahora" y la prueba del Panel Admin. Vive en _lib para que Vercel no lo cuente como función.
// Qué es una vertical: lo mismo que en Colecciones (api/_lib/colecciones.ts): botellas en guarda, con añada y sin "Datos por revisar",
// el mismo vino en 3 o más añadas.
// Qué está pendiente: una vertical con al menos una botella "Compra club" que ingresó el mes en curso o el anterior y sin "Mail de colección
// vertical", y con al menos una añada "nueva": comprada ahora por el club, que no estaba en la colección ni se avisó (así una vertical vieja, o
// volver a comprar una añada que ya estaba, no dispara nada). Los aportes y regalos cuentan en la colección pero nunca son "nueva". Todas las pendientes de una cava van en un solo mail, a cada socio con mail. Después de mandar se marcan las botellas que lo
// dispararon; si Resend no pudo mandar ninguno, no se marca (sale al día siguiente).
// La prueba manda sólo al mail del Admin, con "PRUEBA · ", lo que saldría hoy (si no queda nada pendiente, lo de estos dos meses aunque ya se
// haya mandado) y no marca nada.
import { hoyAR } from './hoy.js';
import { FLD, TBL, listar, mandarMailsConIds } from './sesion.js';
import { escribir } from './panel.js';
import { destinatarios } from './destinatarios.js';
import { mesAnteriorDe, sociosDeCava, type ResultadoCava } from './escasos.js';
import { MIN_COLECCION, claveVertical, sinFormato } from './colecciones.js';
import { armarMailVertical, type VerticalMail } from './mailVertical.js';

const F_REGION = 'fldB48PO4izRD88LR';
const ORIGEN = 'Compra club';
const APP = () => (process.env.APP_URL || 'https://edb.com.ar').replace(/\/$/, '');
const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();
const num = (v: any) => Number(Array.isArray(v) ? v[0] : v) || 0;

// los campos de Botellas que hace falta leer
export const CAMPOS_VERTICAL = [FLD.bVino, FLD.bBodega, FLD.bAnada, F_REGION, FLD.bCava, FLD.bFecha, FLD.bOrigen, FLD.bEnGuarda, FLD.bRevisar, FLD.bMailVertical];

export interface Vertical extends VerticalMail {
  clave: string;
  pendiente: boolean;
  disparan: string[];          // los id de las botellas que disparan el mail (las que se marcan)
  mandado: string | null;      // la fecha del último mail de esta vertical dentro de estos dos meses
}

// Las verticales de UNA cava (las filas de Botellas que se pasan son todas de esa cava). ignorarMarcas: como si nunca se hubiera mandado.
export function verticalesDe(filas: any[], mesHoy: string, ignorarMarcas = false): Vertical[] {
  const reciente = (fecha: string) => { const m = fecha.slice(0, 7); return m === mesHoy || m === mesAnteriorDe(mesHoy); };
  const bots = filas.map(b => ({
    id: b.id as string,
    vino: String(b.fields[FLD.bVino] ?? '').trim(),
    bodega: txt(b.fields[FLD.bBodega]),
    region: txt(b.fields[F_REGION]),
    anada: num(b.fields[FLD.bAnada]),
    qty: Number(b.fields[FLD.bEnGuarda]) || 0,
    fecha: String(b.fields[FLD.bFecha] ?? ''),
    origen: txt(b.fields[FLD.bOrigen]),
    revisar: Boolean(b.fields[FLD.bRevisar]),
    mail: String(b.fields[FLD.bMailVertical] ?? '').slice(0, 10),
  })).filter(b => b.vino && b.anada && !b.revisar);

  const porVino = new Map<string, typeof bots>();
  for (const b of bots) { const k = claveVertical(b.vino); porVino.set(k, [...(porVino.get(k) ?? []), b]); }

  const out: Vertical[] = [];
  for (const [clave, todas] of porVino) {
    const guarda = todas.filter(b => b.qty > 0);                       // como Colecciones: sólo lo que está en guarda
    const anios = [...new Set(guarda.map(b => b.anada))].sort((a, z) => a - z);
    if (anios.length < MIN_COLECCION) continue;
    // las marcas se miran en todas las botellas del vino (también las ya abiertas: un aviso no se repite porque se haya tomado)
    const fechasMail = todas.map(b => b.mail).filter(Boolean).sort();
    const ultimoMail = fechasMail[fechasMail.length - 1] ?? '';
    const disparan = guarda.filter(b => b.origen === ORIGEN && reciente(b.fecha) && (ignorarMarcas || !b.mail));
    const detalle = anios.map(an => {
      const delAnio = guarda.filter(b => b.anada === an);
      // "nueva": alguna botella es de las que disparan el mail (un aporte o un regalo nunca lo es), y la añada no estaba ya en la colección ni se avisó
      const nueva = disparan.some(b => b.anada === an) && delAnio.every(b => reciente(b.fecha)) && (ignorarMarcas || !todas.some(b => b.anada === an && b.mail));
      return { an, botellas: delAnio.reduce((t, b) => t + b.qty, 0), nueva };
    });
    const nuevas = detalle.filter(a => a.nueva).length;
    const primera = guarda[0];
    out.push({
      clave, vino: sinFormato(primera.vino), bodega: primera.bodega, region: primera.region,
      anios: detalle,
      botellas: detalle.reduce((t, a) => t + a.botellas, 0),
      // ya existía si, sin contar las nuevas, la cava ya tenía una vertical (3 o más añadas); con 0, 1 o 2 nace con esta compra
      sumadas: nuevas, yaExistia: anios.length - nuevas >= MIN_COLECCION,
      pendiente: nuevas > 0,
      disparan: disparan.map(b => b.id),
      mandado: ultimoMail && reciente(ultimoMail) ? ultimoMail : null,
    });
  }
  // el mismo orden que Colecciones: más añadas, más años de distancia y nombre
  const distancia = (v: Vertical) => v.anios[v.anios.length - 1].an - v.anios[0].an;
  return out.sort((a, b) => b.anios.length - a.anios.length || distancia(b) - distancia(a) || a.vino.localeCompare(b.vino, 'es'));
}

// En el resultado, `vinos` es la cantidad de verticales del mail.
export async function mandarVerticales(op: { cava?: string; prueba?: boolean; admin?: { email: string; nombre: string } | null }): Promise<{ hoy: string; cavas: ResultadoCava[] }> {
  const hoy = hoyAR(), mesHoy = hoy.slice(0, 7);
  const bs = await listar(TBL.botellas, [...CAMPOS_VERTICAL]);
  const porCava = new Map<string, any[]>();
  for (const b of bs) {
    const c = ((b.fields[FLD.bCava] ?? []) as string[])[0];
    if (c && (!op.cava || c === op.cava)) porCava.set(c, [...(porCava.get(c) ?? []), b]);
  }
  const aMandar = new Map<string, Vertical[]>();
  for (const [cavaId, filas] of porCava) {
    let lista = verticalesDe(filas, mesHoy).filter(v => v.pendiente);
    if (op.prueba && !lista.length) lista = verticalesDe(filas, mesHoy, true).filter(v => v.pendiente);
    if (lista.length) aMandar.set(cavaId, lista);
  }
  const out: ResultadoCava[] = [];
  if (!aMandar.size) return { hoy, cavas: out };
  const cavas = await listar(TBL.cavas, [FLD.cNombre, FLD.cGrupo, FLD.cUsuario]);
  const membresias = cavas.some(c => aMandar.has(c.id) && txt(c.fields[FLD.cGrupo])) && !op.prueba ? await listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]) : [];
  for (const [cavaId, lista] of aMandar) {
    const cava = cavas.find(c => c.id === cavaId);
    const nombre = String(cava?.fields[FLD.cNombre] ?? '').trim() || 'Tu cava';
    const r: ResultadoCava = { cava: cavaId, nombre, vinos: lista.length, botellas: lista.reduce((t, v) => t + v.botellas, 0), socios: 0, mails: 0, marcadas: 0, ids: [] };
    out.push(r);
    // una cava que falla no frena a las demás
    try {
      const para = op.prueba ? (op.admin?.email ? [{ email: op.admin.email }] : []) : await destinatarios(sociosDeCava(cava, membresias));
      r.socios = para.length;
      if (op.prueba) r.para = para.map(x => x.email);
      if (!para.length) continue;                                          // sin nadie con mail: no se marca
      const m = armarMailVertical(nombre, lista, { app: APP(), prueba: op.prueba });
      r.ids = await mandarMailsConIds(para.map(x => ({ para: x.email, ...m })));
      r.mails = para.length;
      if (op.prueba) continue;                                             // la prueba no marca nada
      const marcar = lista.flatMap(v => v.disparan);
      await escribir(TBL.botellas, 'PATCH', marcar.map(id => ({ id, fields: { [FLD.bMailVertical]: hoy } })));
      r.marcadas = marcar.length;
    } catch (e) {
      r.error = e instanceof Error ? e.message.slice(0, 200) : 'No pudimos mandar el mail.';
      console.error('[verticales]', cavaId, String(e).slice(0, 300));
    }
  }
  return { hoy, cavas: out };
}
