// Cava del club (parte 1): la vidriera de vinos del mes para el socio. Asignar (con la cuota, del 1 a las 20 h al 10) o Comprar aparte
// (hasta fin de mes, se paga con la cuota del mes siguiente). Todo lo que se ve sale de /api/montos?accion=cava-club (api/_lib/cava-club.ts):
// la ventana, el plan, los precios, el disponible y lo que ya eligió la persona. El servidor valida cada +1 / −1; acá sólo se muestra.
// Mientras no haya productos visibles (o la cava no esté habilitada) la lectura viene "inactiva" y no se ve nada de esto.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EVT_PLAN, formatPesos, recargarMontos, type ComprasMes } from './montos';
import { MessageCircle } from 'lucide-react';
import { BarraAsignado, pesosCentena } from './Compras';
import './cava-club.css';

export type Plan = 'Reserva' | 'Gran Reserva';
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
  plan: Plan | null; precio: Plan | null; prioridad: boolean;   // plan propio · con qué plan compra (null = sugerido) · las 48 h en los escasos
  cuentaMes: ComprasMes | null; queda: number | null;
  productos: ProductoClub[]; mias: MiaClub[];
};
export type ClubActiva = Extract<LecturaClub, { activa: true }>;
type Tipo = 'asignar' | 'comprar';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = (ym: string) => MESES[(Number(ym.slice(5, 7)) || 1) - 1];
const numMes = (ym: string) => Number(ym.slice(5, 7)) || 1;
const $ = (n: number) => formatPesos(Math.round(n));
const vinos = (n: number) => `${n} ${n === 1 ? 'vino' : 'vinos'}`;
const viv = (v: number) => v.toFixed(1).replace('.', ',');

// ── la lectura y las acciones ──
export function useCavaClub(cavaId: string | null) {
  const [r, setR] = useState<{ cava: string; l: LecturaClub } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  // con un cambio de plan (Tu plan), los precios se vuelven a pedir sin recargar la página
  useEffect(() => { const f = () => setVuelta(v => v + 1); window.addEventListener(EVT_PLAN, f); return () => window.removeEventListener(EVT_PLAN, f); }, []);
  useEffect(() => {
    if (!cavaId) return;
    let vivo = true;
    fetch(`/api/montos?accion=cava-club&cava=${encodeURIComponent(cavaId)}`, { credentials: 'same-origin' })
      .then(x => (x.ok ? x.json() : Promise.reject(new Error(String(x.status)))))
      .then(d => { if (vivo) setR({ cava: cavaId, l: d && d.activa === true && Array.isArray(d.productos) ? d : { activa: false } }); })
      .catch(() => { if (vivo) setR({ cava: cavaId, l: { activa: false } }); });
    return () => { vivo = false; };
  }, [cavaId, vuelta]);
  // +1 / −1: devuelve null si salió bien o el texto del rechazo (y vuelve a leer, por si cambió el stock)
  const accion = useCallback(async (producto: string, tipo: Tipo, delta: 1 | -1): Promise<string | null> => {
    if (!cavaId) return 'Falta la cava.';
    try {
      const x = await fetch('/api/montos?accion=cava-club', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cava: cavaId, producto, tipo, delta }) });
      const d = await x.json().catch(() => ({}));
      if (!x.ok) { setVuelta(v => v + 1); return String(d?.error ?? 'No pudimos guardar. Probá de nuevo.'); }
      setR({ cava: cavaId, l: d?.activa === true ? d : { activa: false } });
      if (tipo === 'asignar') recargarMontos();   // la tarjeta del mes suma lo asignado
      return null;
    } catch { return 'No pudimos guardar. Probá de nuevo.'; }
  }, [cavaId]);
  const l = cavaId && r && r.cava === cavaId ? r.l : null;
  return { l: l && l.activa ? l : null, accion };
}

