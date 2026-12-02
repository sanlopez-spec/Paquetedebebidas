// La regla del plan, sin nada del servidor: la usan api/_lib/plan.ts (y por él toda la app) y la vista previa del Panel Admin (src/club/Admin.tsx).
// El plan es de cada cava. Se suma, con la cuota PARA EL PLAN de cada cava (api/_lib/cuota.ts: la del último cambio no cancelado, aunque rija
// desde el mes siguiente; si no hay, la del mes en curso):
//   grupal: la cuota de la cava (el total del grupo);
//   individual con cuota: su cuota + la de las otras individuales de la misma persona + su parte de cada grupal en la que tiene membresía
//     (cuota de la grupal ÷ cantidad de miembros);
//   individual sin cuota (solo catálogo): sin plan propio, aunque la persona esté en una grupal.
// Con ese total: 100 o más = Gran Reserva; más de 0 = Reserva; 0 = sin plan. Tope de descuento: Reserva 30 %, Gran Reserva 40 %.
// Precio (con qué plan compra en la cava del club): su plan propio; en una individual sin cuota, el mejor plan de las otras cavas de la persona
// (si empatan, la de menor número); si no hay ninguno, el sugerido. Prioridad (las 48 h en los escasos): sólo con plan propio Gran Reserva.

export type Plan = 'Reserva' | 'Gran Reserva';
export const UMBRAL_GRAN_RESERVA = 100;   // USD por mes
export const MINIMO_CUOTA = 50;           // USD por mes
export const TOPE_PLAN: Record<Plan, number> = { Reserva: 30, 'Gran Reserva': 40 };

// una cava con lo que hace falta para la regla: su cuota para el plan (USD por mes; null = sin cuota), el grupo (grupales), el dueño
// (individuales), cuántos miembros reparten la cuota y su número (#001, para desempatar)
export interface CuotaCava { id: string; cuotaUsd: number | null; grupo: string | null; duenos: string[]; miembros: number; numero?: string }

const conCuota = (c: CuotaCava) => c.cuotaUsd != null && Number.isFinite(c.cuotaUsd) && c.cuotaUsd > 0;
// lo que aporta una persona por mes en esa cava: en una individual, su cuota; en una grupal, su parte
export const aporteEnCava = (c: CuotaCava): number => (!conCuota(c) ? 0 : c.grupo ? c.cuotaUsd! / Math.max(1, c.miembros) : c.cuotaUsd!);
// las cavas de una persona: las suyas (individuales) y las de sus grupos
export const esDe = (c: CuotaCava, persona: string, grupos: Set<string>) => (c.grupo ? grupos.has(c.grupo) : c.duenos.includes(persona));
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PlanCava {
  plan: Plan | null;       // el plan propio (null = sin plan)
  total: number;           // USD por mes que cuentan para el plan
  precio: Plan | null;     // con qué plan compra en la cava del club (null = el sugerido)
  prioridad: boolean;      // las 48 h en los escasos
  precioPor: string | null;   // individual sin cuota con precio: el id de la otra cava que da el precio
  aporteOtras?: number;    // individuales: lo que suman sus otras individuales y su parte de cada grupal
  umbral?: number;         // individuales: con cuánto por mes esta cava llega a Gran Reserva (nunca menos de USD 50)
  mejorOtra?: { id: string; plan: Plan } | null;   // individuales: la otra cava de la persona con el mejor plan (la que daría el precio sin cuota)
}
export const planDeTotal = (total: number): Plan | null => (total >= UMBRAL_GRAN_RESERVA ? 'Gran Reserva' : total > 0 ? 'Reserva' : null);
const rango = (p: Plan | null) => (p === 'Gran Reserva' ? 2 : p === 'Reserva' ? 1 : 0);

// el plan propio de una cava (sin el precio)
function planPropio(c: CuotaCava, cavas: CuotaCava[], gruposDe: (persona: string) => Set<string>) {
  if (c.grupo) { const total = conCuota(c) ? c.cuotaUsd! : 0; return { plan: planDeTotal(total), total }; }
  const dueno = c.duenos[0];
  const grupos = dueno ? gruposDe(dueno) : new Set<string>();
  const aporteOtras = r2(dueno ? cavas.filter(x => x.id !== c.id && esDe(x, dueno, grupos)).reduce((s, x) => s + aporteEnCava(x), 0) : 0);
  const umbral = Math.max(MINIMO_CUOTA, Math.ceil(UMBRAL_GRAN_RESERVA - aporteOtras));
  if (!conCuota(c)) return { plan: null, total: 0, aporteOtras, umbral };
  const total = r2(c.cuotaUsd! + aporteOtras);
  return { plan: planDeTotal(total), total, aporteOtras, umbral };
}

// el plan de una cava, con todas las cavas (para sumar las otras de la misma persona) y los grupos de cada persona
export function planDeCava(c: CuotaCava, cavas: CuotaCava[], gruposDe: (persona: string) => Set<string>): PlanCava {
  const p = planPropio(c, cavas, gruposDe);
  if (c.grupo) return { ...p, precio: p.plan, prioridad: p.plan === 'Gran Reserva', precioPor: null };
  // la otra cava de la persona con el mejor plan (grupales o individuales con cuota); si empatan, la de menor número
  const dueno = c.duenos[0];
  let mejorOtra: { id: string; plan: Plan } | null = null;
  if (dueno) {
    const grupos = gruposDe(dueno);
    const otras = cavas.filter(x => x.id !== c.id && esDe(x, dueno, grupos) && conCuota(x))
      .map(x => ({ id: x.id, numero: x.numero ?? '', plan: planPropio(x, cavas, gruposDe).plan }))
      .filter((x): x is { id: string; numero: string; plan: Plan } => !!x.plan)
      .sort((a, z) => rango(z.plan) - rango(a.plan) || a.numero.localeCompare(z.numero) || a.id.localeCompare(z.id));
    if (otras.length) mejorOtra = { id: otras[0].id, plan: otras[0].plan };
  }
  const precio = p.plan ?? mejorOtra?.plan ?? null;
  return { ...p, precio, prioridad: p.plan === 'Gran Reserva', precioPor: !p.plan && mejorOtra ? mejorOtra.id : null, mejorOtra };
}
