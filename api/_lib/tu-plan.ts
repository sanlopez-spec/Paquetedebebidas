// Tu plan: el socio sube lo que pone por mes en SU cava personal (la Individual cuyo único Usuario es la persona) desde la app.
// La cuota nueva rige desde el mes siguiente (el mes en curso no cambia); el plan (precios y prioridad) sube al confirmar, porque el plan usa
// la cuota del último cambio aunque rija más adelante (api/_lib/cuota.ts). Desde la app sólo se sube: bajar o pausar va por WhatsApp.
// Lo llama api/montos.ts con ?accion=plan (GET = lectura, POST { usd, cava? } = pedir el cambio). Vive en _lib (no suma funciones).
import { FLD, TBL, leerJson, listar, sesionDe, type Usuario } from './sesion.js';
import { escribir } from './panel.js';
import { Mal } from './compras-admin.js';
import { getDolarDelMes } from './dolar.js';
import { aporteEnCava, esDe, planDeCava, type CuotaCava, type Plan } from './plan.js';
import { CC, T_CAMBIOS, cambioPendiente, cuotaParaPlan, cuotaUSDDelMes, leerCambios, type CambioCuota } from './cuota.js';
import { hoyAR } from './hoy.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sumarMes = (ym: string) => { const [a, m] = ym.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };
const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();
export const USD_MIN = 50, USD_MAX = 2000;

export interface LecturaPlan {
  mes: string; mesSig: string; dolar: { mes: string; valor: number } | null;
  personal: { id: string; numero: string } | null;
  cuotaActual: number;                                   // USD por mes de su cava personal, este mes (0 = solo catálogo)
  cavas: { id: string; nombre: string; usd: number; personal: boolean; grupal: boolean }[];   // lo que pone este mes en cada una de sus cavas
  sumaHoy: number;                                       // USD por mes, sumando todas sus cavas (este mes)
  sumaOtras: number;                                     // lo que pone en las demás cavas, para el plan (sin la personal)
  plan: Plan | null;                                     // el plan de hoy (null = sin plan)
  pendiente: { usd: number; desde: string; plan: Plan } | null;
}

interface Datos { lectura: LecturaPlan; cambios: CambioCuota[]; personalFila: any | null }

