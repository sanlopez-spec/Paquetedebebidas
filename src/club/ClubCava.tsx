import { useState, useMemo, useRef, useEffect, useCallback, Fragment, lazy, Suspense } from 'react';
import ListaBotellas, { CatalogoSeleccion, HojaFicha } from './ListaBotellas';
import { TarjetaRelevamiento, BloqueVerticales, BloqueHorizontales } from './Colecciones';
import type { ColeccionesApi } from './Colecciones';
import Consumos from './Consumos';
import type { AccionesJuntada, ConsumosApi } from './Consumos';
import { AvisoDeshacer, BotonesRespuesta, Galeria, HojaAbrir, HojaCargar, HojaArmar, HojaBorrar, HojaConfirmados, HojaDeshacer, HojaPuntaje, diaMes, diaSemana, paraPuntuar, programadaDe, useJuntadas } from './Juntadas';
import type { ConsumoPriv, JuntadaPriv } from './Juntadas';
import { BotonSesion, cavasPropias, cerrarLinkDelMail, esGrupal, linkDelMail, nombreCava, useSesion } from './Sesion';
import { AvatarCava, HojaCavas } from './SelectorCava';
import { MONTO_TAPADO, formatPesos, montoVisto, ponerDolar, recargarMontos, useDinero, useMontos } from './montos';
import { LineaDolar } from './Dinero';
import Sommelier from './BannersSommelier';
import AvisoSeccion, { useCerrados } from './AvisoSeccion';
import { avisoCompras } from './avisos';
import AvisoEscaso from './AvisoEscaso';
import { monoCurves, moveTo, lineTo } from './curvas';
import TarjetaValor from './TarjetaValor';
import PantallaValor from './InformeValor';
import SelectorFlechas from './SelectorFlechas';
import { PiggyBank } from 'lucide-react';
import { TarjetaMeses, BarraAsignado, progresoMes, BloqueCuotas, LoUltimoQueEntro, RegalosYAportes, InvitacionClub } from './Compras';
import { PantallaTuPlan, useTuPlan } from './TuPlan';
import { EntradaCavaClub, PantallaCavaClub, asignaHasta10, avisoInicioClub, nombreMes as nombreMesClub, useCavaClub } from './CavaClub';
import { useLocation, useNavigate } from 'react-router';
import './club.css';
import './tablero.css';
import cavaRaw from './data/cava-001.json';
import { sumGuarda } from './data/cava-stats';
const AdminPanel = lazy(() => import('./Admin'));   // Panel Admin: sólo lo baja quien entra a #admin

// ── tipos ──────────────────────────────────────────────────────────
interface Wine {
  an: number | null;
  vino: string;
  bod: string;
  pais: string;
  reg: string;
  tipo: string;
  cepa: string;
  vivino: number | null;
  qty: number;
  start: [number, number] | null;
  eq: number;
  cons: number;
  consd: string[];
  icono?: boolean;
}
interface ConsWine {
  vino: string; bod: string; cepa: string; pais: string; reg: string;
  an: number | null; tipo: string; cant: number; mes: number;
}
interface ConsYear { n: number; juntadas: number; wines: ConsWine[]; }
interface ConsData { total: number; juntadas: number; byYear: Record<string, ConsYear>; }
interface Perfil {
  nombre: string; alias: string; tipo: string; fundado: number; miembros: number;
  // cuota del club (lo que pone cada miembro por mes), no valor de botellas
  cuotaMensual?: number; cuotaMoneda?: string;
}
interface CavaData {
  perfiles: { grupal: Perfil; individual: Perfil };
  data: { grupal: Wine[]; individual: Wine[] };
  cons: { grupal: ConsData; individual: ConsData };
}
interface EvoEntry { label: string; ts: number; compradas: number; abiertas: number; enGuarda: number; edadAlAbrir: number | null; }
interface ApiStats {
  enGuarda: number; eq750: number; etiquetas: number; pctIcono: number;
  iconosEnGuarda?: number;                              // botellas en guarda con Ícono
  formatos?: { formato: string; botellas: number }[];   // botellas en guarda de formatos distintos de 750 (sólo conteos)
  vivinoPromedio: number | null; pctVivinoAlto: number | null;
  top5Vivino: { vino: string; bod: string; an: number | null; vivino: number; qty: number }[];
  tipoComposicion: { tipo: string; count: number; pct: number }[];
  evolution: EvoEntry[];
  anadaPromedio: number | null; anadaMin: number | null;
  cepasCount: number | null;
  regionesCount: number | null;
  bodegasCount: number | null;
  paisesCount: number | null;
  edadPromedioGuarda: number | null;
  anadaMax: number | null;
  anadasCount: number | null;
  vivinoAlto43Count: number | null;
  paisesConsumidasCount: number | null;
}
interface CepaFicha {
  colorCopa: string; intensidad: string; taninos: string; acidez: string;
  aromas: string; origen: string; terroirsAr: string; terroirsMundo: string;
  maridajes: string; temperatura: string; descripcion: string;
}
interface CepaVino { vino: string; an: number | null; bod: string; qty: number; }
export interface Cepa {
  nombre: string; fila: string; color: string; tipoUva: string; esUva: boolean;
  enGuarda: number; abiertas: number; regiones: string[];
  anadaPromedio: number | null; anadaMasVieja: number | null;
  mejorVivino: { vino: string; an: number | null; vivino: number } | null;
  vinos: CepaVino[]; ficha: CepaFicha | null;
}
interface TipoComp { total: number; items: { tipo: string; count: number; pct: number; color: string }[]; }
export interface CepasBloque {
  lista: Cepa[]; enGuarda: number; probadas: number;
  compradas: number; anioPrimeraCompra: number | null;
  masTomada: { nombre: string; abiertas: number } | null;
  masGuardada?: { cepa: string; botellas: number } | null;
  sinFicha: string[];
  porDescubrir?: { nombre: string; descripcion: string }[];   // uvas de la tabla Cepas sin botellas en esta cava (para el sommelier)
  tipo: { enGuarda: TipoComp; abiertas: TipoComp };
}
interface GeoRegion {
  region: string; pais: string; provincia: string; botellas: number; pct: number;
  bodegas: { bodega: string; botellas: number }[]; iconos: number; vivino: number | null;
}
interface GeoEtiqueta { vino: string; anada: number | null; botellas: number; vivino: number | null; icono: boolean; val: number | null; }
interface GeoBodega {
  bodega: string; region: string; otrasRegiones: number; regiones: string[]; botellas: number;
  etiquetas: GeoEtiqueta[]; iconos: number; vivino: number | null;
}
interface GeoProvincia {
  provincia: string; enGuarda: number; abiertas: number; pct: number;
  bodegas: { bodega: string; botellas: number }[]; iconos: number; vivino: number | null;
}
export interface GeoBloque {
  regiones: GeoRegion[]; bodegas: GeoBodega[]; provincias: GeoProvincia[];
  paises: { pais: string; enGuarda: number; abiertas: number }[];
  paisesEnGuarda: number; paisesProbados: number; abiertasTotal: number;
  espejo: { regiones: { region: string; gu: number; ab: number }[]; importados: { gu: number; ab: number } };
}
// ── bloques del Inicio de la app ──
export interface TramoEdad { tramo: string; botellas: number; color: string; }
interface JuntadaVino { vino: string; anada: number | null; vivino: number | null; }
interface UltimaJuntada {
  mes: string; botellas: number; vinos: JuntadaVino[]; resto: number;
  // hay al menos una foto en Airtable; la imagen sale de /api/juntada-foto
  foto?: boolean; notas?: string; maridaje?: string;
}
interface EntradaEtiqueta { vino: string; anada: number | null; bodega: string; botellas: number; vivino?: number | null; }
interface EntradaMes { mes: string; botellas: number; etiquetas: EntradaEtiqueta[]; }
interface AnadasBloque {
  enGuarda: { an: number; botellas: number }[];
  abiertas: { an: number; botellas: number }[];
  cepaAnada: { cepa: string; color: string; an: number; botellas: number }[];
  etiquetas: { an: number; vino: string; bodega: string; cepa: string; tipo: string; botellas: number; vivino: number | null }[];
  veteranas: { vino: string; bodega: string; anada: number; botellas: number }[];
  sinAnada: { espumantes: number; otras: number };
}
export interface CavaApiResponse {
  error?: string;
  dolar?: { mes: string; valor: number } | null;   // cotización pública del mes: lo único de dinero que trae este endpoint
  calidad?: CalidadBloque;
  anadas?: AnadasBloque;
  colecciones?: ColeccionesApi;
  consumos?: ConsumosApi;
  origen?: { comprasClub: number; enGuarda: number; enGuardaAfuera: number };
  ritmo?: { compradas: Record<string, number>; enGuarda: number };
  mesesEntreCompras?: number;
  config?: Perfil;
  perfiles?: { grupal: Perfil };
  data?: { grupal: Wine[] };
  cons?: { grupal: ConsData };
  stats?: ApiStats;
  landing?: { enGuarda: number; abiertas: number };
  geografia?: GeoBloque;
  cepas?: CepasBloque;
  tramosEdad?: TramoEdad[];
  masTomada?: { cepa: string; botellas: number } | null;
  ultimaJuntada?: UltimaJuntada | null;
  primerConsumo?: string | null;
  compras?: EntradaMes[];
  otrasEntradas?: EntradaMes[];
  ultimaCompra?: { mes: string; botellas: number } | null;
}

const CAVA = cavaRaw as unknown as CavaData;

// ── constantes ─────────────────────────────────────────────────────
const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const MESN  = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const TIPO_COLOR: Record<string, string> = { tinto:'#6B1E2E', blanco:'#C8922A', espumante:'#D4B86A', rosado:'#C47A8A' };
const FMT: Record<number, string> = { 2:'Magnum', 4:'Jeroboam', 6:'Imperial', 8:'Matusalén', 12:'Salmanazar', 16:'Balthazar' };
const NOW_DATE = new Date();
const NOW = NOW_DATE.getFullYear();
const CUR_MES = MESES[NOW_DATE.getMonth()];
// Las pantallas de "Mi cava": son las que aparecen en los chips y a las que
// lleva la grilla de 2×2 del Inicio.
const SECTIONS = [
  { id: 'catalogo',    label: 'Catálogo'         },
  { id: 'cepas',       label: 'Cepas y estilos' },
  { id: 'geografia',   label: 'Geografía'        },
  { id: 'anadas',      label: 'Añadas'           },
  { id: 'calidad',     label: 'Calidad'          },
  { id: 'colecciones', label: 'Colecciones'      },
] as const;
// El color de cada sección: lo usan la tarjeta del Inicio, la cabecera, el chip activo y el interior
// (el root lleva --sec-c y tablero.css lo vuelca sobre --burgundy / --bordo). No cambian los colores de datos.
const COLOR_SEC = {
  cepas: '#6B1E2E', geografia: '#5E6B3A', anadas: '#6B4A2B', calidad: '#8C6A22', colecciones: '#2C4A3B', catalogo: '#45403A',
} as const;
// Todas las pantallas de la app. '' es el Inicio.
const PANTALLAS = [
  'cava', 'cepas', 'geografia', 'anadas', 'calidad', 'colecciones', 'catalogo', 'consumos', 'compras', 'valor',
  'plan',   // Tu plan: no es un ítem de la barra (queda marcada la pantalla de donde se vino)
] as const;
type SectionId = typeof PANTALLAS[number] | '';
// Deslizar entre secciones: más de 60 px, el doble de horizontal que de vertical, no desde los bordes (24 px)
// ni desde algo que ya se desliza o se toca de costado, ni con una hoja abierta.
const SWIPE_MIN = 60, SWIPE_MARGEN = 24;
const SWIPE_AJENO = '.sec-back-bar, .bt-vistas-wrap, .bt-filtros-fila, .num-carrusel, .cc-pista, .cj-tira, .an-chart, .pb-chart, .mosaico, .ns-wrap, .pd-podio, .bt-hist, .bt-rango, input, select, textarea';
const SWIPE_HOJA = '.bt-hoja-fondo, .bt-ficha-fondo, .cepa-ficha, .det-panel, .pb-panel';
// Las que viven dentro de "Mi cava": con cualquiera de ellas abierta, el ítem
// marcado en la barra de abajo es "Mi cava".
const EN_MI_CAVA = new Set<string>(SECTIONS.map(s => s.id));
// Barra fija de abajo. El "+" va en el medio y no es una pantalla.
const NAV = [
  { id: '',         label: 'Inicio',   ico: 'nv-inicio'   },
  { id: 'cava',     label: 'Mi cava',  ico: 'nv-cava'     },
  { id: 'consumos', label: 'Consumos', ico: 'nv-consumos' },
  { id: 'compras',  label: 'Compras',  ico: 'nv-compras'  },
  { id: 'valor',    label: 'Valor',    ico: 'nv-valor'    },
] as const;
// Cuántos píxeles tiene que medir un tramo de la barra de edad para que el
// porcentaje entre adentro.
const ANCHO_MIN_PCT = 34;
// Código público de la cava del club para /api/juntada-foto.
const CAVA_CODIGO = '001';
// Mínimo de botellas con añada para que valga la pena mostrar los tramos.
const MIN_BOT_TRAMOS = 10;

