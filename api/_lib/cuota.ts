// La cuota de cada cava, mes por mes (USD por mes, el total de la cava). Sale de la tabla "Cambios de cuota": una fila por cambio, con la
// cuota nueva y el mes desde el que rige. Así subir la cuota no toca los meses pasados.
//   cuotaUSDDelMes: la del último cambio no Cancelado de esa cava con Desde ≤ ese mes; si no hay, Cuota mensual USD (vacío = 0).
//   cuotaParaPlan:  la del último cambio no Cancelado, AUNQUE su Desde sea futuro (el plan sube al confirmar); si no hay, la del mes.
// Todo lo que lee la cuota de un mes (presupuesto, cuotas y deuda, pagos del panel, cava del club, "Cuota mensual" del panel) pasa por acá.
// La columna Cuota de "Guarda por mes", donde está cargada, sigue mandando como siempre (pesosDelMes, en valor.ts).
// Vive en _lib para que Vercel no lo cuente como función.
import { listar } from './sesion.js';

export const T_CAMBIOS = 'tblF8qL6Ba9cwYlTU';
export const CC = {
  cambio: 'fldxxcfDI9LMhRQUM', cava: 'fldMVeT5jKpQQupSE', usd: 'fldjJry3JPrhKMDiF', desde: 'fldwGX2ZfRH6ED2br', anterior: 'fldjim2wgeICate7x',
  pedidoPor: 'flda3bpWNxGgNWX8U', pedidoEl: 'fld9PNYHxvcXZMQxe', estado: 'fldj8BDzETWmVuFvH',
} as const;
export type EstadoCambio = 'Nuevo' | 'Visto' | 'Cancelado';
export interface CambioCuota {
  id: string; cava: string; usd: number; desde: string; anterior: number; pedidoPor: string; pedidoEl: string; estado: EstadoCambio; nombre: string;
}
// lo mínimo de una cava para la cuenta: su id y la Cuota mensual USD de la fila (null = vacía)
export interface CavaCuota { id: string; cuotaUsd: number | null }

const txt = (v: any): string => String(Array.isArray(v) ? v[0] ?? '' : v?.name ?? v ?? '').trim();

export async function leerCambios(): Promise<CambioCuota[]> {
  try {
    const rs = await listar(T_CAMBIOS, Object.values(CC));
    return rs.map(r => {
      const f = r.fields ?? {};
      const est = txt(f[CC.estado]);
      return {
        id: r.id, cava: ((f[CC.cava] ?? []) as string[])[0] ?? '', usd: Number(f[CC.usd]) || 0, desde: String(f[CC.desde] ?? '').trim().slice(0, 7),
        anterior: Number(f[CC.anterior]) || 0, pedidoPor: ((f[CC.pedidoPor] ?? []) as string[])[0] ?? '', pedidoEl: String(f[CC.pedidoEl] ?? ''),
        estado: (est === 'Visto' || est === 'Cancelado' ? est : 'Nuevo') as EstadoCambio, nombre: String(f[CC.cambio] ?? ''),
      };
    }).filter(c => c.cava && /^\d{4}-\d{2}$/.test(c.desde) && c.usd >= 0);
  } catch (e) {
    // sin la tabla, todo sigue como antes: la cuota de la fila de la cava
    console.error('[cuota] Cambios de cuota', String(e).slice(0, 160));
    return [];
  }
}

// los cambios vigentes (no Cancelados) de una cava, del más viejo al más nuevo
export function cambiosDe(cava: string, cambios: CambioCuota[]): CambioCuota[] {
  return cambios.filter(c => c.cava === cava && c.estado !== 'Cancelado')
    .sort((a, z) => a.desde.localeCompare(z.desde) || a.pedidoEl.localeCompare(z.pedidoEl) || a.id.localeCompare(z.id));
}
const base = (c: CavaCuota) => (c.cuotaUsd != null && Number.isFinite(c.cuotaUsd) && c.cuotaUsd > 0 ? c.cuotaUsd : 0);

export function cuotaUSDDelMes(cava: CavaCuota, mes: string, cambios: CambioCuota[]): number {
  const v = cambiosDe(cava.id, cambios).filter(c => c.desde <= mes);
  return v.length ? v[v.length - 1].usd : base(cava);
}
export function cuotaParaPlan(cava: CavaCuota, mesHoy: string, cambios: CambioCuota[]): number {
  const v = cambiosDe(cava.id, cambios);
  return v.length ? v[v.length - 1].usd : cuotaUSDDelMes(cava, mesHoy, cambios);
}
// el cambio pendiente: no Cancelado y con Desde posterior al mes en curso (el último, si hubiera más de uno)
export function cambioPendiente(cava: string, mesHoy: string, cambios: CambioCuota[]): CambioCuota | null {
  const v = cambiosDe(cava, cambios).filter(c => c.desde > mesHoy);
  return v.length ? v[v.length - 1] : null;
}
// null = sin cuota ese mes (0)
export const cuotaONull = (n: number) => (n > 0 ? n : null);