async function datos(u: Usuario, cavaPedida: string): Promise<Datos> {
  const mes = hoyAR().slice(0, 7), mesSig = sumarMes(mes);
  const [cavasR, memR, gruR, cambios, dolar] = await Promise.all([
    listar(TBL.cavas, [FLD.cNombre, FLD.cTipo, FLD.cGrupo, FLD.cUsuario, FLD.cCuota, FLD.cSaldoDesde, FLD.cCuotasDesde, FLD.cSaldoInicial]),
    listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]),
    listar(TBL.grupos, [FLD.gMiembros, FLD.gNombre, FLD.gAlias]),
    leerCambios(),
    getDolarDelMes().catch(() => null),
  ]);
  const grupos = new Set(memR.filter(m => ((m.fields[FLD.mUsuario] ?? []) as string[]).includes(u.id)).flatMap(m => (m.fields[FLD.mGrupo] ?? []) as string[]));
  const miembrosDe = new Map(gruR.map(g => [g.id, Number(g.fields[FLD.gMiembros]) || 1]));
  const nombreGrupo = new Map(gruR.map(g => [g.id, String(g.fields[FLD.gAlias] ?? '').trim() || String(g.fields[FLD.gNombre] ?? '').trim()]));
  const raw = (r: any) => { const v = r.fields[FLD.cCuota]; return v === undefined || v === null || v === '' || !(Number(v) > 0) ? null : Number(v); };
  const numero = (r: any) => (String(r.fields[FLD.cNombre] ?? '').match(/#\d+/) ?? [''])[0];
  const grupoDe = (r: any) => ((r.fields[FLD.cGrupo] ?? []) as string[])[0] ?? null;
  // su cava personal: Individual, sin grupo y con la persona como único Usuario; la elegida en el selector si es así, si no la primera
  const esPersonal = (r: any) => !grupoDe(r) && !txt(r.fields[FLD.cTipo]).toLowerCase().includes('grup')
    && ((r.fields[FLD.cUsuario] ?? []) as string[]).length === 1 && r.fields[FLD.cUsuario][0] === u.id;
  const personales = cavasR.filter(esPersonal).sort((a, z) => numero(a).localeCompare(numero(z)));
  const personalFila = personales.find(r => r.id === cavaPedida) ?? personales[0] ?? null;

  // sus cavas, con lo que pone hoy (cuota del mes en curso) y para el plan (la del último cambio)
  const como = (r: any, usd: number): CuotaCava => { const g = grupoDe(r); return { id: r.id, cuotaUsd: usd > 0 ? usd : null, grupo: g, duenos: ((r.fields[FLD.cUsuario] ?? []) as string[]).slice(0, 1), miembros: g ? (miembrosDe.get(g) ?? 1) : 1 }; };
  const suyas = cavasR.filter(r => esDe(como(r, 0), u.id, grupos));
  const hoy = suyas.map(r => como(r, cuotaUSDDelMes({ id: r.id, cuotaUsd: raw(r) }, mes, cambios)));
  const paraPlan = suyas.map(r => como(r, cuotaParaPlan({ id: r.id, cuotaUsd: raw(r) }, mes, cambios)));
  const suma = (cs: CuotaCava[]) => cs.reduce((t, c) => t + aporteEnCava(c), 0);
  const planCon = (cs: CuotaCava[]): Plan | null => {
    const s = suma(cs);
    if (!(s > 0)) return null;
    const ref = (personalFila && cs.find(c => c.id === personalFila.id)) ?? { id: '', cuotaUsd: null, grupo: null, duenos: [], miembros: 1 };
    return planDeCava(ref, cs, () => grupos).plan;
  };
  const pend = personalFila ? cambioPendiente(personalFila.id, mes, cambios) : null;
  const lectura: LecturaPlan = {
    mes, mesSig, dolar,
    personal: personalFila ? { id: personalFila.id, numero: numero(personalFila) } : null,
    cuotaActual: personalFila ? cuotaUSDDelMes({ id: personalFila.id, cuotaUsd: raw(personalFila) }, mes, cambios) : 0,
    cavas: hoy.map(c => {
      const r = suyas.find(x => x.id === c.id)!;
      return { id: c.id, nombre: c.grupo ? (nombreGrupo.get(c.grupo) || numero(r)) : numero(r), usd: Math.round(aporteEnCava(c) * 100) / 100, personal: c.id === personalFila?.id, grupal: !!c.grupo };
    }),
    sumaHoy: Math.round(suma(hoy) * 100) / 100,
    sumaOtras: Math.round(suma(paraPlan.filter(c => c.id !== personalFila?.id)) * 100) / 100,
    plan: planCon(paraPlan),
    pendiente: pend ? { usd: pend.usd, desde: pend.desde, plan: planCon(paraPlan) ?? 'Reserva' } : null,
  };
  return { lectura, cambios, personalFila };
}

export async function pedirCambio(u: Usuario, d: any): Promise<LecturaPlan & { antes: Plan | null }> {
  const { lectura: l, personalFila } = await datos(u, typeof d?.cava === 'string' ? d.cava : '');
  // la cava tiene que ser su cava personal (nunca una ajena ni una grupal)
  if (!personalFila || (typeof d?.cava === 'string' && d.cava && d.cava !== personalFila.id)) throw new Mal('Esa no es tu cava personal.', 403);
  if (l.pendiente) throw new Mal(`Ya tenés un cambio para ${MESES[Number(l.pendiente.desde.slice(5, 7)) - 1]}.`, 409);
  const usd = Number(d?.usd);
  if (!Number.isInteger(usd) || usd < USD_MIN || usd > USD_MAX) throw new Mal(`Elegí un monto entero de USD ${USD_MIN} a USD ${USD_MAX.toLocaleString('es-AR')}.`);
  if (usd <= l.cuotaActual) throw new Mal('Desde la app sólo se puede subir. Para bajar, escribinos.', 409);
  const numero = l.personal!.numero;
  await escribir(T_CAMBIOS, 'POST', [{ fields: {
    [CC.cambio]: `${numero} · USD ${usd} desde ${l.mesSig}`, [CC.cava]: [personalFila.id], [CC.usd]: usd, [CC.desde]: l.mesSig,
    [CC.anterior]: l.cuotaActual || 0, [CC.pedidoPor]: [u.id], [CC.pedidoEl]: new Date().toISOString(), [CC.estado]: 'Nuevo',
  } }]);
  // una cava sin cuota arranca su cuenta el mes del cambio: Saldo desde (saldo inicial 0) y Cuotas desde, si estaban vacíos. Cuota mensual USD no se toca.
  if (!(l.cuotaActual > 0)) {
    const f = personalFila.fields, campos: Record<string, unknown> = {};
    if (!String(f[FLD.cSaldoDesde] ?? '').trim()) { campos[FLD.cSaldoDesde] = `${l.mesSig}-01`; campos[FLD.cSaldoInicial] = 0; }
    if (!String(f[FLD.cCuotasDesde] ?? '').trim()) campos[FLD.cCuotasDesde] = `${l.mesSig}-01`;
    if (Object.keys(campos).length) await escribir(TBL.cavas, 'PATCH', [{ id: personalFila.id, fields: campos }]);
  }
  return { ...(await datos(u, personalFila.id)).lectura, antes: l.plan };
}

// /api/montos?accion=plan[&cava=<id>] (GET) y /api/montos?accion=plan (POST { usd, cava? })
export async function handlerTuPlan(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const u = await sesionDe(req);
    if (!u) return res.status(401).json({ error: 'Entrá con tu mail.' });
    if (req.method === 'GET') return res.status(200).json((await datos(u, String(req.query?.cava ?? ''))).lectura);
    if (req.method === 'POST') return res.status(200).json(await pedirCambio(u, await leerJson(req)));
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e: any) {
    if (e instanceof Mal) return res.status(e.estado).json({ error: e.message });
    console.error('[api/montos plan]', String(e).slice(0, 200));
    return res.status(500).json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un rato.' });
  }
}