// ── la entrada, en Compras ──
export function EntradaCavaClub({ l, onEntrar }: { l: ClubActiva; onEntrar: () => void }) {
  const mes = nombreMes(l.mes);
  const [t, x] = !l.abierta
    ? [l.modo === 'cuota' && l.cuentaMes ? `Elegí tus vinos de ${mes}.` : 'Comprá vinos para tu cava.', 'La cava del club abre hoy a las 20 h.']
    : l.asignar ? [`Elegí tus vinos de ${mes}.`, 'Tenés tiempo hasta el 10. Si no, los elegimos por vos.']
    : ['Comprá vinos para tu cava.', `Lo que compres se paga en ${nombreMes(l.mesSig)}.`];
  return (
    <div className="vi-gr ccl-entrada" data-ccl="entrada">
      <div className="vi-gr-izq">
        <h3 className="ccl-ent-t">{t}</h3>
        <p className="ccl-ent-x">{x}</p>
      </div>
      <div className="vi-gr-acc">
        <button type="button" className="vi-gr-btn ccl-ent-btn" data-ccl="entrar" onClick={onEntrar}>Entrar a la cava del club</button>
      </div>
    </div>
  );
}
// "Asigná tus vinos hasta el 10…": la tarjeta del mes, con cuota, del 1 al 10
export const asignaHasta10 = (l: ClubActiva | null) => !!l && l.modo === 'cuota' && !!l.cuentaMes && l.dia <= 10;
// el aviso del Inicio: del 1 (20 h) al 10, con cuota y algo de cuota sin asignar
export const avisoInicioClub = (l: ClubActiva | null) => !!l && l.asignar && (l.queda ?? 0) > 0;