// ── helpers ────────────────────────────────────────────────────────
function ratioOf(r: Wine) { return r.eq / r.qty; }
function fmtName(ratio: number): string {
  if (ratio < 1.75) return '';
  const k = Math.round(ratio);
  if (FMT[k]) return FMT[k];
  const L = Math.round(ratio * 0.75 * 100) / 100;
  return String(L).replace('.', ',') + ' L';
}
export function fmtN(n: number, d = 0): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: d, maximumFractionDigits: d,
  }).format(n);
}
function pol(cx: number, cy: number, r: number, ang: number) {
  const a = (ang - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
function svgSlice(cx: number, cy: number, r: number, a0: number, a1: number) {
  const lg = (a1 - a0) > 180 ? 1 : 0;
  const p0 = pol(cx, cy, r, a0), p1 = pol(cx, cy, r, a1);
  return `M${cx} ${cy} L${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A${r} ${r} 0 ${lg} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
}
function capN(items: [string, number][], n: number) {
  if (items.length <= n + 1) return { shown: items, otrosSet: {} as Record<string, boolean> };
  const shown = items.slice(0, n);
  const rest = items.slice(n);
  const otrosSet: Record<string, boolean> = {};
  let count = 0;
  rest.forEach(([k, v]) => { count += v; otrosSet[k] = true; });
  return { shown: [...shown, ['__otros__', count] as [string, number]], otrosSet };
}
function ingreso(r: Wine) {
  return r.start ? MESES[r.start[1]] + ' ' + r.start[0] : '';
}
// "2026-09" → "septiembre 2026". Con `cap`, "Septiembre 2026".
export function mesLargo(ym: string, cap = false): string {
  const [y, m] = ym.split('-').map(Number);
  const nombre = MESN[(m || 1) - 1] ?? '';
  return `${cap ? nombre : nombre.toLowerCase()} ${y}`;
}
export function plural(n: number, uno: string, varios: string) {
  return n === 1 ? uno : varios;
}
// Sube al tope del contenedor que scrollea de verdad: dentro del modal es
// .tablero-modal-body, suelto en /club/cava es la ventana.
function scrollToTop(desde: HTMLElement | null) {
  for (let n = desde?.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) {
      n.scrollTop = 0;
      return;
    }
  }
  window.scrollTo(0, 0);
}

// ── SVG symbols ────────────────────────────────────────────────────
const SVG_SYMBOLS = (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
    <symbol id="crest" viewBox="0 0 60 72">
      <path d="M4 6 H56 V40 C56 56 44 66 30 71 C16 66 4 56 4 40 Z" fill="none" stroke="currentColor" strokeWidth="2.5"/>
      <path d="M21 20 H39 M22 20 C22 30 26 34 30 34 C34 34 38 30 38 20" fill="none" stroke="currentColor" strokeWidth="2"/>
      <path d="M30 34 V48 M23 49 H37" fill="none" stroke="currentColor" strokeWidth="2"/>
    </symbol>
    <symbol id="gl-tinto" viewBox="0 0 24 40">
      <path d="M5 3 H19 C19 11 15.5 15 12 15 C8.5 15 5 11 5 3 Z" fill="rgba(255,255,255,.35)" stroke="rgba(36,19,24,.5)" strokeWidth="1"/>
      <path d="M6.2 6.6 C7.2 11.4 9.5 14 12 14 C14.5 14 16.8 11.4 17.8 6.6 Z" fill="#6b1622"/>
      <path d="M12 15 V29 M7.5 30 H16.5" stroke="rgba(36,19,24,.5)" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    </symbol>
    <symbol id="gl-blanco" viewBox="0 0 24 40">
      <path d="M7 3 H17 C17 11 14.5 15 12 15 C9.5 15 7 11 7 3 Z" fill="rgba(255,255,255,.35)" stroke="rgba(36,19,24,.5)" strokeWidth="1"/>
      <path d="M8 7.2 C8.8 11.6 10.2 14 12 14 C13.8 14 15.2 11.6 16 7.2 Z" fill="#d8b24a"/>
      <path d="M12 15 V29 M7.5 30 H16.5" stroke="rgba(36,19,24,.5)" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    </symbol>
    <symbol id="gl-espumante" viewBox="0 0 24 40">
      <path d="M9 2 C9 9 9.4 14 12 15 C14.6 14 15 9 15 2 Z" fill="rgba(255,255,255,.35)" stroke="rgba(36,19,24,.5)" strokeWidth="1"/>
      <path d="M9.5 5 C9.7 10.5 10.4 14 12 14.6 C13.6 14 14.3 10.5 14.5 5 Z" fill="#ecd98a"/>
      <circle cx="11.6" cy="11" r=".55" fill="#fff" opacity=".9"/>
      <circle cx="12.5" cy="8.5" r=".5" fill="#fff" opacity=".8"/>
      <circle cx="11.9" cy="6.4" r=".45" fill="#fff" opacity=".7"/>
      <path d="M12 15 V29 M7.5 30 H16.5" stroke="rgba(36,19,24,.5)" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    </symbol>
    <symbol id="lock" viewBox="0 0 24 24">
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2"/>
      <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" fill="none" stroke="currentColor" strokeWidth="2"/>
    </symbol>

    {/* ── íconos de línea de la barra de abajo y de la app ── */}
    <symbol id="nv-inicio" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M3.5 10.5 12 3.5l8.5 7"/>
        <path d="M5.5 9.8V20h13V9.8"/>
        <path d="M10 20v-5.2h4V20"/>
      </g>
    </symbol>
    <symbol id="nv-cava" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <rect x="3.5" y="3.5" width="17" height="17" rx="2"/>
        <path d="M8 7.5v9M12 7.5v9M16 7.5v9"/>
      </g>
    </symbol>
    <symbol id="nv-consumos" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M7 3.5h10l-.9 7.2A4.2 4.2 0 0 1 12 14.5a4.2 4.2 0 0 1-4.1-3.8Z"/>
        <path d="M12 14.5v6M8.5 20.5h7"/>
      </g>
    </symbol>
    <symbol id="nv-compras" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M5 7.5h14l-1.2 13H6.2Z"/>
        <path d="M9 7.5a3 3 0 0 1 6 0"/>
      </g>
    </symbol>
    <symbol id="nv-mas" viewBox="0 0 24 24">
      <path d="M12 6v12M6 12h12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/>
    </symbol>
    <symbol id="ic-botella" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M10.4 2.5h3.2v3.8c0 1.3 2.1 2.4 2.1 4.6v9.1a1.5 1.5 0 0 1-1.5 1.5H9.8a1.5 1.5 0 0 1-1.5-1.5v-9.1c0-2.2 2.1-3.3 2.1-4.6Z"/>
        <path d="M8.3 13.5h7.4"/>
      </g>
    </symbol>
    <symbol id="ic-camara" viewBox="0 0 24 24">
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M3.5 7.8h3.3l1.4-2.3h7.6l1.4 2.3h3.3v11H3.5Z"/>
        <circle cx="12" cy="13.2" r="3.4"/>
      </g>
    </symbol>
  </svg>
);

// ── ResumenEvoChart ────────────────────────────────────────────────
// Escala propia y fija de la línea "Edad al abrir": 0 a 12 años, mapeada a
// todo el alto del gráfico y sin eje visible.
const EDAD_TOPE = 12;

// Mientras llega /api/cava: ocupa exactamente el mismo alto que el gráfico,
// así no empuja nada cuando aparecen los datos.
function EvoCargando() {
  return (
    <div className="evo-chart-wrap evo-cargando" role="status">
      {/* mismo markup que el gráfico real, con el texto tapado: así el alto
          del recuadro es idéntico y no salta nada al llegar los datos */}
      <div className="evo-head">
        <div className="evo-head-main">
          <div className="evo-hero-num sk-text" aria-hidden="true">———</div>
          <div className="evo-hero-label sk-text" aria-hidden="true">botellas pasaron por la cava desde el principio</div>
        </div>
        <div className="evo-legend">
          <span className="evo-leg-item sk-text" aria-hidden="true">En guarda · Abiertas · Edad al abrir</span>
        </div>
      </div>
      <div className="evo-tooltip-row" />
      <div className="evo-plot-wrap">
        <div className="evo-plot">
          <svg viewBox="0 0 1000 1000" className="evo-svg" preserveAspectRatio="none" aria-hidden="true">
            <path className="evo-cargando-area"
              d="M0,1000 C200,980 340,880 500,700 C660,520 820,320 1000,140 L1000,1000 Z"
              fill="#6B1E2E" />
          </svg>
          <div className="evo-cargando-msg">
            Una cava que crece sin parar
            <span className="evo-puntos"><i /><i /><i /></span>
          </div>
        </div>
      </div>
    </div>
  );
}

// desde = AAAA-MM de la primera entrada (compras, regalos y aportes)
function ResumenEvoChart({ evo, desde }: { evo: EvoEntry[]; desde: string | null }) {
  const [hov, setHov] = useState<number | null>(null);
  const N = evo.length;
  if (N < 2) return null;

  const last = evo[N - 1];
  const t0 = evo[0].ts;
  const span = Math.max(last.ts - t0, 1);
  const maxV = Math.max(...evo.map(e => e.compradas), 1);

  // Coordenadas normalizadas 0–1000: el SVG se estira al alto del contenedor,
  // así que los textos y los puntos van en HTML por encima (sin deformarse).
  const px  = (ts: number) => (ts - t0) / span * 1000;
  const pyV = (v: number)  => (1 - v / maxV) * 1000;
  const xs  = evo.map(e => px(e.ts));
  const pct = (v: number) => `${(v / 10).toFixed(2)}%`;

  const guardaPts: [number, number][] = evo.map((e, i) => [xs[i], pyV(e.enGuarda)]);
  const comprPts:  [number, number][] = evo.map((e, i) => [xs[i], pyV(e.compradas)]);
  const revGuarda = [...guardaPts].reverse();

  const guardaArea = `${moveTo(guardaPts[0])} ${monoCurves(guardaPts)} L1000,1000 L0,1000 Z`;
  const abiertasArea = `${moveTo(comprPts[0])} ${monoCurves(comprPts)} ` +
                       `${lineTo(guardaPts[N - 1])} ${monoCurves(revGuarda)} Z`;

  // Edad al abrir: un punto por período del club, en el centro del período.
  const edad = evo.flatMap((e, i) =>
    i === 0 || e.edadAlAbrir == null ? [] : [{
      i,
      x: (xs[i - 1] + xs[i]) / 2,
      y: (1 - e.edadAlAbrir / EDAD_TOPE) * 1000,
      v: e.edadAlAbrir,
    }]);
  const edadPath = edad.length > 1
    ? `${moveTo([edad[0].x, edad[0].y])} ${monoCurves(edad.map(p => [p.x, p.y] as [number, number]))}`
    : '';

  // Etiquetas finales: a media altura de cada banda, al costado del último punto.
  const yGuardaMid  = (pyV(last.enGuarda) + 1000) / 2;
  const yAbiertaMid = (pyV(last.compradas) + pyV(last.enGuarda)) / 2;

  const cur = hov !== null ? evo[hov] : null;

  return (
    <div className="evo-chart-wrap">
      <div className="evo-head">
        <div className="evo-head-main">
          <div className="evo-hero-num">{fmtN(last.compradas)}</div>
          <div className="evo-hero-label">botellas pasaron por la cava{desde ? ` desde ${mesLargo(desde)}` : ''}</div>
        </div>
        <div className="evo-legend">
          <span className="evo-leg-item"><span className="evo-leg-sq guard" />En guarda</span>
          <span className="evo-leg-item"><span className="evo-leg-sq abier" />Abiertas</span>
          <span className="evo-leg-item"><span className="evo-leg-line" />Edad al abrir (años)</span>
        </div>
      </div>

      <div className="evo-tooltip-row">
        {cur && <>
          <span className="evo-tt-cut">{cur.label}</span>
          <span className="evo-tt-item guard">{fmtN(cur.enGuarda)} en guarda</span>
          <span className="evo-tt-item abier">{fmtN(cur.abiertas)} {plural(cur.abiertas, 'abierta', 'abiertas')}</span>
          <span className="evo-tt-item comp">{fmtN(cur.compradas)} en total</span>
          {cur.edadAlAbrir != null &&
            <span className="evo-tt-item edad">{fmtN(cur.edadAlAbrir, 1)} años al abrir</span>}
        </>}
      </div>

      <div className="evo-plot-wrap">
        <div className="evo-plot">
          <svg viewBox="0 0 1000 1000" className="evo-svg" preserveAspectRatio="none" aria-hidden="true">
            <path className="evo-area-guarda" d={guardaArea} fill="#6B1E2E" opacity="0.9" />
            <path className="evo-area-abiertas" d={abiertasArea} fill="#C8922A" opacity="0.8" />
            {hov !== null && (
              <line x1={xs[hov].toFixed(1)} y1="0" x2={xs[hov].toFixed(1)} y2="1000"
                stroke="rgba(36,19,24,.4)" strokeWidth="1.5" strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke" />
            )}
            {edadPath && <path d={edadPath} fill="none" stroke="#2A1A1E" strokeWidth="2"
              strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          </svg>

          {/* Puntos y números de la línea de edad (HTML, para no deformarse) */}
          {edad.map(p => (
            <span key={p.i} className={`evo-edad-pt${p.i === N - 1 ? ' last' : ''}`}
              style={{ left: pct(p.x), top: pct(p.y) }}>
              <b className="evo-edad-n">{fmtN(p.v, 1)}</b>
            </span>
          ))}

          {/* Punto resaltado al pasar por un corte */}
          {hov !== null && <>
            <span className="evo-dot guard" style={{ left: pct(xs[hov]), top: pct(guardaPts[hov][1]) }} />
            <span className="evo-dot abier" style={{ left: pct(xs[hov]), top: pct(comprPts[hov][1]) }} />
          </>}

          {/* Etiquetas finales */}
          <span className="evo-end guard" style={{ top: pct(yGuardaMid) }}>{fmtN(last.enGuarda)}</span>
          <span className="evo-end abier" style={{ top: pct(yAbiertaMid) }}>{fmtN(last.abiertas)}</span>

          {/* Eje X temporal: cada marca en su posición real */}
          {evo.map((e, i) => (
            <span key={e.label}
              className={`evo-xlabel${i === N - 1 ? ' last' : ''}${i === 0 ? ' first' : ''}${hov === i ? ' hov' : ''}`}
              style={{ left: pct(xs[i]) }}>{e.label}</span>
          ))}

          {/* Zonas de hover */}
          {evo.map((_, i) => {
            const a = i === 0 ? 0 : (xs[i - 1] + xs[i]) / 2;
            const b = i === N - 1 ? 1000 : (xs[i] + xs[i + 1]) / 2;
            return <span key={i} className="evo-hit" style={{ left: pct(a), width: pct(b - a) }}
              onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}
              onClick={() => setHov(hov === i ? null : i)} />;
          })}
        </div>
      </div>
    </div>
  );
}

// ── Cepas y estilos ────────────────────────────────────────────────
// Los colores de los tipos de vino salen de la API (mapa único en api/cava.ts),
// así un estilo nuevo no necesita tocar el frontend.
export const TIPO_BORDE = '#CDBFAA';
export const TIPO_CLARO = new Set(['espumante']); // los muy claros llevan borde
// Si la API no mandó color (por ejemplo, una respuesta vieja todavía cacheada
// durante un deploy), se usa este gris en vez de romper la pantalla.
export const COLOR_NEUTRO = '#B8AC9C';
export const ABIERTAS_GRIS = '#4A4340';

// Texto claro u oscuro según la luminancia del fondo (contraste AA).
export function textoSobre(hex: string | undefined | null): string {
  const h = (hex ?? '').replace('#', '');
  if (h.length < 6) return '#2A1A1E';
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(parseInt(h.slice(0, 2), 16))
          + 0.7152 * lin(parseInt(h.slice(2, 4), 16))
          + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
  // contraste contra blanco vs. contra el tinta del club
  const cBlanco = 1.05 / (L + 0.05);
  const cOscuro = (L + 0.05) / 0.075;
  return cBlanco >= cOscuro ? '#FFF8EC' : '#2A1A1E';
}

// Treemap squarified, sin dependencias nuevas.
type Rect<T> = { item: T; x: number; y: number; w: number; h: number };
export function squarify<T>(items: T[], valor: (t: T) => number, W: number, H: number): Rect<T>[] {
  const datos = items.map(i => ({ item: i, v: valor(i) })).filter(d => d.v > 0);
  const total = datos.reduce((s, d) => s + d.v, 0);
  if (!total || W <= 0 || H <= 0) return [];
  const escala = (W * H) / total;
  const areas = datos.map(d => ({ item: d.item, area: d.v * escala }));

  const peor = (fila: { area: number }[], suma: number, corto: number) => {
    if (!fila.length || suma <= 0 || corto <= 0) return Infinity;
    const max = Math.max(...fila.map(d => d.area));
    const min = Math.min(...fila.map(d => d.area));
    if (min <= 0) return Infinity;
    const s2 = suma * suma, c2 = corto * corto;
    return Math.max((c2 * max) / s2, s2 / (c2 * min));
  };

  const out: Rect<T>[] = [];
  let x = 0, y = 0, w = W, h = H, i = 0;
  while (i < areas.length) {
    const corto = Math.min(w, h);
    const fila: { item: T; area: number }[] = [];
    let suma = 0, mejor = Infinity;
    while (i < areas.length) {
      const nueva = suma + areas[i].area;
      const p = peor([...fila, areas[i]], nueva, corto);
      if (!fila.length || p <= mejor) { fila.push(areas[i]); suma = nueva; mejor = p; i++; }
      else break;
    }
    const grosor = corto > 0 ? suma / corto : 0;
    let off = 0;
    for (const d of fila) {
      const largo = grosor > 0 ? d.area / grosor : 0;
      if (w >= h) out.push({ item: d.item, x, y: y + off, w: grosor, h: largo });
      else        out.push({ item: d.item, x: x + off, y, w: largo, h: grosor });
      off += largo;
    }
    if (w >= h) { x += grosor; w -= grosor; } else { y += grosor; h -= grosor; }
    if (w < 0.5 || h < 0.5) break;
  }
  return out;
}

// Mide el ancho del contenedor para calcular el treemap en píxeles reales.
// Va con callback ref: el mosaico recién existe cuando llegó /api/cava, así que
// un useRef + efecto al montar no llegaría a engancharlo nunca.
export function useAncho<T extends HTMLElement>() {
  const [nodo, setNodo] = useState<T | null>(null);
  const [ancho, setAncho] = useState(0);
  const ref = useCallback((n: T | null) => setNodo(n), []);
  useEffect(() => {
    if (!nodo) return;
    const medir = () => setAncho(nodo.getBoundingClientRect().width);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(nodo);
    return () => ro.disconnect();
  }, [nodo]);
  return [ref, ancho] as const;
}

// ── barra partida por tipo de vino ─────────────────────────────────
// La barra no lleva texto adentro: el desglose va debajo, en texto normal.
function BarraTipo({ rotulo, comp }: { rotulo: string; comp: TipoComp }) {
  if (!comp.total) return null;
  const estilo = (tipo: string, color: string | undefined) => ({
    background: color ?? COLOR_NEUTRO,
    border: TIPO_CLARO.has(tipo) ? `1px solid ${TIPO_BORDE}` : undefined,
  });
  return (
    <div className="tp-fila">
      <div className="tp-rotulo">
        <b>{rotulo}</b>
        <span>{fmtN(comp.total)} botella{comp.total !== 1 ? 's' : ''}</span>
      </div>
      <div className="tp-cuerpo">
        <div className="tp-barra">
          {comp.items.map(it => (
            <div key={it.tipo} className="tp-seg" data-tipo={it.tipo}
              style={{ width: `${it.count / comp.total * 100}%`, ...estilo(it.tipo, it.color) }}
              title={`${it.tipo}: ${fmtN(it.count)}`} />
          ))}
        </div>
        <div className="tp-desglose">
          {comp.items.map(it => {
            // por debajo del 1% el porcentaje redondea a cero
            const pct = it.count / comp.total * 100;
            return (
              <span key={it.tipo} className="tp-item" data-tipo={it.tipo}>
                <i style={estilo(it.tipo, it.color)} />
                {it.tipo.charAt(0).toUpperCase() + it.tipo.slice(1)}{' '}
                {pct < 1 ? '<1%' : `${fmtN(Math.round(pct))}%`}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── el mosaico de cepas ────────────────────────────────────────────
// Rectángulos del tamaño de lo que hay de cada cepa, con su color; las que no tienen lugar para el nombre van en "También: …".
// Lo usan Cepas (en guarda) y Consumos (abiertas).
export function MosaicoCepas({ items, sel, onPick, chicasMax }: {
  items: { nombre: string; color: string | null; valor: number }[]; sel: string | null; onPick: (nombre: string) => void;
  chicasMax?: number;   // sin esto, la línea "También" lista todas
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [esMobil, setEsMobil] = useState(typeof window !== 'undefined' && window.matchMedia('(max-width: 599px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 599px)');
    const fn = (e: MediaQueryListEvent) => setEsMobil(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const alto = esMobil ? 300 : 340;
  // los rótulos se miden con las fuentes ya cargadas: al llegar, se vuelve a medir
  const [fuentes, setFuentes] = useState(0);
  useEffect(() => { document.fonts?.ready.then(() => setFuentes(n => n + 1)); }, []);
  const rects = useMemo(() => (ancho > 0 ? squarify(items, c => c.valor, ancho, alto) : []), [items, ancho, alto]);
  const chicas = useMemo(() => rects.filter(r => !rotuloMosaico(r.item.nombre, r.item.valor, r.w, r.h).nom).map(r => r.item),
    [rects, fuentes]);
  return (
    <>
      <div className="mosaico" ref={ref} style={{ height: alto }}>
        {rects.map(r => {
          const t = rotuloMosaico(r.item.nombre, r.item.valor, r.w, r.h);
          return (
            <button key={r.item.nombre}
              className={`mos-rect${sel === r.item.nombre ? ' on' : ''}`}
              style={{
                left: r.x, top: r.y, width: Math.max(0, r.w - 2), height: Math.max(0, r.h - 2),
                background: r.item.color ?? COLOR_NEUTRO, color: textoSobre(r.item.color),
              }}
              data-cepa={r.item.nombre} data-qty={r.item.valor}
              onClick={() => onPick(r.item.nombre)}
              title={`${r.item.nombre}: ${fmtN(r.item.valor)}`}>
              {t.nom && <span className="mos-nom">{t.nom}</span>}
              {t.qty && <span className="mos-qty">{fmtN(r.item.valor)}</span>}
            </button>
          );
        })}
      </div>
      {chicas.length > 0 && (() => {
        const vistas = chicasMax != null ? chicas.slice(0, chicasMax) : chicas;
        const resto = chicas.length - vistas.length;
        return (
          <div className="mos-chicas">
            <span>También:</span>
            {vistas.map((c, i) => (
              <button key={c.nombre} className="mos-chica" onClick={() => onPick(c.nombre)}>
                {c.nombre} <b>{fmtN(c.valor)}</b>{i < vistas.length - 1 || resto > 0 ? ' ·' : ''}
              </button>
            ))}
            {resto > 0 && <span className="mos-resto">y {fmtN(resto)} más</span>}
          </div>
        );
      })()}
    </>
  );
}

// ── ficha de una cepa ──────────────────────────────────────────────
export function FichaCepaPanel({ cepa, onClose }: { cepa: Cepa; onClose: () => void }) {
  // La lista arranca cerrada: el Malbec tiene ~90 etiquetas.
  const [verVinos, setVerVinos] = useState(false);
  useEffect(() => { setVerVinos(false); }, [cepa.nombre]);
  const f = cepa.ficha;
  // Con el Malbec, "Terroirs en el mundo" repite el origen (Cahors): una sola vez.
  const mismoQueOrigen = (v: string) =>
    !!f && v.trim().toLowerCase() === f.origen.trim().toLowerCase();
  const chips = f ? ([
    ['Intensidad', f.intensidad], ['Taninos', f.taninos], ['Acidez', f.acidez],
  ] as [string, string][]).filter(([, v]) => v) : [];
  const datos = ([
    ['En guarda', cepa.enGuarda ? fmtN(cepa.enGuarda) : null],
    ['Abiertas', cepa.abiertas ? fmtN(cepa.abiertas) : null],
    ['Regiones', cepa.regiones.length ? fmtN(cepa.regiones.length) : null],
    ['Añada promedio', cepa.anadaPromedio != null ? String(cepa.anadaPromedio) : null],
    ['La más vieja', cepa.anadaMasVieja != null ? String(cepa.anadaMasVieja) : null],
  ] as [string, string | null][]).filter(([, v]) => v);

  return (
    <div className="cepa-ficha" data-cepa={cepa.nombre}>
      <button className="cepa-ficha-x" onClick={onClose} aria-label="Cerrar la ficha">✕</button>
      <div className="cepa-ficha-head">
        <span className="cepa-muestra" style={{ background: cepa.color ?? COLOR_NEUTRO }} aria-hidden="true" />
        <div>
          <div className="cepa-ficha-nombre">{cepa.nombre}</div>
          {f?.colorCopa && <div className="cepa-ficha-copa">{f.colorCopa}</div>}
        </div>
      </div>

      {f?.descripcion && <p className="cepa-desc">{f.descripcion}</p>}

      <div className="cepa-datos">
        {datos.map(([k, v]) => (
          <div key={k} className="cepa-dato"><b>{v}</b><span>{k}</span></div>
        ))}
      </div>
      {cepa.mejorVivino && (
        <div className="cepa-vivino">
          Mejor puntaje Vivino: <b>{fmtN(cepa.mejorVivino.vivino, 1)}</b>
          {' · '}{cepa.mejorVivino.vino}{cepa.mejorVivino.an ? ` ${cepa.mejorVivino.an}` : ''}
        </div>
      )}

      {chips.length > 0 && (
        <div className="cepa-chips">
          {chips.map(([k, v]) => <span key={k} className="cepa-chip"><i>{k}</i>{v}</span>)}
        </div>
      )}

      {f && (
        <dl className="cepa-atrib">
          {f.aromas && <><dt>Aromas típicos</dt><dd>{f.aromas}</dd></>}
          {f.maridajes && <><dt>Maridajes</dt><dd>{f.maridajes}</dd></>}
          {f.temperatura && <><dt>Temperatura de servicio</dt><dd>{f.temperatura}</dd></>}
          {f.terroirsAr && <><dt>Terroirs en Argentina</dt><dd>{f.terroirsAr}</dd></>}
          {f.terroirsMundo && !mismoQueOrigen(f.terroirsMundo) &&
            <><dt>Terroirs en el mundo</dt><dd>{f.terroirsMundo}</dd></>}
          {f.origen && <><dt>Origen</dt><dd>{f.origen}</dd></>}
        </dl>
      )}

      {cepa.vinos.length > 0 && (
        <div className="cepa-vinos">
          <button className="cepa-vinos-mas" aria-expanded={verVinos}
            onClick={() => setVerVinos(v => !v)}>
            {verVinos
              ? 'Ocultar etiquetas'
              : `Ver las ${fmtN(cepa.vinos.length)} etiqueta${cepa.vinos.length !== 1 ? 's' : ''} en guarda`}
          </button>
          {verVinos && cepa.vinos.map((v, i) => (
            <div key={i} className="cepa-vino">
              <span className="cv-nom">{v.vino}{v.an ? ` ${v.an}` : ''}</span>
              <span className="cv-bod">{v.bod}</span>
              <span className="cv-qty">{fmtN(v.qty)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// La cabecera: sin sesión, el subtítulo de la demo. Con sesión, el nombre de la cava es el selector ("Barraquitas ▾"),
// visible en todas las pantallas. Con una sola cava no se muestra nada (el nombre ya está en la ficha) y no hay selector.
// El subtítulo de la demo (sin sesión) baja a su propia línea, como siempre.
function SubtituloDemo() {
  const s = useSesion();
  if (s.sesion) return null;
  return <span className="tsub" data-sel="cabecera">Cava real del club · así se verá tu propio tablero</span>;
}
function SelectorCabecera({ onAbrir }: { onAbrir: (ancla: DOMRect) => void }) {
  const s = useSesion();
  if (!s.sesion) return null;
  const cava = s.cavas.find(c => c.id === s.cavaId);
  const variasCavas = cavasPropias(s.cavas).length > 1 || cava?.propia === false;   // el Admin ve sólo sus cavas; si está dentro de una ajena, puede volver a las suyas
  if (!cava || !variasCavas) return null;
  const texto = esGrupal(cava) ? nombreCava(cava) : `Cava personal${cava.dueno ? ` · ${cava.dueno}` : ''}`;
  return (
    <button type="button" className="tsub tsub-sel" data-sel="cabecera" aria-haspopup="dialog"
      onClick={e => onAbrir(e.currentTarget.getBoundingClientRect())}>
      {texto}<span className="fl" aria-hidden="true">▼</span>
    </button>
  );
}

// La caja de Compras del Inicio, según lo asignado en el mes en curso:
//  · nada asignado → "Estamos eligiendo tus vinos de {mes}." (también sin sesión o si /api/montos falla). El mes: con datos, el mes en
//    curso que manda el servidor (hora de Argentina); mientras carga, sin sesión o con error, el del navegador
//  · asignado sin completar → la misma barra de la sección Compras
//  · mes completo → cartel verde. Sin cuota cargada en la cava (compras.meses vacío) no hay presupuesto que completar:
//    con algo asignado en el mes, el mes cuenta como completo.
// La caja vieja "Presupuesto del mes / Asignado a la cava" ya no va en el Inicio. Mientras carga, el mismo
// alto de "eligiendo" sin mostrarse, para no anunciar algo que puede no ser.
const mesNavegador = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
function CajaCompras() {
  const m = useMontos();
  const mesEligiendo = mesLargo(m.estado === 'listo' && m.datos.informe.mesEnCurso ? m.datos.informe.mesEnCurso : mesNavegador()).split(' ')[0];
  const eligiendo = (oculto = false) => (
    <div className="tarjeta-clara compra-card" data-compras-estado="eligiendo" aria-hidden={oculto || undefined} style={oculto ? { visibility: 'hidden' } : undefined}>
      <svg className="compra-copa" aria-hidden="true"><use href="#nv-consumos" /></svg>
      <p className="compra-msg">Estamos eligiendo tus vinos de {mesEligiendo}.</p>
    </div>
  );
  if (m.estado === 'cargando') return eligiendo(true);
  if (m.estado !== 'listo') return eligiendo();
  const inf = m.datos.informe;
  const meses = m.datos.compras?.meses ?? [];
  const actual = meses.find(x => x.mes === inf.mesEnCurso) ?? null;   // (al final puede venir el primer mes futuro de una cava que arranca)
  const asignado = actual ? actual.asignado : (inf.asignadoMes ?? 0);
  if (!(asignado > 0)) return eligiendo();
  if (!actual || progresoMes(actual).completo) {
    const mes = mesLargo(inf.mesEnCurso).split(' ')[0];
    return (
      <div className="tarjeta-clara compra-card compra-completo" data-compras-estado="completo">
        <span className="compra-ok" aria-hidden="true">✓</span>
        <span>Las compras de {mes} ya están en tu cava.</span>
      </div>
    );
  }
  return <div className="cm cm-inicio" data-compras-estado="progreso"><BarraAsignado c={actual} /></div>;
}

function EstadoVacio() {
  return <div className="vacio-cava" data-cm="vacio">Todavía no hay botellas en esta cava. Cuando entren las primeras, las vas a ver acá.</div>;
}

// ── presupuesto del mes y asignado ─────────────────────────────────
// Sin sesión: placeholders fijos (no salen de Airtable ni de la API pública). Con sesión: los de /api/montos.
function BloqueMontos({ sinLinea = false }: { sinLinea?: boolean }) {
  const m = useMontos();
  const d = useDinero();
  const inf = m.estado === 'listo' ? m.datos.informe : null;
  if (inf) {
    const mes = inf.mesEnCurso ? mesLargo(inf.mesEnCurso).split(' ')[0] : '';
    return (
      <div className="montos">
        <div className="montos-cols">
          <div className="monto"><span>Presupuesto del mes</span><b>{inf.presupuestoMes != null ? d.fmt(inf.presupuestoMes) : '—'}</b></div>
          <div className="monto"><span>Asignado a la cava{mes ? ` · ${mes}` : ''}</span><b>{d.fmt(inf.asignadoMes)}</b></div>
        </div>
        {!sinLinea && <LineaDolar />}
      </div>
    );
  }
  const cargando = m.estado === 'cargando';
  return (
    <div className="montos">
      <div className="montos-cols">
        <div className="monto"><span>Presupuesto del mes</span><b>{cargando ? '…' : MONTO_TAPADO}</b></div>
        <div className="monto"><span>Asignado a la cava</span><b>{cargando ? '…' : MONTO_TAPADO}</b></div>
      </div>
      {!cargando && (
        <div className="montos-pie">
          <svg className="lk" aria-hidden="true"><use href="#lock" /></svg>
          <span>Montos visibles para miembros del club</span>
        </div>
      )}
    </div>
  );
}

// ── tarjeta de la última juntada ───────────────────────────────────
// "Juntada" = todos los consumos de la cava en un mismo mes.
function TarjetaJuntada({ j, esGrupo, onVer }: {
  j: UltimaJuntada; esGrupo: boolean; onVer?: () => void;
}) {
  const Caja = onVer ? 'button' : 'div';
  // Si la imagen no carga (por ejemplo, la URL de Airtable venció justo ahora),
  // la tarjeta vuelve al espacio vacío en vez de mostrar una imagen rota.
  const [rota, setRota] = useState(false);
  const conFoto = !!j.foto && !rota;
  return (
    <div className="junta-caja">
    <Caja className={'tarjeta-clara junta' + (onVer ? ' junta-link' : '') + (esGrupo ? '' : ' junta-sin-foto')}
      data-mes={j.mes} {...(onVer ? { type: 'button' as const, onClick: onVer } : {})}>
      {esGrupo && <div className={'junta-foto' + (conFoto ? ' con-foto' : '')}>
        {conFoto ? (
          <img className="junta-img"
            src={`/api/juntada-foto?cava=${CAVA_CODIGO}&mes=${j.mes}`}
            alt={`Botellas de la juntada de ${mesLargo(j.mes)}`}
            loading="lazy" onError={() => setRota(true)} />
        ) : (
          <>
            <svg className="junta-cam" aria-hidden="true"><use href="#ic-camara" /></svg>
            <span>Sumá la foto de la juntada</span>
          </>
        )}
        {onVer && <span className="junta-pill">Ver juntada ›</span>}
      </div>}
      <div className="junta-cuerpo">
        <div className="junta-t">
          {esGrupo ? 'Última juntada' : 'Lo último que abriste'} · {mesLargo(j.mes)}
        </div>
        <div className="junta-sub">
          {fmtN(j.botellas)} {plural(j.botellas, 'vino abierto', 'vinos abiertos')}
        </div>
        {j.vinos.length > 0 && (
          <div className="junta-vinos">
            {j.vinos.map((v, i) => (
              <div key={i} className="junta-v">
                <span className="jv-nom">{v.vino}{v.anada ? ` · ${v.anada}` : ''}</span>
                {v.vivino != null && <span className="jv-viv">{fmtN(v.vivino, 1)}</span>}
              </div>
            ))}
          </div>
        )}
        {j.resto > 0 && (
          <div className="junta-mas">y {fmtN(j.resto)} más · puntaje Vivino</div>
        )}
      </div>
    </Caja>
    </div>
  );
}

// ── ¿cuánto tiempo tiene tu cava? ──────────────────────────────────
// Barra partida por tramos de edad de lo que está en guarda. El porcentaje
// entra adentro del tramo sólo si el tramo mide lo suficiente.
export function GraficoEdad({ edad, tramos, cosechas }: {
  edad: number; tramos: TramoEdad[];
  cosechas: { min: number; max: number; cuantas: number } | null;
}) {
  const [barraRef, ancho] = useAncho<HTMLDivElement>();
  const items = tramos.filter(t => t.botellas > 0);
  const total = items.reduce((s, t) => s + t.botellas, 0);
  if (!total) return null;
  // Los tramos que no tienen lugar para su % adentro lo muestran al costado.
  const afuera = items.filter(t => ancho > 0 && ancho * (t.botellas / total) <= ANCHO_MIN_PCT);
  return (
    <div className="edad-cuerpo">
      <div className="edad-hero">
        <b>{fmtN(edad, 1)}</b>
        <span>años de edad promedio</span>
      </div>
      <div className="edad-barra-fila">
        <div className="edad-barra" ref={barraRef}>
        {items.map(t => {
          const pct = t.botellas / total * 100;
          const cabe = ancho > 0 && ancho * pct / 100 > ANCHO_MIN_PCT;
          return (
            <div key={t.tramo} className="edad-seg" data-tramo={t.tramo}
              style={{ width: `${pct}%`, background: t.color, color: textoSobre(t.color) }}
              title={`${t.tramo}: ${fmtN(t.botellas)}`}>
              {cabe && <span className="edad-pct">{fmtN(Math.round(pct))}%</span>}
            </div>
          );
        })}
        </div>
        {afuera.length > 0 && (
          <div className="edad-pct-fuera">
            {afuera.map(t => (
              <span key={t.tramo} data-tramo={t.tramo} style={{ color: t.color }}>
                {fmtN(Math.round(t.botellas / total * 100))}%
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="edad-leyenda">
        {items.map(t => (
          <span key={t.tramo} className="edad-leg" data-tramo={t.tramo}>
            <i style={{ background: t.color }} />
            {t.tramo} <b>{fmtN(t.botellas)}</b>
          </span>
        ))}
      </div>
      {cosechas && (
        <div className="edad-mini">
          <div className="edad-mini-it">
            <b>{cosechas.min}</b>
            <span>la cosecha más antigua en guarda</span>
          </div>
          <div className="edad-mini-it">
            <b>{fmtN(cosechas.cuantas)}</b>
            <span>cosechas distintas, de {cosechas.min} a {cosechas.max}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Añadas ─────────────────────────────────────────────────────────
const ANADA_COLOR = '#6B4A2B';          // roble
const OTRAS_COLOR = '#8A7E70';
const PERGAMINO = '#F2EAD8';            // fondo de los paneles, para mezclar la opacidad
// Mínimos para que cada bloque aparezca.
const MIN_BOT_EPOCA = 5;                // botellas para mostrar el % de una fila
const MIN_ABIERTAS_ESPEJO = 5;
const MIN_CEPAS_MAPA = 4;
const MAX_CEPAS_MAPA = 8;
const PODIO_VETERANAS = {
  colores: ['#3E2717', '#80532F', '#B88A57'],   // los de los tramos de edad
  alturas: [84, 62, 46],
};
const PLOT_ALTO = 96;                   // px de la barra más alta del gráfico

const epocaIni = (an: number) => Math.floor(an / 5) * 5;
const epocaCorta = (e: number) => `${e}–${String(e + 4).slice(2)}`;
const epocaMapa = (e: number) => `'${String(e).slice(2)}–${String(e + 4).slice(2)}`;

// La añada que más botellas tiene en guarda; empate, la más reciente.
function anadaTop(A: AnadasBloque) {
  return A.enGuarda.reduce<{ an: number; botellas: number } | null>(
    (m, x) => (!m || x.botellas > m.botellas || (x.botellas === m.botellas && x.an > m.an) ? x : m), null);
}

type FilaEpoca = { rotulo: string; ab: number; gu: number };
// Épocas de 5 años; las más viejas con menos de 5 botellas se juntan en "Antes de …".
function filasEspejo(A: AnadasBloque): FilaEpoca[] {
  const m = new Map<number, { ab: number; gu: number }>();
  const toma = (e: number) => {
    if (!m.has(e)) m.set(e, { ab: 0, gu: 0 });
    return m.get(e)!;
  };
  A.abiertas.forEach(x => { toma(epocaIni(x.an)).ab += x.botellas; });
  A.enGuarda.forEach(x => { toma(epocaIni(x.an)).gu += x.botellas; });
  const eras = [...m.entries()].sort((a, b) => a[0] - b[0]);
  const stop = eras.findIndex(([, v]) => v.ab + v.gu >= MIN_BOT_EPOCA);
  const filas: FilaEpoca[] = [];
  let desde = 0;
  if (stop > 0) {
    const viejas = eras.slice(0, stop);
    filas.push({
      rotulo: `Antes de ${eras[stop][0]}`,
      ab: viejas.reduce((s, [, v]) => s + v.ab, 0),
      gu: viejas.reduce((s, [, v]) => s + v.gu, 0),
    });
    desde = stop;
  }
  eras.slice(desde).forEach(([e, v]) => filas.push({ rotulo: epocaCorta(e), ab: v.ab, gu: v.gu }));
  return filas;
}

type MapaFila = { cepa: string; color: string; cel: Map<number, number>; tot: number };
// Las cepas con más botellas en guarda con añada, por época de 5 años.
function mapaCalor(A: AnadasBloque) {
  const por = new Map<string, MapaFila>();
  A.cepaAnada.forEach(c => {
    if (!por.has(c.cepa)) por.set(c.cepa, { cepa: c.cepa, color: c.color, cel: new Map(), tot: 0 });
    const f = por.get(c.cepa)!;
    const e = epocaIni(c.an);
    f.cel.set(e, (f.cel.get(e) ?? 0) + c.botellas);
    f.tot += c.botellas;
  });
  const lista = [...por.values()].sort((a, b) => b.tot - a.tot || a.cepa.localeCompare(b.cepa, 'es'));
  const filas = lista.slice(0, MAX_CEPAS_MAPA);
  const resto = lista.slice(MAX_CEPAS_MAPA);
  if (resto.length) {
    const cel = new Map<number, number>();
    resto.forEach(f => f.cel.forEach((v, e) => cel.set(e, (cel.get(e) ?? 0) + v)));
    filas.push({ cepa: 'Otras', color: OTRAS_COLOR, cel, tot: resto.reduce((s, f) => s + f.tot, 0) });
  }
  const conDatos = new Set<number>();
  lista.forEach(f => f.cel.forEach((v, e) => { if (v > 0) conDatos.add(e); }));
  const epocas: number[] = [];
  if (conDatos.size) {
    const ini = Math.min(...conDatos), fin = Math.max(...conDatos);
    for (let e = ini; e <= fin; e += 5) epocas.push(e);
  }
  const max = Math.max(1, ...filas.flatMap(f => [...f.cel.values()]));
  return { filas, epocas, max, cepas: lista.length, epocasConDatos: conDatos.size };
}

const rgbDe = (hex: string) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};

// Año por año, con los años en 0 como hueco. Todo entra en el ancho: no hay scroll.
// El "año por año" de Añadas: barras con el número arriba y el rótulo abajo. Lo usan Añadas (en guarda) y Consumos (abiertas).
export type BarraAnio = { clave: string | number; rot: string; mostrarRot: boolean; v: number; num?: string; fondo?: string };
export function BarrasAnio({ barras, activa, onPick, minAlto = 0 }: {
  barras: BarraAnio[]; activa: string | number | null; onPick?: (clave: string | number) => void; minAlto?: number;
}) {
  const tope = Math.max(1, ...barras.map(b => b.v));
  return (
    <div className={'an-chart' + (activa != null ? ' sel' : '')} style={{ ['--an-n' as string]: barras.length }}>
      {barras.map(b => {
        const cuerpo = (
          <>
            <span className={'an-n' + (b.v > 0 && b.v === tope ? ' max' : '')}>{b.num ?? fmtN(b.v)}</span>
            <span className="an-bar" style={{ height: b.v > 0 ? `calc(var(--an-alto, ${PLOT_ALTO}px) * ${(b.v / tope).toFixed(4)})` : minAlto, ['--r' as string]: (b.v / tope).toFixed(4), ...(b.fondo ? { background: b.fondo } : {}) }} />
            <span className="an-y">{b.mostrarRot ? b.rot : ''}</span>
          </>
        );
        return b.v > 0 && onPick ? (
          <button key={b.clave} type="button" data-anio={b.clave} data-n={b.v}
            className={'an-col' + (activa === b.clave ? ' on' : '')} onClick={() => onPick(b.clave)}
            title={`${b.clave}: ${fmtN(b.v)}`}>{cuerpo}</button>
        ) : (
          <div key={b.clave} data-anio={b.clave} data-n={b.v} className="an-col hueco">{cuerpo}</div>
        );
      })}
    </div>
  );
}
function AnadasBarras({ A, activa, onPick }: {
  A: AnadasBloque; activa: number | null; onPick: (y: number) => void;
}) {
  const porAnio = new Map(A.enGuarda.map(x => [x.an, x.botellas]));
  const min = A.enGuarda[0].an, max = A.enGuarda[A.enGuarda.length - 1].an;
  const anios: number[] = [];
  for (let y = min; y <= max; y++) anios.push(y);
  const paso = anios.length > 30 ? 3 : 2;
  return (
    <BarrasAnio activa={activa} onPick={y => onPick(y as number)}
      barras={anios.map(y => ({ clave: y, rot: `'${String(y).slice(2)}`, mostrarRot: (max - y) % paso === 0, v: porAnio.get(y) ?? 0 }))} />
  );
}

// ── nombres de cepa que entran en su celda ────────────────────────
// Nombre corto para las cepas que no entran completas.
const CEPA_CORTA: Record<string, string> = {
  'Cabernet Sauvignon': 'Cab. Sauvignon',
  'Cabernet Franc': 'Cab. Franc',
  'Sauvignon Blanc': 'Sauv. Blanc',
};
// En el treemap, donde hay menos lugar, los cortos son más cortos.
const CEPA_CORTA_MOS: Record<string, string> = { ...CEPA_CORTA, 'Cabernet Sauvignon': 'Cab. Sauv.' };
// Si una cepa no tiene corto escrito: las palabras de después de la primera
// quedan en inicial ("Petit Verdot" → "Petit V."); una sola palabra, sus 5 letras.
// Espacio no separable después de "Cab." y "Sauv.": la abreviatura y lo que sigue nunca quedan en renglones distintos.
const sinCorte = (n: string) => n.replace(/\b(Cab|Sauv)\.\s+/g, '$1. ');
function abreviar(n: string, mapa: Record<string, string> = CEPA_CORTA): string {
  if (mapa[n]) return sinCorte(mapa[n]);
  const p = n.split(' ');
  return sinCorte(p.length > 1 ? [p[0], ...p.slice(1).map(x => x.charAt(0) + '.')].join(' ') : n.slice(0, 5) + '.');
}

// Se mide el texto completo contra el ancho de su celda (no contra lo que se ve
// ahora), así el resultado no depende de la vuelta anterior. Los elementos a
// medir llevan data-cepa con el nombre completo.
function useNombresCortos(selector: string) {
  const [medirRef, ancho] = useAncho<HTMLDivElement>();
  const nodo = useRef<HTMLDivElement | null>(null);
  const setRefs = useCallback((n: HTMLDivElement | null) => { nodo.current = n; medirRef(n); }, [medirRef]);
  const [cortas, setCortas] = useState<Set<string>>(new Set());
  const [fuentes, setFuentes] = useState(0);
  useEffect(() => { document.fonts?.ready.then(() => setFuentes(n => n + 1)); }, []);
  useEffect(() => {
    const g = nodo.current;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!g || !ctx) return;
    const nuevo = new Set<string>();
    g.querySelectorAll<HTMLElement>(selector).forEach(el => {
      const cepa = el.dataset.cepa ?? '';
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const disponible = el.clientWidth - parseFloat(cs.paddingRight) - parseFloat(cs.paddingLeft);
      if (ctx.measureText(cepa).width > disponible) nuevo.add(cepa);
    });
    setCortas(prev => (prev.size === nuevo.size && [...nuevo].every(c => prev.has(c)) ? prev : nuevo));
  });   // sin lista de dependencias: re-mide si cambia el contenido; sólo re-renderiza si el resultado cambió
  void ancho; void fuentes;
  return { setRefs, nombre: (n: string) => (cortas.has(n) ? abreviar(n) : n) };
}

// ── ¿Se guarda o se toma? (Añadas por época, Cepas por cepa) ───────
// Una sola línea por fila: rótulo · abiertas · eje · en guarda · %.
// Con `nombres`, el rótulo es una cepa: usa el corto si el completo no entra.
type FilaEsp = { clave: string; rotulo: string; ab: number; gu: number; color?: string; aparte?: boolean };
// cabecera: los rótulos de las tres columnas (por defecto, los de Mi cava)
export function EspejoFilas({ filas, nombres, regiones, cabecera = ['abiertas', 'en guarda', '% guardado'], onPick }: { filas: FilaEsp[]; nombres?: boolean; regiones?: boolean; cabecera?: [string, string, string]; onPick?: (clave: string) => void }) {
  const maxLado = Math.max(1, ...filas.map(f => Math.max(f.ab, f.gu)));
  const { setRefs, nombre } = useNombresCortos('.ae-rot[data-cepa]');
  return (
    <div className={'ae' + (nombres ? ' ae-nombres' : '') + (regiones ? ' ae-regiones' : '')} ref={setRefs}>
      <div className="ae-fila ae-cab">
        <span />
        <div className="ae-barras"><span className="ae-h1">{cabecera[0]}</span><span className="ae-h2">{cabecera[1]}</span></div>
        <span className="ae-pct">{cabecera[2]}</span>
      </div>
      <div className="ae-lista">
        {filas.map(f => {
          const tot = f.ab + f.gu;
          return (
            <div key={f.clave} className={'ae-fila' + (f.aparte ? ' ae-aparte' : '')}
              {...(nombres ? { 'data-cepa': f.clave } : { 'data-epoca': f.clave })}
              {...(onPick ? { role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, onClick: () => onPick(f.clave), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') onPick(f.clave); } } : {})}>
              <span className="ae-rot" title={f.rotulo} {...(nombres ? { 'data-cepa': f.rotulo } : {})}>
                {nombres ? nombre(f.rotulo) : f.rotulo}
              </span>
              <div className="ae-barras">
                <div className="ae-izq">
                  <span className="ae-num">{fmtN(f.ab)}</span>
                  <span className="ae-b ae-ab"
                    style={{ width: `calc((100% - var(--ae-num) - 6px) * ${f.ab / maxLado})`, background: ABIERTAS_GRIS }} />
                </div>
                <span className="ae-eje" aria-hidden="true" />
                <div className="ae-der">
                  <span className="ae-b ae-gu"
                    style={{ width: `calc((100% - var(--ae-num) - 6px) * ${f.gu / maxLado})`, background: f.color ?? ANADA_COLOR }} />
                  <span className="ae-num">{fmtN(f.gu)}</span>
                </div>
              </div>
              <span className="ae-pct">{tot > 0 ? `${fmtN(Math.round(f.gu / tot * 100))}%` : ''}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AnadasMapa({ m }: { m: ReturnType<typeof mapaCalor> }) {
  const [pr, pg, pb] = rgbDe(PERGAMINO);
  const { setRefs, nombre } = useNombresCortos('.am-cepa');
  return (
    <div className="am-grid" ref={setRefs} style={{ ['--am-cols' as string]: m.epocas.length }}>
      <span />
      {m.epocas.map(e => <span key={e} className="am-h" data-epoca={epocaMapa(e)}>{epocaMapa(e)}</span>)}
      {m.filas.map(f => {
        const [r, g, b] = rgbDe(f.color);
        return (
          <Fragment key={f.cepa}>
            <span className="am-cepa" data-cepa={f.cepa} title={f.cepa}>{nombre(f.cepa)}</span>
            {m.epocas.map(e => {
              const v = f.cel.get(e) ?? 0;
              if (v <= 0) return <span key={e} className="am-cel vacia" data-v={0} />;
              const a = 0.22 + 0.78 * Math.sqrt(v / m.max);
              const mezcla = '#' + [r * a + pr * (1 - a), g * a + pg * (1 - a), b * a + pb * (1 - a)]
                .map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
              return (
                <span key={e} className="am-cel" data-v={v} data-a={a.toFixed(3)} data-cepa={f.cepa}
                  style={{ background: `rgba(${r},${g},${b},${a})`, color: textoSobre(mezcla) }}>
                  {fmtN(v)}
                </span>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}

// ── Calidad ────────────────────────────────────────────────────────
const CAL_ICONO = '#8C6A22';       // íconos (dorado de la sección)
const CAL_RESTO = '#DCD0B4';       // el resto de las botellas
export const PODIO_CALIDAD = {
  colores: ['#5E4512', '#8C6A22', '#B8994E'],   // los de los tramos de puntaje
  alturas: [84, 62, 46],
};
// Mínimos para que cada bloque aparezca.
const MIN_PUNT_MEDIDOR = 1;        // botellas puntuadas para dibujar el medidor
const MIN_PUNT_TRAMOS = 10;        // ... para las filas de tramos y las tres cajas
const MIN_ICONOS = 1;              // botellas ícono para el bloque de íconos
const MIN_PUNT_BARRAS = 10;        // botellas puntuadas para el gráfico por puntaje
const FILAS_COMPACTA = 8;          // filas que muestra la lista compacta antes del link
// Escala fija del medidor y los valores que llevan rótulo
const MED_MIN = 0, MED_MAX = 5.0;
const MED_ROTULOS = [0, 1, 2, 3, 4, 5];
const MED_PASO = 0.5;               // rayitas del arco
const BARRA_BAJO = 3.5;             // lo que está en este puntaje o por debajo se suma en la primera barra
const MED_DEGRADE: [string, string, string] = ['#E9DCB4', '#B8994E', '#4E390E'];
const MED_CORTE = 0.55;            // dónde cae el color del medio

interface FilaCal {
  vino: string; bodega: string; anada: number | null; cepa: string; tipo: string;
  botellas: number; vivino: number | null; icono: boolean; val?: number | null;
}
export interface CalidadBloque {
  puntuadas: number; sinPuntaje: number; promedio: number | null; con40: number; con45: number;
  porDecima: {
    vivino: number; botellas: number;
    vinos: { vino: string; anada: number | null; botellas: number; valoraciones: number | null; icono: boolean }[];
  }[];
  tramos: { tramo: string; color: string; botellas: number; pct: number }[];
  mejor: { vivino: number; vinos: number; botellas: number } | null;
  iconos: {
    botellas: number; total: number; pct: number; puntuadasIconos: number; puntuadasResto: number;
    promedioIconos: number | null; promedioResto: number | null; de45: number; lista: FilaCal[];
  };
  podio: PodioCal[];
  empateMax: PodioCal[];
}
interface PodioCal {
  vino: string; bodega: string; anada: number | null; cepa: string; tipo: string; icono: boolean;
  vivino: number; valoraciones: number | null; botellas: number;
}

function mezclaHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = rgbDe(a), [br, bg, bb] = rgbDe(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`;
}
// color del degradé continuo del medidor, t de 0 a 1 a lo largo del arco
function colorMedidor(t: number): string {
  return t <= MED_CORTE
    ? mezclaHex(MED_DEGRADE[0], MED_DEGRADE[1], t / MED_CORTE)
    : mezclaHex(MED_DEGRADE[1], MED_DEGRADE[2], (t - MED_CORTE) / (1 - MED_CORTE));
}

// Medio círculo con escala fija de 3,5 a 5,0. El arco es sólo la escala (degradé
// continuo, sin cortes por tramo); la aguja marca el promedio. Trabaja en un
// viewBox de 320 de ancho: radio externo 136, grosor 40 (radio interno 96).
const MED_EXT = 136, MED_GROSOR = 40;
export function MedidorVivino({ promedio }: { promedio: number }) {
  const CX = 160, CY = 160, W = MED_GROSOR, R = MED_EXT - W / 2;   // R: radio del centro del arco
  const clamp = (v: number) => Math.min(Math.max(v, MED_MIN), MED_MAX);
  const ang = (v: number) => Math.PI * (1 - (clamp(v) - MED_MIN) / (MED_MAX - MED_MIN));
  const pt = (v: number, r: number) => ({ x: CX + r * Math.cos(ang(v)), y: CY - r * Math.sin(ang(v)) });
  const N = 150;
  const segs = Array.from({ length: N }, (_, i) => {
    const v0 = MED_MIN + (MED_MAX - MED_MIN) * i / N;
    const v1 = Math.min(MED_MAX, MED_MIN + (MED_MAX - MED_MIN) * (i + 1.4) / N);   // un pelo de solape: sin rayitas
    const p0 = pt(v0, R), p1 = pt(v1, R);
    return { d: `M${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A${R} ${R} 0 0 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`, c: colorMedidor((i + 0.5) / N) };
  });
  const pasos = Math.round((MED_MAX - MED_MIN) / MED_PASO);
  const marcas = Array.from({ length: pasos + 1 }, (_, k) => Math.round((MED_MIN + MED_PASO * k) * 10) / 10);
  const punta = pt(promedio, R - W / 2 - 4);
  const grados = ang(promedio) * 180 / Math.PI;
  return (
    <svg className="med-svg" viewBox={`0 0 320 ${CY + 24}`} role="img"
      aria-label={`Promedio ${fmtN(promedio, 1)} en una escala de ${fmtN(MED_MIN)} a ${fmtN(MED_MAX)}`}>
      <g className="med-arco" fill="none" strokeWidth={W}>
        {segs.map((s, i) => <path key={i} d={s.d} stroke={s.c} />)}
      </g>
      <g className="med-marcas" stroke="#8a6f63" strokeWidth="1">
        {marcas.map(v => {
          const rot = MED_ROTULOS.includes(v);
          const a = pt(v, MED_EXT + 2), b = pt(v, MED_EXT + (rot ? 8 : 5));
          return <line key={v} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
      </g>
      {MED_ROTULOS.map(v => {
        // los dos extremos van abajo de la punta del arco, donde hay lugar; el resto, afuera, en su ángulo
        const extremo = v === MED_MIN || v === MED_MAX;
        const p = extremo ? { x: pt(v, R).x, y: CY + 13 } : pt(v, MED_EXT + 17);
        return (
          <text key={v} className="med-rot" data-v={v} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central">
            {fmtN(v)}
          </text>
        );
      })}
      <line className="med-aguja" data-v={promedio} data-grados={grados.toFixed(2)}
        x1={CX} y1={CY} x2={punta.x} y2={punta.y} stroke="#2B2320" strokeWidth="3" strokeLinecap="round" />
      <circle cx={CX} cy={CY} r="6" fill="#2B2320" />
    </svg>
  );
}

// Atribución de la fuente: logo oficial de la página de prensa de Vivino.
// Si el archivo falla, queda el texto.
function LogoVivino({ alto }: { alto?: number }) {
  const [falla, setFalla] = useState(false);
  const est = alto ? { height: alto, margin: 0, width: 'auto' } : undefined;
  return falla
    ? <span className="med-logo med-logo-txt" style={alto ? { margin: 0, lineHeight: `${alto}px`, fontSize: alto } : undefined}>Vivino</span>
    : <img className="med-logo" src="/club/vivino-logo.png" alt="Vivino" height={alto ?? 16} style={est} onError={() => setFalla(true)} />;
}

// ── cabecera de sección (Cepas, Geografía, Añadas, Calidad) ────────
// Una tarjeta de dos columnas: a la izquierda el indicador principal y a la derecha
// tres datos apilados. Mismo formato en todos los tamaños; el alto es fijo (CSS).
interface CabDato { n: string; l: string; id?: string }
function Cabecera({ color, numero, unidad, sub, datos, izquierda, id }: {
  color: string; numero?: string; unidad?: string; sub?: string; datos: CabDato[]; izquierda?: React.ReactNode; id: string;
}) {
  const hayIzq = izquierda != null || numero != null;
  if (!hayIzq && datos.length === 0) return null;
  return (
    <div className="cab-wrap">
      <div className={'cab' + (hayIzq ? '' : ' cab-sin-izq') + (datos.length ? '' : ' cab-sin-datos')}
        style={{ '--cab-c': color } as React.CSSProperties} data-cab={id}>
        {hayIzq && (
          <div className="cab-izq">
            {izquierda ?? (
              <>
                <div className="cab-num"><b>{numero}</b>{unidad && <span>{unidad}</span>}</div>
                {sub && <div className="cab-sub" title={sub}>{sub}</div>}
              </>
            )}
          </div>
        )}
        {datos.length > 0 && (
          <div className="cab-datos">
            {datos.map(d => (
              <div key={d.l} className="cab-dato" data-dato={d.id}>
                <b title={d.n}>{d.n}</b><span title={d.l}>{d.l}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Medidor chico de la cabecera de Calidad: sólo el arco con el degradé, la aguja y el eje.
// El arco se dibuja dentro de su caja: radio = (ancho − grosor) / 2 − 2 y centro y = radio + grosor / 2 + 2,
// así el trazo no se corta ni arriba ni a los costados.
function MedidorCompacto({ promedio, ancho }: { promedio: number; ancho: number }) {
  const G = Math.round(ancho * 0.11 * 100) / 100;
  const R = (ancho - G) / 2 - 2;
  const CX = ancho / 2, CY = R + G / 2 + 2;
  const alto = CY + 6;
  const clamp = (v: number) => Math.min(Math.max(v, MED_MIN), MED_MAX);
  const ang = (v: number) => Math.PI * (1 - (clamp(v) - MED_MIN) / (MED_MAX - MED_MIN));
  const pt = (v: number, r: number) => ({ x: CX + r * Math.cos(ang(v)), y: CY - r * Math.sin(ang(v)) });
  const N = 80;
  const segs = Array.from({ length: N }, (_, i) => {
    const v0 = MED_MIN + (MED_MAX - MED_MIN) * i / N;
    const v1 = Math.min(MED_MAX, MED_MIN + (MED_MAX - MED_MIN) * (i + 1.4) / N);
    const p0 = pt(v0, R), p1 = pt(v1, R);
    return { d: `M${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A${R.toFixed(2)} ${R.toFixed(2)} 0 0 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`, c: colorMedidor((i + 0.5) / N) };
  });
  const punta = pt(promedio, R - G / 2 - 3);
  return (
    <svg className="cab-med-svg" width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto.toFixed(2)}`} role="img" data-ancho={ancho}
      aria-label={`Promedio ${fmtN(promedio, 1)} en una escala de ${fmtN(MED_MIN)} a ${fmtN(MED_MAX)}`}>
      <g fill="none" strokeWidth={G}>{segs.map((s, i) => <path key={i} d={s.d} stroke={s.c} />)}</g>
      <line className="med-aguja" data-v={promedio} x1={CX} y1={CY} x2={punta.x} y2={punta.y} stroke="#2B2320" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={CX} cy={CY} r="4.5" fill="#2B2320" />
    </svg>
  );
}
function alturaMedidorCompacto(ancho: number) { const G = ancho * 0.11; const R = (ancho - G) / 2 - 2; return R + G / 2 + 2 + 6; }
function centroYMedidorCompacto(ancho: number) { const G = ancho * 0.11; const R = (ancho - G) / 2 - 2; return R + G / 2 + 2; }


// ── lista compacta ─────────────────────────────────────────────────
// Vino + añada al lado (chico, gris) y a la derecha un dato corto en serif
// dorado. Muestra 8 filas; si hay más, el link las despliega todas.
type FilaCompacta = {
  key: string; vino: string; anada: number | null; dato: string;
  anTxt?: string;    // lo que va en gris al lado del nombre, si no es una sola añada (ej. "2017 ×2 · 2018 ×1")
  bot?: number;      // botellas de la fila, para quien necesite sumarlas
};
export function ListaCompacta({ filas, verLabel, ficha, externo, sinLimite, onPick, tresColumnas }: {
  filas: FilaCompacta[]; verLabel: string; ficha?: (key: string) => React.ReactNode;
  onPick?: (key: string) => void;                          // tocar una fila hace esto en vez de abrir su ficha
  tresColumnas?: boolean;                                  // en escritorio, la lista corre en tres columnas
  externo?: { abierto: boolean; alternar: () => void };   // el resto de la lista se muestra en otro lado: el link sólo lo abre y lo cierra
  sinLimite?: boolean;                                     // muestra todas las filas, sin link
}) {
  const [todosInt, setTodosInt] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const todos = externo ? externo.abierto : todosInt;
  const vistas = sinLimite || (!externo && todosInt) ? filas : filas.slice(0, FILAS_COMPACTA);
  return (
    <div className="lc">
      <div className={'lc-items' + (tresColumnas ? ' lc-3c' : '')}>
      {vistas.map(f => (
        <div key={f.key} className="lc-item" data-lc={f.key} data-bot={f.bot}>
          <button type="button" className="lc-fila" aria-expanded={abierta === f.key}
            onClick={() => (onPick ? onPick(f.key) : setAbierta(abierta === f.key ? null : f.key))}>
            <span className="lc-nom"><span className="lc-vino" title={f.vino}>{sinCorte(f.vino)}</span><span className="lc-an">{f.anTxt ?? f.anada ?? 'N/V'}</span></span>
            <span className="lc-dato">{f.dato}</span>
          </button>
          {!onPick && ficha && abierta === f.key && ficha(f.key)}
        </div>
      ))}
      </div>
      {!sinLimite && filas.length > FILAS_COMPACTA && (
        <button type="button" className="cepa-vinos-mas lc-ver" onClick={() => (externo ? externo.alternar() : setTodosInt(v => !v))}>
          {todos ? 'Ver menos' : verLabel}
        </button>
      )}
    </div>
  );
}

// ── los íconos, una fila por vino ──────────────────────────────────
// Las botellas ícono se agrupan por nombre de vino. Cada fila lleva las añadas con
// su cantidad ("2017 ×2 · 2018 ×1"; con más de 2, las 2 primeras y "+N") y el
// puntaje de su mejor añada. Las añadas van por puntaje ↓ y, a igual puntaje, la más vieja primero.
type IconoVino = { key: string; vino: string; anada: number | null; anTxt: string; botellas: number; vivino: number | null; val: number | null };
function agruparIconos(lista: FilaCal[]): IconoVino[] {
  const m = new Map<string, FilaCal[]>();
  for (const e of lista) {
    const k = e.vino.trim().toLowerCase();
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(e);
  }
  const porAnada = (a: FilaCal, b: FilaCal) =>
    (b.vivino ?? -1) - (a.vivino ?? -1) || (a.anada ?? 9999) - (b.anada ?? 9999);
  return [...m.values()].map(es => {
    const ord = [...es].sort(porAnada), mejor = ord[0];
    const dos = ord.slice(0, 2).map(a => `${a.anada ?? 'N/V'} ×${fmtN(a.botellas)}`).join(' · ');
    return {
      key: `${mejor.vino}|${mejor.anada ?? 'nv'}`, vino: mejor.vino, anada: mejor.anada,
      anTxt: ord.length > 2 ? `${dos} +${ord.length - 2}` : dos,
      botellas: ord.reduce((s, a) => s + a.botellas, 0), vivino: mejor.vivino, val: mejor.val ?? null,
    };
  }).sort((a, b) =>
    (b.vivino ?? -1) - (a.vivino ?? -1) || (b.val ?? 0) - (a.val ?? 0) || b.botellas - a.botellas || a.vino.localeCompare(b.vino, 'es'));
}

// ── barras por puntaje: una por décima ─────────────────────────────
type BarraPuntaje = {
  key: string; label: string; botellas: number;
  vinos: { vino: string; anada: number | null; botellas: number; valoraciones: number | null }[];
};
// De la décima mínima a la máxima en guarda, con las décimas en 0. Lo que está
// en la escala o por debajo (≤3,5) se suma en la primera barra.
export function barrasPuntaje(porDecima: CalidadBloque['porDecima']): BarraPuntaje[] {
  if (!porDecima.length) return [];
  const dec = (v: number) => Math.round(v * 10);
  const mapa = new Map(porDecima.map(d => [dec(d.vivino), d]));
  const bajos = porDecima.filter(d => dec(d.vivino) <= dec(BARRA_BAJO));
  const orden = (a: BarraPuntaje['vinos'][number], b: BarraPuntaje['vinos'][number]) =>
    b.botellas - a.botellas || (b.valoraciones ?? 0) - (a.valoraciones ?? 0) || a.vino.localeCompare(b.vino, 'es');
  const barras: BarraPuntaje[] = [];
  let desde = dec(porDecima[0].vivino);
  if (bajos.length) {
    barras.push({
      key: 'bajo', label: `≤${fmtN(BARRA_BAJO, 1)}`, botellas: bajos.reduce((s, d) => s + d.botellas, 0),
      vinos: bajos.flatMap(d => d.vinos).sort(orden),
    });
    desde = dec(BARRA_BAJO) + 1;
  }
  const hasta = dec(porDecima[porDecima.length - 1].vivino);
  for (let t = desde; t <= hasta; t++) {
    const d = mapa.get(t);
    barras.push({ key: String(t), label: fmtN(t / 10, 1), botellas: d?.botellas ?? 0, vinos: d?.vinos ?? [] });
  }
  return barras;
}

// El panel que se abre al tocar una barra de puntaje: sus vinos, con la ficha de cada uno.
export function PanelPuntaje({ barra, onClose, ficha, sufijo = '' }: {
  barra: BarraPuntaje; onClose: () => void; ficha?: (key: string) => React.ReactNode; sufijo?: string;
}) {
  const claveVino = (e: { vino: string; anada: number | null }) => `${e.vino}|${e.anada ?? 'nv'}`;
  return (
    <div className="pb-panel" data-pb-panel={barra.key}>
      <div className="pb-cab">
        <div className="pb-tit">
          <span className="pb-t">{barra.label}</span>
          <span className="pb-s">
            {fmtN(barra.botellas)} {plural(barra.botellas, 'botella', 'botellas')}{sufijo} · {fmtN(barra.vinos.length)} {plural(barra.vinos.length, 'vino', 'vinos')}
          </span>
        </div>
        <button type="button" className="det-x" aria-label="Cerrar" onClick={onClose}>✕</button>
      </div>
      <ListaCompacta key={barra.key}
        filas={barra.vinos.map(e => ({ key: claveVino(e), vino: e.vino, anada: e.anada, dato: `${fmtN(e.botellas)} bot.` }))}
        verLabel={barra.vinos.length === 1 ? 'Ver el vino' : `Ver los ${fmtN(barra.vinos.length)} vinos`}
        ficha={ficha} />
    </div>
  );
}

export function PuntajeBarras({ barras, activa, onPick, paso: pasoFijo }: {
  barras: BarraPuntaje[]; activa: string | null; onPick: (key: string) => void; paso?: number;
}) {
  const tope = Math.max(1, ...barras.map(b => b.botellas));
  const paso = pasoFijo ?? (barras.length > 20 ? 2 : 1);
  return (
    <div className="an-chart pb-chart" style={{ ['--an-n' as string]: barras.length }}>
      {barras.map((b, i) => {
        const rot = (barras.length - 1 - i) % paso === 0;
        const cuerpo = (
          <>
            <span className={'an-n' + (b.botellas > 0 && b.botellas === tope ? ' max' : '')}>{fmtN(b.botellas)}</span>
            <span className="an-bar" style={{
              height: `calc(var(--pb-alto, ${PLOT_ALTO}px) * ${(b.botellas / tope).toFixed(4)})`, ['--r' as string]: (b.botellas / tope).toFixed(4),
              // el color es el del degradé del medidor, de la primera a la última barra; con una tocada, las demás se atenúan
              background: colorMedidor(barras.length > 1 ? i / (barras.length - 1) : 0),
              opacity: activa && activa !== b.key ? 0.4 : 1,
            }} />
            <span className="an-y">{rot ? b.label : ''}</span>
          </>
        );
        return b.botellas > 0 ? (
          <button key={b.key} type="button" data-pb={b.key} data-n={b.botellas}
            className={'an-col' + (activa === b.key ? ' on' : '')} onClick={() => onPick(b.key)}
            title={`${b.label}: ${fmtN(b.botellas)}`}>{cuerpo}</button>
        ) : (
          <div key={b.key} data-pb={b.key} data-n={0} className="an-col hueco">{cuerpo}</div>
        );
      })}
    </div>
  );
}

// ── la cava de casilleros ──────────────────────────────────────────
// 40 casilleros fijos (4 filas × 10), siempre llenos. Cada uno lleva el culo de
// una botella visto de frente: verde si es ícono, gris si es del resto.
const CAS_N = 40;               // siempre 40, en 10 × 4 (celular) u 8 × 5 (escritorio)
const CAS_W = 32, CAS_PAD = 5;
const CAS_ALTO_ESC = 42;       // alto del casillero en la grilla de 8 × 5, para que la cava iguale a la lista de al lado
const alturaCas = (cols: number) => (cols === 10 ? 34 : CAS_ALTO_ESC);
const CAS_VERDE = { borde: '#5A9A50', vidrio: '#2F6A2E', picada: '#3E7A3A', reflejo: '#9CCB8E' };
const CAS_GRIS = { borde: '#4E4842', vidrio: '#3A3530', picada: '#433D38', reflejo: '#5E5852' };
const casillerosVerdes = (total: number, destacadas: number) => {
  if (total <= 0 || destacadas <= 0) return 0;
  let n = Math.round(CAS_N * destacadas / total);
  if (destacadas < total) n = Math.min(n, CAS_N - 1);
  return Math.max(1, n);
};
function CavaCasilleros({ total, destacadas, cols = 10, filas = 4 }: { total: number; destacadas: number; cols?: number; filas?: number }) {
  const verdes = casillerosVerdes(total, destacadas);
  const CH = alturaCas(cols);
  const ancho = cols * CAS_W + CAS_PAD * 2, alto = filas * CH + CAS_PAD * 2;
  // reflejo: arco arriba a la izquierda del vidrio
  const rr = 8.2, a0 = 200 * Math.PI / 180, a1 = 262 * Math.PI / 180;
  const arco = `M${(rr * Math.cos(a0)).toFixed(2)} ${(rr * Math.sin(a0)).toFixed(2)} A${rr} ${rr} 0 0 1 ${(rr * Math.cos(a1)).toFixed(2)} ${(rr * Math.sin(a1)).toFixed(2)}`;
  return (
    <div className="cc">
      <svg className="cc-svg" viewBox={`0 0 ${ancho} ${alto}`} role="img"
        aria-label={`${fmtN(destacadas)} de ${fmtN(total)} ${plural(total, 'botella', 'botellas')} ${destacadas === 1 ? 'es ícono' : 'son íconos'}`}>
        <rect x="1.25" y="1.25" width={ancho - 2.5} height={alto - 2.5} rx="3" fill="#6B4A2B" stroke="#4A321C" strokeWidth="2.5" />
        {Array.from({ length: CAS_N }, (_, i) => {
          const c = i < verdes ? CAS_VERDE : CAS_GRIS;
          const x = CAS_PAD + (i % cols) * CAS_W, y = CAS_PAD + Math.floor(i / cols) * CH;
          return (
            <g key={i} className={'cc-cas ' + (i < verdes ? 'verde' : 'gris')} data-verde={i < verdes ? 1 : 0} transform={`translate(${x} ${y})`}>
              <rect x="1.25" y="1.25" width={CAS_W - 2.5} height={CH - 2.5} fill="#2B1D10" stroke="#6B4A2B" strokeWidth="2.5" />
              <g transform={`translate(${CAS_W / 2} ${CH / 2})`}>
                <circle r="12.5" fill={c.borde} />
                <circle r="10.5" fill={c.vidrio} />
                <circle r="5.5" cx="0.6" cy="0.6" fill={c.picada} />
                <path d={arco} fill="none" stroke={c.reflejo} strokeWidth="1.6" strokeLinecap="round" />
              </g>
            </g>
          );
        })}
      </svg>
      <div className="ib-leyenda">
        <span><i style={{ background: CAS_VERDE.picada }} />Íconos · {fmtN(destacadas)}</span>
        <span><i style={{ background: '#4A443E' }} />El resto · {fmtN(total - destacadas)}</span>
      </div>
    </div>
  );
}

// ── medallas del podio ─────────────────────────────────────────────
const MEDALLAS = [
  { relleno: '#F1D27A', borde: '#C9A23A' },   // oro
  { relleno: '#E6E6E6', borde: '#A9A9A9' },   // plata
  { relleno: '#E2A46B', borde: '#A8672E' },   // bronce
];
function Medalla({ puesto }: { puesto: number }) {
  const m = MEDALLAS[puesto - 1];
  return (
    <svg className="pd-medalla" viewBox="0 0 22 30" width="22" height="30" data-medalla={puesto} data-relleno={m.relleno} aria-hidden="true">
      <path d="M5 0h5l3 12H8zM17 0h-5l-3 12h5z" fill="#8B2635" />
      <circle cx="11" cy="20" r="8.5" fill={m.relleno} stroke={m.borde} strokeWidth="1.2" />
      <circle cx="11" cy="20" r="5" fill="none" stroke={m.borde} strokeWidth=".8" opacity=".55" />
    </svg>
  );
}

// "Cepas: Malbec 15 · Merlot 5 · … · k más", cada dato entero en su renglón
function LineaCepas({ cepas }: { cepas: [string, number][] }) {
  const primeras = cepas.slice(0, 4);
  return (
    <>
      Cepas: {primeras.map(([c, n], i) => (
        <Fragment key={c}>{i > 0 ? ' · ' : ''}<span className="det-it">{c} {fmtN(n)}</span></Fragment>
      ))}
      {cepas.length > 4 && <> · <span className="det-it">{fmtN(cepas.length - 4)} más</span></>}
    </>
  );
}

// ── podio (reutilizable) ───────────────────────────────────────────
// Los 3 primeros en columnas 2 · 1 · 3 con su escalón; del 4.º en adelante,
// filas. Con menos de 3, sólo filas. Tocar un puesto abre su ficha.
type PodioItem = {
  key: string;
  grande: string;       // el dato grande de la columna (en Veteranas, la añada)
  titulo: string;       // nombre; puede ir en varias líneas
  sub: string;          // línea chica y gris de la columna
  meta: string[];       // renglones chicos de la columna, cada uno entero
  filaSub: string;      // línea chica de la fila
  filaDer: string;      // lo que va a la derecha de la fila
  extra?: string;       // dato chico y gris al lado del nombre en las filas (ej. la añada)
  filaVotos?: string;   // dato chico y gris antes de lo de la derecha en las filas (ej. "286 v.")
};
export function Podio({ items, colores, alturas, abierto, onPick, ficha, grandeAbajo, medallas }: {
  items: PodioItem[]; colores: string[]; alturas: number[];
  grandeAbajo?: boolean;   // nombre y bodega arriba, el dato grande después
  medallas?: boolean;      // medalla (y degradé) en lugar del número del puesto
  abierto: string | null; onPick: (key: string) => void;
  ficha: (key: string) => React.ReactNode;
}) {
  const hayPodio = items.length >= 3;
  const top = hayPodio ? items.slice(0, 3) : [];
  const orden = [1, 0, 2];   // columnas: 2.º · 1.º · 3.º
  const filas = hayPodio ? items.slice(3) : items;
  const desde = hayPodio ? 3 : 0;
  return (
    <div className="pd">
      {hayPodio && (
        <>
          <div className="pd-podio">
            {orden.map(i => {
              const it = top[i];
              return (
                <div key={it.key} className="pd-col" data-puesto={i + 1}>
                  <button type="button" className={'pd-txt' + (abierto === it.key ? ' on' : '') + (grandeAbajo ? ' pd-abajo' : '')}
                    aria-expanded={abierto === it.key} onClick={() => onPick(it.key)}>
                    {!grandeAbajo && <span className="pd-grande">{it.grande}</span>}
                    <span className="pd-vino">{sinCorte(it.titulo)}</span>
                    <span className="pd-bod">{it.sub}</span>
                    {grandeAbajo && <span className="pd-grande">{it.grande}</span>}
                    {it.meta.length > 0 && <span className="pd-meta">{it.meta.map(m => <span key={m}>{m}</span>)}</span>}
                  </button>
                  <div className={'pd-escalon' + (medallas ? ' con-medalla' : '')}
                    style={{
                      height: alturas[i], color: textoSobre(colores[i]),
                      background: medallas ? `linear-gradient(180deg, ${colores[i]} 0%, ${mezclaHex(colores[i], '#000000', 0.2)} 100%)` : colores[i],
                    }}>
                    {medallas ? <Medalla puesto={i + 1} /> : i + 1}
                  </div>
                </div>
              );
            })}
          </div>
          {top.some(t => t.key === abierto) && abierto && ficha(abierto)}
        </>
      )}
      {filas.length > 0 && (
        <div className="pd-filas">
          {filas.map((it, k) => (
            <div key={it.key} className="pd-item" data-puesto={desde + k + 1}>
              <button type="button" className={'pd-fila' + (it.filaVotos ? ' con-votos' : '')} aria-expanded={abierto === it.key} onClick={() => onPick(it.key)}>
                <span className="pd-pues">{desde + k + 1}</span>
                <span className="pd-mid">
                  <span className={'pd-vino' + (it.extra ? ' uno' : '')}>
                    <span className={it.extra ? 'pd-nom' : undefined} title={it.extra ? it.titulo : undefined}>{sinCorte(it.titulo)}</span>
                    {it.extra && <span className="pd-an">{it.extra}</span>}
                  </span>
                  {it.filaSub && <span className="pd-fsub">{it.filaSub}</span>}
                </span>
                {it.filaVotos && <span className="pd-votos">{it.filaVotos}</span>}
                <span className="pd-der">{it.filaDer}</span>
              </button>
              {abierto === it.key && ficha(it.key)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── rótulos del treemap de Cepas ───────────────────────────────────
// Completo si entran nombre y número; si no, nombre corto y número; si no,
// sólo el número; si ni eso entra, nada. Nunca un texto cortado.
const FONT_MOS_NOM = '600 11px Archivo, sans-serif';
const FONT_MOS_QTY = '400 16px Fraunces, serif';
let _lienzo: CanvasRenderingContext2D | null | undefined;
function anchoTexto(txt: string, font: string): number {
  if (_lienzo === undefined) _lienzo = document.createElement('canvas').getContext('2d');
  if (!_lienzo) return 0;
  _lienzo.font = font;
  return _lienzo.measureText(txt).width;
}
export function rotuloMosaico(nombre: string, qty: number, w: number, h: number): { nom: string | null; qty: boolean } {
  // el rectángulo mide w−2 × h−2 y tiene 7 px de relleno a los lados y 5 arriba y abajo
  const iw = w - 2 - 14 - 1, ih = h - 2 - 10;
  const altoNom = 11 * 1.2, altoQty = 16 * 1.1;
  if (anchoTexto(fmtN(qty), FONT_MOS_QTY) > iw || altoQty > ih) return { nom: null, qty: false };
  if (altoNom + altoQty <= ih) {
    for (const n of [nombre, abreviar(nombre, CEPA_CORTA_MOS)]) {
      if (anchoTexto(n, FONT_MOS_NOM) <= iw) return { nom: n, qty: true };
    }
  }
  return { nom: null, qty: true };
}

// ¿Cuánto tiempo tiene tu cava?, una fila por tramo (sólo en Añadas).
export function AnadasTramos({ tramos, onPick, abierto }: {
  tramos: TramoEdad[]; onPick?: (tramo: string) => void; abierto?: string | null;
}) {
  const Fila: any = onPick ? 'button' : 'div';
  const items = tramos.filter(t => t.botellas > 0);
  const total = items.reduce((s, t) => s + t.botellas, 0);
  const tope = Math.max(1, ...items.map(t => t.botellas));
  // la API manda "6 a 10": acá se lee mejor con la unidad
  const rotulo = (t: string) => (/^\d+ a \d+$/.test(t) ? `${t} años` : t);
  return (
    <div className="tr-lista">
      {items.map(t => (
        <Fila key={t.tramo} className={'tr-fila' + (abierto === t.tramo ? ' on' : '')} data-tramo={t.tramo}
          {...(onPick ? { type: 'button', 'aria-expanded': abierto === t.tramo, onClick: () => onPick(t.tramo) } : {})}>
          <span className="tr-rot">{rotulo(t.tramo)}</span>
          <span className="tr-pista">
            <span className="tr-barra" style={{ width: `${t.botellas / tope * 100}%`, background: t.color }} />
          </span>
          <span className="tr-n">{fmtN(t.botellas)}</span>
          <span className="tr-pct">{fmtN(Math.round(t.botellas / total * 100))}%</span>
        </Fila>
      ))}
    </div>
  );
}

// ── panel de detalle (común) ───────────────────────────────────────
// Encabezado, cajas, líneas de dato y etiquetas desplegables. Lo usan Añadas
// y Geografía.
type EtiquetaFila = { key: string; vino: string; bodega: string; botellas: number };
export function PanelDetalle({ clave, titulo, subtitulo, cajas, lineas, etiquetas = [], ficha = () => null, onClose, abrirLista, sufijoLista = ' en guarda', cuerpo, clase }: {
  clave: string; titulo: string; subtitulo: string;
  cajas: { n: string; l: string }[];
  lineas: React.ReactNode[];
  etiquetas?: EtiquetaFila[];
  ficha?: (e: EtiquetaFila) => React.ReactNode;
  cuerpo?: React.ReactNode;   // en vez de la lista de etiquetas: lo que cada sección quiera mostrar
  clase?: string;             // modificador de color y de cajas (ej. el borde oliva de Geografía)
  onClose: () => void;
  abrirLista?: boolean;      // la lista de etiquetas arranca desplegada
  sufijoLista?: string;      // "Ver las N etiquetas{sufijo}"
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [lista, setLista] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  // al abrir o cambiar: si el encabezado queda fuera de pantalla, scroll suave
  useEffect(() => {
    setLista(!!abrirLista); setAbierta(null);
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight - 140) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [clave]);
  const n = etiquetas.length;
  return (
    <div className={'det-panel' + (clase ? ` ${clase}` : '')} ref={ref} data-det={clave}>
      <div className="det-cab">
        <div className="det-tit">
          <div className="det-t">{titulo}</div>
          <div className="det-s">{subtitulo}</div>
        </div>
        <button type="button" className="det-x" aria-label="Cerrar" onClick={onClose}>✕</button>
      </div>
      <div className="cepa-kpis det-cajas">
        {cajas.map(c => <div key={c.l} className="cepa-kpi"><b>{c.n}</b><span>{c.l}</span></div>)}
      </div>
      {lineas.map((l, i) => <p key={i} className="det-linea">{l}</p>)}
      {cuerpo}
      {n > 0 && (
        <button type="button" className="cepa-vinos-mas det-mas" onClick={() => setLista(v => !v)}>
          {lista ? 'Ocultar etiquetas' : `Ver ${n === 1 ? 'la etiqueta' : `las ${fmtN(n)} etiquetas`}${sufijoLista}`}
        </button>
      )}
      {lista && (
        <div className="det-lista">
          {etiquetas.map(e => (
            <div key={e.key} className="det-et" data-et={e.key}>
              <button type="button" className="det-et-fila" aria-expanded={abierta === e.key}
                onClick={() => setAbierta(abierta === e.key ? null : e.key)}>
                <span className="det-et-vino">{e.vino}</span>
                <span className="det-et-n">{fmtN(e.botellas)}</span>
                <span className="det-et-bod">{e.bodega}</span>
              </button>
              {abierta === e.key && ficha(e)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Geografía ──────────────────────────────────────────────────────
// Sin mapas ni geodatos: la cordillera es una línea con las provincias
// puestas por su latitud. Todo sale de `geografia` en /api/cava.
export const OLIVA = '#5E6B3A';
const GEO_GRIS_PUNTO = '#CFC6B0';
const GEO_GRIS_TEXTO = '#8a6f63';
const CORDILLERA = '#B9AE93';
// cordillera: lienzo de 330 × 330; la línea a la izquierda del medio, los rótulos en columna a la derecha
const NS_ANCHO = 330, NS_ALTO = 330;
const CORD_X = 120;
const NS_X_MARCA = 90;       // latitudes, alineadas a la derecha
const NS_X_NOMBRE = 170;     // nombres de provincia, alineados a la izquierda
const NS_X_NUMERO = 315;     // botellas, alineadas a la derecha
const NS_SEPARACION = 20;    // distancia mínima entre rótulos
const LAT_MARCAS = [25, 30, 35, 40];
const LAT_PROVINCIA: Record<string, number> = {
  'Jujuy': 23.5, 'Salta': 25.2, 'Tucumán': 26.8, 'Catamarca': 28, 'La Rioja': 29.4, 'San Juan': 31.4,
  'Córdoba': 31.4, 'San Luis': 33.3, 'Mendoza': 33.6, 'La Pampa': 36.6, 'Buenos Aires': 37.5,
  'Neuquén': 38.3, 'Río Negro': 39.7, 'Chubut': 43.4,
};
const latY = (lat: number) => 22 + (lat - 24) * 14;
const PATAGONIA = new Set(['Neuquén', 'Río Negro', 'Chubut']);
const MIN_REG_BOT = 3;                  // botellas para que una región tenga su fila
const MAX_REG_FILAS = 10;
const MIN_REG_GRUPOS = 3;               // con menos regiones no hay rótulos de grupo
const FILAS_BODEGAS = 10;
const MIN_BODEGAS_BLOQUE = 3;
const MIN_BOT_PAIS_FILA = 2;             // botellas (abiertas + en guarda) para que un país tenga su fila en "Del mundo"
const MIN_IMPORT_PROBADOS = 5;          // botellas importadas abiertas para la tarjeta "Probados"
const MIN_ABIERTAS_GEO = 5;
const TOP_PAISES_PROBADOS = 5;

function pctTxt(n: number, total: number) {
  if (!total) return '0%';
  const p = n / total * 100;
  return p > 0 && p < 1 ? '<1%' : `${fmtN(Math.round(p))}%`;
}

// "Nueva Zelanda, Sudáfrica y Portugal, 1 cada uno"
function listaPaises(items: { pais: string; n: number }[]): string {
  const nombres = items.map(i => i.pais);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0] ?? '';
  if (items.every(i => i.n === items[0].n)) return `${lista}, ${fmtN(items[0].n)} cada uno`;
  return items.map(i => `${i.pais} ${fmtN(i.n)}`).join(', ');
}

// "España 11 · EEUU 3 · Chile 1": cada país con su número va junto, el renglón sólo se corta entre países
function TextoPaises({ items, color, resto }: { items: { pais: string; n: number }[]; color: string; resto?: string }) {
  return (
    <p className="gm-txt">
      {items.map((f, i) => (
        <Fragment key={f.pais}>
          {i > 0 && ' · '}
          <span className="gm-it" data-pais={f.pais}><span className="gm-p">{f.pais}</span> <b className="gm-n" style={{ color }}>{fmtN(f.n)}</b></span>
        </Fragment>
      ))}
      {resto && <>{' · '}<span className="gm-resto">{resto}</span></>}
    </p>
  );
}

// tam: tamaño fijo en px (Consumos: 300); sin él, el dibujo se agranda con el ancho (Mi cava)
export function NorteSur({ G, sel, onPick, tam }: { G: GeoBloque; sel: string | null; onPick: (prov: string) => void; tam?: number }) {
  const pts = G.provincias
    .filter(p => LAT_PROVINCIA[p.provincia] != null && (p.enGuarda > 0 || p.abiertas > 0))
    .map(p => ({ p, y: latY(LAT_PROVINCIA[p.provincia]), r: p.enGuarda > 0 ? 3 + 1.1 * Math.sqrt(p.enGuarda) : 3.5, ly: 0 }))
    .sort((a, b) => a.y - b.y);
  // los rótulos van en columna; si uno queda a menos de 20 unidades del anterior, baja (el círculo no se mueve).
  // Es aritmética pura: nunca se mide texto ni se oculta un rótulo.
  let prev = -Infinity;
  for (const t of pts) { t.ly = Math.max(t.y, prev + NS_SEPARACION); prev = t.ly; }
  const pct = (v: number, total: number) => `${(v / total * 100).toFixed(3)}%`;
  return (
    // el SVG lleva la línea, las marcas y los círculos; los rótulos son HTML encima (Safari de iPhone no dibuja bien el texto del SVG)
    <div className={'ns-wrap' + (tam ? ' ns-fijo' : '')} style={tam ? { width: tam, maxWidth: '100%' } : undefined} role="group" aria-label="Tu cava de norte a sur">
      <svg className="ns-svg" viewBox={`0 0 ${NS_ANCHO} ${NS_ALTO}`} aria-hidden="true">
        <line x1={CORD_X} x2={CORD_X} y1={4} y2={NS_ALTO - 12} stroke={CORDILLERA} strokeWidth={3} strokeLinecap="round" />
        {LAT_MARCAS.map(l => (
          <g key={l} className="ns-marca">
            <line x1={CORD_X - 7} x2={CORD_X} y1={latY(l)} y2={latY(l)} stroke={CORDILLERA} strokeWidth={1.5} />
            <text x={NS_X_MARCA} y={latY(l)} textAnchor="end" dominantBaseline="central" fontSize={tam ? 12 * NS_ANCHO / tam : 12} fill={GEO_GRIS_TEXTO}>{l}°S</text>
          </g>
        ))}
        {pts.map(({ p, y, r, ly }) => {
          const activa = p.enGuarda > 0;
          const on = sel === p.provincia;
          const circulo = (
            <>
              <line x1={CORD_X + r} y1={y} x2={NS_X_NOMBRE - 4} y2={ly} stroke="#CDBF9F" strokeWidth={1} />
              <circle cx={CORD_X} cy={y} r={r} fill={activa ? OLIVA : GEO_GRIS_PUNTO} fillOpacity={activa ? 0.88 : 1}
                stroke={on ? '#2A1A1E' : '#F2EAD8'} strokeWidth={on ? 2 : 1.5} />
            </>
          );
          return activa
            ? <g key={p.provincia} className={'ns-prov' + (on ? ' on' : '')} data-prov={p.provincia} data-bot={p.enGuarda} onClick={() => onPick(p.provincia)} style={{ cursor: 'pointer' }}>{circulo}</g>
            : <g key={p.provincia} className="ns-prov ns-gris" data-prov={p.provincia}>{circulo}</g>;
        })}
      </svg>
      {pts.map(({ p, ly }) => {
        const activa = p.enGuarda > 0;
        const on = sel === p.provincia;
        const pos = { top: pct(ly, NS_ALTO), left: pct(NS_X_NOMBRE, NS_ANCHO), right: pct(NS_ANCHO - NS_X_NUMERO, NS_ANCHO) };
        const nombre = <span className="ns-rot" style={{ fontWeight: on ? 700 : 400 }}>{p.provincia}</span>;
        return activa ? (
          <button key={p.provincia} type="button" className={'ns-fila' + (on ? ' on' : '')} data-prov={p.provincia} data-bot={p.enGuarda}
            style={pos} aria-pressed={on} aria-label={`${p.provincia}, ${p.enGuarda} ${plural(p.enGuarda, 'botella', 'botellas')} en guarda`} onClick={() => onPick(p.provincia)}>
            {nombre}<span className="ns-n">{fmtN(p.enGuarda)}</span>
          </button>
        ) : (
          <div key={p.provincia} className="ns-fila ns-gris" data-prov={p.provincia} style={pos}>{nombre}</div>
        );
      })}
    </div>
  );
}

// Una fila de barra horizontal: rótulo · barra · botellas · %. La usan "Las regiones" de Geografía y los gráficos de Consumos.
export function FilaBarra({ rot, titulo, n, tope, total, color, on, onClick, datos }: {
  rot: string; titulo?: string; n: number; tope: number; total: number; color: string;
  on?: boolean; onClick?: () => void; datos?: Record<string, string>;
}) {
  const cuerpo = (
    <>
      <span className="tr-rot" title={titulo ?? rot}>{rot}</span>
      <span className="tr-pista"><span className="tr-barra" style={{ width: `${n / tope * 100}%`, background: color }} /></span>
      <span className="tr-n">{fmtN(n)}</span>
      <span className="tr-pct">{pctTxt(n, total)}</span>
    </>
  );
  return onClick
    ? <button type="button" className={'tr-fila' + (on ? ' on' : '')} aria-pressed={!!on} onClick={onClick} {...datos}>{cuerpo}</button>
    : <div className="tr-fila" {...datos}>{cuerpo}</div>;
}

function Geografia({ G, total, fichaDe }: {
  G: GeoBloque; total: number; fichaDe: (vino: string, an: number | null, botellas: number) => React.ReactNode;
}) {
  const [wrapRef, ancho] = useAncho<HTMLDivElement>();
  const esc = ancho >= 640;
  // el filtro de la tarjeta de bodegas (una región o una provincia), la bodega con su panel y la lista completa
  const [filtro, setFiltro] = useState<{ tipo: 'region' | 'provincia'; clave: string } | null>(null);
  const [bodSel, setBodSel] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const bodCardRef = useRef<HTMLDivElement>(null);

  const regs = G.regiones, bods = G.bodegas;
  const claveReg = (r: GeoRegion) => `${r.pais}|${r.region}`;
  const mas = regs[0] ?? null;
  const hayAbiertas = G.abiertasTotal > 0;
  const nomReg = (r: GeoRegion) => (r.pais !== 'Argentina' ? `${r.region} (${r.pais})` : r.region);
  // "Rioja (España)": el nombre de la región como sale en "Las regiones"
  const nombreRegionDe = (b: GeoBodega) => {
    const r = regs.find(x => x.region === b.region && x.bodegas.some(y => y.bodega === b.bodega))
      ?? regs.find(x => x.region === b.region);
    return r ? nomReg(r) : b.region;
  };
  const subBod = (b: GeoBodega) => (b.region ? `${nombreRegionDe(b)}${b.otrasRegiones ? ` +${fmtN(b.otrasRegiones)}` : ''}` : '');

  // ── del mundo: el espejo "¿Se guarda o se toma?" por país ──
  const nombresY = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] ?? '');
  const paisesMundo = G.paises.map(p => ({ pais: p.pais, ab: p.abiertas, gu: p.enGuarda, tot: p.abiertas + p.enGuarda }));
  const paisesFila = paisesMundo.filter(p => p.tot >= MIN_BOT_PAIS_FILA)
    .sort((a, b) => b.tot - a.tot || a.pais.localeCompare(b.pais, 'es'));
  const paisesOtros = paisesMundo.filter(p => p.tot < MIN_BOT_PAIS_FILA).sort((a, b) => a.pais.localeCompare(b.pais, 'es'));
  const filasMundo: FilaEsp[] = paisesFila.map(p => ({ clave: p.pais, rotulo: p.pais, ab: p.ab, gu: p.gu, color: OLIVA }));
  if (paisesOtros.length) {
    filasMundo.push({ clave: 'Otros', rotulo: `Otros ${paisesOtros.length}`, ab: paisesOtros.reduce((s, p) => s + p.ab, 0), gu: paisesOtros.reduce((s, p) => s + p.gu, 0), color: OLIVA });
  }
  const verMundo = paisesMundo.length >= 1;

  // ── las regiones ──
  const filasReg = regs.filter(r => r.botellas >= MIN_REG_BOT).slice(0, MAX_REG_FILAS);
  const restoReg = regs.filter(r => !filasReg.includes(r));
  const botRestoReg = restoReg.reduce((s, r) => s + r.botellas, 0);
  const conGrupos = regs.length >= MIN_REG_GRUPOS;
  const grupoDe = (r: GeoRegion) => r.pais !== 'Argentina' ? 'DEL MUNDO'
    : PATAGONIA.has(r.provincia) ? 'PATAGONIA' : (r.provincia || 'ARGENTINA').toUpperCase();
  const grupos = (() => {
    const m = new Map<string, GeoRegion[]>();
    for (const r of filasReg) { const g = grupoDe(r); if (!m.has(g)) m.set(g, []); m.get(g)!.push(r); }
    const suma = (rs: GeoRegion[]) => rs.reduce((s, r) => s + r.botellas, 0);
    return [...m.entries()].sort((a, b) =>
      (a[0] === 'DEL MUNDO' ? 1 : 0) - (b[0] === 'DEL MUNDO' ? 1 : 0) || suma(b[1]) - suma(a[1]));
  })();
  const topReg = Math.max(1, ...filasReg.map(r => r.botellas));

  // ── las bodegas, completas o filtradas por región o provincia ──
  const verBodegas = bods.length >= MIN_BODEGAS_BLOQUE;
  const lugar = (() => {
    if (!verBodegas || !filtro) return null;
    if (filtro.tipo === 'region') {
      const r = regs.find(x => claveReg(x) === filtro.clave);
      return r ? { nombre: r.region, botellas: r.botellas, pct: r.pct, iconos: r.iconos, vivino: r.vivino, bodegas: r.bodegas } : null;
    }
    const p = G.provincias.find(x => x.provincia === filtro.clave);
    return p ? { nombre: p.provincia, botellas: p.enGuarda, pct: p.pct, iconos: p.iconos, vivino: p.vivino, bodegas: p.bodegas } : null;
  })();
  const listaBod: { bodega: string; botellas: number; sub: string }[] = lugar
    ? lugar.bodegas.map(b => ({ ...b, sub: '' }))
    : bods.map(b => ({ bodega: b.bodega, botellas: b.botellas, sub: subBod(b) }));
  const filasBod = listaBod.slice(0, FILAS_BODEGAS);
  const restoBod = listaBod.slice(FILAS_BODEGAS);
  const unaSola = restoBod.filter(b => b.botellas === 1).length;
  const topBod = Math.max(1, ...listaBod.map(b => b.botellas));
  const tituloLista = listaBod.length === 1 ? (lugar ? `La bodega de ${lugar.nombre}` : 'La bodega')
    : lugar ? `Las ${fmtN(listaBod.length)} bodegas de ${lugar.nombre}` : `Las ${fmtN(listaBod.length)} bodegas`;

  const elegirFiltro = (f: { tipo: 'region' | 'provincia'; clave: string }) => {
    if (!verBodegas) return;
    setLista(false);
    setFiltro(x => (x && x.tipo === f.tipo && x.clave === f.clave ? null : f));
  };
  // celular: al filtrar, scroll suave hasta la tarjeta de bodegas
  useEffect(() => {
    if (!filtro || esc) return;
    bodCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [filtro?.tipo, filtro?.clave]);
  const abrirBodega = (b: string) => { setLista(false); setBodSel(s => (s === b ? null : b)); };
  const abrirLista = () => { setBodSel(null); setLista(v => !v); };

  // ── ¿se guarda o se toma? ──
  const esp = G.espejo;
  const filasEsp: FilaEsp[] = esp.regiones.map(r => ({ clave: r.region, rotulo: r.region, ab: r.ab, gu: r.gu, color: OLIVA }));
  if (esp.importados.gu + esp.importados.ab > 0) {
    filasEsp.push({ clave: 'Importados', rotulo: 'Importados', ab: esp.importados.ab, gu: esp.importados.gu, color: OLIVA, aparte: true });
  }
  const verEspejo = G.abiertasTotal >= MIN_ABIERTAS_GEO && esp.regiones.length >= 2;

  // ── lo que se abre debajo de las tarjetas: el panel de una bodega o la lista completa ──
  const abajo = (() => {
    if (lista && verBodegas) {
      return (
        <div className="tpanel geo-lista" data-lista={lugar ? lugar.nombre : 'todas'}>
          <h3>{tituloLista}
            <button type="button" className="det-x geo-x" aria-label="Cerrar" onClick={() => setLista(false)}>✕</button>
          </h3>
          <ListaCompacta sinLimite tresColumnas onPick={abrirBodega}
            filas={listaBod.map(b => ({ key: b.bodega, vino: b.bodega, anada: null, anTxt: '', dato: `${fmtN(b.botellas)} bot.` }))}
            verLabel="" />
        </div>
      );
    }
    const b = bodSel ? bods.find(x => x.bodega === bodSel) : null;
    if (!b) return null;
    const grupo = agruparIconos(b.etiquetas.map(e => ({
      vino: e.vino, bodega: b.bodega, anada: e.anada, cepa: '', tipo: '', botellas: e.botellas, vivino: e.vivino, icono: e.icono, val: e.val,
    })));
    return (
      <PanelDetalle key={`b:${b.bodega}`} clave={`b:${b.bodega}`} titulo={b.bodega} subtitulo={subBod(b)} clase="det-geo"
        cajas={[
          { n: fmtN(b.botellas), l: plural(b.botellas, 'Botella', 'Botellas') },
          { n: fmtN(b.etiquetas.length), l: plural(b.etiquetas.length, 'Etiqueta', 'Etiquetas') },
          { n: fmtN(b.iconos), l: plural(b.iconos, 'Ícono', 'Íconos') },
          ...(b.vivino != null ? [{ n: fmtN(b.vivino, 1), l: 'Vivino promedio' }] : []),
        ]}
        lineas={[]}
        cuerpo={
          <ListaCompacta key={b.bodega}
            filas={grupo.map(g => ({ key: g.key, vino: g.vino, anada: g.anada, anTxt: g.anTxt, bot: g.botellas, dato: g.vivino != null ? fmtN(g.vivino, 1) : '—' }))}
            verLabel={grupo.length === 1 ? 'Ver el vino' : `Ver los ${fmtN(grupo.length)} vinos`}
            ficha={k => {
              const e = b.etiquetas.find(x => `${x.vino}|${x.anada ?? 'nv'}` === k);
              return e ? fichaDe(e.vino, e.anada, e.botellas) : null;
            }} />
        }
        onClose={() => setBodSel(null)} />
    );
  })();

  const cardNorte = (
    <div className="tpanel geo-card geo-norte">
      <h3>De norte a sur <span>tu cava a lo largo de la cordillera · tocá una provincia</span></h3>
      <NorteSur G={G} sel={filtro?.tipo === 'provincia' ? filtro.clave : null}
        onPick={p => elegirFiltro({ tipo: 'provincia', clave: p })} />
    </div>
  );
  const cardMundo = verMundo && (
    <div className="tpanel geo-card geo-mundo">
      <h3>Del mundo <span>importados · abiertos y en guarda</span></h3>
      <EspejoFilas regiones filas={filasMundo} />
      {paisesOtros.length > 0 && <p className="gm-otros" data-otros>{nombresY(paisesOtros.map(p => p.pais))}</p>}
    </div>
  );
  const cardRegiones = regs.length > 0 && (
    <div className="tpanel geo-card geo-regiones">
      <h3>Las regiones <span>tocá una para ver sus bodegas</span></h3>
      <div className="tr-lista">
        {grupos.map(([g, rs]) => (
          <Fragment key={g}>
            {conGrupos && <div className="gr-grupo">{g}</div>}
            {rs.map(r => (
              <FilaBarra key={claveReg(r)} rot={nomReg(r)} n={r.botellas} tope={topReg} total={total} color={OLIVA}
                on={filtro?.tipo === 'region' && filtro.clave === claveReg(r)} datos={{ 'data-region': r.region }}
                onClick={() => elegirFiltro({ tipo: 'region', clave: claveReg(r) })} />
            ))}
          </Fragment>
        ))}
      </div>
      {restoReg.length > 0 && (
        <p className="gr-resto">y {fmtN(restoReg.length)} {plural(restoReg.length, 'región más', 'regiones más')} · {fmtN(botRestoReg)} {plural(botRestoReg, 'botella', 'botellas')}</p>
      )}
    </div>
  );
  const cardBodegas = verBodegas && (
    <div className="tpanel geo-card geo-bodegas" ref={bodCardRef} data-filtro={lugar ? lugar.nombre : ''}>
      {lugar ? (
        <>
          <h3 className="gb-tit">
            <span className="gb-t">Bodegas de {lugar.nombre}</span>
            <button type="button" className="det-x geo-x" aria-label="Volver a todas las bodegas" onClick={() => setFiltro(null)}>✕</button>
          </h3>
          <p className="gb-sub">
            {fmtN(lugar.botellas)} {plural(lugar.botellas, 'botella', 'botellas')} · {pctTxt(lugar.botellas, total)} · {fmtN(lugar.iconos)} {plural(lugar.iconos, 'ícono', 'íconos')}
            {lugar.vivino != null && <> · Vivino {fmtN(lugar.vivino, 1)}</>}
          </p>
        </>
      ) : (
        <h3>Las bodegas <span>{fmtN(bods.length)} en guarda · tocá una para ver sus etiquetas</span></h3>
      )}
      <div className="gb-lista">
        {filasBod.map((b, i) => {
          const on = bodSel === b.bodega;
          return (
            <button key={b.bodega} type="button" className={'gb-fila' + (on ? ' on' : '')} data-bodega={b.bodega}
              aria-pressed={on} onClick={() => abrirBodega(b.bodega)}>
              <span className="gb-pos">{fmtN(i + 1)}</span>
              <span className="gb-nom">
                <span className="gb-n" title={b.bodega}>{b.bodega}</span>
                {b.sub && <span className="gb-reg" title={b.sub}>{b.sub}</span>}
              </span>
              <span className="gb-bot">{fmtN(b.botellas)}</span>
            </button>
          );
        })}
      </div>
      {restoBod.length > 0 && (
        <div className="gr-pie">
          <p className="gr-resto">
            {fmtN(restoBod.length)} {plural(restoBod.length, 'bodega más', 'bodegas más')}
            {unaSola > 0 && <> · {fmtN(unaSola)} con una sola botella</>}
          </p>
          <button type="button" className="cepa-vinos-mas gb-ver" aria-expanded={lista} onClick={abrirLista}>
            {lista ? 'Cerrar la lista' : `Ver las ${fmtN(listaBod.length)}${lugar ? ` de ${lugar.nombre}` : ''}`}
          </button>
        </div>
      )}
    </div>
  );

  // escritorio: lo de abajo (panel o lista) va debajo de las dos tarjetas, a todo el ancho; celular: debajo de la tarjeta de bodegas
  return (
    <div className={'geo-wrap' + (esc ? ' geo-esc' : '')} ref={wrapRef}><div className="geo-sec">
      <Cabecera id="geografia" color={COLOR_SEC.geografia} numero={fmtN(regs.length)} unidad={plural(regs.length, 'región', 'regiones')}
        sub={`${fmtN(bods.length)} ${plural(bods.length, 'bodega', 'bodegas')} en ${fmtN(total)} ${plural(total, 'botella', 'botellas')}`}
        datos={[
          { n: fmtN(G.paisesEnGuarda), l: `${plural(G.paisesEnGuarda, 'País', 'Países')} en guarda`, id: 'paises-guarda' },
          ...(hayAbiertas ? [{ n: fmtN(G.paisesProbados), l: plural(G.paisesProbados, 'País probado', 'Países probados'), id: 'paises-probados' }] : []),
          ...(mas ? [{ n: mas.region, l: `La que más · ${fmtN(mas.botellas)}`, id: 'region-top' }] : []),
        ]} />

      <div className={'geo-fila' + (cardMundo ? '' : ' geo-sola')}>
        <div className="geo-celda">{cardNorte}</div>
        {cardMundo && <div className="geo-celda">{cardMundo}</div>}
      </div>

      {(cardRegiones || cardBodegas) && (
        <div className={'geo-fila' + (cardRegiones && cardBodegas ? '' : ' geo-sola')}>
          {cardRegiones && <div className="geo-celda">{cardRegiones}</div>}
          {cardBodegas && <div className="geo-celda">{cardBodegas}{!esc && abajo}</div>}
        </div>
      )}
      {esc && abajo}

      {verEspejo && (
        <div className="tpanel">
          <h3>¿Se guarda o se toma? <span>por región</span></h3>
          <EspejoFilas regiones filas={filasEsp} />
        </div>
      )}
    </div></div>
  );
}

// ── carrusel "El club en números" ──────────────────────────────────
type Grafico = { id: string; titulo: string; nodo: React.ReactNode };

function tarjetas(pista: HTMLElement): HTMLElement[] {
  return [...pista.children].filter(e => e.classList.contains('num-card')) as HTMLElement[];
}
// El paso lo da la distancia real entre dos tarjetas: así el ancho y la
// separación viven sólo en el CSS.
function pasoDe(pista: HTMLElement): number {
  const t = tarjetas(pista);
  if (t.length > 1) {
    const d = t[1].getBoundingClientRect().left - t[0].getBoundingClientRect().left;
    if (d > 1) return d;
  }
  return Math.max(t[0]?.getBoundingClientRect().width ?? pista.clientWidth, 1);
}
function indiceDe(pista: HTMLElement, n: number): number {
  return Math.max(0, Math.min(n - 1, Math.round(pista.scrollLeft / pasoDe(pista))));
}

function CarruselNumeros({ graficos, titulo = 'El club en números' }: { graficos: Grafico[]; titulo?: string }) {
  const pistaRef = useRef<HTMLDivElement>(null);
  const [activo, setActivo] = useState(0);
  const [tocado, setTocado] = useState(false);
  const N = graficos.length;

  // El puntito activo sale de dónde quedó el scroll, no de un contador
  // aparte: así coincide siempre con lo que se está viendo.
  useEffect(() => {
    const pista = pistaRef.current;
    if (!pista) return;
    let raf = 0;
    const leer = () => { raf = 0; setActivo(indiceDe(pista, N)); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(leer); };
    pista.addEventListener('scroll', onScroll, { passive: true });
    leer();
    return () => {
      pista.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [N]);

  function irA(i: number, suave = true) {
    const pista = pistaRef.current;
    if (!pista) return;
    const t = tarjetas(pista)[i];
    if (!t) return;
    const left = pista.scrollLeft + t.getBoundingClientRect().left - pista.getBoundingClientRect().left;
    pista.scrollTo({ left, behavior: suave ? 'smooth' : 'auto' });
  }

  // Avanza solo cada 7 s y se detiene para siempre en cuanto alguien lo toca.
  useEffect(() => {
    if (tocado || N < 2) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      const pista = pistaRef.current;
      if (!pista) return;
      irA((indiceDe(pista, N) + 1) % N);
    }, 7000);
    return () => clearInterval(t);
  }, [tocado, N]);

  const frenar = () => setTocado(true);
  if (!N) return null;

  return (
    <div className={'num-wrap' + (N === 1 ? ' num-una' : '')} data-tocado={tocado ? 'si' : 'no'}>
      <div className="bloque-head">
        <h2 className="bloque-t">{titulo}</h2>
      </div>
      <div className="num-carrusel" ref={pistaRef}
        onPointerDown={frenar} onTouchStart={frenar} onWheel={frenar} onKeyDown={frenar}>
        {graficos.map(g => (
          <div key={g.id} className="num-card tarjeta-clara" data-gra={g.id}>{g.nodo}</div>
        ))}
        {/* cola: deja que la última tarjeta también pueda alinearse a la izquierda */}
        <div className="num-sp" aria-hidden="true" />
      </div>
      {N > 1 && (
        <div className="num-dots">
          {graficos.map((g, i) => (
            <button key={g.id} className={'num-dot' + (i === activo ? ' on' : '')}
              aria-label={g.titulo} aria-current={i === activo ? 'true' : undefined}
              onClick={() => { frenar(); irA(i); }} />
          ))}
        </div>
      )}
    </div>
  );
}

// Detalle de un mes (con sesión): una fila por vino y precio, con el sugerido por botella tachado y el costo; totales al pie.
// Todo sale de las mismas filas: lo que se suma es lo que se ve (cada precio, ya redondeado como formatMonto, × la cantidad).
function DetalleMes({ m, filas, sinAnio }: { m: EntradaMes; filas: FilaMesDet[]; sinAnio: boolean }) {
  const d = useDinero();
  const enUsd = d.moneda !== 'ARS';
  const vis = (usd: number) => montoVisto(usd, { moneda: d.moneda, dolar: d.dolar });
  const $ = (n: number) => formatPesos(n, enUsd);
  // el orden de siempre (el de las etiquetas del mes); un vino con dos precios queda en dos filas seguidas, el más caro primero
  const orden = new Map(m.etiquetas.map((e, i) => [`${e.vino.trim().toLowerCase()}|${e.anada ?? ''}`, i] as const));
  const pos = (f: FilaMesDet) => orden.get(`${f.vino.toLowerCase()}|${f.anada}`) ?? 1e6;
  const rows = [...filas].sort((a, b) => pos(a) - pos(b) || a.vino.localeCompare(b.vino, 'es') || b.costo - a.costo);
  let cant = 0, costo = 0, sug = 0, usdC = 0, usdS = 0;
  for (const f of rows) { if (f.aparte) continue; cant += f.cant; costo += f.cant * vis(f.costo); sug += f.cant * vis(f.sug); usdC += f.cant * f.costo; usdS += f.cant * f.sug; }
  const pct = usdS > 0 ? Math.round((1 - usdC / usdS) * 100) : 0;
  return (
    <div className="mp" data-mp={m.mes}>
      <div className="mp-th"><span>Vino</span><span className="mp-an">Añada</span><span className="c">Cant.</span><span className="mp-sg">Sugerido</span><span className="p">Precio</span></div>
      {rows.map((f, i) => (
        <div key={i} className="mp-tr">
          <span className="v"><b>{f.vino}{f.aparte && <em className="mp-aparte" data-mp="aparte"> aparte</em>}</b>{f.anada && <small>{f.anada}</small>}</span>
          <span className="mp-an">{f.anada}</span>
          <span className="c">{fmtN(f.cant)}</span>
          <span className="mp-sg">{f.sug > 0 && <s>{$(vis(f.sug))}</s>}</span>
          <span className="p">{f.sug > 0 && <s className="mp-s2">{$(vis(f.sug))}</s>}<b>{$(vis(f.costo))}</b></span>
        </div>
      ))}
      <div className="mp-pie">
        <div className="mp-l" data-fila="sugerido"><span>A precio sugerido</span><b>{$(sug)}</b></div>
        <div className="mp-l" data-fila="costo"><span>Al costo</span><b>{$(costo)}</b></div>
      </div>
      <div className="mp-tot" data-fila="total"><span>Total del mes</span><span /><span className="c">{fmtN(cant)}</span><span className="p">{$(sug)}</span><span className="p">{$(costo)}</span></div>
      <div className="mp-aho" data-fila="ahorro"><span>Ahorro club<em>{pct} %</em></span><b>{$(sug - costo)}</b></div>
    </div>
  );
}

// ── acordeón de meses (Compras) ────────────────────────────────────
// lo que cuesta un mes tal cual se ve: cada precio por botella, redondeado como formatMonto, × la cantidad (cabecera, pie y año suman lo mismo)
// lo comprado aparte (cava del club) aparece en el detalle con "aparte", pero no suma en la cuenta del mes: se paga con la cuota del mes siguiente
const costoMesVisto = (filas: FilaMesDet[], vis: (usd: number) => number) => filas.reduce((a, f) => a + (f.aparte ? 0 : f.cant * vis(f.costo)), 0);
type FilaMesDet = { vino: string; anada: string; cant: number; costo: number; sug: number; aparte?: boolean };
function AcordeonMeses({ meses, montoPorMes, filasMes, sinAnio = false }: {
  filasMes?: Record<string, FilaMesDet[]>;
  meses: EntradaMes[]; montoPorMes?: Record<string, number>; sinAnio?: boolean;   // Mes por mes: "Septiembre" (el año ya está en el selector) y cada vino en un solo renglón, sin la bodega
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const { fmt, moneda, dolar } = useDinero();
  return (
    <div className="acc">
      {meses.map(m => {
        const on = abierto === m.mes;
        return (
          <div key={m.mes} className="acc-item" data-mes={m.mes} data-bot={m.botellas}>
            <button className={'acc-btn' + (on ? ' open' : '')} aria-expanded={on}
              onClick={() => setAbierto(p => (p === m.mes ? null : m.mes))}>
              <span className="acc-mes">{sinAnio ? mesLargo(m.mes, true).split(' ')[0] : mesLargo(m.mes, true)}</span>
              <span className="acc-bot">
                {fmtN(m.botellas)} {plural(m.botellas, 'botella', 'botellas')}
                {filasMes?.[m.mes]?.length
                  ? <span className="acc-monto"> · {formatPesos(costoMesVisto(filasMes[m.mes], u => montoVisto(u, { moneda, dolar })), moneda !== 'ARS')}</span>
                  : montoPorMes && montoPorMes[m.mes] !== undefined && <span className="acc-monto"> · {fmt(montoPorMes[m.mes])}</span>}
              </span>
              <span className="acc-chev" aria-hidden="true">{on ? '▲' : '▼'}</span>
            </button>
            {on && (
              <div className="acc-cuerpo">
                {filasMes?.[m.mes]?.length ? <DetalleMes m={m} filas={filasMes[m.mes]} sinAnio={sinAnio} /> : null}
                {!filasMes?.[m.mes]?.length && m.etiquetas.map((e, i) => (
                  <div key={i} className={'acc-fila' + (sinAnio ? ' una' : '')}>
                    {sinAnio ? <>
                      <span className="acc-vino">{e.vino}</span>
                      <span className="acc-anada">{e.anada ?? ''}</span>
                    </> : <>
                      <span className="acc-vino">{e.vino}{e.anada ? ` · ${e.anada}` : ''}</span>
                      <span className="acc-bod">{e.bodega}</span>
                    </>}
                    <span className="acc-qty">{fmtN(e.botellas)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// "Mes por mes" de a un año (con sesión): flechas ‹ › o deslizar para cambiar de año
function MesPorMesAnual({ meses, montoPorMes, filasMes }: {
  filasMes?: Record<string, FilaMesDet[]>;
  meses: EntradaMes[]; montoPorMes?: Record<string, number>;
}) {
  const anios = [...new Set(meses.map(m => m.mes.slice(0, 4)))].sort();
  const actual = String(new Date().getFullYear());
  const [anio, setAnio] = useState(anios.includes(actual) ? actual : anios[anios.length - 1]);
  const toque = useRef<number | null>(null);
  const { moneda, dolar } = useDinero();
  const vis = (u: number) => montoVisto(u, { moneda, dolar });
  const i = anios.indexOf(anio);
  const ir = (d: number) => setAnio(anios[Math.min(anios.length - 1, Math.max(0, i + d))]);
  const delAnio = meses.filter(m => m.mes.startsWith(anio));
  const botAnio = delAnio.reduce((s, m) => s + m.botellas, 0);
  const costoAnio = delAnio.reduce((s, m) => s + (filasMes?.[m.mes]?.length ? costoMesVisto(filasMes[m.mes], vis) : vis(montoPorMes?.[m.mes] ?? 0)), 0);
  return (
    <div data-cm="anual" data-anio={anio}>
      <SelectorFlechas variante="anio" tono="claro" rotulo={anio}
        dato={`${fmtN(botAnio)} ${plural(botAnio, 'botella', 'botellas')} · ${formatPesos(costoAnio, moneda !== 'ARS')} al costo`} data={{ rotulo: 'anio-rot', dato: 'anio-resumen', prev: 'anio-prev', next: 'anio-next' }}
        onPrev={() => ir(-1)} onNext={() => ir(1)} sinPrev={i <= 0} sinNext={i >= anios.length - 1} etiquetaPrev="Año anterior" etiquetaNext="Año siguiente"
        onTouchStart={e => { toque.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          if (toque.current === null) return;
          const dx = e.changedTouches[0].clientX - toque.current; toque.current = null;
          if (Math.abs(dx) > 50) ir(dx > 0 ? -1 : 1);
        }} />
      <AcordeonMeses key={anio} meses={delAnio} montoPorMes={montoPorMes} filasMes={filasMes} sinAnio />
    </div>
  );
}

// ── barra fija de abajo ────────────────────────────────────────────
function BarraApp({ activo, ir }: {
  activo: string; ir: (s: SectionId) => void;
}) {
  // cinco ítems iguales: Inicio · Mi cava · Consumos · Compras · Valor (el de Valor, con el chanchito de lucide-react y el mismo trazo de los demás)
  return (
    <nav className="appbar" aria-label="Secciones de la app">
      <div className="appbar-in">
        {NAV.map(n => {
          const on = activo === n.id;
          return (
            <button key={n.id || 'inicio'} type="button"
              className={'appbar-item' + (on ? ' on' : '')}
              data-pantalla={n.id || 'inicio'} aria-current={on ? 'page' : undefined}
              onClick={() => ir(n.id as SectionId)}>
              {n.id === 'valor'
                ? <PiggyBank className="appbar-ico" strokeWidth={1.7} aria-hidden="true" />
                : <svg className="appbar-ico" aria-hidden="true"><use href={`#${n.ico}`} /></svg>}
              <span className="appbar-lbl">{n.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ── Componente principal ───────────────────────────────────────────
export default function ClubCava() {
  const location = useLocation();
  const navigate = useNavigate();
  // En /club/cava manda el hash de la URL. Embebido en el modal de /club, la
  // sección es estado interno: navegar el router desmontaría Club entero
  // (y con él, el modal).
  const isStandalone = location.pathname === '/club/cava';
  const rootRef = useRef<HTMLDivElement>(null);
  // ?cava=005#… (los mails de una cava): la elige Sesion.tsx. Acá se respeta el # del link y, una vez resuelto, se saca el parámetro.
  const delMail = useRef(isStandalone ? linkDelMail() : null);
  // ?ir=juntada: viene de la página del mail. Sin sesión se abre la entrada; al entrar (o al cargar la cava) queda en
  // Consumos, que abre en la programada. Se usa una sola vez y se saca de la URL.
  const irJuntada = useRef(new URLSearchParams(location.search).get('ir') === 'juntada');
  useEffect(() => {
    if (!irJuntada.current) return;
    const u = new URL(window.location.href);
    u.searchParams.delete('ir');
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
  }, []);

// El hash puede traer un detalle después de la barra: #consumos/2026-09.
  const hashRuta = useMemo(() => {
    const [camino] = location.hash.replace('#', '').trim().split('?');
    const [h0, detalle = ''] = camino.split('/');
    const h = h0 === 'botellas' ? 'catalogo' : h0;   // el nombre viejo de Catálogo
    return (PANTALLAS as readonly string[]).includes(h)
      ? { s: h as SectionId, detalle }
      : { s: '' as SectionId, detalle: '' };
  }, [location.hash]);
  // Catálogo guarda su estado en el hash, después del "?": #catalogo?cepa=Malbec&orden=vivino
  const hashQuery = useMemo(() => {
    const i = location.hash.indexOf('?');
    return i >= 0 ? location.hash.slice(i + 1) : '';
  }, [location.hash]);

  const [embeddedRuta, setEmbeddedRuta] = useState<{ s: SectionId; detalle: string }>(
    { s: '', detalle: '' });
  const ruta = isStandalone ? hashRuta : embeddedRuta;
  const section: SectionId = ruta.s;

  function goSection(s: SectionId, detalle = '') {
    const hash = s ? '#' + s + (detalle ? '/' + detalle : '') : '';
    if (isStandalone) navigate(`/club/cava${hash}`, { replace: false });
    else setEmbeddedRuta({ s, detalle });
  }
  // Las pantallas de "Mi cava" vuelven a Mi cava, no al Inicio.
  function goBack() { goSection('cava'); }
  // Tu plan (#plan) vuelve a la pantalla de donde se vino (si se entró directo, al Inicio) y deja marcada esa pantalla en la barra
  const rutaPrevia = useRef<{ s: SectionId; detalle: string } | null>(null);
  const origenPlan = useRef<{ s: SectionId; detalle: string } | null>(null);
  useEffect(() => {
    if (section === 'plan') { if (!origenPlan.current) origenPlan.current = rutaPrevia.current; }
    else { origenPlan.current = null; rutaPrevia.current = { s: section, detalle: ruta.detalle }; }
  }, [section, ruta.detalle]);
  const desdePlan = section === 'plan' ? (origenPlan.current ?? rutaPrevia.current) : null;
  const abrirPlan = () => goSection('plan');
  // Un link viejo (#botellas…) se reescribe a #catalogo… sin agregar un paso al historial.
  useEffect(() => {
    if (!isStandalone || !location.hash.startsWith('#botellas')) return;
    navigate(`/club/cava#catalogo${location.hash.slice('#botellas'.length)}`, { replace: true });
  }, [location.hash]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Al cambiar de sección, arriba de todo — pero del contenedor que realmente
  // scrollea, que dentro del modal no es la ventana. Si el hash trae un mes
  // (#consumos/2026-09), la pantalla queda parada en ese mes.
  useEffect(() => {
    const mes = ruta.detalle;
    if (!mes) { scrollToTop(rootRef.current); return; }
    const t = setTimeout(() => {
      const el = rootRef.current?.querySelector(`[data-mes="${mes}"]`);
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
      else scrollToTop(rootRef.current);
    }, 80);
    return () => clearTimeout(t);
  }, [section, ruta.detalle]);

  type CavaPick = 'grupal' | 'individual';
  const [cava, setCava] = useState<CavaPick>('grupal');



  const [hojaCavas, setHojaCavas] = useState(false);
  const [anclaCavas, setAnclaCavas] = useState<DOMRect | null>(null);   // en desktop la lista se abre como menú debajo del nombre
  const [apiData, setApiData] = useState<CavaApiResponse | null>(null);
  const [apiEstado, setApiEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [recargaCava, setRecargaCava] = useState(0);

  // Con sesión manda la cava activa: la #001 es la pública; cualquier otra se pide por su id (y exige ser de esa cava).
  const ses = useSesion();
  const cavaAct = ses.sesion ? ses.cavas.find(c => c.id === ses.cavaId) ?? null : null;
  const cavaPedida = cavaAct && !(esGrupal(cavaAct) && cavaAct.nombre.includes('001')) ? cavaAct.id : null;
  // la cava del club: sólo cavas individuales de la persona (el servidor valida todo; si no aplica, viene inactiva y no se ve nada)
  const club = useCavaClub(cavaAct && !esGrupal(cavaAct) && cavaAct.propia ? cavaAct.id : null);
  // Tu plan: se lee al abrir #plan (todas las cavas de la persona; el editor abre en la elegida si se puede)
  const tuPlan = useTuPlan(ruta.s === 'plan' && !!ses.sesion);
  // Cambiar de cava vuelve al Inicio. Pero al cargar la página la cava pasa de "ninguna" a la de la persona cuando llega la sesión: ese primer
  // cambio no es del socio y no toca el # (así #admin, #plan, #compras/club… abren al primer clic y al entrar directo).
  const cavaPrevia = useRef(cavaPedida);
  const cargandoSesion = useRef(!ses.listo);
  useEffect(() => {
    if (cavaPrevia.current === cavaPedida) return;
    const alCargar = cavaPrevia.current === null && cargandoSesion.current;
    cavaPrevia.current = cavaPedida;
    setApiData(null); setApiEstado('cargando'); setCepaSel(null);
    // si la cava la está eligiendo el link de un mail, el # no se toca
    if (!delMail.current && (!alCargar || irJuntada.current)) goSection(irJuntada.current ? 'consumos' : '');
    irJuntada.current = false;
  }, [cavaPedida]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ses.listo) cargandoSesion.current = false; }, [ses.listo]);
  // va después del efecto de arriba (que así todavía ve el link): vuelve al # del mail y saca ?cava= sin recargar
  useEffect(() => {
    const l = delMail.current;
    if (!l || !ses.linkListo) return;
    delMail.current = null; cerrarLinkDelMail();
    const u = new URL(window.location.href);
    u.searchParams.delete('cava');
    navigate(u.pathname + u.search + l.hash, { replace: true });
  }, [ses.linkListo]);   // eslint-disable-line react-hooks/exhaustive-deps
  // con la sesión ya cargada, un # que la persona no puede ver va al Inicio: #admin sin ser Admin, #plan sin sesión
  useEffect(() => {
    if (!isStandalone || !ses.listo) return;
    if ((/^#admin(\/|$)/.test(location.hash) && !ses.usuario?.admin) || (ruta.s === 'plan' && !ses.sesion)) navigate('/club/cava', { replace: true });
  }, [ses.listo, ses.sesion, ses.usuario?.admin, location.hash]);   // eslint-disable-line react-hooks/exhaustive-deps
  // si la cava no cambia al entrar (la #001 es la pública), el pedido se da por cumplido igual
  useEffect(() => { if (ses.sesion && ses.cavaId) { const t = setTimeout(() => { irJuntada.current = false; }, 0); return () => clearTimeout(t); } }, [ses.sesion, ses.cavaId]);
  useEffect(() => {
    let vivo = true;
    const base = cavaPedida ? `/api/cava?cava=${encodeURIComponent(cavaPedida)}` : '/api/cava';
    fetch(recargaCava ? `${base}${cavaPedida ? '&' : '?'}v=${Date.now()}` : base, { credentials: 'same-origin' })
      .then(r => r.json())
      .then((d: CavaApiResponse) => {
        if (!vivo) return;
        if (d.error) { setApiEstado('error'); return; }
        ponerDolar(d.dolar);
        setApiData(d);
        setApiEstado('listo');
      })
      .catch(() => { if (vivo) setApiEstado('error'); });
    return () => { vivo = false; };
  }, [cavaPedida, recargaCava]);

  // ── Consumos de socios: juntadas, puntajes, fotos y aperturas (todo validado en /api/juntadas) ──
  const jt = useJuntadas(ses.sesion ? cavaAct?.id ?? null : null);
  type HojaJt = { tipo: 'armar'; j: JuntadaPriv | null; empezar?: boolean } | { tipo: 'borrar'; j: JuntadaPriv } | { tipo: 'confirmados'; j: JuntadaPriv } | { tipo: 'puntuar'; c: ConsumoPriv; pv: boolean } | { tipo: 'galeria'; j: JuntadaPriv } | { tipo: 'deshacer'; c: ConsumoPriv } | { tipo: 'abrir'; inicial?: string | null } | { tipo: 'cargar' };
  const [hojaJt, setHojaJt] = useState<HojaJt | null>(null);
  const [focoJt, setFocoJt] = useState<{ nombre: string; n: number } | null>(null);
  const [deshacerJt, setDeshacerJt] = useState<string | null>(null);
  const [puntuarPend, setPuntuarPend] = useState<string | null>(null);
  // Después de abrir, deshacer o editar: se vuelven a pedir los datos al servidor (nada se ajusta a mano en pantalla).
  // Una segunda vuelta unos segundos después cubre el retraso con que Airtable recalcula "En guarda".
  const timerRecarga = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timerRecarga.current), []);
  const recargarTodo = useCallback(() => {
    jt.recargar(); setRecargaCava(v => v + 1);
    window.clearTimeout(timerRecarga.current);
    timerRecarga.current = window.setTimeout(() => { jt.recargar(); setRecargaCava(v => v + 1); }, 3000);
  }, [jt.recargar]);   // eslint-disable-line react-hooks/exhaustive-deps
  const accJt: AccionesJuntada | null = jt.datos ? {
    puntuar: (c, pv) => setHojaJt({ tipo: 'puntuar', c, pv }),
    galeria: j => setHojaJt({ tipo: 'galeria', j }),
    editar: j => setHojaJt({ tipo: 'armar', j }),
    borrar: j => setHojaJt({ tipo: 'borrar', j }),
    empezar: j => setHojaJt({ tipo: 'armar', j, empezar: true }),
    confirmados: j => setHojaJt({ tipo: 'confirmados', j }),
    recargar: recargarTodo,
    deshacer: c => setHojaJt({ tipo: 'deshacer', c }),
    cavaTxt: (cavaAct?.nombre.match(/\d{3}/)?.[0] ? `#${cavaAct?.nombre.match(/\d{3}/)?.[0]}` : cavaAct?.nombre ?? ''),
  } : null;
  // "Puntuar ahora" después de abrir: la hoja se abre cuando el consumo nuevo ya llegó
  useEffect(() => {
    if (!puntuarPend) return;
    const c = jt.datos?.individuales.find(x => x.id === puntuarPend);
    if (c) { setHojaJt({ tipo: 'puntuar', c, pv: true }); setPuntuarPend(null); }
  }, [puntuarPend, jt.datos]);
  const programada = programadaDe(jt.datos);
  const armarJuntada = () => setHojaJt({ tipo: 'armar', j: programada });

  // En la cava del club el JSON de respaldo entra SOLO si la API falla, nunca
  // mientras carga: si no, se ven los números viejos y un instante después saltan.
  const cargando = cava === 'grupal' && apiEstado === 'cargando';
  const rows: Wine[] = cava !== 'grupal'
    ? (CAVA.data[cava] as Wine[])
    : apiData?.data?.grupal ?? (apiEstado === 'error' && !cavaPedida ? (CAVA.data.grupal as Wine[]) : []);
  const cons: ConsData = cava !== 'grupal'
    ? CAVA.cons[cava]
    : apiData?.cons?.grupal ?? (apiEstado === 'error' && !cavaPedida ? CAVA.cons.grupal : { total: 0, juntadas: 0, byYear: {} });
  // La configuración de la cava sale de la API cuando está; si no, del JSON.
  const apiConfig = apiData?.config ?? apiData?.perfiles?.grupal;
  const profile: Perfil = (cava === 'grupal' && apiConfig) ? apiConfig : CAVA.perfiles[cava];
  // La cuota del grupo no viaja en la API: sale del perfil, y para la cava pública (#001) del JSON. En otra cava no se muestra.
  const perfilCuota = profile.cuotaMensual ? profile : (cava === 'grupal' && !cavaPedida ? CAVA.perfiles.grupal : null);
  const cuotaFicha = perfilCuota?.cuotaMensual ? { monto: perfilCuota.cuotaMensual, moneda: perfilCuota.cuotaMoneda ?? 'USD' } : null;
  const apiStats: ApiStats | undefined = cava === 'grupal' ? apiData?.stats : undefined;

  // ── sección Cepas: mosaico + ficha ──
  const [cepaSel, setCepaSel] = useState<string | null>(null);
  const [fichaCol, setFichaCol] = useState<{ vino: string; an: number } | null>(null);
  const abrirFichaCol = (vino: string, an: number) => setFichaCol({ vino, an });
  const [avCerrado, avCerrar] = useCerrados(ses.usuario?.email, ses.cavaId);
  const [vetAbierta, setVetAbierta] = useState<string | null>(null);
  const [anioSel, setAnioSel] = useState<number | null>(null);
  const [calBarra, setCalBarra] = useState<string | null>(null);
  const [calPodio, setCalPodio] = useState<string | null>(null);
  const [calRef, calAncho] = useAncho<HTMLDivElement>();   // ancho del contenido de Calidad
  const [icTodos, setIcTodos] = useState(false);            // lista de íconos completa abierta (escritorio)
  const [esMobil, setEsMobil] = useState(
    typeof window !== 'undefined' && window.matchMedia('(max-width: 599px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 599px)');
    const fn = (e: MediaQueryListEvent) => setEsMobil(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  // Al abrir una ficha en celular, subir hasta su arriba.
  const fichaRef = useRef<string | null>(null);
  useEffect(() => {
    if (!cepaSel || cepaSel === fichaRef.current) { fichaRef.current = cepaSel; return; }
    fichaRef.current = cepaSel;
    if (!esMobil) return;
    const t = setTimeout(() => {
      document.querySelector('.cepa-ficha')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return () => clearTimeout(t);
  }, [cepaSel, esMobil]);

  function switchCava(k: CavaPick) {
    setCava(k);
    goSection('');
  }

  // ── stats globales ──
  const stats = useMemo(() => {
    let bot = sumGuarda(rows), eqt = 0, tw = 0, twn = 0;
    const bods = new Set<string>(), cepas = new Set<string>(), etiqSet = new Set<string>();
    let iconoQty = 0;
    rows.forEach(r => {
      eqt += r.eq;
      bods.add(r.bod); cepas.add(r.cepa);
      etiqSet.add((r.vino + '|' + (r.an ?? 'nv')).toLowerCase());
      if (r.icono) iconoQty += r.qty;
      if (r.an) { tw += (NOW - r.an) * r.qty; twn += r.qty; }
    });
    const etiquetas = apiStats?.etiquetas ?? etiqSet.size;
    const pctIcono = apiStats?.pctIcono ?? (bot ? Math.round(iconoQty / bot * 100) : 0);
    return { bot, eqt, bods: bods.size, cepas: cepas.size, etiquetas, pctIcono };
  }, [rows, apiStats]);

  // ── pie / donut data ──
  const { tipoPie } = useMemo(() => {
    const tipoAgg: Record<string, number> = {};
    const cepaAgg: Record<string, number> = {};
    let totCepa = 0;
    rows.forEach(r => {
      tipoAgg[r.tipo] = (tipoAgg[r.tipo] || 0) + r.qty;
      cepaAgg[r.cepa] = (cepaAgg[r.cepa] || 0) + r.qty;
      totCepa += r.qty;
    });
    const tipoAll = Object.entries(tipoAgg).sort((a, b) => b[1] - a[1]) as [string, number][];
    const cepaAll = Object.entries(cepaAgg).sort((a, b) => b[1] - a[1]) as [string, number][];
    return {
      tipoPie: { items: tipoAll as [string, number][], total: totCepa },
    };
  }, [rows]);

  // ── añadas ──
  const { anadaItems, anadaMax, anadaStats } = useMemo(() => {
    const agg: Record<number, number> = {};
    rows.forEach(r => { if (r.an) agg[r.an] = (agg[r.an] || 0) + r.qty; });
    const years = Object.keys(agg).map(Number).sort((a, b) => a - b);
    const max = years.reduce((m, y) => Math.max(m, agg[y]), 1);
    const promedio = apiStats?.anadaPromedio ?? (years.length
      ? Math.round(years.reduce((s, y) => s + y * (agg[y] ?? 0), 0) / (years.reduce((s, y) => s + (agg[y] ?? 0), 0) || 1))
      : null);
    const min = years.length ? years[0] : null;
    return {
      anadaItems: years.map(y => [y, agg[y]] as [number, number]),
      anadaMax: max,
      anadaStats: { promedio, min, count: years.length },
    };
  }, [rows, apiStats]);

  // ── consumos ──
  const { growthYears, growthMax } = useMemo(() => {
    const years = Object.keys(cons.byYear).map(Number).sort((a, b) => a - b);
    const max = years.reduce((m, y) => Math.max(m, cons.byYear[y].n), 1);
    return { growthYears: years, growthMax: Math.max(max, 1) };
  }, [cons]);

  // edad promedio al abrir (sobre todos los consumos)
  const edadAlAbrir = useMemo(() => {
    let aw = 0, an = 0;
    growthYears.forEach(y => {
      cons.byYear[y].wines.forEach(w => {
        if (w.an) { aw += (y - w.an) * w.cant; an += w.cant; }
      });
    });
    return an ? fmtN(aw / an, 1) : null;
  }, [cons, growthYears]);

  const owner = profile.tipo === 'grupo' ? 'del grupo' : 'tu cava';

  // la misma ficha que el listado de botellas, para una etiqueta (vino + añada)
  const fichaDe = (vino: string, an: number | null, botellas: number) => {
    const mias = rows.filter(r => r.vino === vino && r.an === an);
    const base = mias[0];
    const cons = mias.reduce((s, r) => s + r.cons, 0);
    const consd = mias.flatMap(r => r.consd || []);
    return (
      <div className="wdetail">
        <div className="dhead">
          {fmtN(botellas)} en guarda{cons ? ' · ' + fmtN(cons) + ' ya consumida' + (cons !== 1 ? 's' : '') : ''} · {owner}
        </div>
        {base?.start && (
          <div className="drow"><span className="dk">Ingresó</span><span className="dv">{ingreso(base)}</span></div>
        )}
        {base?.pais && (
          <div className="drow"><span className="dk">País</span><span className="dv">{base.pais}</span></div>
        )}
        {cons > 0 && consd.length > 0 && (
          <div className="drow">
            <span className="dk">Consumidas</span>
            <span className="dv">{[...new Set(consd)].join(' · ')}</span>
          </div>
        )}
      </div>
    );
  };

  // ── datos resumen para tarjetas ──
  const paisCount = useMemo(() => new Set(rows.map(r => r.pais)).size, [rows]);

  // Edad y añada promedio: los usan la tarjeta de Añadas del Inicio y el
  // destacado de la sección. Una sola cuenta, así nunca difieren.
  const edadGuarda = apiStats?.edadPromedioGuarda
    ?? (anadaStats.promedio ? Math.round((NOW - anadaStats.promedio) * 10) / 10 : null);
  const anadaProm = apiStats?.anadaPromedio ?? anadaStats.promedio;
  // Vivino promedio: lo usan la tarjeta de Calidad del Inicio y el medidor de la sección.
  const promedioVivino = apiData?.calidad?.promedio ?? apiStats?.vivinoPromedio ?? null;

  // ── render ──────────────────────────────────────────────────────
  // Cabecera: no es fija, se va con el scroll. En la página directa el
  // "volver al club" es la flecha de la izquierda, dentro del mismo header.
  const header = (
    <header className="tab-top">
      <div className="tab-top-in">
        {isStandalone && (
          <a href="/club" className="tab-back" aria-label="Volver al club">←</a>
        )}
        <svg className="crest"><use href="#crest" /></svg>
        <b>Club EDB</b>
        {/* en desktop (900 px o más) las secciones viven acá y la barra de abajo desaparece */}
        <nav className="tab-nav" aria-label="Secciones de la app">
          {NAV.map(n => {
            const sv = section === 'plan' ? (desdePlan?.s ?? '') : section;
            const on = (sv === '' ? '' : (EN_MI_CAVA.has(sv) ? 'cava' : sv)) === n.id;
            return <button key={n.id || 'inicio'} type="button" className={'tab-nav-item' + (on ? ' on' : '')} data-pantalla-top={n.id || 'inicio'}
              aria-current={on ? 'page' : undefined} onClick={() => goSection(n.id as SectionId)}>{n.label}</button>;
          })}
        </nav>
        <SubtituloDemo />
        {/* a la derecha: el nombre del socio (menú con Salir) y, justo debajo y más chico, la cava (selector) */}
        <div className={'tab-der' + (ses.sesion ? ' tab-der-socio' : '')}>
          <BotonSesion variante="oscuro" abrirAlCargar={irJuntada.current || !!delMail.current} />
          <SelectorCabecera onAbrir={r => { setAnclaCavas(r); setHojaCavas(true); }} />
        </div>
      </div>
    </header>
  );

  // Al entrar a una sección, la tira de pestañas se corre (sólo ella, nunca la página) para dejar la activa centrada y entera,
  // fuera de los dos degradés. El degradé del lado de "← Volver" aparece sólo cuando la tira ya se corrió.
  const chipbarRef = useRef<HTMLDivElement>(null);
  const [chipsCorridos, setChipsCorridos] = useState(false);
  useEffect(() => {
    const tira = chipbarRef.current, chip = tira?.querySelector<HTMLElement>('.sec-chip.on');
    if (!tira || !chip) return;
    tira.scrollLeft = chip.offsetLeft - tira.offsetLeft - (tira.clientWidth - chip.offsetWidth) / 2;
    setChipsCorridos(tira.scrollLeft > 1);
  }, [section]);

  // ── deslizar entre secciones (celular, < 640 px) ──
  // Izquierda → la siguiente, derecha → la anterior, en el orden de los chips. Es lo mismo que tocar el chip.
  // Listeners pasivos: nunca frenan el scroll vertical.
  const [deslizo, setDeslizo] = useState<string | null>(null);
  const deslizarRef = useRef<(dir: 1 | -1) => void>(() => {});
  deslizarRef.current = (dir: 1 | -1) => {
    const i = SECTIONS.findIndex(x => x.id === section);
    const j = i + dir;
    const anim = (c: string) => { setDeslizo(c); window.setTimeout(() => setDeslizo(null), 230); };
    if (i < 0 || j < 0 || j >= SECTIONS.length) { anim(dir === 1 ? 'rebote-sig' : 'rebote-ant'); return; }
    anim(dir === 1 ? 'sig' : 'ant');
    goSection(SECTIONS[j].id);
  };
  const enSeccionMiCava = EN_MI_CAVA.has(section);
  useEffect(() => {
    if (!enSeccionMiCava || typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    let ini: { x: number; y: number } | null = null;
    const alMargen = (x: number) => x < SWIPE_MARGEN || x > window.innerWidth - SWIPE_MARGEN;
    // lo que ya se desliza o se toca de costado, o una hoja abierta: el gesto no es nuestro
    const esAjeno = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return true;
      if (t.closest(SWIPE_AJENO)) return true;
      for (let el: Element | null = t; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
      }
      return false;
    };
    const onStart = (e: TouchEvent) => {
      ini = null;
      if (!mq.matches || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (alMargen(t.clientX) || esAjeno(e.target) || document.querySelector(SWIPE_HOJA)) return;
      ini = { x: t.clientX, y: t.clientY };
    };
    const onEnd = (e: TouchEvent) => {
      const i = ini; ini = null;
      if (!i || !mq.matches || document.querySelector(SWIPE_HOJA)) return;
      const t = e.changedTouches[0]; if (!t) return;
      const dx = t.clientX - i.x, dy = t.clientY - i.y;
      if (Math.abs(dx) <= SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) return;   // más de 60 px y el doble de horizontal que de vertical
      deslizarRef.current(dx < 0 ? 1 : -1);
    };
    const onCancel = () => { ini = null; };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, [enSeccionMiCava]);

  // ── Barra de sección (back + chips) ──
  // Sólo en las pantallas de "Mi cava": Inicio, Consumos y Compras se mueven
  // con la barra de abajo.
  const secBar = EN_MI_CAVA.has(section) && (
    <div className="sec-back-bar">
      <div className="sec-back-bar-in">
        <button className="sec-back-btn" onClick={goBack}>← Volver</button>
        <div className={'sec-chipbar-wrap' + (chipsCorridos ? ' corrida' : '')}>
          <div className="sec-chipbar" ref={chipbarRef} onScroll={e => setChipsCorridos(e.currentTarget.scrollLeft > 1)}>
            {SECTIONS.map(s => (
              <button key={s.id} className={`sec-chip${section === s.id ? ' on' : ''}`}
                onClick={() => goSection(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="sec-chipbar-fade sec-chipbar-fade-izq" aria-hidden="true" />
          <div className="sec-chipbar-fade" />
        </div>
      </div>
    </div>
  );

  // ─────────────────────────────────────────────────────────────────
  // DATOS DE LAS TARJETAS DE "MI CAVA"
  // ─────────────────────────────────────────────────────────────────
  // Las 4 tarjetas de la grilla. Todos los números salen de /api/cava: el
  // número grande, la palabra al lado y el subtítulo.
  const SUM_CARDS = useMemo(() => {
    // Catálogo primero: es donde empieza todo. El mismo orden que los chips de la sección (SECTIONS).
    const base = [
      { id: 'catalogo',    tema: 't-grafito', etiqueta: 'Catálogo'        },
      { id: 'cepas',       tema: 't-bordo',   etiqueta: 'Cepas y estilos' },
      { id: 'geografia',   tema: 't-oliva',   etiqueta: 'Geografía'       },
      { id: 'anadas',      tema: 't-roble',   etiqueta: 'Añadas'          },
      { id: 'calidad',     tema: 't-dorado',  etiqueta: 'Calidad'         },
      { id: 'colecciones', tema: 't-botella', etiqueta: 'Colecciones'     },
    ] as const;

    if (cargando) return base.map(b => ({ ...b, num: '', palabra: '', sub: '' }));

    // El % es el del tipo con más botellas en guarda.
    const topTipo = apiStats?.tipoComposicion?.[0]
      ?? (tipoPie.items[0] && tipoPie.total
        ? { tipo: tipoPie.items[0][0], pct: Math.round(tipoPie.items[0][1] / tipoPie.total * 100) }
        : null);
    const con40 = apiData?.calidad?.con40 ?? null;
    // Colecciones: el dato es el conteo mayor (empate: verticales) y el subtítulo el otro
    const nV = apiData?.colecciones?.verticales.length ?? 0, nH = apiData?.colecciones?.horizontales.length ?? 0;
    const txtV = (n: number) => `${fmtN(n)} ${plural(n, 'vertical', 'verticales')}`;
    const txtH = (n: number) => `${fmtN(n)} ${plural(n, 'horizontal', 'horizontales')}`;
    const colec = nV + nH === 0
      ? { num: '0', palabra: 'verticales', sub: 'Se arman con 3 añadas o 3 cepas del mismo vino' }
      : nH > nV
        ? { num: fmtN(nH), palabra: plural(nH, 'horizontal', 'horizontales'), sub: nV ? txtV(nV) : 'Sin verticales' }
        : { num: fmtN(nV), palabra: plural(nV, 'vertical', 'verticales'), sub: nH ? txtH(nH) : 'Sin horizontales' };
    const botGuarda = apiStats?.enGuarda ?? stats.bot;

    const datos = {
      cepas: {
        num: fmtN(apiStats?.cepasCount ?? stats.cepas), palabra: plural(apiStats?.cepasCount ?? stats.cepas, 'cepa', 'cepas'),
        sub: topTipo ? `${fmtN(topTipo.pct)}% ${topTipo.tipo}s` : '—',
      },
      geografia: {
        num: fmtN(apiStats?.regionesCount ?? paisCount), palabra: plural(apiStats?.regionesCount ?? paisCount, 'región', 'regiones'),
        sub: `${fmtN(apiStats?.bodegasCount ?? stats.bods)} ${plural(apiStats?.bodegasCount ?? stats.bods, 'bodega', 'bodegas')} de ${fmtN(apiStats?.paisesCount ?? paisCount)} ${plural(apiStats?.paisesCount ?? paisCount, 'país', 'países')}`,
      },
      anadas: {
        num: edadGuarda != null ? fmtN(edadGuarda, 1) : '—', palabra: 'edad prom.',
        sub: `añada promedio ${anadaProm ?? '—'}`,
      },
      calidad: {
        num: promedioVivino != null ? fmtN(promedioVivino, 1) : '—',
        palabra: 'en Vivino',
        sub: con40 != null ? `${fmtN(con40)} con 4,0 o más` : '—',
      },
      colecciones: colec,
      catalogo: {
        num: fmtN(botGuarda), palabra: plural(botGuarda, 'botella', 'botellas'),
        sub: `${fmtN(stats.etiquetas)} ${plural(stats.etiquetas, 'etiqueta distinta', 'etiquetas distintas')}`,
      },
    } as Record<string, { num: string; palabra: string; sub: string }>;

    return base.map(b => ({ ...b, ...datos[b.id] }));
  }, [cargando, apiStats, stats, paisCount, anadaStats, tipoPie, edadGuarda, anadaProm, promedioVivino, apiData]);

  const paisesCons = apiStats?.paisesConsumidasCount ?? null;
  const enGuardaTotal = apiStats?.enGuarda ?? stats.bot;
  const esGrupo = profile.tipo === 'grupo';
  const juntada = cava === 'grupal' ? apiData?.ultimaJuntada ?? null : null;
  const masTomada = cava === 'grupal' ? apiData?.masTomada ?? null : null;
  const ultimaCompra = cava === 'grupal' ? apiData?.ultimaCompra ?? null : null;
  const comprasMeses = (cava === 'grupal' ? apiData?.compras : null) ?? [];
  const otrasEntradas = (cava === 'grupal' ? apiData?.otrasEntradas : null) ?? [];
  const comprasTotal = comprasMeses.reduce((s, c) => s + c.botellas, 0);
  const vacia = !cargando && apiEstado === 'listo' && enGuardaTotal === 0 && cons.total === 0 && comprasTotal === 0;
  const primerConsumo = cava === 'grupal' ? apiData?.primerConsumo ?? null : null;
  const primeraEntrada = [...comprasMeses, ...otrasEntradas].map(e => e.mes).filter(Boolean).sort()[0] ?? null;

  // ── montos reales (sólo con sesión) ──
  const montos = useMontos();
  const ori = apiData?.origen;
  const sinCompras = !!ses.sesion && !!ori && ori.comprasClub === 0;

  // ── socio nuevo: con cuota / solo catálogo, sin compras del club, y el mes en que arranca ──
  // Todo esto es sólo con sesión y con los datos de la cava y de los montos ya cargados.
  const mt = montos.estado === 'listo' ? montos.datos : null;
  const datosSocio = !!ses.sesion && apiEstado === 'listo' && !!mt;
  const conCuota = !!mt && mt.informe.presupuestoMes != null;
  const soloCatalogo = datosSocio && !esGrupo && !conCuota;
  // con sesión, lo que depende de los datos de la cava (Compras, sus avisos y Valor) no se dibuja hasta que llegan: nada aparece y después se va
  // (si alguno falla, sigue como antes)
  // (mientras carga la sesión tampoco: si no, se ve un momento la cava pública)
  const esperandoDatos = !ses.listo || (!!ses.sesion && (apiEstado === 'cargando' || montos.estado === 'cargando'));
  const esDuenoInd = !!jt.datos?.individual && !!jt.datos.esDueno;
  const mesHoyM = mt?.informe.mesEnCurso ?? '';
  const saldoDesde = mt?.compras?.saldoDesde ?? '';
  // {mes}: el de "Saldo desde" si todavía no llegó; si no, el mes en curso
  const mesArranque = mesLargo(saldoDesde && saldoDesde > mesHoyM ? saldoDesde : mesHoyM).split(' ')[0];
  const avisoPrimera = datosSocio && conCuota && comprasTotal === 0;
  const primeraCompra = comprasMeses.length === 1 ? comprasMeses[0] : null;
  const mesAntM = mesHoyM ? (() => { const [y, m] = mesHoyM.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })() : '';
  const avisoLlegaron = datosSocio && !!primeraCompra && (primeraCompra.mes === mesHoyM || primeraCompra.mes === mesAntM) && !avCerrado('primeros-vinos');
  const avisoPersonal = soloCatalogo && esDuenoInd && vacia;
  const cargarBotella = () => setHojaJt({ tipo: 'cargar' });
  const verCuales = () => {
    goSection('compras');
    window.setTimeout(() => document.querySelector('[data-cm="ultimo"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  };
  // la cava del club, del 1 (20 h) al 10, con cuota y algo sin asignar: la × lo oculta hasta el mes siguiente
  const claveClub = club.l ? `cava-club-${club.l.mes}` : '';
  const avisoClub = club.l && avisoInicioClub(club.l) && !avCerrado(claveClub) ? (
    <AvisoSeccion a={{ rotulo: 'HASTA EL 10', titulo: `Elegí tus vinos de ${nombreMesClub(club.l.mes)}.`, texto: 'Si no, los elegimos por vos.', boton: 'Elegir', dato: 'cava-club' }}
      onBoton={() => goSection('compras', 'club')} onCerrar={() => avCerrar(claveClub)} />
  ) : null;
  const avisoInicio = avisoClub ?? (avisoPrimera ? (
    <AvisoSeccion a={{ rotulo: 'TU PRIMERA COMPRA', titulo: `Estamos eligiendo tus vinos de ${mesArranque}.`, texto: 'Los compramos con tu cuota y entran solos a tu cava.', dato: 'primera-compra' }}
      pie={esDuenoInd ? (enGuardaTotal > 0 ? (
        <div className="av-pie" data-aviso="ya-hay">
          <span className="av-pie-ok"><span className="compra-ok" aria-hidden="true">✓</span>Ya hay {fmtN(enGuardaTotal)} {plural(enGuardaTotal, 'botella', 'botellas')} en tu cava</span>
          <button type="button" className="av-link" data-aviso="cargar-mas" onClick={cargarBotella}>Cargar más ›</button>
        </div>
      ) : (
        <div className="av-pie av-pie-cargar" data-aviso="en-casa">
          <span className="av-pie-txt"><b>¿Tenés vinos en casa?</b><span>Cargalos y tu cava arranca con todo lo tuyo.</span></span>
          <button type="button" className="som-cta" data-aviso="cargar" onClick={cargarBotella}>+ Cargar botella</button>
        </div>
      )) : undefined} />
  ) : avisoLlegaron && primeraCompra ? (
    <AvisoSeccion a={{ rotulo: 'TU PRIMERA COMPRA', titulo: 'Llegaron tus primeros vinos.', boton: 'Ver cuáles', dato: 'primeros-vinos',
      texto: `${fmtN(primeraCompra.botellas)} ${plural(primeraCompra.botellas, 'botella', 'botellas')} de ${mesLargo(primeraCompra.mes).split(' ')[0]} ${plural(primeraCompra.botellas, 'ya está', 'ya están')} en tu cava.` }}
      onBoton={verCuales} onCerrar={() => avCerrar('primeros-vinos')} />
  ) : avisoPersonal ? (
    <AvisoSeccion a={{ rotulo: 'TU CAVA PERSONAL', titulo: 'Cargá los vinos que tenés en casa.', texto: 'Y te mostramos tu cava por cepa, región, añada y calidad.', boton: '+ Cargar botella', dato: 'cava-personal' }}
      onBoton={cargarBotella} />
  ) : null);


  // ── bloque "Mi cava": la grilla de 6 tarjetas ──
  const gridMiCava = (
      <div className="sum-cards">
        {SUM_CARDS.map(c => (
          <button key={c.id} className={`sec-card ${c.tema}`} style={{ background: COLOR_SEC[c.id] }} onClick={() => goSection(c.id)}>
            <span className="sec-card-label">{c.etiqueta}</span>
            {cargando ? (
              <>
                {/* mismo markup con el texto tapado: el alto no cambia al llegar los datos */}
                <div className="sec-card-big" aria-hidden="true">
                  <b className="sk-text">———</b> <span className="sk-text">en guarda</span>
                </div>
                <div className="sec-card-sub sk-text" aria-hidden="true">bodegas de países</div>
                <span className="visually-hidden">Cargando…</span>
              </>
            ) : (
              <>
                <div className="sec-card-big">
                  <b>{c.num}</b> <span>{c.palabra}</span>
                </div>
                <div className="sec-card-sub">{c.sub}</div>
              </>
            )}
            <span className="sec-card-pill">Ver ›</span>
          </button>
        ))}
      </div>
  );
  const MUESTRA_MI_CAVA: Record<string, { num: string; palabra: string; sub: string }> = {
    catalogo: { num: '48', palabra: 'botellas', sub: '31 etiquetas distintas' }, cepas: { num: '9', palabra: 'cepas', sub: '78% tintos' },
    geografia: { num: '6', palabra: 'regiones', sub: '22 bodegas de 2 países' }, anadas: { num: '6,4', palabra: 'edad prom.', sub: 'añada promedio 2019' },
    calidad: { num: '4,1', palabra: 'en Vivino', sub: '19 con 4,0 o más' }, colecciones: { num: '2', palabra: 'verticales', sub: '1 horizontal' },
  };
  const muestraMiCava = (
    <div className="cons-bloq mc-bloq" data-cava="muestra">
      <div className="cons-bloq-informe" aria-hidden="true" {...({ inert: '' } as object)}>
        <div className="sum-cards">
          {SUM_CARDS.map(c => (
            <div key={c.id} className={`sec-card ${c.tema}`} style={{ background: COLOR_SEC[c.id] }}>
              <span className="sec-card-label">{c.etiqueta}</span>
              <div className="sec-card-big"><b>{MUESTRA_MI_CAVA[c.id].num}</b> <span>{MUESTRA_MI_CAVA[c.id].palabra}</span></div>
              <div className="sec-card-sub">{MUESTRA_MI_CAVA[c.id].sub}</div>
              <span className="sec-card-pill">Ver ›</span>
            </div>
          ))}
        </div>
      </div>
      <div className="cons-bloq-aviso" role="status">
        <svg className="lk mc-ico" aria-hidden="true"><use href="#nv-cava" /></svg>
        <b>Acá se arma tu cava</b>
        <span>{conCuota ? `Tus vinos de ${mesArranque} entran solos. Si tenés vinos en casa, cargalos con «+ Cargar botella».`
          : 'Cargá los vinos que tenés en casa con «+ Cargar botella» y acá vas a ver tus cepas, regiones, añadas y calidad.'}</span>
      </div>
    </div>
  );
  const bloqueMiCava = (
    <div className="bloque" data-bloque="cava">
      <div className="bloque-head">
        <h2 className="bloque-t">Mi cava</h2>
      </div>
      {gridMiCava}
    </div>
  );

  // ── bloque "Consumos" del Inicio ──
  const bloqueConsumos = (
    <div className="bloque" data-bloque="consumos">
      {/* sin título de bloque: la tarjeta de color es el título */}
      {cons.total > 0 && (
        <button className="sec-card sec-card-ancha t-rosado"
          onClick={() => goSection('consumos')}>
          <span className="sec-card-label">Consumos</span>
          <div className="sec-card-big"><b>{fmtN(cons.total)}</b> <span>{plural(cons.total, 'abierta', 'abiertas')}</span></div>
          <div className="sec-card-sub">
            {paisesCons != null ? `de ${fmtN(paisesCons)} ${plural(paisesCons, 'país', 'países')}` : ''}
          </div>
          <span className="sec-card-pill">Ver ›</span>
        </button>
      )}
      {juntada && (
        <TarjetaJuntada j={juntada} esGrupo={esGrupo}
          onVer={() => goSection('consumos', juntada.mes)} />
      )}
    </div>
  );

  // ── bloque "Compras" del Inicio ──
  // la caja de "Estamos eligiendo…" / la barra del mes: nunca en solo catálogo (sin cuota no hay compras del club) ni mientras
  // está el aviso "Tu primera compra" (dice lo mismo); en una cava vacía, sólo con cuota (como antes). Nunca antes de tener los datos.
  const cajaCompras = !esperandoDatos && !soloCatalogo && !avisoPrimera && (!vacia || montos.estado === 'listo' && montos.datos.informe.presupuestoMes != null);
  const bloqueCompras = (
    <div className="bloque" data-bloque="compras">
      {/* sin título de bloque: la tarjeta de color es el título */}
      {comprasTotal > 0 && (
        <button className="sec-card sec-card-ancha t-pizarra"
          onClick={() => goSection('compras')}>
          <span className="sec-card-label">Compras</span>
          <div className="sec-card-big">
            <b>{fmtN(comprasTotal)}</b> <span>{plural(comprasTotal, 'botella comprada', 'botellas compradas')}</span>
          </div>
          <div className="sec-card-sub">
            {ultimaCompra
              ? `última: ${mesLargo(ultimaCompra.mes)} · ${fmtN(ultimaCompra.botellas)} ${plural(ultimaCompra.botellas, 'botella', 'botellas')}`
              : '—'}
          </div>
          <span className="sec-card-pill">Ver ›</span>
        </button>
      )}
      {cajaCompras && <CajaCompras />}
    </div>
  );

  // ── el carrusel "El club en números" ──
  const graficos = useMemo<Grafico[]>(() => {
    const g: Grafico[] = [];
    // Evolución: sólo si entre la primera y la última compra hay 12 meses o más (mientras carga, queda como estaba)
    const verEvo = !apiData || (apiData.mesesEntreCompras ?? 0) >= 12;
    if (verEvo) g.push({
      id: 'evo', titulo: 'Evolución de la cava',
      nodo: (
        <>
          <h3>Evolución de la cava</h3>
          {apiStats?.evolution?.length
            ? <ResumenEvoChart evo={apiStats.evolution} desde={primeraEntrada} />
            : <EvoCargando />}
        </>
      ),
    });
    const tramos = (cava === 'grupal' ? apiData?.tramosEdad : null) ?? [];
    const conAnada = tramos.reduce((s, t) => s + t.botellas, 0);
    const edad = apiStats?.edadPromedioGuarda ?? null;
    // los mini indicadores necesitan al menos dos cosechas distintas
    const cosechas = (apiStats?.anadasCount ?? 0) >= 2
      && apiStats?.anadaMin != null && apiStats?.anadaMax != null
      ? { min: apiStats.anadaMin, max: apiStats.anadaMax, cuantas: apiStats.anadasCount as number }
      : null;
    if (conAnada >= MIN_BOT_TRAMOS && edad != null) {
      g.push({
        id: 'edad', titulo: '¿Cuánto tiempo tiene tu cava?',
        nodo: (
          <>
            <h3>¿Cuánto tiempo tiene tu cava?</h3>
            <GraficoEdad edad={edad} tramos={tramos} cosechas={cosechas} />
          </>
        ),
      });
    }
    return g;
  }, [apiStats, apiData, cava, primeraEntrada]);

  const dinero = useDinero();   // la cuota de la ficha del grupo: modo comercial, siempre en pesos
  const valoresBotella = useMemo(() => {
    if (montos.estado !== 'listo') return undefined;
    // en USD: la ficha los formatea con el botón $ | USD
    const compra = montos.datos.compraDe ?? {};
    return Object.fromEntries(Object.entries(montos.datos.porEtiqueta).map(([k, m]) => [k, { ...m, compra: compra[k] }]));
  }, [montos]);

  // ── bloque "Valor de la cava" + nota al pie ──
  // Sin compras del club: sólo en una cava solo catálogo con 20 o más botellas se ofrece el relevamiento; si no, no hay tarjeta.
  const bloqueValor = sinCompras ? (
    soloCatalogo && ori.enGuarda >= 20 ? <TarjetaRelevamiento n={ori.enGuarda} /> : null
  ) : (
    <>
      <TarjetaValor onVerInforme={() => goSection('valor')} />
      {!ses.sesion && <p className="tnote">Datos reales de la cava: inventario y consumos.</p>}
    </>
  );

  // La barra de abajo marca "Mi cava" también desde sus pantallas internas.
  // Catálogo: el recuadro de resumen como las demás subsecciones (mismo componente, en el grafito de su tarjeta). Todo sale de la API
  // (o, sin ella, de las filas que ya tiene la pantalla): botellas en guarda, etiquetas distintas, calibres (formatos distintos de 750,
  // con el detalle por formato; si no hay, el dato no va) e íconos en guarda.
  const cabCatalogo = (() => {
    const bot = apiStats?.enGuarda ?? stats.bot;
    const iconos = apiStats?.iconosEnGuarda ?? rows.reduce((s, r) => s + (r.icono ? r.qty : 0), 0);
    const formatos = apiStats?.formatos ?? [];
    const nCalibres = formatos.reduce((s, f) => s + f.botellas, 0);
    const nombreFormato = (f: string) => (/^\d+$/.test(f) ? `${f} ml` : f.replace(/^(\D*\D)\s+[\d.,]+$/, '$1'));
    const datos: CabDato[] = [{ n: fmtN(stats.etiquetas), l: plural(stats.etiquetas, 'Etiqueta distinta', 'Etiquetas distintas'), id: 'etiquetas' }];
    if (nCalibres > 0) datos.push({ n: fmtN(nCalibres), l: formatos.map(f => `${nombreFormato(f.formato)}\u00a0${fmtN(f.botellas)}`).join('\u00a0· '), id: 'calibres' });
    datos.push({ n: fmtN(iconos), l: plural(iconos, 'Ícono', 'Íconos'), id: 'iconos' });
    return <Cabecera id="catalogo" color={COLOR_SEC.catalogo} numero={fmtN(bot)} unidad={plural(bot, 'botella', 'botellas')} sub="en guarda" datos={datos} />;
  })();

  // las hojas de juntadas, abrir y cargar botella: en todas las pantallas (el Inicio también abre "+ Cargar botella")
  const hojasJt = (<>
      {hojaJt && jt.datos && cavaAct && (
        hojaJt.tipo === 'armar' ? <HojaArmar cavaId={cavaAct.id} e={jt.datos} juntada={hojaJt.j} empezar={hojaJt.empezar} onCerrar={() => setHojaJt(null)}
            onGuardado={nombre => { setHojaJt(null); recargarTodo(); setFocoJt({ nombre, n: Date.now() }); goSection('consumos'); }}
            onBorrar={hojaJt.j ? () => setHojaJt({ tipo: 'borrar', j: hojaJt.j as JuntadaPriv }) : undefined}
            catalogo={p => <CatalogoSeleccion rows={rows} cons={cons} cepas={apiData?.cepas?.lista} guarda={jt.datos?.guarda ?? []} usadas={p.usadas} onListo={p.onListo} onCerrar={p.onCerrar} />} />
          : hojaJt.tipo === 'borrar' ? <HojaBorrar pj={hojaJt.j} onCerrar={() => setHojaJt(null)} onBorrada={() => { setHojaJt(null); recargarTodo(); }} />
          : hojaJt.tipo === 'confirmados' ? <HojaConfirmados pj={hojaJt.j} e={jt.datos} onCerrar={() => setHojaJt(null)} />
          : hojaJt.tipo === 'puntuar' ? <HojaPuntaje consumo={hojaJt.c} e={jt.datos} puedeVotar={hojaJt.pv} onCerrar={() => setHojaJt(null)} onGuardado={() => { setHojaJt(null); jt.recargar(); }} />
          : hojaJt.tipo === 'deshacer' ? <HojaDeshacer consumo={hojaJt.c} onCerrar={() => setHojaJt(null)} onDeshecho={() => { setHojaJt(null); recargarTodo(); }} />
          : hojaJt.tipo === 'galeria' ? <Galeria juntada={hojaJt.j} puedeElegir={hojaJt.j.puedeFotos} onCerrar={() => setHojaJt(null)} onCambio={jt.recargar} />
          : hojaJt.tipo === 'cargar' ? <HojaCargar cavaId={cavaAct.id} grupal={!jt.datos?.individual} onCerrar={() => setHojaJt(null)} onCargada={() => { setHojaJt(null); recargarTodo(); recargarMontos(); }} />
          : <HojaAbrir cavaId={cavaAct.id} e={jt.datos} inicial={hojaJt.inicial} onCerrar={() => setHojaJt(null)}
              onAbierta={id => { setHojaJt(null); setDeshacerJt(id); recargarTodo(); }} />
      )}
  </>);

  const secVista = section === 'plan' ? (desdePlan?.s ?? '') : section;
  const navActivo = secVista === '' ? '' : (EN_MI_CAVA.has(secVista) ? 'cava' : secVista);
  const barra = <BarraApp activo={navActivo} ir={goSection} />;
  // la lista de cavas (desde el selector de la cabecera o la franja del admin): en todas las pantallas
  const hojaCavasNodo = hojaCavas ? <HojaCavas ancla={anclaCavas} onCerrar={() => setHojaCavas(false)} /> : null;

  // ─────────────────────────────────────────────────────────────────
  // PANEL ADMIN (#admin y #admin/{cava}): la barra de arriba de siempre y, en el celular, sin la barra fija de abajo
  // ─────────────────────────────────────────────────────────────────
  if (isStandalone && /^#admin(\/|$)/.test(location.hash)) {
    // mientras carga la sesión (o si no es Admin, hasta que el # vuelva al Inicio): sólo la cabecera
    if (!ses.listo || !ses.usuario?.admin) return <div className="club-root tablero-app" ref={rootRef} data-pantalla="admin">{SVG_SYMBOLS}{header}</div>;
    const partesAdmin = location.hash.slice(1).split('?')[0].split('/');
    const cavaAdmin = partesAdmin[1] ?? '';
    const vinoAdmin = partesAdmin[2] ? decodeURIComponent(partesAdmin[2]) : '';
    return (
      <div className="club-root tablero-app" ref={rootRef} data-pantalla="admin">
        {SVG_SYMBOLS}
        {header}
        <Suspense fallback={null}>
          <AdminPanel cavaId={cavaAdmin} vinoClave={vinoAdmin} ir={h => navigate(`/club/cava#${h}`)} volver={() => navigate('/club/cava')} />
        </Suspense>
        {hojaCavasNodo}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // INICIO
  // ─────────────────────────────────────────────────────────────────
  const porPuntuar = paraPuntuar(jt.datos);
  if (!section) {
    return (
      <div className="club-root tablero-app" ref={rootRef} data-pantalla={section || 'inicio'}>
        {SVG_SYMBOLS}
        {header}

        <div className="inicio">
          {programada && (
            <div className="jt-inicio-wrap">
              <div className="jt-prox" role="button" tabIndex={0} data-jt="proxima"
                onClick={() => { setFocoJt({ nombre: programada.nombre, n: Date.now() }); goSection('consumos'); }}
                onKeyDown={ev => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) { setFocoJt({ nombre: programada.nombre, n: Date.now() }); goSection('consumos'); } }}>
                <div className="jt-prox-txt">
                  <b>Próxima juntada · {diaSemana(programada.fecha).slice(0, 3)} {diaMes(programada.fecha)}{programada.hora ? ` · ${programada.hora}` : ''}{programada.sede ? ` · ${programada.sede}` : ''}</b>
                  <span>{fmtN(programada.designados.length)} {plural(programada.designados.length, 'vino designado', 'vinos designados')} ›</span>
                </div>
                <BotonesRespuesta pj={programada} onRespondido={recargarTodo} />
              </div>
            </div>
          )}
          {porPuntuar.n > 0 && porPuntuar.juntada && (
            <div className="jt-inicio-wrap">
              <button type="button" className="jt-inicio" data-jt="para-puntuar"
                onClick={() => { setFocoJt({ nombre: (porPuntuar.juntada as JuntadaPriv).nombre, n: Date.now() }); goSection('consumos'); }}>
                <b>Tenés {fmtN(porPuntuar.n)} {plural(porPuntuar.n, 'vino', 'vinos')} para puntuar</b>
                <span>{porPuntuar.juntada.nombre} ›</span>
              </button>
            </div>
          )}
          {/* 1 — la ficha del grupo y el carrusel de gráficos */}
          <section className="banda banda-a" data-banda="1">
            <div className="banda-in">
              {cavaAct && !cavaAct.propia && (
                <div className="aviso-admin" data-sel="franja">Estás viendo la cava de {cavaAct.dueno || cavaAct.titulo} como admin · <button type="button" onClick={() => { setAnclaCavas(null); setHojaCavas(true); }}>Volver a mis cavas</button></div>
              )}
              {/* una sola fila, en todos los anchos: a la izquierda el escudo con el nombre al lado; a la derecha los miembros y, abajo, la cuota */}
              <div className="tperfil ficha-grupo ficha-fila">
                <div className="ficha-izq">
                  <AvatarCava cava={cavaAct} />
                  <div className="pf-main">
                    <div className={'pf-name' + (!esGrupo && cavaAct?.dueno ? ' pf-dos' : '')}>
                      {esGrupo ? (cavaAct ? nombreCava(cavaAct) : profile.nombre) : 'Cava personal'}{!esGrupo && cavaAct?.dueno && <small>{cavaAct.dueno}</small>}
                    </div>
                    {esGrupo && <div className="pf-meta">Cava grupal · desde {profile.fundado}</div>}
                  </div>
                </div>
                {((cuotaFicha && apiEstado !== 'cargando') || (esGrupo && profile.miembros > 0)) && (
                  <div className="ficha-der">
                    {esGrupo && profile.miembros > 0 && (
                      <div className="pf-miembros">
                        <span className="pf-circulos" aria-hidden="true"><i /><i /><i /></span>
                        <span className="pf-miembros-n">{fmtN(profile.miembros)} {plural(profile.miembros, 'miembro', 'miembros')}</span>
                      </div>
                    )}
                    {/* la cuota se define en USD y se muestra en pesos al dólar del mes (lo trae /api/cava); mientras carga no se muestra */}
                    {cuotaFicha && apiEstado !== 'cargando' && (
                      <div className="pf-cuota" data-ficha="cuota">
                        <b>{cuotaFicha.moneda === 'USD' ? dinero.cuota(cuotaFicha.monto) : `${cuotaFicha.moneda} ${fmtN(cuotaFicha.monto)}`}</b>
                        <span>{esGrupo ? ' /mes c/u' : ' /mes'}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {avisoInicio && !esperandoDatos && <div className="av-inicio">{avisoInicio}</div>}
              {!vacia && <CarruselNumeros graficos={graficos} titulo={esGrupo ? 'El club en números' : 'Tu cava en números'} />}
            </div>
          </section>

          {/* el resto, en bandas que alternan colores; un bloque sin nada no lleva banda */}
          {[
            !vacia && { k: '2', nodo: bloqueMiCava },
            !vacia && (cons.total > 0 || !!juntada) && { k: '3', nodo: bloqueConsumos },
            // una cava sin compra mensual no tiene la sección Compras (ni la tarjeta azul ni "Estamos eligiendo…")
            !esperandoDatos && !soloCatalogo && (comprasTotal > 0 && !vacia || cajaCompras) && { k: '4', nodo: bloqueCompras },
            !esperandoDatos && !vacia && !!bloqueValor && { k: '5', nodo: bloqueValor },
            // la línea del dólar, una sola vez, debajo del último bloque: sólo si la pantalla muestra algún monto (la cuota de la ficha,
            // la caja de Compras o la tarjeta de Valor)
            montos.estado === 'listo' && ((!!cuotaFicha && apiEstado !== 'cargando') || cajaCompras || (!vacia && !!bloqueValor && !sinCompras)) && { k: 'dolar', nodo: <LineaDolar /> },
          ].filter((x): x is { k: string; nodo: React.ReactElement } => !!x).map((x, i) => (
            <section key={x.k} className={'banda ' + (x.k === 'dolar' ? 'inicio-dolar ' : '') + (i % 2 === 0 ? 'banda-b' : 'banda-a')} data-banda={x.k}>
              <div className="banda-in">{x.nodo}</div>
            </section>
          ))}
        </div>

        {barra}
        {hojaCavasNodo}
        {hojasJt}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // TU PLAN (#plan): sólo con sesión; la barra de abajo queda en la pantalla de donde se vino
  // ─────────────────────────────────────────────────────────────────
  if (section === 'plan') {
    const vieneDeClub = desdePlan?.s === 'compras' && desdePlan.detalle === 'club';
    return (
      <div className="club-root tablero-app" ref={rootRef} data-pantalla="plan">
        {SVG_SYMBOLS}
        {header}
        {ses.sesion
          ? <PantallaTuPlan l={tuPlan.l} error={tuPlan.error} pedir={tuPlan.pedir} deClub={vieneDeClub}
              onVolver={() => (desdePlan ? goSection(desdePlan.s, desdePlan.detalle) : goSection(''))}
              onVolverClub={() => goSection('compras', 'club')}
              cavaSel={ses.cavaId ?? null} onAdminCava={id => { window.location.hash = 'admin/' + id; }}
              panel={pp => <PanelDetalle clave={pp.clave} titulo={pp.titulo} subtitulo={pp.subtitulo} cajas={pp.cajas} lineas={pp.lineas} cuerpo={pp.cuerpo} onClose={pp.onClose} />} />
          : ses.listo ? <div className="tshell"><div className="tpanel"><EstadoVacio /></div></div> : null}
        {barra}
        {hojaCavasNodo}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // VALOR DE LA CAVA (bloqueada en el demo). Una sección más: la cabecera de la app con el menú (desktop) y la barra de abajo (celular).
  // ─────────────────────────────────────────────────────────────────
  if (section === 'valor') {
    return (
      <div className="club-root tablero-app" ref={rootRef} data-pantalla="valor">
        {SVG_SYMBOLS}
        {header}
        <PantallaValor nombre={cavaAct ? nombreCava(cavaAct) : profile.nombre}
          afuera={ses.sesion && !esGrupo ? (ori?.enGuardaAfuera ?? 0) : 0}
          comprasClub={apiEstado === 'listo' ? comprasTotal : null} mesesCompras={comprasMeses.length}
          afueraTodas={ori?.enGuardaAfuera ?? 0} mes={mesArranque} />
        {barra}
        {hojaCavasNodo}
      </div>
    );
  }

  // Dentro de una sección de Mi cava el root lleva su color (--sec-c); el CSS lo vuelca sobre el acento de toda la pantalla.
  const atribSec = EN_MI_CAVA.has(section)
    ? { 'data-sec': section, style: { '--sec-c': COLOR_SEC[section as keyof typeof COLOR_SEC] } as React.CSSProperties }
    : {};

  // Cava sin botellas: cada sección (menos Compras, que tiene sus cuotas) muestra un estado vacío amable. En una cava individual
  // (con sesión), Mi cava y Consumos se arman igual: la muestra de Mi cava y la tarjeta vacía de Consumos.
  const vaciaIndividual = vacia && !esGrupo && !!ses.sesion && (section === 'cava' || section === 'consumos');
  if (vacia && section !== 'compras' && !vaciaIndividual) {
    return (
      <div className="club-root tablero-app" ref={rootRef} data-pantalla={section} {...atribSec}>
        {SVG_SYMBOLS}
        {header}
        {secBar}
        <div className="tshell"><div className="tpanel"><EstadoVacio /></div></div>
        {barra}
        {hojaCavasNodo}
        {hojasJt}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // SECCIONES
  // ─────────────────────────────────────────────────────────────────
  return (
    <div className="club-root tablero-app" ref={rootRef} data-pantalla={section || 'inicio'} {...atribSec}>
      {SVG_SYMBOLS}
      {header}
      {secBar}
      <div className={'tshell' + (deslizo ? ` sw-${deslizo}` : '')}>

        {/* ── MI CAVA ── */}
        {/* la sección no repite el título "Mi cava" (ya está marcado en la barra); debajo de la grilla, los banners del sommelier (sólo socios) */}
        {section === 'cava' && (
          <div className="bloque bloque-cava-sec" data-bloque="cava">
            {/* cava personal: su dueño (nadie más, tampoco un Admin que mira otra cava) carga botellas acá, como "+ Abrir botella" en Consumos */}
            {jt.datos?.individual && jt.datos.esDueno && (
              <div className="cs-cab" data-cava="cargar"><span /><button type="button" className="jt-armar cs-cab-btn" data-jt="cargar-botella" onClick={() => setHojaJt({ tipo: 'cargar' })}>+ Cargar botella</button></div>
            )}
            {vacia ? muestraMiCava : gridMiCava}
            {/* el sommelier, desde 10 botellas en guarda; "¿Subimos tu presupuesto?", sólo si ya hay compras del club */}
            {ses.sesion && !!ses.cavaId && apiEstado === 'listo' && !!apiData && montos.estado !== 'cargando' && enGuardaTotal >= 10 && (
              <Sommelier datos={apiData} cavaId={ses.cavaId}
                individualConCuota={!!cavaAct && !esGrupal(cavaAct) && montos.estado === 'listo' && montos.datos.informe.presupuestoMes != null && comprasTotal > 0} />
            )}
          </div>
        )}

        {/* ── COMPRAS ── */}
        {section === 'compras' && (() => {
          const otrasTotal = otrasEntradas.reduce((s, c) => s + c.botellas, 0);
          const ci = montos.estado === 'listo' ? montos.datos.compras : undefined;
          const tieneCuota = montos.estado === 'listo' && montos.datos.informe.presupuestoMes != null;
          // el aviso de arriba: sólo socios logueados con los datos de la cava
          const avisoC = ses.sesion && !!ses.cavaId && apiEstado === 'listo' && montos.estado === 'listo'
            ? avisoCompras(comprasMeses[0], montos.datos.informe.mesEnCurso, comprasMeses) : null;
          const hayUltimo = !!ci && ci.ultimas.length > 0;
          const enCava = !!avisoC?.vino && avisoC.anada != null && rows.some(r => r.vino.toLowerCase() === avisoC.vino!.toLowerCase() && r.an === avisoC.anada);
          const botonC = !avisoC ? undefined : avisoC.caso !== 'ingreso' && enCava ? 'Ver el vino' : hayUltimo ? 'Ver cuáles' : undefined;
          // #compras/club: la pantalla de la cava del club (sólo si está activa para esta cava; si no, Compras de siempre)
          if (ruta.detalle === 'club' && club.l) return (
            <PantallaCavaClub l={club.l} accion={club.accion} onVolver={() => goSection('compras')} onPlan={abrirPlan}
              panel={pp => <PanelDetalle clave={pp.clave} titulo={pp.titulo} subtitulo={pp.subtitulo} cajas={pp.cajas} lineas={pp.lineas} cuerpo={pp.cuerpo} onClose={pp.onClose} />} />
          );
          return (
            <>
              {avisoC && !avCerrado(avisoC.clave) && avisoC.caso === 'escaso' && (
                <AvisoEscaso a={avisoC}
                  enCava={(vino, anada) => anada != null && rows.some(r => r.vino.toLowerCase() === vino.toLowerCase() && r.an === anada)}
                  onAbrir={(vino, anada) => { avCerrar(avisoC.clave); abrirFichaCol(vino, anada as number); }}
                  onCerrar={() => avCerrar(avisoC.clave)} />
              )}
              {avisoC && !avCerrado(avisoC.clave) && avisoC.caso !== 'escaso' && (
                <AvisoSeccion a={{ rotulo: 'COMPRAS DEL CLUB', titulo: avisoC.titulo, texto: avisoC.texto, boton: botonC, dato: 'compras' }}
                  onBoton={botonC ? () => {
                    avCerrar(avisoC.clave);
                    if (botonC === 'Ver el vino') abrirFichaCol(avisoC.vino as string, avisoC.anada as number);
                    else document.querySelector('[data-cm="ultimo"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  } : undefined}
                  onCerrar={() => avCerrar(avisoC.clave)} />
              )}

              {/* la cava del club: la entrada (antes de la tarjeta del mes); en solo catálogo reemplaza a la invitación, que pasa adentro */}
              {club.l && <EntradaCavaClub l={club.l} onEntrar={() => goSection('compras', 'club')} />}
              {/* solo catálogo: la invitación a que el club compre (y, abajo, la línea del dólar) */}
              {ci && soloCatalogo && !club.l && <InvitacionClub dolar={mt?.dolar?.valor ?? null} onEmpezar={cavaAct && cavaAct.propia && !esGrupal(cavaAct) ? abrirPlan : undefined} />}
              {ci && soloCatalogo ? null : ci ? (
                <>
                  {tieneCuota && ci.meses.length > 0 && <TarjetaMeses meses={ci.meses}
                    textoEligiendo={asignaHasta10(club.l) ? 'Asigná tus vinos hasta el 10. Lo que no asignes, lo elige el club.' : undefined} />}
                  {tieneCuota && ci.cuotas && <BloqueCuotas c={ci.cuotas} grupal={esGrupal(montos.datos.cava)} />}
                  <LoUltimoQueEntro ultimas={ci.ultimas} onVer={() => goSection('cava')} />
                </>
              ) : (
                <div className="tpanel"><BloqueMontos /></div>
              )}

              {comprasMeses.length > 0 && (
                <div className={'tpanel' + (ci ? ' mpm-banda' : '')} data-cm="mes-por-mes">
                  <h3>{ci ? 'Mes por mes' : <>Compras del club <span>tocá un mes para ver las etiquetas</span></>}</h3>
                  {ci
                    ? <MesPorMesAnual meses={comprasMeses} montoPorMes={montos.estado === 'listo' ? montos.datos.informe.comprasPorMes : undefined} filasMes={ci.filasMes} />
                    : <AcordeonMeses meses={comprasMeses} montoPorMes={montos.estado === 'listo' ? montos.datos.informe.comprasPorMes : undefined} />}
                </div>
              )}

              {/* regalos y aportes: sólo en cavas grupales (en una individual, lo que trae el socio está en Mi cava) */}
              {ci && esGrupo && <RegalosYAportes items={ci.regalos} onCargar={jt.datos && !jt.datos.individual && jt.datos.puedeArmar ? () => setHojaJt({ tipo: 'cargar' }) : undefined} />}
              {/* la línea del dólar, una sola vez, al final de toda la pantalla */}
              {ci && <LineaDolar />}
              {vacia && !tieneCuota && !soloCatalogo && <div className="tpanel"><EstadoVacio /></div>}

              {!ci && otrasTotal > 0 && (
                <div className="tpanel" data-panel="otras">
                  <h3>
                    Regalos y aportes
                    <span>{fmtN(otrasTotal)} {plural(otrasTotal, 'botella', 'botellas')}</span>
                  </h3>
                  <AcordeonMeses meses={otrasEntradas} />
                </div>
              )}
            </>
          );
        })()}

        {/* ── CEPAS Y ESTILOS ── */}
        {section === 'cepas' && (() => {
          const C = apiData?.cepas;
          if (!C) return <div className="tpanel"><h3>Cepas y estilos</h3><p className="ahint">Cargando…</p></div>;

          const enGuarda = C.lista.filter(c => c.enGuarda > 0);
          const hayAbiertas = C.tipo.abiertas.total > 0;
          // ¿Se guarda o se toma?: mínimo de datos para que el bloque diga algo
          const conTotal = C.lista
            .map(c => ({ ...c, total: c.enGuarda + c.abiertas }))
            .filter(c => c.total > 0)
            .sort((a, b) => b.total - a.total);
          const mostrarEspejo = C.tipo.abiertas.total >= 5
            && conTotal.filter(c => c.total >= 3).length >= 2;
          const espejo = conTotal.slice(0, 10);

          const abrir = (nombre: string) => {
            setCepaSel(s => (s === nombre ? null : nombre));
          };
          const sel = cepaSel ? (C.lista.find(c => c.nombre === cepaSel) ?? null) : null;

          return (
            <>
              <Cabecera id="cepas" color={COLOR_SEC.cepas} numero={fmtN(C.compradas)} unidad={plural(C.compradas, 'cepa', 'cepas')}
                sub={`compradas${C.anioPrimeraCompra ? ` desde ${C.anioPrimeraCompra}` : ''}`}
                datos={[
                  { n: fmtN(C.enGuarda), l: 'Cepas en guarda', id: 'en-guarda' },
                  ...(hayAbiertas ? [{ n: fmtN(C.probadas), l: 'Cepas probadas', id: 'probadas' }] : []),
                  ...(C.masGuardada ? [{ n: C.masGuardada.cepa, l: `La más guardada · ${fmtN(C.masGuardada.botellas)}`, id: 'top' }] : []),
                ]} />

              {/* tipo de vino: barras partidas */}
              {C.tipo.enGuarda.total > 0 && (
                <div className="tpanel">
                  <h3>Tipo de vino</h3>
                  <div className="tp-wrap">
                    <BarraTipo rotulo="En guarda" comp={C.tipo.enGuarda} />
                    {hayAbiertas && <BarraTipo rotulo="Abiertas" comp={C.tipo.abiertas} />}
                  </div>
                </div>
              )}

              {/* mosaico de cepas */}
              {enGuarda.length > 0 && (
                <div className="tpanel">
                  <h3>Cepas en guarda <span>tocá una para ver su ficha</span></h3>
                  <MosaicoCepas items={enGuarda.map(c => ({ nombre: c.nombre, color: c.color, valor: c.enGuarda }))} sel={cepaSel} onPick={abrir} />

                  {sel && <FichaCepaPanel cepa={sel} onClose={() => setCepaSel(null)} />}
                </div>
              )}

              {/* ¿se guarda o se toma? */}
              {mostrarEspejo && (
                <div className="tpanel">
                  <h3>¿Se guarda o se toma?</h3>
                  <EspejoFilas nombres
                    filas={espejo.map(c => ({
                      clave: c.nombre, rotulo: c.nombre, ab: c.abiertas, gu: c.enGuarda, color: c.color ?? COLOR_NEUTRO,
                    }))} />
                </div>
              )}
            </>
          );
        })()}

        {/* ── GEOGRAFÍA ── */}
        {section === 'geografia' && (
          apiData?.geografia
            ? <Geografia G={apiData.geografia} total={enGuardaTotal} fichaDe={fichaDe} />
            : <div className="tpanel"><h3>Geografía</h3><p className="ahint">{cava === 'grupal' ? 'Cargando…' : 'Disponible solo para la cava grupal.'}</p></div>
        )}

        {/* ── AÑADAS ── */}
        {section === 'anadas' && (() => {
          const A = apiData?.anadas;
          if (!A) return <div className="tpanel"><h3>Añadas</h3><p className="ahint">Cargando…</p></div>;

          const botConAnada = A.enGuarda.reduce((s, x) => s + x.botellas, 0);
          const masAntigua = A.enGuarda[0]?.an ?? null;
          const top = anadaTop(A);
          const cajas = A.enGuarda.length >= 2 && masAntigua != null && top;

          const tramos = apiData?.tramosEdad ?? [];
          const verTramos = botConAnada >= MIN_BOT_TRAMOS && edadGuarda != null;

          const filasEsp = filasEspejo(A);
          const abiertasConAnada = A.abiertas.reduce((s, x) => s + x.botellas, 0);
          const verEspejo = abiertasConAnada >= MIN_ABIERTAS_ESPEJO && filasEsp.length >= 2;

          const mapa = mapaCalor(A);
          const verMapa = mapa.cepas >= MIN_CEPAS_MAPA && mapa.epocasConDatos >= 2;

          const sin = A.sinAnada.espumantes + A.sinAnada.otras;
          const partes = [
            A.sinAnada.espumantes > 0 ? `${fmtN(A.sinAnada.espumantes)} ${plural(A.sinAnada.espumantes, 'espumante', 'espumantes')}` : null,
            A.sinAnada.otras > 0 ? `${fmtN(A.sinAnada.otras)} por completar` : null,
          ].filter(Boolean).join(' y ');

          // panel de un año: todo lo que está en guarda de esa añada, salvo "Abiertas"
          const panelAnio = (y: number) => {
            const et = A.etiquetas.filter(e => e.an === y)
              .sort((a, b) => b.botellas - a.botellas || a.vino.localeCompare(b.vino, 'es'));
            const enGuarda = et.reduce((s, e) => s + e.botellas, 0);
            const abiertas = A.abiertas.find(x => x.an === y)?.botellas ?? 0;
            const porCepa = new Map<string, number>();
            et.forEach(e => porCepa.set(e.cepa, (porCepa.get(e.cepa) ?? 0) + e.botellas));
            const cepasOrd = [...porCepa.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
            const bodegas = new Set(et.map(e => e.bodega)).size;
            const mejor = et.filter(e => e.vivino != null)
              .sort((a, b) => (b.vivino as number) - (a.vivino as number) || b.botellas - a.botellas)[0];
            const sub = [`${fmtN(NOW - y)} ${plural(NOW - y, 'año', 'años')}`,
              top && y === top.an ? 'la cosecha más guardada' : null,
              y === masAntigua ? 'la más antigua' : null].filter(Boolean).join(' · ');
            const lineas: React.ReactNode[] = [];
            if (mejor) lineas.push(<>Mejor puntaje Vivino: <b className="det-it">{fmtN(mejor.vivino as number, 1)}</b> · {mejor.vino}</>);
            if (cepasOrd.length) {
              const primeras = cepasOrd.slice(0, 4);
              lineas.push(
                <>
                  Cepas: {primeras.map(([c, n], i) => (
                    <Fragment key={c}>{i > 0 ? ' · ' : ''}<span className="det-it">{c} {fmtN(n)}</span></Fragment>
                  ))}
                  {cepasOrd.length > 4 && <> · <span className="det-it">{fmtN(cepasOrd.length - 4)} más</span></>}
                </>);
            }
            return (
              <PanelDetalle clave={String(y)} titulo={String(y)} subtitulo={sub}
                cajas={[
                  { n: fmtN(enGuarda), l: 'En guarda' },
                  { n: fmtN(abiertas), l: 'Abiertas' },
                  { n: fmtN(cepasOrd.length), l: 'Cepas' },
                  { n: fmtN(bodegas), l: 'Bodegas' },
                ]}
                lineas={lineas}
                etiquetas={et.map(e => ({ key: e.vino, vino: e.vino, bodega: e.bodega, botellas: e.botellas }))}
                ficha={e => fichaDe(e.vino, y, e.botellas)}
                onClose={() => setAnioSel(null)} />
            );
          };

          return (
            <div className="an-sec">
              <Cabecera id="anadas" color={COLOR_SEC.anadas}
                numero={botConAnada > 0 && edadGuarda != null ? fmtN(edadGuarda, 1) : undefined} unidad="años"
                sub={`edad promedio · añada ${anadaProm ?? '—'}`}
                datos={cajas && top ? [
                  { n: String(masAntigua), l: 'La más antigua', id: 'antigua' },
                  { n: fmtN(A.enGuarda.length), l: 'Cosechas distintas', id: 'cosechas' },
                  { n: String(top.an), l: `La más guardada · ${fmtN(top.botellas)}`, id: 'top' },
                ] : []} />

              {A.enGuarda.length > 0 && (
                <div className="tpanel">
                  <h3>Añadas en guarda, año por año <span>tocá un año</span></h3>
                  <AnadasBarras A={A} activa={anioSel}
                    onPick={y => setAnioSel(anioSel === y ? null : y)} />
                  {anioSel != null && panelAnio(anioSel)}
                </div>
              )}

              {verTramos && edadGuarda != null && (
                <div className="tpanel">
                  <h3>¿Cuánto tiempo tiene tu cava? <span>{fmtN(botConAnada)} con añada</span></h3>
                  <AnadasTramos tramos={tramos} />
                </div>
              )}

              {verEspejo && (
                <div className="tpanel">
                  <h3>¿Se guarda o se toma? <span>añadas agrupadas cada 5 años</span></h3>
                  <EspejoFilas filas={filasEsp.map(f => ({ ...f, clave: f.rotulo }))} />
                </div>
              )}

              {verMapa && (
                <div className="tpanel">
                  <h3>Cepas y épocas <span>en guarda</span></h3>
                  <AnadasMapa m={mapa} />
                </div>
              )}

              {A.veteranas.length > 0 && (
                <div className="tpanel">
                  <h3>Las veteranas <span>las más viejas en guarda</span></h3>
                  <Podio
                    items={A.veteranas.map(v => {
                      const edad = `${fmtN(NOW - v.anada)} ${plural(NOW - v.anada, 'año', 'años')}`;
                      const bot = `${fmtN(v.botellas)} ${plural(v.botellas, 'botella', 'botellas')}`;
                      return {
                        key: `${v.vino}|${v.anada}`, grande: String(v.anada), titulo: v.vino, sub: v.bodega,
                        meta: [edad, bot], filaSub: `${v.bodega} · ${bot}`, filaDer: `${v.anada} · ${edad}`,
                      };
                    })}
                    colores={PODIO_VETERANAS.colores} alturas={PODIO_VETERANAS.alturas}
                    abierto={vetAbierta}
                    onPick={k => setVetAbierta(vetAbierta === k ? null : k)}
                    ficha={k => {
                      const v = A.veteranas.find(x => `${x.vino}|${x.anada}` === k);
                      return v ? fichaDe(v.vino, v.anada, v.botellas) : null;
                    }} />
                </div>
              )}

              {sin > 0 && (
                <p className="ahint an-nota">
                  {fmtN(sin)} {plural(sin, 'botella', 'botellas')} sin añada{partes ? ` (${partes})` : ''}
                </p>
              )}
            </div>
          );
        })()}

        {/* ── CALIDAD ── */}
        {section === 'calidad' && (() => {
          const Q = apiData?.calidad;
          if (!Q) return <div className="tpanel"><h3>Calidad</h3><p className="ahint">Cargando…</p></div>;

          const verMedidor = Q.puntuadas >= MIN_PUNT_MEDIDOR && promedioVivino != null;
          const verCajas = Q.puntuadas >= MIN_PUNT_TRAMOS;
          const pct40 = Q.puntuadas ? Math.round(Q.con40 / Q.puntuadas * 100) : 0;
          const barras = Q.puntuadas >= MIN_PUNT_BARRAS ? barrasPuntaje(Q.porDecima) : [];
          const barra = barras.find(b => b.key === calBarra) ?? null;

          const ic = Q.iconos;
          const iconosVino = agruparIconos(ic.lista);
          const filaIcono = (g: IconoVino) => ({
            key: g.key, vino: g.vino, anada: g.anada, anTxt: g.anTxt, bot: g.botellas, dato: g.vivino != null ? fmtN(g.vivino, 1) : '—',
          });
          const calEscritorio = calAncho >= 640;
          const verPodio = Q.podio.length > 0;
          const claveVino = (e: { vino: string; anada: number | null }) => `${e.vino}|${e.anada ?? 'nv'}`;
          const fichaClave = (lista: { vino: string; anada: number | null; botellas: number }[]) => (k: string) => {
            const e = lista.find(x => claveVino(x) === k);
            return e ? fichaDe(e.vino, e.anada, e.botellas) : null;
          };

          return (
            <div className="cal-wrap" ref={calRef}><div className="cal-sec">
              <Cabecera id="calidad" color={COLOR_SEC.calidad}
                izquierda={verMedidor ? (
                  calEscritorio ? (
                    <div className="cab-cal cab-cal-esc">
                      <MedidorCompacto promedio={promedioVivino as number} ancho={150} />
                      <div className="cab-cal-txt">
                        <div className="cab-cal-n" data-prom={promedioVivino as number}>{fmtN(promedioVivino as number, 1)}</div>
                        <LogoVivino alto={13} />
                        <div className="cab-cal-s">{fmtN(Q.puntuadas)} {plural(Q.puntuadas, 'botella puntuada', 'botellas puntuadas')}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="cab-cal cab-cal-mov">
                      <div className="cab-med" style={{ width: 124 }}>
                        <MedidorCompacto promedio={promedioVivino as number} ancho={124} />
                        <div className="cab-cal-n" data-prom={promedioVivino as number} style={{ top: centroYMedidorCompacto(124) - 40 }}>{fmtN(promedioVivino as number, 1)}</div>
                      </div>
                      <LogoVivino alto={11} />
                      <div className="cab-cal-s">{fmtN(Q.puntuadas)} {plural(Q.puntuadas, 'puntuada', 'puntuadas')}</div>
                    </div>
                  )
                ) : undefined}
                datos={verCajas && Q.mejor ? [
                  { n: `${fmtN(pct40)}%`, l: 'Con 4,0 o más', id: 'con40' },
                  { n: fmtN(Q.con45), l: 'Con 4,5 o más', id: 'con45' },
                  { n: fmtN(Q.mejor.vivino, 1), l: `Mejor puntaje · ${fmtN(Q.mejor.botellas)} ${plural(Q.mejor.botellas, 'bot.', 'bot.')}`, id: 'mejor' },
                ] : []} />

              {barras.length > 0 && (
                <div className="tpanel">
                  <h3>Puntaje por puntaje <span>botellas en guarda · tocá un puntaje</span></h3>
                  <PuntajeBarras barras={barras} activa={calBarra}
                    onPick={k => setCalBarra(calBarra === k ? null : k)} />
                  {barra && <PanelPuntaje barra={barra} onClose={() => setCalBarra(null)} ficha={fichaClave(barra.vinos)} />}
                </div>
              )}

              {ic.botellas >= MIN_ICONOS && (
                <div className="tpanel">
                  <h3>Íconos de tu cava <span>las etiquetas tope de gama de cada bodega</span></h3>
                  <div className="ic-cols">
                  <div className="ic-izq">
                    <div className="ic-big">
                      <b>{fmtN(ic.botellas)}</b>
                      <span>de {fmtN(ic.total)} {plural(ic.total, 'botella', 'botellas')} · {fmtN(ic.pct)}%</span>
                    </div>
                    <CavaCasilleros total={ic.total} destacadas={ic.botellas} cols={calEscritorio ? 8 : 10} filas={calEscritorio ? 5 : 4} />
                  </div>
                  <div className="ic-caja">
                    <div className="ic-caja-t">Los íconos <span>de mayor a menor puntaje</span></div>
                    <ListaCompacta
                      filas={iconosVino.map(filaIcono)}
                      verLabel={`Ver las ${fmtN(ic.botellas)} ${plural(ic.botellas, 'botella', 'botellas')}`}
                      externo={calEscritorio ? { abierto: icTodos, alternar: () => setIcTodos(v => !v) } : undefined}
                      ficha={fichaClave(ic.lista)} />
                  </div>
                  </div>
                  {/* escritorio: el resto de la lista se abre debajo, a todo el ancho de la tarjeta; la columna de la derecha no se estira */}
                  {calEscritorio && icTodos && iconosVino.length > FILAS_COMPACTA && (
                    <div className="ic-caja ic-todos">
                      <ListaCompacta sinLimite
                        filas={iconosVino.slice(FILAS_COMPACTA).map(filaIcono)}
                        verLabel="" ficha={fichaClave(ic.lista)} />
                    </div>
                  )}
                </div>
              )}

              {verPodio && (
                <div className="tpanel">
                  <h3>El podio <span>los mejor puntuados en guarda</span></h3>
                  <Podio
                    items={Q.podio.map(e => ({
                      key: claveVino(e), grande: fmtN(e.vivino, 1), titulo: e.vino, sub: String(e.anada ?? 'N/V'),
                      extra: String(e.anada ?? 'N/V'), filaSub: '', filaDer: fmtN(e.vivino, 1),
                      // sin votos cargados no se muestra nada (ni "0")
                      meta: e.valoraciones ? [`${fmtN(e.valoraciones)} ${plural(e.valoraciones, 'voto', 'votos')}`] : [],
                      filaVotos: e.valoraciones ? `${fmtN(e.valoraciones)} v.` : undefined,
                    }))}
                    colores={PODIO_CALIDAD.colores} alturas={PODIO_CALIDAD.alturas} grandeAbajo medallas
                    abierto={calPodio} onPick={k => setCalPodio(calPodio === k ? null : k)}
                    ficha={fichaClave(Q.podio)} />
                </div>
              )}

              {Q.sinPuntaje > 0 && (
                <p className="ahint an-nota">
                  {fmtN(Q.sinPuntaje)} {plural(Q.sinPuntaje, 'botella', 'botellas')} sin puntaje Vivino
                </p>
              )}
            </div></div>
          );
        })()}

        {/* ── CONSUMOS ── */}
        {section === 'consumos' && (
          <Consumos datos={apiData?.consumos} cargando={cargando} esGrupo={esGrupo} cepas={apiData?.cepas} abrirFicha={abrirFichaCol} montos={montos} enGuarda={ori?.enGuarda ?? enGuardaTotal} ritmo={apiData?.ritmo}
            priv={jt.datos} acc={accJt} foco={focoJt} armar={armarJuntada} abrirBotella={() => setHojaJt({ tipo: 'abrir' })} />
        )}

        {/* ── COLECCIONES ── */}
        {section === 'colecciones' && (() => {
          const C = apiData?.colecciones;
          if (!C) return <div className="tpanel"><h3>Colecciones</h3><p className="ahint">Cargando…</p></div>;
          const nV = C.verticales.length, nH = C.horizontales.length;
          return (
            <div className="col-sec">
              <Cabecera id="colecciones" color={COLOR_SEC.colecciones}
                numero={fmtN(nV + nH)} unidad={plural(nV + nH, 'colección', 'colecciones')} sub="en guarda"
                datos={[
                  { n: fmtN(nV), l: plural(nV, 'Vertical', 'Verticales'), id: 'verticales' },
                  { n: fmtN(nH), l: plural(nH, 'Horizontal', 'Horizontales'), id: 'horizontales' },
                ]} />
              {nV + nH === 0 && (
                <div className="tpanel" data-col="vacio">
                  <p className="ahint">Todavía no hay colecciones. Una colección vertical es el mismo vino en 3 o más añadas; una horizontal, 3 o más vinos de la misma línea y añada.</p>
                </div>
              )}
              <BloqueVerticales lista={C.verticales} onFicha={abrirFichaCol} />
              <BloqueHorizontales lista={C.horizontales} onFicha={abrirFichaCol} />
            </div>
          );
        })()}

        {/* ── CATÁLOGO ── */}
        {section === 'catalogo' && (
          cargando
            ? <div className="tpanel"><h3>Catálogo</h3><p className="ahint">Cargando…</p></div>
            : <>
              {cabCatalogo}
              <ListaBotellas key={cava} rows={rows} cons={cons} cepas={apiData?.cepas?.lista} modo="seccion" sinEncabezado
                consultaInicial={hashQuery} sincronizarHash={isStandalone && cava === 'grupal'}
                valores={valoresBotella} posiciones={montos.estado === 'listo' ? montos.datos.posiciones : undefined} valoresEstado={montos.estado === 'listo' ? 'listo' : montos.estado === 'cargando' ? 'cargando' : undefined} fueraDelClub={montos.estado === 'listo' ? montos.datos.fueraDelClub : undefined}
                onMarcarAbierta={jt.datos?.esDueno ? (vino, an) => { const b = jt.datos?.guarda.find(x => x.vino === vino && x.anada === an); setHojaJt({ tipo: 'abrir', inicial: b?.id ?? null }); } : undefined} />
            </>
        )}
      </div>

      {barra}
      {hojaCavasNodo}

      {hojasJt}
      {deshacerJt && <AvisoDeshacer consumo={deshacerJt} onDeshecho={recargarTodo} onPuntuar={() => { setPuntuarPend(deshacerJt); setDeshacerJt(null); }} onFin={() => setDeshacerJt(null)} />}

      {fichaCol && (
        <HojaFicha rows={rows} cons={cons} cepas={apiData?.cepas?.lista} vino={fichaCol.vino} anada={fichaCol.an} onCerrar={() => setFichaCol(null)}
          valores={valoresBotella} posiciones={montos.estado === 'listo' ? montos.datos.posiciones : undefined} valoresEstado={montos.estado === 'listo' ? 'listo' : montos.estado === 'cargando' ? 'cargando' : undefined} fueraDelClub={montos.estado === 'listo' ? montos.datos.fueraDelClub : undefined} />
      )}


    </div>
  );
}
