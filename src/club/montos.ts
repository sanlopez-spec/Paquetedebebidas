// Montos reales de una cava (sólo con sesión): lee /api/montos y los deja listos para mostrar.
// Si algo falla, el estado es 'error' y la pantalla se queda con el candado.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSesion } from './Sesion';

export interface Montos { pagaste: number; valorHoy: number; ahorroClub: number; sumaGuarda: number }
export interface PuntoValor { mes: string; compras: number; tomado: number; cava: number }
export interface InformeValor {
  valorCava: number; compras: number; porcentaje: number; guarda: number; tomado: number;
  ahorro?: number;                                   // sugerido − costo de las compras del club (cierra la cuenta del bloque Valor)
  enGuardaTodas?: number; abiertasTodas?: number;    // con y sin precio (regalos y aportes incluidos)
  botellasTomadas: number; botellasEnCava: number; serie: PuntoValor[]; tuParte: { valorCava: number; compras: number };
  presupuestoMes: number | null; mesEnCurso: string; asignadoMes: number; comprasPorMes: Record<string, number>;
  descuento: DescuentoClub; crecieron: EtiquetaCrecida[]; crecieronN: number;   // informe de Valor
  plan?: 'Reserva' | 'Gran Reserva'; topePlan?: number;
}
// Descuento = 1 − costo / sugerido de las compras del club (todas, o las de cada año), en % entero
export interface DescuentoClub { pct: number; costo: number; sugerido: number; ahorro: number; botellas: number; porAnio: { anio: number; pct: number; botellas: number }[] }
export interface EtiquetaCrecida { vino: string; anada: string; formato: string; anios: number; botellas: number; suma: number; pct: number }
// la cuenta corriente de Compras (api/_lib/valor.ts, calcularCompras): TODOS los montos en pesos
export interface ComprasMes {
  mes: string; botellas: number;
  futuro?: boolean;               // el primer mes de una cava que arranca el mes que viene (sin compras ni deuda)
  cuota: number;                  // Presupuesto del mes (pesos)
  asignado: number;               // Comprado (pesos)
  saldoAnterior: number | null;   // pesos que trae del mes anterior (null: antes de "Saldo desde" o en ese mes)
  saldoInicial?: number | null;   // en el mes de "Saldo desde": el saldo inicial de la cava (pesos)
  disponible: number;             // Para comprar (pesos)
  queda: number;                  // Para comprar − Comprado (pesos): lo que falta, o lo que pasa al mes siguiente
  arrastre: boolean;
  dolar: number | null;           // dólar oficial de ese mes (sólo informativo)
}
// debe y aFavor van en pesos (o en USD si enUsd: no hay dólar); cuotaPesos, guardaPesos y totalPesos son por socio, del mes en curso
export interface SocioCuota { id: string; nombre: string; alDia: boolean; meses: number; debe: number; aFavor: number }
export interface CuotasInforme {
  cuotaSocio: number; desde: string; alDia: number; total: number; socios: SocioCuota[]; vos: string | null;
  mes: string; cuotaPesos: number; guardaPesos: number; totalPesos: number; enUsd: boolean;
}
export interface ComprasInforme {
  meses: ComprasMes[];
  saldoDesde?: string;   // AAAA-MM: desde cuándo corre la cuenta (un socio nuevo arranca ese mes)
  porMes: Record<string, { costo: number; sugerido: number }>;
  filasMes?: Record<string, { vino: string; anada: string; cant: number; costo: number; sug: number; aparte?: boolean }[]>;   // aparte: comprada aparte en la cava del club (no suma en la cuenta)   // por mes: un vino con un solo precio por botella (USD)
  ultimas: { vino: string; anada: string; bodega: string; cepa: string; botellas: number }[];
  club: { botellas: number; desde: string; costo: number; sugerido: number };
  regalos: { vino: string; anada: string; bodega: string; cepa: string; botellas: number; origen: string }[];
  cuotas: CuotasInforme | null;
}
// un consumo con su precio (sólo viaja por /api/montos, con sesión): sug = precio sugerido por botella; costo = lo que costó ese consumo
export interface ConsumoPrecio {
  vino: string; anada: number | null; cepa: string; tipo: string; bodega: string; fecha: string; q: number;
  sug: number; costo: number; formato: string; vivino: number | null; jt: string;
}
export interface MontosCava {
  dolar?: { mes: string; valor: number } | null;                 // dólar oficial del mes (para mostrar en pesos)
  compraDe?: Record<string, { fecha: string; costo: number }>;   // por etiqueta: primera compra con precio (USD por botella)
  consumos?: ConsumoPrecio[];
  compras?: ComprasInforme;
  fueraDelClub?: string[];               // etiquetas (vino|año) con Origen "Fuera del club": sin bloque Valor
  posiciones?: Record<string, string>;   // por etiqueta (vino|año): dónde está en la cava
  informe: InformeValor;
  cava: { id: string; nombre: string; tipo: string; miembros: number };
  total: Montos; tuParte: Montos; porEtiqueta: Record<string, Montos>;
}
export type EstadoMontos = { estado: 'sin-sesion' | 'cargando' | 'error' } | { estado: 'listo'; datos: MontosCava };

