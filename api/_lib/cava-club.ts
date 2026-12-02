// Cava del club (parte 1: la pantalla del socio). La vidriera de vinos que el club ofrece cada mes (tabla "Cava del club", la llena Claude
// desde Tienda Nube): el socio ASIGNA vinos con su cuota del mes (del 1 a las 20 h al 10 a las 23:59) o los COMPRA aparte (hasta fin de mes),
// y eso se paga con la cuota del mes siguiente. Los escasos son sólo para Gran Reserva hasta el día 3 a las 20 h.
// Lo llama api/montos.ts con ?accion=cava-club (GET = lectura, POST = asignar / comprar +1 / −1): así no suma funciones. Vive en _lib.
// El servidor valida todo (cava, ventana, plan, cuota y stock); la app sólo muestra lo que viene de acá.
import { BASE_ID, FLD, TBL, leerJson, listar, sesionDe, type Usuario } from './sesion.js';
import { escribir } from './panel.js';
import { B, Mal, tipoDeCambio } from './compras-admin.js';
import { calcularCompras, ORIGEN_CLUB, type FilaBotella, type FilaGuarda, type MesCompras } from './valor.js';
import { dolaresPorMes, getDolarDelMes } from './dolar.js';
import { leerCuotas, planDeCava, type Plan } from './plan.js';
import { ahoraAR } from './hoy.js';
import { cuotaONull, cuotaUSDDelMes, leerCambios } from './cuota.js';

export const T_CAVA_CLUB = 'tblBlaxiGlB0rVH8k';
// tabla Cava del club: una fila por producto
const P = {
  producto: 'fldb9cNW0QxIJ3cWt', foto: 'fldctik92xGQ1kgeG', sugerido: 'fld11kTaEhXpRJT2Z', club: 'fldwIzxhr6MFzrytz', stock: 'fldVhO7xQtnRwRdvY',
  escaso: 'fldFupGriFoOhMhfG', desde: 'fldjA9BtpGTInd18x', activo: 'fldcZhiTkAMdORvXB', revisar: 'fldF6wKVKifgEEY40', vino: 'fldEIX31fYfczRxfc',
  anada: 'fldRFF645K9IP9TN6', bodega: 'fldkVGM42fdrVCMFb', cepa: 'fldBdpoZW5BSG4zNy', tipo: 'fldSl2QNOGj9aVOuZ', region: 'fldUCAlGUpYmdVmCz',
  provincia: 'fldp14DDBTJ6jaxT4', formato: 'fldkVqXQzBKSKLzg3', vivino: 'fldHYq4UnoCf0kHUG', linea: 'flde45AZ3pcAO1fOZ', icono: 'fldN3dADqr2ihj8OS',
  sincronizado: 'fldp7t6yoTEUVUiRF',
} as const;
// campos nuevos de Botellas
const BC = { producto: 'fld8yu12D2xZjCg0o', asignadoPor: 'fldupdrOD1byINnN3', seCobraEn: FLD.bSeCobraEn, remito: 'fld6R7uR6Yu3tSj3K' } as const;
const C_PAUSA = 'fldQTHejxuFzS8GDy';   // Cavas: "Compras en pausa"
const CAMPOS_BOT = [B.cava, B.origen, B.fecha, B.cantidad, B.enGuarda, B.consumidas, B.pagadoUsd, B.sugeridoUsd, B.pagadoArs, B.vino, B.anada,
  BC.producto, BC.asignadoPor, BC.seCobraEn, BC.remito];

