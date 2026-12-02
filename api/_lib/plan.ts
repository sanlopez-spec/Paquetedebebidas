// Plan del club (Reserva / Gran Reserva): una sola regla, planDeCava, para la app, el Panel Admin, la cava del club, Valor y Tu plan.
// El plan es de cada cava. Se suma, con la cuota PARA EL PLAN de cada cava (api/_lib/cuota.ts: la del último cambio no cancelado, aunque rija
// desde el mes siguiente; si no hay, la del mes en curso):
//   grupal: la cuota de la cava (el total del grupo);
//   individual con cuota: su cuota + la de las otras individuales de la misma persona + su parte de cada grupal en la que tiene membresía
//     (cuota de la grupal ÷ cantidad de miembros);
//   individual sin cuota (solo catálogo): sin plan, aunque la persona esté en una grupal.
// Con ese total: 100 o más = Gran Reserva; más de 0 = Reserva; 0 = sin plan. Tope de descuento: Reserva 30 %, Gran Reserva 40 %.
// Sólo decide el plan: el presupuesto de Compras sigue saliendo de la cuota de cada cava.
// Vive en _lib para que Vercel no lo cuente como función.
import { FLD, TBL, listar } from './sesion.js';
import { cuotaParaPlan, leerCambios, type CambioCuota } from './cuota.js';
import { mesHoyAR } from './hoy.js';

export type Plan = 'Reserva' | 'Gran Reserva';
export const UMBRAL_GRAN_RESERVA = 100;   // USD por mes
export const MINIMO_CUOTA = 50;           // USD por mes
export const TOPE_PLAN: Record<Plan, number> = { Reserva: 30, 'Gran Reserva': 40 };

// una cava con lo que hace falta para la regla: su cuota para el plan (USD por mes; null = sin cuota), el grupo (grupales), el dueño
// (individuales) y cuántos miembros reparten la cuota
export interface CuotaCava { id: string; cuotaUsd: number | null; grupo: string | null; duenos: string[]; miembros: number }

const conCuota = (c: CuotaCava) => c.cuotaUsd != null && Number.isFinite(c.cuotaUsd) && c.cuotaUsd > 0;
// lo que aporta una persona por mes en esa cava: en una individual, su cuota; en una grupal, su parte
export const aporteEnCava = (c: CuotaCava): number => (!conCuota(c) ? 0 : c.grupo ? c.cuotaUsd! / Math.max(1, c.miembros) : c.cuotaUsd!);
// las cavas de una persona: las suyas (individuales) y las de sus grupos
export const esDe = (c: CuotaCava, persona: string, grupos: Set<string>) => (c.grupo ? grupos.has(c.grupo) : c.duenos.includes(persona));
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PlanCava {
  plan: Plan | null;       // null = sin plan
  total: number;           // USD por mes que cuentan para el plan
  aporteOtras?: number;    // individuales: lo que suman sus otras individuales y su parte de cada grupal
  umbral?: number;         // individuales: con cuánto por mes esta cava llega a Gran Reserva (nunca menos de USD 50)
}
export const planDeTotal = (total: number): Plan | null => (total >= UMBRAL_GRAN_RESERVA ? 'Gran Reserva' : total > 0 ? 'Reserva' : null);

// el plan de una cava, con todas las cavas (para sumar las otras de la misma persona) y los grupos de cada persona
export function planDeCava(c: CuotaCava, cavas: CuotaCava[], gruposDe: (persona: string) => Set<string>): PlanCava {
  if (c.grupo) { const total = conCuota(c) ? c.cuotaUsd! : 0; return { plan: planDeTotal(total), total }; }
  const dueno = c.duenos[0];
  const grupos = dueno ? gruposDe(dueno) : new Set<string>();
  const aporteOtras = r2(dueno ? cavas.filter(x => x.id !== c.id && esDe(x, dueno, grupos)).reduce((s, x) => s + aporteEnCava(x), 0) : 0);
  const umbral = Math.max(MINIMO_CUOTA, Math.ceil(UMBRAL_GRAN_RESERVA - aporteOtras));
  if (!conCuota(c)) return { plan: null, total: 0, aporteOtras, umbral };
  const total = r2(c.cuotaUsd! + aporteOtras);
  return { plan: planDeTotal(total), total, aporteOtras, umbral };
}

// Lectura para /api/montos: todas las cavas con su cuota PARA EL PLAN (la del último cambio de cuota, aunque rija desde el mes que viene:
// el plan sube al confirmar; ver api/_lib/cuota.ts), los grupos de cada persona y los miembros de cada grupo.
export async function leerCuotas(cambiosLeidos?: CambioCuota[]): Promise<{ cavas: CuotaCava[]; gruposDe: (persona: string) => Set<string> }> {
  const [cavasR, memR, gruR, cambios] = await Promise.all([
    listar(TBL.cavas, [FLD.cCuota, FLD.cGrupo, FLD.cUsuario]),
    listar(TBL.membresias, [FLD.mUsuario, FLD.mGrupo]),
    listar(TBL.grupos, [FLD.gMiembros]),
    cambiosLeidos ? Promise.resolve(cambiosLeidos) : leerCambios(),
  ]);
  return armarCuotas(cavasR, memR, gruR, cambios, mesHoyAR());
}

// lo mismo, con las filas ya leídas (Tu plan lee más campos de las mismas tablas)
export function armarCuotas(cavasR: any[], memR: any[], gruR: any[], cambios: CambioCuota[], mesHoy: string): { cavas: CuotaCava[]; gruposDe: (persona: string) => Set<string> } {
  const miembrosDe = new Map(gruR.map(g => [g.id, Number(g.fields[FLD.gMiembros]) || 1]));
  const cavas: CuotaCava[] = cavasR.map(r => {
    const f = r.fields ?? {}, raw = f[FLD.cCuota], grupo = ((f[FLD.cGrupo] ?? []) as string[])[0] ?? null;
    const fila = raw === undefined || raw === null || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw);
    const paraPlan = cuotaParaPlan({ id: r.id, cuotaUsd: fila }, mesHoy, cambios);
    return { id: r.id, cuotaUsd: paraPlan > 0 ? paraPlan : null,
      grupo, duenos: ((f[FLD.cUsuario] ?? []) as string[]).slice(0, 1), miembros: grupo ? (miembrosDe.get(grupo) ?? 1) : 1 };
  });
  const gruposDe = (persona: string) => new Set(memR.filter(m => ((m.fields[FLD.mUsuario] ?? []) as string[]).includes(persona)).flatMap(m => (m.fields[FLD.mGrupo] ?? []) as string[]));
  return { cavas, gruposDe };
}