// ── plata: todo se guarda en USD y se muestra en pesos al dólar oficial del mes ──
// Ningún monto se formatea por fuera de formatMonto. Los totales se suman en USD y se convierten una vez, al final.
export type Moneda = 'ARS' | 'USD';
export interface Dolar { mes: string; valor: number }   // mes = AAAA-MM
// punto de miles a mano (es-AR no separa los de 4 cifras)
const conPuntos = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const coma1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1).replace(/[.,]0$/, '').replace('.', ',');
// "$44.400" / "−$12.300" / "USD 27.339"; corto (ejes de gráficos): "$1,2 M", "$450 mil", "10k". Sin dólar del mes, va en USD.
// Modo comercial (landing, condiciones, ficha del grupo): 'cuota' redondea a miles ($79.000) y 'chico' a decenas ($240).
// Sin `redondeo` es el de la app: centenas. Al más cercano, la mitad para arriba.
export type Redondeo = 'cuota' | 'chico';
const PASO: Record<Redondeo | 'app', number> = { cuota: 1000, chico: 10, app: 100 };
const redondear = (x: number, paso: number) => Math.floor(x / paso + 0.5 + 1e-9) * paso;
// "USD 50" / "USD 0,15": en modo comercial los montos chicos conservan sus decimales
const usdComercial = (a: number) => (a % 1 === 0 ? conPuntos(a) : String(Math.round(a * 100) / 100).replace('.', ','));
export function formatMonto(usd: number, { moneda, dolar, corto = false, redondeo }: { moneda: Moneda; dolar: Dolar | null; corto?: boolean; redondeo?: Redondeo }): string {
  const enPesos = moneda === 'ARS' && !!dolar && dolar.valor > 0;
  const signo = usd < 0 ? '−' : '';
  const a = Math.abs(usd);
  if (!enPesos) return corto ? `${signo}${coma1(a / 1000)}k` : `${signo}USD ${redondeo ? usdComercial(a) : conPuntos(a)}`;
  const p = redondear(a * dolar!.valor, PASO[redondeo ?? 'app']);
  if (corto && p >= 1e6) return `${signo}$${coma1(p / 1e6)} M`;
  if (corto && p >= 1e3) return `${signo}$${coma1(p / 1e3)} mil`;
  return `${signo}$${conPuntos(p)}`;
}
// el monto como número, tal cual lo muestra formatMonto (pesos a la centena, o USD enteros): para sumar lo que se ve
export function montoVisto(usd: number, { moneda, dolar }: { moneda: Moneda; dolar: Dolar | null }): number {
  const enPesos = moneda === 'ARS' && !!dolar && dolar.valor > 0;
  return enPesos ? redondear(usd * dolar!.valor, PASO.app) : Math.round(usd);
}
// a − b como se lee en pantalla: cada monto se redondea primero, como lo hace formatMonto, y la resta se hace con los ya redondeados.
// Así "A precio sugerido − Al costo = Ahorro" cierra exacto con lo que se ve.
export function formatResta(a: number, b: number, { moneda, dolar }: { moneda: Moneda; dolar: Dolar | null }): string {
  const enPesos = moneda === 'ARS' && !!dolar && dolar.valor > 0;
  const visto = (usd: number) => (enPesos ? Math.sign(usd) * redondear(Math.abs(usd) * dolar!.valor, PASO.app) : Math.round(usd));
  const d = visto(a) - visto(b);
  return `${d < 0 ? '−' : ''}${enPesos ? '$' : 'USD '}${conPuntos(Math.abs(d))}`;
}
// n veces un monto comercial, sumando los pesos ya redondeados (así "7 × $79.000" y su total coinciden)
export function formatMontoVeces(usd: number, n: number, { dolar, redondeo }: { dolar: Dolar | null; redondeo: Redondeo }): string {
  if (!dolar || dolar.valor <= 0) return formatMonto(usd * n, { moneda: 'USD', dolar: null, redondeo });
  return `$${conPuntos(n * redondear(Math.abs(usd) * dolar.valor, PASO[redondeo]))}`;
}
// Una cuenta en renglones que tiene que cerrar con su total (filas con signo, en USD): cada fila se convierte por separado y, si el
// redondeo deja diferencia con el total convertido, se la lleva la fila `ajuste`. Así lo que se lee suma exacto.
export function formatCuenta(filas: number[], total: number, ajuste: number, { moneda, dolar }: { moneda: Moneda; dolar: Dolar | null }): { filas: string[]; total: string } {
  const enPesos = moneda === 'ARS' && !!dolar && dolar.valor > 0;
  const aMostrar = (usd: number) => (enPesos ? Math.sign(usd) * redondear(Math.abs(usd) * dolar!.valor, PASO.app) : Math.round(usd));
  const texto = (n: number) => `${n < 0 ? '−' : ''}${enPesos ? '$' : 'USD '}${conPuntos(Math.abs(n))}`;
  const vistas = filas.map(aMostrar);
  const t = aMostrar(total);
  vistas[ajuste] += t - vistas.reduce((a, b) => a + b, 0);
  return { filas: vistas.map(texto), total: texto(t) };
}
// Montos grandes sueltos (valor de la cava, "Tu parte", el ahorro de la franja): un monto ya formateado en pesos, desde 1 millón, pasa a
// "$43,5 M" (un decimal, coma decimal). Debajo de 1 millón y en USD queda como está ("$850.000", "USD 27.685"). Así el número es el mismo
// que el de la cuenta, sólo que abreviado.
export function enMillones(texto: string): string {
  const m = /^(−?)\$([\d.]+)$/.exec(texto);
  if (!m) return texto;
  const n = Number(m[2].replace(/\./g, ''));
  return n >= 1e6 ? `${m[1]}$${(n / 1e6).toFixed(1).replace('.', ',')} M` : texto;
}
// pesos exactos (sin redondear a centenas), para lo que se debe y lo que se paga: "$391.689". enUsd: no hay dólar y el monto está en USD.
export const formatPesos = (n: number, enUsd = false) => `${n < 0 ? '−' : ''}${enUsd ? 'USD ' : '$'}${conPuntos(Math.abs(n))}`;
// lo que ve el visitante en lugar de un monto
export const MONTO_TAPADO = '$ ●●●●';

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// el dólar del mes: llega con /api/montos y lo comparten todas las pantallas
let dolarActual: Dolar | null = null;
const oyentesDolar = new Set<() => void>();
export const nombreMesDolar = (d: Dolar) => MESES_LARGOS[Number(d.mes.slice(5, 7)) - 1];
// el dólar que traen las respuestas públicas (/api/cava) o con sesión (/api/montos); null si no hay
export function ponerDolar(d: unknown) {
  const ok = d && typeof d === 'object' && /^\d{4}-\d{2}$/.test(String((d as Dolar).mes)) && Number((d as Dolar).valor) > 0;
  const nuevo = ok ? { mes: String((d as Dolar).mes), valor: Number((d as Dolar).valor) } : null;
  if (nuevo?.mes === dolarActual?.mes && nuevo?.valor === dolarActual?.valor) return;
  dolarActual = nuevo;
  oyentesDolar.forEach(f => f());
}
const subDolar = (f: () => void) => { oyentesDolar.add(f); return () => { oyentesDolar.delete(f); }; };