const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();
const num = (v: any) => Number(Array.isArray(v) ? v[0] : v) || 0;
const sumarMes = (ym: string) => { const [a, m] = ym.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// ── la ventana del mes (hora de Argentina) ──
// Apertura: el 1 a las 20:00. Asignar: hasta el 10 a las 23:59. Comprar: hasta fin de mes. Escasos: sólo Gran Reserva hasta el 3 a las 20:00.
export interface Ventana { mes: string; mesSig: string; dia: number; hora: number; abierta: boolean; hasta10: boolean; exclusivos: boolean; diaEscasos: string }
export function ventanaDe(a = ahoraAR()): Ventana {
  const [y, m, d] = a.fecha.split('-').map(Number);
  const mes = a.fecha.slice(0, 7);
  const abierta = d > 1 || a.hora >= 20;
  return {
    mes, mesSig: sumarMes(mes), dia: d, hora: a.hora, abierta, hasta10: abierta && d <= 10,
    exclusivos: d < 3 || (d === 3 && a.hora < 20),
    diaEscasos: DIAS[new Date(Date.UTC(y, m - 1, 3)).getUTCDay()],
  };
}

// ── precios ──
// según el precio de la cava (api/_lib/plan-regla.ts): Gran Reserva = Precio club. Reserva = Precio club + 10 % del sugerido, a la centena.
// Sin precio de plan = el sugerido.
export function precioDe(plan: Plan | null, club: number, sugerido: number): number {
  if (!plan) return Math.round(sugerido);
  if (plan === 'Gran Reserva') return Math.round(club);
  return Math.round((club + sugerido * 0.1) / 100) * 100;
}
export const pctDe = (precio: number, sugerido: number) => (sugerido > 0 ? Math.round((1 - precio / sugerido) * 100) : 0);

export interface ProductoClub {
  id: string; vino: string; anada: number | null; bodega: string; cepa: string; tipo: string; formato: string; vivino: number | null; foto: string;
  sugerido: number; precio: number; precioGR: number; pct: number; disponible: number; nuevo: boolean; escaso: boolean; bloqueado: boolean;
  anios: number | null; asignadas: number; compradas: number;
}
export interface MiaClub { id: string; producto: string; vino: string; anada: number | null; tipo: 'asignada' | 'aparte'; cantidad: number; precio: number }
export type LecturaClub = { activa: false } | {
  activa: true; mes: string; mesSig: string; dia: number; hora: number; diaEscasos: string;
  abierta: boolean; asignar: boolean; comprar: boolean; exclusivos: boolean;
  modo: 'cuota' | 'catalogo';
  plan: Plan | null;       // el plan propio de la cava (null = sin plan)
  precio: Plan | null;     // con qué plan compra (en una sin cuota, el mejor de sus otras cavas; null = el sugerido)
  prioridad: boolean;      // las 48 h en los escasos: sólo con plan propio Gran Reserva
  cuentaMes: MesCompras | null; queda: number | null;   // pesos: lo que le queda de la cuota del mes (Para comprar − Comprado)
  productos: ProductoClub[]; mias: MiaClub[];
};

// una fila de Botellas de la cava del club, de esta cava y este mes
interface FilaMia { id: string; producto: string; tipo: 'asignada' | 'aparte'; cantidad: number; consumidas: number; precio: number; remito: string; vino: string; anada: number | null }
interface Contexto { lectura: LecturaClub & { activa: true }; filas: FilaMia[]; crudos: Map<string, Record<string, any>>; cavaId: string }

// La cava está habilitada si es individual (con cuota o solo catálogo), sin "Compras en pausa" y la persona es su dueña.
async function contexto(u: Usuario, cavaId: string): Promise<Contexto | null> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(cavaId)) return null;
  const cavaR = (await listar(TBL.cavas, [FLD.cTipo, FLD.cGrupo, FLD.cUsuario, FLD.cCuota, FLD.cSaldoInicial, FLD.cSaldoDesde, C_PAUSA], `RECORD_ID()='${cavaId}'`))[0];
  if (!cavaR) return null;
  const cf = cavaR.fields ?? {};
  const grupal = ((cf[FLD.cGrupo] ?? []) as string[]).length > 0 || txt(cf[FLD.cTipo]).toLowerCase().includes('grup');
  const duena = ((cf[FLD.cUsuario] ?? []) as string[])[0] === u.id;
  if (grupal || !duena || cf[C_PAUSA] === true) return null;

  const prodR = await listar(T_CAVA_CLUB, Object.values(P));
  // producto visible: Activo, sin "Datos por revisar" y con los dos precios
  const visibles = prodR.filter(r => { const f = r.fields ?? {}; return f[P.activo] === true && !f[P.revisar] && num(f[P.sugerido]) > 0 && num(f[P.club]) > 0; });
  if (!visibles.length) return null;

  const ven = ventanaDe();
  const cambios = await leerCambios();
  const [botR, cuotas, guardaR, dol] = await Promise.all([
    listar(TBL.botellas, CAMPOS_BOT),
    leerCuotas(cambios),
    listar(TBL.guarda, [FLD.gpMes, FLD.gpCava, FLD.gpCuota, FLD.gpGuarda]),
    (async () => { const d = await dolaresPorMes().catch(() => ({} as Record<string, number>)); const h = await getDolarDelMes().catch(() => null); if (h) d[h.mes] = h.valor; return d; })(),
  ]);

  // el plan, el precio y la prioridad de esta cava, con la regla de toda la app (api/_lib/plan-regla.ts, con la cuota para el plan: sube al
  // confirmar un cambio). Una sin cuota compra al precio del mejor plan de sus otras cavas, sin la prioridad. La cuota de la cuenta es la de
  // cada mes (api/_lib/cuota.ts).
  const cuotaRaw = Number(cf[FLD.cCuota]);
  const filaCuota = { id: cavaId, cuotaUsd: Number.isFinite(cuotaRaw) && cuotaRaw > 0 ? cuotaRaw : null };
  const cuotaDe = (mes: string) => cuotaUSDDelMes(filaCuota, mes, cambios);
  const cuota = cuotaONull(cuotaDe(ven.mes));
  const estaCava = cuotas.cavas.find(c => c.id === cavaId) ?? { id: cavaId, grupo: null, duenos: [u.id], miembros: 1, cuotaUsd: cuota };
  const pc = planDeCava(estaCava, cuotas.cavas, cuotas.gruposDe);
  const plan: Plan | null = pc.plan, precioPlan: Plan | null = pc.precio, prioridad = pc.prioridad;

  // la cuenta del mes (la misma función de la tarjeta del mes): lo que le queda = Para comprar − Comprado
  const delaCava = botR.filter(b => ((b.fields[B.cava] ?? []) as string[]).includes(cavaId));
  let cuentaMes: MesCompras | null = null;
  if (cuota) {
    const filasPlan: Record<string, FilaGuarda> = {};
    for (const g of guardaR) {
      if (!((g.fields[FLD.gpCava] ?? []) as string[]).includes(cavaId)) continue;
      const m = String(g.fields[FLD.gpMes] ?? '').trim().slice(0, 7), cu = g.fields[FLD.gpCuota];
      if (/^\d{4}-\d{2}$/.test(m)) filasPlan[m] = { mes: m, cuotaSocio: cu != null && cu !== '' && Number(cu) > 0 ? Number(cu) : null, guarda: Number(g.fields[FLD.gpGuarda]) || 0 };
    }
    const filas: FilaBotella[] = delaCava.map(b => { const x = b.fields; return {
      id: b.id, origen: txt(x[B.origen]), cantidad: num(x[B.cantidad]), enGuarda: num(x[B.enGuarda]), fecha: String(x[B.fecha] ?? ''),
      pagado: num(x[B.pagadoUsd]), sugerido: num(x[B.sugeridoUsd]), valorEst: 0, gananciaEstiba: 0, icono: false, formato: '',
      pagadoArs: num(x[B.pagadoArs]), seCobraEn: String(x[BC.seCobraEn] ?? '').trim() }; });
    const inf = calcularCompras(filas, ven.mes + '-' + String(ven.dia).padStart(2, '0'), {
      cuota, saldoInicial: Number(cf[FLD.cSaldoInicial]) || 0, saldoDesde: String(cf[FLD.cSaldoDesde] ?? '').slice(0, 7), dolares: dol,
      plan: { filas: filasPlan, dolares: dol, cuotaUsdSocio: cuota, usdSocio: cuotaDe }, socios: 1,
    });
    cuentaMes = inf.meses.find(m => m.mes === ven.mes) ?? null;
  }
  const queda = cuentaMes ? cuentaMes.queda : null;

  // lo de esta cava en este mes: una fila por producto y tipo (asignada / comprada aparte), las que eligió el socio
  const filas: FilaMia[] = [];
  for (const b of delaCava) {
    const x = b.fields, prod = ((x[BC.producto] ?? []) as string[])[0];
    if (!prod || txt(x[B.origen]) !== ORIGEN_CLUB || String(x[B.fecha] ?? '').slice(0, 7) !== ven.mes || txt(x[BC.asignadoPor]) !== 'Socio') continue;
    const cobra = String(x[BC.seCobraEn] ?? '').trim();
    if (cobra && cobra !== ven.mesSig) continue;
    filas.push({ id: b.id, producto: prod, tipo: cobra ? 'aparte' : 'asignada', cantidad: num(x[B.cantidad]), consumidas: num(x[B.consumidas]),
      precio: Math.round(num(x[B.pagadoArs])), remito: String(x[BC.remito] ?? ''), vino: String(x[B.vino] ?? '').trim(), anada: num(x[B.anada]) || null });
  }
  // disponible = Stock − las botellas que todavía cuentan como reservadas (sin remito, o con remito posterior a la última sincronización)
  const reservadas = new Map<string, number>();
  const sincDe = new Map(visibles.map(r => [r.id, String(r.fields[P.sincronizado] ?? '')]));
  for (const b of botR) {
    const prod = ((b.fields[BC.producto] ?? []) as string[])[0];
    if (!prod || !sincDe.has(prod)) continue;
    const remito = String(b.fields[BC.remito] ?? ''), sinc = sincDe.get(prod)!;
    if (remito && sinc && !(Date.parse(remito) > Date.parse(sinc))) continue;
    reservadas.set(prod, (reservadas.get(prod) ?? 0) + num(b.fields[B.cantidad]));
  }
  const anioHoy = Number(ven.mes.slice(0, 4));
  const crudos = new Map<string, Record<string, any>>();
  const productos: ProductoClub[] = visibles.map(r => {
    const f = r.fields;
    crudos.set(r.id, f);
    const sugerido = Math.round(num(f[P.sugerido])), club = Math.round(num(f[P.club])), precio = precioDe(precioPlan, club, sugerido);
    const anada = num(f[P.anada]) || null, escaso = f[P.escaso] === true;
    const mias = filas.filter(x => x.producto === r.id);
    return {
      id: r.id, vino: String(f[P.vino] ?? '').trim() || String(f[P.producto] ?? '').trim(), anada, bodega: txt(f[P.bodega]), cepa: txt(f[P.cepa]),
      tipo: txt(f[P.tipo]), formato: txt(f[P.formato]), vivino: num(f[P.vivino]) || null, foto: /^https:\/\//.test(String(f[P.foto] ?? '')) ? String(f[P.foto]) : '',
      sugerido, precio, precioGR: club, pct: precioPlan ? pctDe(precio, sugerido) : 0,
      disponible: Math.round(num(f[P.stock]) - (reservadas.get(r.id) ?? 0)),
      nuevo: String(f[P.desde] ?? '').slice(0, 7) === ven.mes, escaso, bloqueado: escaso && ven.exclusivos && !prioridad,
      anios: anada ? anioHoy - anada : null,
      asignadas: mias.filter(x => x.tipo === 'asignada').reduce((s, x) => s + x.cantidad, 0),
      compradas: mias.filter(x => x.tipo === 'aparte').reduce((s, x) => s + x.cantidad, 0),
    };
  });
  const lectura: LecturaClub & { activa: true } = {
    activa: true, mes: ven.mes, mesSig: ven.mesSig, dia: ven.dia, hora: ven.hora, diaEscasos: ven.diaEscasos,
    abierta: ven.abierta, asignar: ven.hasta10 && !!cuentaMes, comprar: ven.abierta, exclusivos: ven.abierta && ven.exclusivos,
    modo: cuota ? 'cuota' : 'catalogo', plan, precio: precioPlan, prioridad, cuentaMes, queda, productos,
    mias: filas.filter(x => x.cantidad > 0).map(x => ({ id: x.id, producto: x.producto, vino: x.vino, anada: x.anada, tipo: x.tipo, cantidad: x.cantidad, precio: x.precio })),
  };
  return { lectura, filas, crudos, cavaId };
}

