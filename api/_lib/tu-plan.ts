// Tu plan (#plan): una entrada por cada cava de la persona (las grupales de sus grupos y sus individuales, como en el selector), cada una con
// su plan (planDeCava, api/_lib/plan.ts). En una individual suya, sin "Compras en pausa" y sin un cambio pendiente, la persona sube cuánto
// vino compra por mes: la cuota nueva rige desde el mes siguiente (el mes en curso no cambia) y el plan sube al confirmar, porque el plan usa
// la cuota del último cambio aunque rija más adelante (api/_lib/cuota.ts). Desde la app sólo se sube: bajar o dejar va por WhatsApp.
// Lo llama api/montos.ts con ?accion=plan (GET = lectura, POST { cavaId, usd } = pedir el cambio). Vive en _lib (no suma funciones).
import { FLD, TBL, leerJson, listar, sesionDe, type Usuario } from './sesion.js';
import { escribir } from './panel.js';
import { Mal } from './compras-admin.js';
import { getDolarDelMes } from './dolar.js';
import { aporteEnCava, armarCuotas, planDeCava, type CuotaCava, type Plan } from './plan.js';
import { CC, T_CAMBIOS, cambioPendiente, cuotaParaPlan, cuotaUSDDelMes, leerCambios, type CambioCuota } from './cuota.js';
import { hoyAR } from './hoy.js';

const C_PAUSA = 'fldQTHejxuFzS8GDy';   // Cavas: "Compras en pausa"
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sumarMes = (ym: string) => { const [a, m] = ym.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };
const r2 = (n: number) => Math.round(n * 100) / 100;
export const USD_MIN = 50, USD_MAX = 2000;
// la guarda extra, por botella al mes (USD), como en /club/condiciones
const GUARDA_EXTRA: Record<Plan, number> = { Reserva: 0.15, 'Gran Reserva': 0.10 };

export interface CavaPlan {
  id: string; numero: string; nombre: string;          // nombre: el del grupo, "Tu cava personal" o el de la cava
  tipo: 'grupal' | 'individual';
  miembros: number | null; parte: number | null;       // grupales: cuántos socios y la parte de cada uno (USD por mes)
  cuotaMes: number;                                     // USD por mes este mes (0 = sin cuota)
  cuotaPlan: number;                                    // USD por mes para el plan (la del último cambio, aunque rija desde el mes siguiente)
  plan: Plan | null;                                    // null = sin plan
  precio: Plan | null; prioridad: boolean;              // con qué plan compra en la cava del club y si tiene las 48 h en los escasos
  precioPor: string | null;                             // sin cuota con precio por otra cava: el nombre de esa cava (como aparece acá)
  otraPlan: Plan | null; otraNombre: string | null;     // individuales: la otra cava con el mejor plan (la que daría el precio sin compra mensual)
  editable: boolean; pausa: boolean;
  pendiente: { usd: number; desde: string; pedidoEl: string; plan: Plan | null; planAntes: Plan | null } | null;
  aporteOtras: number | null; umbral: number | null;    // individuales (api/_lib/plan.ts)
  grupalUnica: string | null;                           // individuales: el nombre de la grupal si es lo único que aporta a esta cava
}
export interface LecturaPlan {
  mes: string; mesSig: string; dolar: { mes: string; valor: number } | null;
  cavas: CavaPlan[];                                    // primero las grupales y después las individuales, por número
  guardaExtra: Record<Plan, number> | null;             // pesos por botella al mes, a la decena (sin dólar: null)
  admin: boolean;
}

interface Datos { lectura: LecturaPlan; filas: Map<string, any> }

