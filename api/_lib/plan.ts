// Plan del club (Reserva / Gran Reserva): la regla (planDeCava, con el precio y la prioridad de cada cava) vive en api/_lib/plan-regla.ts, sin
// nada del servidor, así también la usa la vista previa del Panel Admin. Acá, la lectura de las cuotas de todas las cavas.
// Sólo decide el plan: el presupuesto de Compras sigue saliendo de la cuota de cada cava.
// Vive en _lib para que Vercel no lo cuente como función.
import { FLD, TBL, listar } from './sesion.js';
import { cuotaParaPlan, leerCambios, type CambioCuota } from './cuota.js';
import { mesHoyAR } from './hoy.js';

export * from './plan-regla.js';
import type { CuotaCava } from './plan-regla.js';

// Lectura para /api/montos: todas las cavas con su cuota PARA EL PLAN (la del último cambio de cuota, aunque rija desde el mes que viene:
// el plan sube al confirmar; ver api/_lib/cuota.ts), los grupos de cada persona y los miembros de cada grupo.
export async function leerCuotas(cambiosLeidos?: CambioCuota[]): Promise<{ cavas: CuotaCava[]; gruposDe: (persona: string) => Set<string> }> {
  const [cavasR, memR, gruR, cambios] = await Promise.all([
    listar(TBL.cavas, [FLD.cCuota, FLD.cGrupo, FLD.cUsuario, FLD.cNombre]),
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
      grupo, duenos: ((f[FLD.cUsuario] ?? []) as string[]).slice(0, 1), miembros: grupo ? (miembrosDe.get(grupo) ?? 1) : 1,
      numero: (String(f[FLD.cNombre] ?? '').match(/#\d+/) ?? [''])[0] };
  });
  const gruposDe = (persona: string) => new Set(memR.filter(m => ((m.fields[FLD.mUsuario] ?? []) as string[]).includes(persona)).flatMap(m => (m.fields[FLD.mGrupo] ?? []) as string[]));
  return { cavas, gruposDe };
}