async function borrar(id: string) {
  const tw = process.env.AIRTABLE_WRITE_TOKEN;
  if (!tw) throw new Error('config: falta AIRTABLE_WRITE_TOKEN');
  const r = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${TBL.botellas}/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tw}` } });
  if (!r.ok) throw new Error(`Airtable Botellas ${r.status}`);
}
// una botella menos en una fila: en 0 la fila se borra
async function restarUna(f: FilaMia) {
  if (f.cantidad - 1 <= 0) await borrar(f.id);
  else await escribir(TBL.botellas, 'PATCH', [{ id: f.id, fields: { [B.cantidad]: f.cantidad - 1 } }]);
}

// la botella nueva: igual que "+ Agregar vino" del panel (cava, día 1, Compra club, pesos con Mes TC) y los datos del vino copiados del producto
async function crearFila(cx: Contexto, p: ProductoClub, aparte: boolean): Promise<string> {
  const f = cx.crudos.get(p.id)!, l = cx.lectura;
  const fields: Record<string, unknown> = {
    [B.cava]: [cx.cavaId], [B.fecha]: `${l.mes}-01`, [B.origen]: ORIGEN_CLUB, [B.cantidad]: 1,
    [B.pagadoArs]: p.precio, [B.sugeridoArs]: p.sugerido, [B.mesTc]: [await tipoDeCambio(l.mes)],
    [B.vino]: p.vino, [BC.producto]: [p.id], [BC.asignadoPor]: 'Socio',
  };
  if (aparte) fields[BC.seCobraEn] = l.mesSig;
  if (p.anada) fields[B.anada] = p.anada;
  const copia: [string, string][] = [[P.bodega, B.bodega], [P.cepa, B.cepa], [P.tipo, B.tipo], [P.region, B.region], [P.provincia, B.provincia], [P.formato, B.formato], [P.linea, B.linea]];
  for (const [de, a] of copia) { const v = txt(f[de]); if (v) fields[a] = v; }
  if (num(f[P.vivino]) > 0) fields[B.vivino] = num(f[P.vivino]);
  if (f[P.icono] === true) fields[B.icono] = true;
  const r = await escribir(TBL.botellas, 'POST', [{ fields }]);
  return r[0]?.id ?? '';
}

const textoBloqueado = (l: LecturaClub & { activa: true }) => l.plan
  ? `Disponible para el plan Reserva desde el ${l.diaEscasos} 3 a las 20 h.` : `Disponible desde el ${l.diaEscasos} 3 a las 20 h.`;

export async function accionCavaClub(u: Usuario, d: any): Promise<LecturaClub> {
  const tipo = d?.tipo, delta = Number(d?.delta), prodId = String(d?.producto ?? ''), cavaId = String(d?.cava ?? '');
  if (tipo !== 'asignar' && tipo !== 'comprar') throw new Mal('Acción inválida.');
  if (delta !== 1 && delta !== -1) throw new Mal('Acción inválida.');
  const cx = await contexto(u, cavaId);
  if (!cx) throw new Mal('Esta cava no tiene cava del club.', 403);
  const l = cx.lectura, p = l.productos.find(x => x.id === prodId);
  if (!p) throw new Mal('Ese vino ya no está en la cava del club.', 404);
  // la ventana: fuera de ella, ni sumar ni restar
  if (!l.abierta) throw new Mal('La cava del club abre hoy a las 20 h.', 409);
  if (tipo === 'asignar' && !l.asignar) throw new Mal(l.modo === 'cuota' ? 'Asignar cerró el 10. Vuelve el 1.' : 'Esta cava no tiene cuota para asignar.', 409);
  const aparte = tipo === 'comprar';
  const fila = cx.filas.find(x => x.producto === p.id && x.tipo === (aparte ? 'aparte' : 'asignada') && !x.remito);
  if (delta < 0) {
    if (!fila || fila.cantidad < 1) throw new Mal(cx.filas.some(x => x.producto === p.id && x.remito) ? 'Ese vino ya salió del depósito.' : 'No hay nada para sacar.', 409);
    if (fila.consumidas >= fila.cantidad) throw new Mal('Esa botella ya se abrió.', 409);
    await restarUna(fila);
  } else {
    if (p.bloqueado) throw new Mal(textoBloqueado(l), 403);
    if (p.disponible < 1) throw new Mal('Se agotó recién.', 409);
    const unidad = fila ? fila.precio : p.precio;
    if (!aparte && (l.queda ?? 0) < unidad) throw new Mal('No te alcanza la cuota.', 409);
    let creada = '';
    if (fila) await escribir(TBL.botellas, 'PATCH', [{ id: fila.id, fields: { [B.cantidad]: fila.cantidad + 1 } }]);
    else creada = await crearFila(cx, p, aparte);
    // stock compartido entre socios: se vuelve a contar después de escribir; si quedó negativo (o se pasó de la cuota), se deshace lo propio
    const cx2 = await contexto(u, cavaId);
    const p2 = cx2?.lectura.productos.find(x => x.id === p.id);
    const sinStock = !p2 || p2.disponible < 0;
    const sinCuota = !aparte && !!cx2 && (cx2.lectura.queda ?? 0) < 0;
    if (sinStock || sinCuota) {
      const mia = cx2?.filas.find(x => (creada ? x.id === creada : fila && x.id === fila.id));
      if (mia) await restarUna(mia);
      else if (creada) await borrar(creada);
      throw new Mal(sinStock ? 'Se agotó recién.' : 'No te alcanza la cuota.', 409);
    }
  }
  return (await contexto(u, cavaId))?.lectura ?? { activa: false };
}

export async function leerCavaClub(u: Usuario, cavaId: string): Promise<LecturaClub> {
  return (await contexto(u, cavaId))?.lectura ?? { activa: false };
}

// /api/montos?accion=cava-club&cava=<id> (GET) y /api/montos?accion=cava-club (POST { cava, producto, tipo, delta })
export async function handlerCavaClub(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const u = await sesionDe(req);
    if (!u) return res.status(401).json({ error: 'Entrá con tu mail.' });
    if (req.method === 'GET') return res.status(200).json(await leerCavaClub(u, String(req.query?.cava ?? '')));
    if (req.method === 'POST') return res.status(200).json(await accionCavaClub(u, await leerJson(req)));
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e: any) {
    if (e instanceof Mal) return res.status(e.estado).json({ error: e.message });
    console.error('[api/montos cava-club]', String(e).slice(0, 200));
    return res.status(500).json({ error: 'No pudimos guardar. Probá de nuevo en un rato.' });
  }
}