// la moneda elegida con el botón $ / USD: una sola para todas las pantallas que lo tienen; se recuerda en este navegador
const CLAVE_MONEDA = 'edb-club-moneda';
function leerMoneda(): Moneda { try { return localStorage.getItem(CLAVE_MONEDA) === 'USD' ? 'USD' : 'ARS'; } catch { return 'ARS'; } }
let monedaElegida: Moneda = leerMoneda();
const oyentesMoneda = new Set<() => void>();
export function elegirMoneda(m: Moneda) {
  monedaElegida = m;
  try { localStorage.setItem(CLAVE_MONEDA, m); } catch { /* sin almacenamiento: queda hasta recargar */ }
  oyentesMoneda.forEach(f => f());
}
const subMoneda = (f: () => void) => { oyentesMoneda.add(f); return () => { oyentesMoneda.delete(f); }; };

// conBoton: la pantalla tiene el botón $ / USD (Valor, tarjeta Valor de Consumos, fichas). En el resto, siempre pesos.
export function useDinero(conBoton = false) {
  const dolar = useSyncExternalStore(subDolar, () => dolarActual, () => null);
  const elegida = useSyncExternalStore(subMoneda, () => monedaElegida, () => 'ARS' as Moneda);
  const moneda: Moneda = !dolar ? 'USD' : conBoton ? elegida : 'ARS';
  return {
    moneda, dolar, hayDolar: !!dolar,
    fmt: (usd: number) => formatMonto(usd, { moneda, dolar }),
    grande: (usd: number) => enMillones(formatMonto(usd, { moneda, dolar })),
    corto: (usd: number) => formatMonto(usd, { moneda, dolar, corto: true }),
    resta: (a: number, b: number) => formatResta(a, b, { moneda, dolar }),
    cuenta: (filas: number[], total: number, ajuste: number) => formatCuenta(filas, total, ajuste, { moneda, dolar }),
    // modo comercial: siempre en pesos si hay dólar (sin botón); si no, en USD
    cuota: (usd: number) => formatMonto(usd, { moneda: 'ARS', dolar, redondeo: 'cuota' }),
    chico: (usd: number) => formatMonto(usd, { moneda: 'ARS', dolar, redondeo: 'chico' }),
    cuotaVeces: (usd: number, n: number) => formatMontoVeces(usd, n, { dolar, redondeo: 'cuota' }),
    // "Montos en pesos al dólar oficial de noviembre ($1.475)" / "Montos en dólares, al precio de cada compra."
    linea: moneda === 'ARS' && dolar
      ? `Montos en pesos al dólar oficial de ${MESES_LARGOS[Number(dolar.mes.slice(5, 7)) - 1]} ($${conPuntos(dolar.valor)})`
      : 'Montos en dólares, al precio de cada compra.',
  };
}

