// La cuota de cada socio en el mes en curso, en pesos: lo que muestra la ficha del grupo (api/cava.ts → config.cuotaSocio).
// Es la MISMA cuenta que la línea de Cuotas de Compras (api/montos.ts): pesosDelMes (valor.ts) con la cuota del mes en USD
// (cuotaUSDDelMes, cuota.ts) ÷ socios. No hay fórmula nueva.
//   1. si la cava tiene fila en "Guarda por mes" para el mes con "Cuota por socio" cargada, ese monto;
//   2. si no, cuota del mes en USD ÷ socios × el dólar del mes. Sin ningún dólar, en USD (enUsd).
// Cuota del mes en USD en 0 → null (la ficha no muestra monto).
// Vive en _lib para que Vercel no lo cuente como función.
import { FLD, TBL, listar } from './sesion.js';
import { cuotaUSDDelMes, leerCambios, type CambioCuota } from './cuota.js';
import { dolaresPorMes, getDolarDelMes } from './dolar.js';
import { pesosDelMes, type FilaGuarda } from './valor.js';
import { mesHoyAR } from './hoy.js';

export interface CuotaSocio { mes: string; monto: number; enUsd: boolean }

// la cuenta, sin leer nada (la usa el script de humo)
export function cuotaSocioDe(p: { mes: string; cuotaUsdMes: number; socios: number; fila: FilaGuarda | null; dolares: Record<string, number> }): CuotaSocio | null {
  if (!(p.cuotaUsdMes > 0)) return null;
  const n = Math.max(1, p.socios);
  const usd = p.cuotaUsdMes / n;
  const v = pesosDelMes(p.mes, { filas: p.fila ? { [p.mes]: p.fila } : {}, dolares: p.dolares, cuotaUsdSocio: usd, usdSocio: () => usd });
  return { mes: p.mes, monto: v.enUsd ? Math.round(v.cuota * 100) / 100 : Math.round(v.cuota), enUsd: v.enUsd };
}

// la lectura: sólo la fila de la cava, su "Guarda por mes" del mes, los Cambios de cuota, el dólar y los socios del grupo
export async function leerCuotaSocio(cavaId: string): Promise<CuotaSocio | null> {
  const mes = mesHoyAR();
  const [cf, cambios, guarda, dolares, dolarHoy] = await Promise.all([
    listar(TBL.cavas, [FLD.cCuota, FLD.cGrupo], `RECORD_ID()='${cavaId}'`).then(r => r[0]?.fields ?? {}),
    leerCambios() as Promise<CambioCuota[]>,
    listar(TBL.guarda, [FLD.gpMes, FLD.gpCava, FLD.gpCuota]).catch((e: unknown) => { console.error('[api/cava] guarda por mes', String(e).slice(0, 120)); return [] as any[]; }),
    dolaresPorMes().catch(() => ({} as Record<string, number>)),
    getDolarDelMes().catch(() => null),
  ]);
  if (dolarHoy) dolares[dolarHoy.mes] = dolarHoy.valor;
  const grupo = ((cf[FLD.cGrupo] ?? []) as string[])[0];
  // los socios: Grupos → Miembros, igual que cavasDe (sesion.ts), que es de donde /api/montos saca la cantidad
  const socios = grupo ? Number((await listar(TBL.grupos, [FLD.gMiembros], `RECORD_ID()='${grupo}'`))[0]?.fields?.[FLD.gMiembros]) || 1 : 1;
  const raw = cf[FLD.cCuota];
  const cuotaUsd = raw === undefined || raw === null || raw === '' ? null : Number(raw);
  let fila: FilaGuarda | null = null;
  for (const r of guarda) {
    const f = r.fields ?? {};
    if (!((f[FLD.gpCava] ?? []) as string[]).includes(cavaId) || String(f[FLD.gpMes] ?? '').trim().slice(0, 7) !== mes) continue;
    const c = f[FLD.gpCuota];
    fila = { mes, cuotaSocio: c === undefined || c === null || c === '' || !Number.isFinite(Number(c)) ? null : Number(c), guarda: 0 };
  }
  return cuotaSocioDe({ mes, cuotaUsdMes: cuotaUSDDelMes({ id: cavaId, cuotaUsd }, mes, cambios), socios, fila, dolares });
}