// ── la pantalla ──
type Panel = (p: { clave: string; titulo: string; subtitulo: string; cajas: { n: string; l: string }[]; lineas: ReactNode[]; cuerpo?: ReactNode; onClose: () => void }) => ReactNode;
// onPlan: abre Tu plan (#plan), donde se sube el plan ("Pagá $X menos…", los escasos bloqueados y "Quiero empezar")
export function PantallaCavaClub({ l, accion, onVolver, panel, onPlan }: {
  l: ClubActiva; accion: (producto: string, tipo: Tipo, delta: 1 | -1) => Promise<string | null>; onVolver: () => void; panel: Panel; onPlan: () => void;
}) {
  const conCuota = l.modo === 'cuota';
  // Asignar se puede elegir del 1 al 10 (antes de las 20 h del 1 se ve, con los botones apagados); desde el 11 queda con candado
  const asignarVivo = conCuota && !!l.cuentaMes && (l.asignar || (!l.abierta && l.dia === 1));
  const [modoSel, setModo] = useState<Tipo>(asignarVivo ? 'asignar' : 'comprar');
  const modo: Tipo = asignarVivo ? modoSel : 'comprar';
  const [chip, setChip] = useState<'todos' | 'tintos' | 'blancos' | 'nuevos' | 'anejos'>('todos');
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const timers = useRef<Record<string, number>>({});
  useEffect(() => () => { for (const t of Object.values(timers.current)) window.clearTimeout(t); }, []);
  const mes = nombreMes(l.mes), sig = nombreMes(l.mesSig), nSig = numMes(l.mesSig);
  const excl = l.dia < 3 || (l.dia === 3 && l.hora < 20);   // las 48 h de Gran Reserva en los escasos

  const hacer = async (p: ProductoClub, tipo: Tipo, delta: 1 | -1) => {
    if (ocupado) return;
    setOcupado(p.id);
    const err = await accion(p.id, tipo, delta);
    setOcupado(null);
    if (err) {
      setErrores(e => ({ ...e, [p.id]: err }));
      window.clearTimeout(timers.current[p.id]);
      timers.current[p.id] = window.setTimeout(() => setErrores(e => { const n = { ...e }; delete n[p.id]; return n; }), 4000);
    }
  };

  const asignadas = l.mias.filter(m => m.tipo === 'asignada'), aparte = l.mias.filter(m => m.tipo === 'aparte');
  const cant = (xs: MiaClub[]) => xs.reduce((s, m) => s + m.cantidad, 0);
  const total = (xs: MiaClub[]) => xs.reduce((s, m) => s + m.cantidad * m.precio, 0);

  const escasos = l.productos.filter(p => p.escaso);
  const grilla = l.productos.filter(p => !p.escaso);
  const agotado = (p: ProductoClub) => p.disponible <= 0;
  const filtros = {
    todos: grilla, tintos: grilla.filter(p => p.tipo === 'Tinto'), blancos: grilla.filter(p => p.tipo === 'Blanco'),
    nuevos: grilla.filter(p => p.nuevo), anejos: grilla.filter(p => (p.anios ?? 0) >= 10),
  };
  const chips: { k: keyof typeof filtros; t: string }[] = [
    { k: 'todos', t: `Todos ${grilla.length}` }, { k: 'tintos', t: 'Tintos' }, { k: 'blancos', t: 'Blancos' },
    { k: 'nuevos', t: `Nuevos ${filtros.nuevos.length}` }, { k: 'anejos', t: 'Añejos' },
  ].filter(c => c.k === 'todos' || filtros[c.k as keyof typeof filtros].length > 0) as { k: keyof typeof filtros; t: string }[];
  const lista = useMemo(() => [...filtros[chip]].sort((a, b) =>
    Number(agotado(a)) - Number(agotado(b)) || Number(b.nuevo) - Number(a.nuevo) || a.vino.localeCompare(b.vino, 'es') || (a.anada ?? 0) - (b.anada ?? 0)),
  [l, chip]);   // eslint-disable-line react-hooks/exhaustive-deps

  // el botón (o el contador) de un producto, en el modo elegido
  const contador = (p: ProductoClub, n: number, tipo: Tipo, oscuro = false) => (
    <div className={'ccl-cont' + (oscuro ? ' osc' : '')} data-ccl="contador">
      <button type="button" aria-label="Uno menos" data-ccl="menos" disabled={!!ocupado} onClick={() => hacer(p, tipo, -1)}>−</button>
      <span><b>{n}</b> {tipo === 'asignar' ? (n === 1 ? 'asignada' : 'asignadas') : (n === 1 ? 'comprada' : 'compradas')}</span>
      <button type="button" aria-label="Uno más" data-ccl="mas" disabled={!!ocupado || p.disponible < 1 || (tipo === 'asignar' && (l.queda ?? 0) < p.precio)} onClick={() => hacer(p, tipo, 1)}>+</button>
    </div>
  );
  const accionDe = (p: ProductoClub, oscuro = false): ReactNode => {
    const btn = (texto: string, on?: () => void, dato = 'boton') => (
      <button type="button" className={oscuro ? 'vi-gr-btn ccl-btn-osc' : 'ccl-btn'} data-ccl={dato} disabled={!on || !!ocupado} onClick={on}>{texto}</button>
    );
    if (!l.abierta) return btn('Abre a las 20 h', undefined, 'abre');
    const n = modo === 'asignar' ? p.asignadas : p.compradas;
    const fijas = modo === 'comprar' && conCuota && !l.asignar && p.asignadas > 0
      ? <p className="ccl-fijas" data-ccl="fijas">✓ {p.asignadas} {p.asignadas === 1 ? 'asignada' : 'asignadas'}</p> : null;
    if (n > 0) return <>{fijas}{contador(p, n, modo, oscuro)}</>;
    if (agotado(p)) return <>{fijas}{btn('Agotado', undefined, 'agotado')}</>;
    if (modo === 'asignar' && (l.queda ?? 0) < p.precio) return (
      <>
        {btn('No te alcanza la cuota', undefined, 'no-alcanza')}
        <button type="button" className="ccl-a-comprar" data-ccl="a-comprar" onClick={() => setModo('comprar')}>Comprar ›</button>
      </>
    );
    return <>{fijas}{btn(modo === 'asignar' ? '+ Asignar' : '+ Comprar', () => hacer(p, modo, 1), modo)}</>;
  };
  const error = (p: ProductoClub) => errores[p.id] ? <div className="ccl-err" role="alert" data-ccl="error">{errores[p.id]}</div> : null;
  const quedan = (n: number) => (n === 1 ? 'Queda 1' : `Quedan ${n}`);

  // ── arriba: ‹ Compras y el switch ──
  const sw = conCuota && (
    <div className="ccl-switch" role="tablist" aria-label="Asignar o comprar" data-ccl="switch">
      <button type="button" role="tab" aria-selected={modo === 'asignar'} className={modo === 'asignar' ? 'on' : asignarVivo ? '' : 'cerrado'}
        disabled={!asignarVivo} data-ccl="sw-asignar" onClick={() => setModo('asignar')}>
        <b>{!asignarVivo && <svg className="lk" aria-hidden="true"><use href="#lock" /></svg>}Asignar</b>
        <small>{asignarVivo ? 'con tu cuota' : `vuelve el 1/${nSig}`}</small>
      </button>
      <button type="button" role="tab" aria-selected={modo === 'comprar'} className={modo === 'comprar' ? 'on' : ''} data-ccl="sw-comprar" onClick={() => setModo('comprar')}>
        <b>Comprar</b><small>se paga en {sig}</small>
      </button>
    </div>
  );

  // ── el recuadro de estado ──
  const c = l.cuentaMes;
  const cajaComprar = (
    <div className="tarjeta-clara ccl-estado ccl-comprar" data-ccl="estado-comprar">
      {conCuota ? <>
        <div className="ccl-rot"><span>PARA {sig.toUpperCase()}</span><em>se cobra el 1/{nSig}</em></div>
        <div className="ccl-num"><b data-ccl="total-aparte">{$(total(aparte))}</b><span>{vinos(cant(aparte))}, aparte de tu cuota</span></div>
        <p className="ccl-txt">Si no está pago el 10 de {sig}, vuelve a estar disponible. Hasta que lo pagás, no sale de la cava.</p>
      </> : <>
        <div className="ccl-rot"><span>COMPRÁS PARA TU CAVA</span></div>
        {cant(aparte) > 0 && <div className="ccl-num"><b data-ccl="total-aparte">{$(total(aparte))}</b><span>{vinos(cant(aparte))}</span></div>}
        <p className="ccl-txt">Lo que compres se paga en {sig}. Si no está pago el 10, vuelve a estar disponible.</p>
      </>}
    </div>
  );
  const estado = modo === 'asignar' && c ? (
    <div className="cm ccl-estado ccl-cuota" data-ccl="estado-asignar">
      <div className="ccl-rot"><span>TU CUOTA DE {mes.toUpperCase()}</span><em>hasta el 10</em></div>
      <div className="cm-num"><b data-ccl="queda">{pesosCentena(Math.max(0, c.queda))}</b><span>te quedan, de {pesosCentena(c.disponible)}</span></div>
      <BarraAsignado c={c} soloBarra />
      <p className="ccl-txt">Lo que no asignes, lo elige el club.</p>
    </div>
  ) : conCuota && c && l.abierta && !l.asignar ? (
    <>
      <div className="cm ccl-estado ccl-cuota" data-ccl="estado-cerrado">
        <div className="ccl-rot"><span>{mes.toUpperCase()}</span><em>cerró el 10</em></div>
        <div className="cm-num"><b>{$(total(asignadas))}</b><span>asignaste vos</span></div>
        <BarraAsignado c={c} soloBarra />
        <p className="ccl-txt">{c.queda > 0 ? `Con los ${pesosCentena(c.queda)} que quedan, el club elige tus vinos esta semana. ` : ''}Lo que compres ahora se paga en {sig}.</p>
      </div>
      {cant(aparte) > 0 && cajaComprar}
    </>
  ) : cajaComprar;

  // ── los escasos ──
  const tarjetaEscaso = (p: ProductoClub) => {
    const sinStock = agotado(p) && p.asignadas + p.compradas === 0;
    return (
      <div key={p.id} className="vi-gr ccl-esc" data-ccl-prod={p.id} data-ccl-escaso={p.bloqueado ? 'bloqueado' : sinStock ? 'agotado' : 'libre'}>
        {error(p)}
        <div className="ccl-esc-fila">
          <div className="ccl-esc-foto">{p.foto && <img src={p.foto} alt="" loading="lazy" />}</div>
          <div className="ccl-esc-cuerpo">
            <div className="ccl-esc-rot">
              <span className="vi-rot">{(p.anios ?? 0) >= 10 ? 'AÑEJO DEL MES' : 'ESCASO'}</span>
              {excl && <span className="ccl-gr48">GRAN RESERVA · 48 H</span>}
            </div>
            <h4 className="ccl-esc-t">{p.vino}</h4>
            <p className="ccl-esc-s">{[p.bodega, p.anios != null ? `${p.anios} ${p.anios === 1 ? 'año' : 'años'}` : '', p.vivino ? `★ ${viv(p.vivino)}` : ''].filter(Boolean).join(' · ')}</p>
            <div className={'ccl-esc-precio' + (sinStock ? ' off' : '')}>
              {l.precio && <s>{$(p.sugerido)}</s>}<b>{$(p.precio)}</b>{l.precio && p.pct > 0 && <span className="ccl-esc-pct">−{p.pct} %</span>}
            </div>
            {sinStock
              ? <p className="ccl-esc-agot" data-ccl="agotado"><b>AGOTADO</b> El próximo sale el 1 de {sig} a las 20 h.</p>
              : <p className="ccl-esc-quedan">{quedan(Math.max(0, p.disponible))}</p>}
          </div>
        </div>
        {!sinStock && (p.bloqueado ? (
          <div className="ccl-esc-bloq" data-ccl="bloqueado">
            <p><svg className="lk" aria-hidden="true"><use href="#lock" /></svg>{l.plan ? `Disponible para el plan Reserva desde el ${l.diaEscasos} 3 a las 20 h.` : `Disponible desde el ${l.diaEscasos} 3 a las 20 h.`}</p>
            <button type="button" className="ccl-link-plan" onClick={onPlan} data-ccl="pasate">{l.plan ? 'Pasate a Gran Reserva para asignarlo hoy ›' : 'Empezá con Gran Reserva para comprarlo hoy ›'}</button>
          </div>
        ) : <div className="ccl-esc-acc">{accionDe(p, true)}</div>)}
      </div>
    );
  };

  // ── una tarjeta de la grilla ──
  const tarjeta = (p: ProductoClub) => {
    const off = agotado(p) && p.asignadas + p.compradas === 0;
    return (
      <article key={p.id} className={'tarjeta-clara ccl-card' + (off ? ' off' : '')} data-ccl-prod={p.id}>
        {error(p)}
        <div className="ccl-foto">
          {p.foto && <img src={p.foto} alt="" loading="lazy" />}
          {p.nuevo && <span className="ccl-nuevo">NUEVO</span>}
          {p.vivino && <span className="ccl-viv">★ {viv(p.vivino)}</span>}
          {!off && <span className={'ccl-hay' + (p.disponible <= 3 ? ' poco' : '')} data-ccl="hay">{p.disponible <= 3 ? quedan(Math.max(0, p.disponible)) : `${p.disponible} botellas`}</span>}
          {off && <span className="ccl-agot">AGOTADO</span>}
        </div>
        <div className="ccl-cuerpo">
          <h4 className="ccl-nom">{p.vino}</h4>
          <p className="ccl-bod">{[p.bodega, p.anada].filter(Boolean).join(' · ')}</p>
          <div className="ccl-pie">
            <div className="ccl-sug">{l.precio ? <><s>{$(p.sugerido)}</s>{p.pct > 0 && <span className="ccl-pct">−{p.pct} %</span>}</> : <span className="ccl-sinplan">Sin plan</span>}</div>
            <div className="ccl-precio" data-ccl="precio">{$(p.precio)}</div>
            {p.precio > p.precioGR && (
              <button type="button" className="ccl-gr" onClick={onPlan} data-ccl="menos-gr">Pagá {$(p.precio - p.precioGR)} menos con Gran Reserva ›</button>
            )}
            <div className="ccl-acc">{accionDe(p)}</div>
          </div>
        </div>
      </article>
    );
  };

  // ── lo que llevás ──
  const resumen = (t: Tipo) => t === 'asignar'
    ? { t: `Asignaste ${vinos(cant(asignadas))} · ${$(total(asignadas))}`, s: l.asignar ? 'Hasta el 10 los podés cambiar.' : 'Ya los elegiste: quedan fijos.' }
    : { t: `Para ${sig}: ${vinos(cant(aparte))} · ${$(total(aparte))}`, s: conCuota ? 'Se cobra con tu cuota.' : `Se cobra el 1 de ${sig}.` };
  const hayModo = modo === 'asignar' ? cant(asignadas) > 0 : cant(aparte) > 0;
  const res = resumen(hayModo ? modo : modo === 'asignar' ? 'comprar' : 'asignar');
  const filaMia = (m: MiaClub) => {
    const p = l.productos.find(x => x.id === m.producto);
    const cambia = !!p && (m.tipo === 'asignada' ? l.asignar : l.comprar);
    return (
      <div key={m.id} className="ccl-mia" data-ccl="mia">
        <span className="ccl-mia-v"><b>{m.vino}</b>{m.anada && <small>{m.anada}</small>}</span>
        {cambia && p ? contador(p, m.cantidad, m.tipo === 'asignada' ? 'asignar' : 'comprar') : <span className="ccl-mia-n">{m.cantidad}</span>}
        <span className="ccl-mia-p">{$(m.cantidad * m.precio)}</span>
      </div>
    );
  };

  return (
    <div className="ccl" data-ccl="pantalla" data-modo={modo}>
      <div className="ccl-cab">
        <button type="button" className="ccl-volver" data-ccl="volver" onClick={onVolver}>‹ Compras</button>
        {sw}
      </div>
      <div className={'ccl-arriba' + (escasos.length ? ' con-escasos' : '')}>
        <div className="ccl-arriba-izq">
          {estado}
          {!conCuota && (
            <div className="vi-gr ccl-inv" data-ccl="invitacion">
              {l.precio === 'Gran Reserva'
                ? <p><b>Con compra mensual, <em>prioridad en los escasos</em>.</b><span>Y el club compra por vos.</span></p>
                : <p><b>Con plan, <em>hasta 40 % menos</em>.</b><span>Y el club compra por vos.</span></p>}
              <button type="button" className="vi-gr-btn ccl-inv-btn" data-cm="empezar" onClick={onPlan}><MessageCircle size={17} strokeWidth={2} aria-hidden="true" />Quiero empezar</button>
            </div>
          )}
        </div>
        {escasos.length > 0 && <div className="ccl-escasos" data-ccl="escasos">{escasos.map(tarjetaEscaso)}</div>}
      </div>

      {grilla.length > 0 && (
        <>
          <div className="ccl-chips" data-ccl="chips">
            {chips.map(ch => (
              <button key={ch.k} type="button" className={'ccl-chip' + (chip === ch.k ? ' on' : '')} aria-pressed={chip === ch.k} onClick={() => setChip(ch.k)}>{ch.t}</button>
            ))}
          </div>
          <div className="ccl-grilla" data-ccl="grilla">{lista.map(tarjeta)}</div>
        </>
      )}

      {l.mias.length > 0 && (
        <div className="ccl-llevas" data-ccl="llevas">
          <div className="ccl-llevas-txt"><b data-ccl="llevas-t">{res.t}</b><span>{res.s}</span></div>
          <button type="button" className="ccl-ver" data-ccl="ver" aria-expanded={ver} onClick={() => setVer(v => !v)}>Ver ›</button>
        </div>
      )}
      {ver && l.mias.length > 0 && panel({
        clave: `ccl-${l.mes}`, titulo: `Lo que llevás de ${mes}`, subtitulo: conCuota ? 'Lo asignado y lo comprado aparte' : `Lo que se cobra en ${sig}`,
        cajas: [
          ...(conCuota ? [{ n: String(cant(asignadas)), l: cant(asignadas) === 1 ? 'asignado' : 'asignados' }] : []),
          { n: String(cant(aparte)), l: `para ${sig}` },
        ],
        lineas: [],
        cuerpo: (
          <div className="ccl-mias" data-ccl="detalle">
            {conCuota && asignadas.length > 0 && <><h5>Asignados · {$(total(asignadas))}</h5>{asignadas.map(filaMia)}</>}
            {aparte.length > 0 && <><h5>Comprados aparte · {$(total(aparte))}</h5>{aparte.map(filaMia)}</>}
          </div>
        ),
        onClose: () => setVer(false),
      })}
    </div>
  );
}