async function datos(u: Usuario): Promise<Datos> {
  const mes = hoyAR().slice(0, 7), mesSig = sumarMes(mes);
  const [cavasR, memR, gruR, cambios, dolar] = await Promise.all([
    listar(TBL.cavas, [FLD.cNombre, FLD.cTipo, FLD.cGrupo, FLD.cUsuario, FLD.cCuota, FLD.cSaldoDesde, FLD.cCuotasDesde, FLD.cSaldoInicial, C_PAUSA]),
    listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]),
    listar(TBL.grupos, [FLD.gMiembros, FLD.gNombre, FLD.gAlias]),
    leerCambios(),
    getDolarDelMes().catch(() => null),
  ]);
  const { cavas: cuotas, gruposDe } = armarCuotas(cavasR, memR, gruR, cambios, mes);
  const grupos = gruposDe(u.id);
  const nombreGrupo = new Map(gruR.map(g => [g.id, String(g.fields[FLD.gAlias] ?? '').trim() || String(g.fields[FLD.gNombre] ?? '').trim()]));
  const raw = (r: any) => { const v = r.fields[FLD.cCuota]; return v === undefined || v === null || v === '' || !(Number(v) > 0) ? null : Number(v); };
  const numero = (r: any) => (String(r.fields[FLD.cNombre] ?? '').match(/#\d+/) ?? [''])[0];
  const grupoDe = (r: any) => ((r.fields[FLD.cGrupo] ?? []) as string[])[0] ?? null;
  // sus cavas: las grupales de sus grupos y las individuales donde es el único Usuario
  const esSuya = (r: any) => {
    const g = grupoDe(r);
    if (g) return grupos.has(g);
    const us = (r.fields[FLD.cUsuario] ?? []) as string[];
    return us.length === 1 && us[0] === u.id;
  };
  const suyas = cavasR.filter(esSuya).sort((a, z) => Number(!grupoDe(a)) - Number(!grupoDe(z)) || numero(a).localeCompare(numero(z)));
  const individuales = suyas.filter(r => !grupoDe(r)).length;
  const cuotaDe = (id: string) => cuotas.find(c => c.id === id)!;
  // el plan de una cava sin su cambio pendiente (para saber si el cambio cambió el plan)
  const sinCambio = (id: string, x: CambioCuota) => {
    const cs = cambios.filter(c => c.id !== x.id);
    const lista: CuotaCava[] = cuotas.map(c => (c.id !== id ? c : { ...c, cuotaUsd: (n => (n > 0 ? n : null))(cuotaParaPlan({ id, cuotaUsd: raw(cavasR.find(r => r.id === id)) }, mes, cs)) }));
    return planDeCava(lista.find(c => c.id === id)!, lista, gruposDe).plan;
  };

  // el nombre con el que cada cava aparece en Tu plan: el del grupo; "Tu cava personal" si es la única individual; si no, el de la cava
  const nombreDe = (r: any) => { const g = grupoDe(r); return g ? (nombreGrupo.get(g) || numero(r)) : individuales === 1 ? 'Tu cava personal' : (String(r.fields[FLD.cNombre] ?? '').trim() || numero(r)); };
  const nombrePorId = (id: string | null | undefined) => { const r = id ? suyas.find(x => x.id === id) : null; return r ? nombreDe(r) : null; };
  const cavas: CavaPlan[] = suyas.map(r => {
    const cc = cuotaDe(r.id), g = grupoDe(r), p = planDeCava(cc, cuotas, gruposDe);
    const pausa = !!r.fields[C_PAUSA];
    const pend = cambioPendiente(r.id, mes, cambios);
    // individuales: si lo único que aporta a esta cava es una sola grupal (sus otras individuales no suman), su nombre
    let grupalUnica: string | null = null;
    if (!g) {
      const otras = cuotas.filter(x => x.id !== r.id && aporteEnCava(x) > 0 && (x.grupo ? grupos.has(x.grupo) : x.duenos.includes(u.id)));
      if (otras.length === 1 && otras[0].grupo) grupalUnica = nombreGrupo.get(otras[0].grupo) || null;
    }
    return {
      id: r.id, numero: numero(r),
      nombre: nombreDe(r),
      tipo: g ? 'grupal' : 'individual',
      miembros: g ? cc.miembros : null, parte: g ? r2(aporteEnCava(cc)) : null,
      cuotaMes: cuotaUSDDelMes({ id: r.id, cuotaUsd: raw(r) }, mes, cambios), cuotaPlan: cc.cuotaUsd ?? 0,
      plan: p.plan, precio: p.precio, prioridad: p.prioridad, precioPor: nombrePorId(p.precioPor),
      otraPlan: p.mejorOtra?.plan ?? null, otraNombre: nombrePorId(p.mejorOtra?.id),
      editable: !g && !pausa && !pend, pausa,
      pendiente: pend ? { usd: pend.usd, desde: pend.desde, pedidoEl: pend.pedidoEl, plan: p.plan, planAntes: sinCambio(r.id, pend) } : null,
      aporteOtras: g ? null : p.aporteOtras ?? 0, umbral: g ? null : p.umbral ?? USD_MIN, grupalUnica,
    };
  });
  const decena = (n: number) => Math.round(n / 10) * 10;
  const lectura: LecturaPlan = {
    mes, mesSig, dolar, cavas, admin: !!u.admin,
    guardaExtra: dolar ? { Reserva: decena(GUARDA_EXTRA.Reserva * dolar.valor), 'Gran Reserva': decena(GUARDA_EXTRA['Gran Reserva'] * dolar.valor) } : null,
  };
  return { lectura, filas: new Map(cavasR.map(r => [r.id, r])) };
}

export async function pedirCambio(u: Usuario, d: any): Promise<LecturaPlan> {
  const { lectura: l, filas } = await datos(u);
  const id = typeof d?.cavaId === 'string' ? d.cavaId : typeof d?.cava === 'string' ? d.cava : '';
  // la cava tiene que ser una individual cuyo único Usuario es la persona (nunca una ajena ni una grupal)
  const c = l.cavas.find(x => x.id === id && x.tipo === 'individual');
  if (!c) throw new Mal('Esa no es tu cava personal.', 403);
  if (c.pausa) throw new Mal('Esta cava tiene las compras en pausa. Escribinos.', 409);
  if (c.pendiente) throw new Mal(`Ya tenés un cambio para ${MESES[Number(c.pendiente.desde.slice(5, 7)) - 1]}.`, 409);
  const usd = Number(d?.usd);
  if (!Number.isInteger(usd) || usd < USD_MIN || usd > USD_MAX) throw new Mal(`Elegí un monto entero de USD ${USD_MIN} a USD ${USD_MAX.toLocaleString('es-AR')}.`);
  if (usd <= c.cuotaPlan) throw new Mal('Desde la app sólo se puede subir. Para comprar menos, escribinos.', 409);
  await escribir(T_CAMBIOS, 'POST', [{ fields: {
    [CC.cambio]: `${c.numero} · USD ${usd} desde ${l.mesSig}`, [CC.cava]: [c.id], [CC.usd]: usd, [CC.desde]: l.mesSig,
    [CC.anterior]: c.cuotaMes || 0, [CC.pedidoPor]: [u.id], [CC.pedidoEl]: new Date().toISOString(), [CC.estado]: 'Nuevo',
  } }]);
  // una cava sin cuota arranca su cuenta el mes del cambio: Saldo desde (saldo inicial 0) y Cuotas desde, si estaban vacíos. Cuota mensual USD no se toca.
  if (!(c.cuotaMes > 0)) {
    const f = filas.get(c.id).fields, campos: Record<string, unknown> = {};
    if (!String(f[FLD.cSaldoDesde] ?? '').trim()) { campos[FLD.cSaldoDesde] = `${l.mesSig}-01`; campos[FLD.cSaldoInicial] = 0; }
    if (!String(f[FLD.cCuotasDesde] ?? '').trim()) campos[FLD.cCuotasDesde] = `${l.mesSig}-01`;
    if (Object.keys(campos).length) await escribir(TBL.cavas, 'PATCH', [{ id: c.id, fields: campos }]);
  }
  return (await datos(u)).lectura;
}

// /api/montos?accion=plan (GET) y /api/montos?accion=plan (POST { cavaId, usd })
export async function handlerTuPlan(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const u = await sesionDe(req);
    if (!u) return res.status(401).json({ error: 'Entrá con tu mail.' });
    if (req.method === 'GET') return res.status(200).json((await datos(u)).lectura);
    if (req.method === 'POST') return res.status(200).json(await pedirCambio(u, await leerJson(req)));
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e: any) {
    if (e instanceof Mal) return res.status(e.estado).json({ error: e.message });
    console.error('[api/montos plan]', String(e).slice(0, 200));
    return res.status(500).json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un rato.' });
  }
}