// Después de cargar un regalo o un aporte: los montos y el informe de Compras se vuelven a pedir (nada se ajusta a mano en pantalla).
const EVT_MONTOS = 'edb-montos-recargar';
// Tu plan: el plan cambió (al confirmar sube enseguida): la cava del club vuelve a pedir sus precios
export const EVT_PLAN = 'edb-plan-cambio';
export const recargarMontos = () => { window.dispatchEvent(new Event(EVT_MONTOS)); window.setTimeout(() => window.dispatchEvent(new Event(EVT_MONTOS)), 3000); };
export function useMontos(): EstadoMontos {
  const s = useSesion();
  const [r, setR] = useState<{ cava: string; res: EstadoMontos } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => { const f = () => setVuelta(v => v + 1); window.addEventListener(EVT_MONTOS, f); return () => window.removeEventListener(EVT_MONTOS, f); }, []);
  const cavaId = s.sesion ? s.cavaId : null;
  useEffect(() => {
    if (!cavaId) return;
    let vivo = true;
    fetch(`/api/montos?cava=${encodeURIComponent(cavaId)}`, { credentials: 'same-origin' })
      .then(x => (x.ok ? x.json() : Promise.reject(new Error(String(x.status)))))
      .then(d => {
        const ok = d && d.total && d.tuParte && d.porEtiqueta && d.cava && d.informe && Array.isArray(d.informe.serie);
        if (ok) ponerDolar(d.dolar);
        if (vivo) setR({ cava: cavaId, res: ok ? { estado: 'listo', datos: d as MontosCava } : { estado: 'error' } });
      })
      .catch(() => { if (vivo) setR({ cava: cavaId, res: { estado: 'error' } }); });
    return () => { vivo = false; };
  }, [cavaId, vuelta]);
  if (!cavaId) return { estado: 'sin-sesion' };
  return r && r.cava === cavaId ? r.res : { estado: 'cargando' };
}
