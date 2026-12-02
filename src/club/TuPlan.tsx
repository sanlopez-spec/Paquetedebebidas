// Tu plan (#plan): un recuadro por cava de la persona, cada una con su plan (la regla de api/_lib/plan.ts). En una individual suya el socio
// elige cuánto vino compra por mes: lo nuevo rige desde el mes siguiente y el plan sube al confirmar. Desde acá sólo se sube: comprar menos,
// dejar o cambiar lo pedido va por WhatsApp con Santiago. La tabla de planes de /club/condiciones aparece mientras hay algo para decidir.
// Todo sale de /api/montos?accion=plan (api/_lib/tu-plan.ts), que también valida el pedido.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EVT_PLAN, formatPesos, recargarMontos } from './montos';
import { WA } from './Colecciones';
import { nombreMes } from './CavaClub';
import './tarjeta-valor.css';
import './juntadas.css';
import './tu-plan.css';

type Plan = 'Reserva' | 'Gran Reserva';
export interface CavaPlan {
  id: string; numero: string; nombre: string; tipo: 'grupal' | 'individual';
  miembros: number | null; parte: number | null; cuotaMes: number; cuotaPlan: number;
  plan: Plan | null; precio: Plan | null; prioridad: boolean; precioPor: string | null; otraPlan: Plan | null; otraNombre: string | null;
  editable: boolean; pausa: boolean;
  pendiente: { usd: number; desde: string; pedidoEl: string; plan: Plan | null; planAntes: Plan | null } | null;
  aporteOtras: number | null; umbral: number | null; grupalUnica: string | null;
}
export interface LecturaPlan {
  mes: string; mesSig: string; dolar: { mes: string; valor: number } | null;
  cavas: CavaPlan[]; guardaExtra: Record<Plan, number> | null; admin: boolean;
}
const USD_MIN = 50, USD_MAX = 2000, UMBRAL_GR = 100, PASO = 10;
const wa = (m: string) => `https://wa.me/${WA}?text=${encodeURIComponent(m)}`;
const MSJ = {
  grupal: (n: string) => `Hola Santiago, quiero hablar de la cuota de ${n}.`,
  menos: 'Hola Santiago, quiero comprar menos vino por mes en mi cava.',
  pendiente: 'Hola Santiago, quiero cambiar lo que pedí en Tu plan.',
  pausa: 'Hola Santiago, quiero hablar de mi cava.',
};
const usdTxt = (n: number) => `USD ${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const planDeTotal = (t: number): Plan | null => (t >= UMBRAL_GR ? 'Gran Reserva' : t > 0 ? 'Reserva' : null);
// el día y el mes en Argentina ("2/12")
const dm = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }); };
const minimo = (c: CavaPlan) => (c.cuotaPlan > 0 ? c.cuotaPlan + PASO : USD_MIN);
const inicial = (c: CavaPlan) => (c.plan === 'Gran Reserva' ? minimo(c) : Math.max(c.umbral ?? UMBRAL_GR, minimo(c)));
const Escudo = ({ c = '' }: { c?: string }) => <svg className={'vi-gr-escudo' + (c ? ' ' + c : '')} aria-hidden="true"><use href="#crest" /></svg>;

// ── la lectura y el pedido ──
export function useTuPlan(activo: boolean) {
  const [l, setL] = useState<LecturaPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    setError(null);
    fetch('/api/montos?accion=plan', { credentials: 'same-origin' })
      .then(x => (x.ok ? x.json() : Promise.reject(new Error(String(x.status)))))
      .then(d => { if (vivo) setL(d && Array.isArray(d.cavas) ? d : null); })
      .catch(() => { if (vivo) setError('No pudimos cargar tu plan. Probá de nuevo en un rato.'); });
    return () => { vivo = false; };
  }, [activo]);
  const pedir = useCallback(async (cavaId: string, usd: number): Promise<{ ok: true; l: LecturaPlan } | { ok: false; error: string }> => {
    try {
      const x = await fetch('/api/montos?accion=plan', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cavaId, usd }) });
      const d = await x.json().catch(() => ({}));
      if (!x.ok) return { ok: false, error: String(d?.error ?? 'No pudimos guardar el cambio. Probá de nuevo.') };
      setL(d);
      recargarMontos();
      window.dispatchEvent(new Event(EVT_PLAN));
      return { ok: true, l: d };
    } catch { return { ok: false, error: 'No pudimos guardar el cambio. Probá de nuevo.' }; }
  }, []);
  return { l, error, pedir };
}

type Panel = (p: { clave: string; titulo: string; subtitulo: string; cajas: { n: string; l: string }[]; lineas: ReactNode[]; cuerpo?: ReactNode; onClose: () => void }) => ReactNode;

// una hoja: el PanelDetalle de siempre adentro de la hoja de los formularios (desde abajo en el celular, ventana centrada desde 900 px)
function Hoja({ titulo, onClose, panel, children, clave }: { titulo: string; onClose: () => void; panel: Panel; children: ReactNode; clave: string }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return createPortal(
    <div className="ses-back jt-back" onClick={onClose}>
      <div className="ses-sheet jt-hoja tp-hoja" role="dialog" aria-modal="true" aria-label={titulo} onClick={e => e.stopPropagation()}>
        <div className="ses-handle" aria-hidden="true" />
        {panel({ clave, titulo, subtitulo: '', cajas: [], lineas: [], cuerpo: children, onClose })}
      </div>
    </div>, document.querySelector('.club-root') ?? document.body);
}

// ── la píldora del plan ──
function Pildora({ plan }: { plan: Plan | null }) {
  if (plan === 'Gran Reserva') return <span className="tp-pil tp-pil-gr" data-tp="pildora"><Escudo />Gran Reserva</span>;
  if (plan === 'Reserva') return <span className="tp-pil tp-pil-res" data-tp="pildora">Reserva</span>;
  return <span className="tp-pil tp-pil-cat" data-tp="pildora">Solo catálogo</span>;
}

// ── "Qué incluye cada plan": la tabla de /club/condiciones, con "hoy" y "con el cambio" ──
function Tabla({ hoy, conCambio, l }: { hoy: Plan | null; conCambio: Plan | null; l: LecturaPlan }) {
  const ge = (p: Plan) => (l.guardaExtra ? formatPesos(l.guardaExtra[p]) : p === 'Reserva' ? 'USD 0,15' : 'USD 0,10');
  const cls = (p: Plan) => (p === hoy ? ' tp-col-hoy' : p === conCambio ? ' tp-col-cambio' : '');
  // la marca va debajo del nombre; el renglón se reserva en las dos columnas, así "Reserva" y "Gran Reserva" quedan a la misma altura
  const marca = (p: Plan) => (p === hoy ? <span className="tp-marca tp-marca-hoy" data-tp="marca-hoy">hoy</span>
    : p === conCambio ? <span className="tp-marca tp-marca-cambio" data-tp="marca-cambio">con el cambio</span>
    : <span className="tp-marca" aria-hidden="true">{' '}</span>);
  const fila = (rot: string, r: ReactNode, g: ReactNode) => (
    <tr><th scope="row">{rot}</th><td className={cls('Reserva')}>{r}</td><td className={cls('Gran Reserva')}>{g}</td></tr>
  );
  return (
    <div className="tp-tabla-col" data-tp="tabla">
      <p className="tp-etq">Qué incluye cada plan</p>
      <div className="tarjeta-clara tp-tabla">
        <table>
          <thead>
            <tr><th />{(['Reserva', 'Gran Reserva'] as Plan[]).map(p => <th key={p} scope="col" className={'tp-col' + cls(p)} data-tp-col={p}><span className="tp-col-n">{p}</span>{marca(p)}</th>)}</tr>
          </thead>
          <tbody>
            {fila('Vino por mes', 'USD 50 a 99', 'USD 100 o más')}
            {fila('Descuento sobre el sugerido', 'Hasta 30 %', <b>Hasta 40 %</b>)}
            {fila('Guarda incluida', '30 botellas', '60 botellas')}
            {fila('Guarda extra, por botella al mes', ge('Reserva'), ge('Gran Reserva'))}
            {fila('Prioridad en vinos escasos', '—', <span className="tp-si">✓ 48 h</span>)}
          </tbody>
        </table>
      </div>
      <p className="tp-tabla-pie">Montos en pesos al dólar oficial de {nombreMes(l.mes)}.</p>
    </div>
  );
}

export function PantallaTuPlan({ l, error, pedir, onVolver, deClub, onVolverClub, panel, cavaSel, onAdminCava }: {
  l: LecturaPlan | null; error: string | null; pedir: ReturnType<typeof useTuPlan>['pedir'];
  onVolver: () => void; deClub: boolean; onVolverClub: () => void; panel: Panel; cavaSel: string | null; onAdminCava: (id: string) => void;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);   // la cava con el editor abierto
  const [valor, setValor] = useState('');
  const [listoInicial, setListoInicial] = useState(false);
  const [hoja, setHoja] = useState<{ t: 'conf'; id: string; usd: number } | { t: 'menos'; id: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorHoja, setErrorHoja] = useState<string | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const abrir = (c: CavaPlan) => { setAbierto(c.id); setValor(String(inicial(c))); };
  // se abre un solo editor: el de la cava elegida en el selector (si se puede subir y no es Gran Reserva) o el de la primera así
  useEffect(() => {
    if (!l || listoInicial) return;
    setListoInicial(true);
    const puede = (c: CavaPlan) => c.editable && c.plan !== 'Gran Reserva';
    const c = l.cavas.find(x => x.id === cavaSel && puede(x)) ?? l.cavas.find(puede);
    if (c) abrir(c);
  }, [l]);   // eslint-disable-line react-hooks/exhaustive-deps

  const volver = <button type="button" className="ccl-volver tp-volver" data-tp="volver" onClick={onVolver}>‹ Volver</button>;
  const titulo = l && l.cavas.length > 1 ? 'Tus planes' : 'Tu plan';
  if (!l) return (
    <section className="banda banda-a tp-banda" data-tp="pantalla"><div className="banda-in tp">
      {volver}<h1 className="tp-t">{titulo}</h1>
      {error ? <p className="ses-error" role="alert">{error}</p> : <p className="tp-nota" role="status">Cargando…</p>}
    </div></section>
  );
  const mes = nombreMes(l.mes), sig = nombreMes(l.mesSig);
  const pesos = (usd: number) => (l.dolar ? formatPesos(Math.round((usd * l.dolar.valor) / 100) * 100) : usdTxt(usd));

  // el editor abierto
  const ce = l.cavas.find(c => c.id === abierto && c.editable) ?? null;
  const n = Number(valor);
  const min = ce ? minimo(ce) : USD_MIN;
  const vale = !!ce && /^\d+$/.test(valor.trim()) && n >= min && n <= USD_MAX;
  const planNuevo = ce && vale ? planDeTotal(n + (ce.aporteOtras ?? 0)) : null;
  const tabla = ce && ce.plan !== 'Gran Reserva'
    ? <Tabla hoy={ce.plan} conCambio={planNuevo && planNuevo !== ce.plan ? planNuevo : null} l={l} /> : null;

  const lineaPlan = (c: CavaPlan): ReactNode => {
    if (!vale || !planNuevo) return <p className="tp-mal" role="alert" data-tp="minimo">{n > USD_MAX && /^\d+$/.test(valor.trim()) ? `Hasta ${usdTxt(USD_MAX)}.` : `Desde ${usdTxt(min)}.`}</p>;
    let t: ReactNode;
    if (planNuevo === 'Gran Reserva') {
      // si ya compraba a precio Gran Reserva por otra cava, lo nuevo es la prioridad
      const fin = c.precio === 'Gran Reserva' ? ', con prioridad en los escasos.' : '.';
      if (c.plan === 'Gran Reserva') t = <>Sigue en <b>Gran Reserva</b>.</>;
      else if (n < UMBRAL_GR) t = <>{c.grupalUnica ? `Sumando tu parte de ${c.grupalUnica}` : 'Sumando tus otras cavas'}, esta cava pasa a <b>Gran Reserva</b>{fin}</>;
      else t = <>Con {usdTxt(n)}, esta cava pasa a <b>Gran Reserva</b>{fin}</>;
    } else if (!c.plan) t = <>Con {usdTxt(n)}, esta cava pasa a <b>Reserva</b>. Desde {usdTxt(c.umbral ?? UMBRAL_GR)}, Gran Reserva.</>;
    else t = <>Sigue en <b>Reserva</b>. Desde {usdTxt(c.umbral ?? UMBRAL_GR)}, Gran Reserva.</>;
    return <p className="tp-linea" data-tp="linea"><Escudo c="tp-escudo" /><span>{t}</span></p>;
  };

  const editor = (c: CavaPlan) => {
    const paso = (d: number) => { const base = vale || /^\d+$/.test(valor.trim()) ? n : min; setValor(String(Math.min(USD_MAX, Math.max(min, base + d)))); };
    const cambiaPlan = !!planNuevo && planNuevo !== c.plan;
    return (
      <div className="tp-ed" data-tp="editor">
        <p className="tp-preg">¿Cuánto vino querés comprar por mes?</p>
        <div className="tp-paso">
          <button type="button" aria-label={`Restar USD ${PASO}`} data-tp="menos" disabled={!(n > min) && /^\d+$/.test(valor.trim())} onClick={() => paso(-PASO)}>−</button>
          <label className="tp-campo">
            <small>USD</small>
            <input type="text" inputMode="numeric" pattern="[0-9]*" value={valor} data-tp="valor" style={{ width: `${Math.max(1, valor.length)}ch` }} aria-label="USD por mes" aria-invalid={!vale}
              onChange={e => setValor(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} />
            <small>por mes</small>
          </label>
          <button type="button" aria-label={`Sumar USD ${PASO}`} data-tp="mas" disabled={vale && n >= USD_MAX} onClick={() => paso(PASO)}>+</button>
        </div>
        <div className="tp-bajo">
          <span data-tp="pesos">{vale ? `${pesos(n)} al dólar de ${mes}` : ' '}</span>
          <span data-tp="piso">{c.cuotaPlan > 0 ? `Hoy, ${usdTxt(c.cuotaPlan)}` : `Mínimo ${usdTxt(USD_MIN)}`}</span>
        </div>
        {lineaPlan(c)}
        <button type="button" className="tp-btn" data-tp="subir" disabled={!vale} onClick={() => { setErrorHoja(null); setHoja({ t: 'conf', id: c.id, usd: n }); }}>
          {`${c.cuotaPlan > 0 ? 'Subir a' : 'Empezar con'} ${usdTxt(vale ? n : min)} desde ${sig}`}
        </button>
        {vale && <p className="tp-nota" data-tp="nota">{cambiaPlan
          ? `${planNuevo} rige desde que confirmás. La cuota se cobra desde el 1 de ${sig}, al dólar de cada mes.`
          : `${cap(mes)} sigue igual. La cuota nueva se cobra desde el 1 de ${sig}, al dólar de cada mes.`}</p>}
      </div>
    );
  };

  const recuadro = (c: CavaPlan) => {
    const abiertoAca = ce?.id === c.id;
    const p = c.pendiente;
    let monto: ReactNode;
    if (c.tipo === 'grupal') monto = <>El grupo compra <b>{usdTxt(c.cuotaMes)} de vino por mes</b>.</>;
    else if (p && !(c.cuotaMes > 0)) monto = <>Desde {sig} comprás <b>{usdTxt(p.usd)} de vino por mes</b> <span className="tp-gris">({pesos(p.usd)} al dólar de hoy)</span>.</>;
    else if (p) monto = <>Comprás <b>{usdTxt(c.cuotaMes)} de vino por mes</b>; desde {sig}, <b>{usdTxt(p.usd)}</b>.</>;
    else if (c.cuotaMes > 0) monto = <>Comprás <b>{usdTxt(c.cuotaMes)} de vino por mes</b> <span className="tp-gris">({pesos(c.cuotaMes)})</span>.</>;
    else if (c.precio && c.precioPor) monto = <>Sin presupuesto mensual asignado.</>;
    else monto = <>Sin presupuesto mensual asignado: comprás al precio sugerido.</>;
    // debajo, en gris: lo que incluye su plan; sin plan propio y con precio por otra cava, de dónde sale el precio
    const incluye = c.plan === 'Gran Reserva' ? 'Hasta 40 % de descuento y prioridad en los vinos escasos.' : c.plan === 'Reserva' ? 'Hasta 30 % de descuento.'
      : !p && c.precio && c.precioPor ? (c.precio === 'Gran Reserva' ? `Comprás a precio Gran Reserva por ${c.precioPor}, sin prioridad en los escasos.` : `Comprás a precio Reserva por ${c.precioPor}.`) : null;
    const link = (txt: string, clase: string, dato: string, alClick: () => void) =>
      <button type="button" className={'tp-link ' + clase} data-tp={dato} onClick={alClick}>{txt}</button>;
    const linkWa = (txt: string, clase: string, dato: string, m: string) =>
      <a className={'tp-link ' + clase} data-tp={dato} href={wa(m)} target="_blank" rel="noopener noreferrer">{txt}</a>;
    let pie: ReactNode = null;
    if (c.tipo === 'grupal') pie = <>
      <span>Tu parte: <b>{usdTxt(c.parte ?? 0)} por mes</b></span>
      {l.admin ? link('Cambiar ›', 'tp-dorado', 'cambiar', () => onAdminCava(c.id)) : linkWa('Cambiar ›', 'tp-dorado', 'cambiar', MSJ.grupal(c.nombre))}
    </>;
    else if (c.pausa) pie = <span>Compras en pausa. {linkWa('Escribinos ›', 'tp-dorado', 'escribinos', MSJ.pausa)}</span>;
    else if (p) pie = <span>¿Querés cambiarlo? {linkWa('Escribinos ›', 'tp-dorado', 'escribinos', MSJ.pendiente)}</span>;
    else if (c.cuotaPlan > 0) pie = <>
      {abiertoAca ? <span /> : link('Comprar más vino ›', 'tp-bordo', 'comprar-mas', () => abrir(c))}
      {link('Comprar menos ›', 'tp-dorado', 'comprar-menos', () => setHoja({ t: 'menos', id: c.id }))}
    </>;
    else if (!abiertoAca) pie = link('Empezar ›', 'tp-bordo', 'empezar', () => abrir(c));
    const verde = p && (
      <p className="tp-ok" data-tp="pendiente">✓ <b>{p.plan && p.plan !== p.planAntes ? `${p.plan} desde el ${dm(p.pedidoEl)}.` : `Cambio pedido el ${dm(p.pedidoEl)}.`}</b>{' '}
        {c.cuotaMes > 0 ? `El monto nuevo arranca en ${sig}.` : `La compra arranca en ${sig}.`}</p>
    );
    return (
      <div key={c.id} className={'tarjeta-clara tp-cava' + (abiertoAca ? ' tp-abierta' : '')} data-tp-cava={c.numero}>
        <div className="tp-cab">
          <div className="tp-cab-izq">
            <h2 className="tp-nom" data-tp="nombre">{c.nombre}</h2>
            <span className="tp-fmt">{c.tipo === 'grupal' ? `Cava grupal · ${c.miembros} ${c.miembros === 1 ? 'socio' : 'socios'}` : 'Individual'}</span>
          </div>
          <Pildora plan={c.plan} />
        </div>
        <p className="tp-monto" data-tp="monto">{monto}</p>
        {incluye && <p className="tp-incl" data-tp="incluye">{incluye}</p>}
        {verde}
        {pie && <div className="tp-pie" data-tp="pie">{pie}</div>}
        {abiertoAca && editor(c)}
      </div>
    );
  };

  // la confirmación
  const hc = hoja ? l.cavas.find(c => c.id === hoja.id) ?? null : null;
  const enviar = async () => {
    if (!hoja || hoja.t !== 'conf' || enviando) return;
    setEnviando(true); setErrorHoja(null);
    const r = await pedir(hoja.id, hoja.usd);
    setEnviando(false);
    if (!r.ok) { setErrorHoja(r.error); return; }
    setHoja(null); setAbierto(null); setConfirmado(true);
  };
  let hojaNodo: ReactNode = null;
  if (hoja?.t === 'conf' && hc) {
    const nuevo = planDeTotal(hoja.usd + (hc.aporteOtras ?? 0));
    const t = `${hc.cuotaPlan > 0 ? 'Subir a' : 'Empezar con'} ${usdTxt(hoja.usd)} por mes`;
    hojaNodo = (
      <Hoja titulo={t} clave={`tp-conf-${hoja.usd}`} panel={panel} onClose={() => { if (!enviando) setHoja(null); }}>
        <div className="tp-conf" data-tp="confirmar">
          <p>Desde el 1 de {sig} comprás <b>{usdTxt(hoja.usd)} de vino por mes</b>: {pesos(hoja.usd)} al dólar de {mes} (cada mes, al dólar de ese mes).</p>
          {nuevo && nuevo !== hc.plan && <p>Esta cava es <b>{nuevo} desde hoy</b>.</p>}
          {!(hc.cuotaPlan > 0) && <p>Se paga del 1 al 10 de cada mes.</p>}
          {errorHoja && <p className="ses-error" role="alert" data-tp="error">{errorHoja}</p>}
          <div className="tp-conf-bot">
            <button type="button" className="tp-btn-claro" data-tp="confirmar-no" disabled={enviando} onClick={() => setHoja(null)}>Cancelar</button>
            <button type="button" className="tp-btn" data-tp="confirmar-si" disabled={enviando} onClick={enviar}>{enviando ? 'Guardando…' : 'Confirmar'}</button>
          </div>
          <p className="tp-acepto">Al confirmar aceptás las <a href="/club/condiciones" target="_blank" rel="noopener noreferrer" data-tp="condiciones">condiciones del club</a>.</p>
        </div>
      </Hoja>
    );
  } else if (hoja?.t === 'menos' && hc) {
    const x = hc.cuotaPlan, gr = hc.plan === 'Gran Reserva', u = hc.umbral ?? USD_MIN;
    hojaNodo = (
      <Hoja titulo="Comprar menos" clave="tp-menos" panel={panel} onClose={() => setHoja(null)}>
        <div className="tp-conf" data-tp="comprar-menos-hoja">
          {gr && u > USD_MIN ? <>
            <p>Esta cava es Gran Reserva con <b>{usdTxt(x)} de vino por mes</b>. Con menos de {usdTxt(u)}, pasa a Reserva:</p>
            <ul className="tp-menos-l" data-tp="menos-lista">
              <li><span aria-hidden="true">−</span><span>Hasta <b>30 %</b> de descuento, en vez de 40 %.</span></li>
              <li><span aria-hidden="true">−</span><span><b>30 botellas</b> de guarda incluidas, en vez de 60.</span></li>
              <li><span aria-hidden="true">−</span><span>Sin prioridad en los vinos escasos.</span></li>
            </ul>
          </> : <p>{x > USD_MIN ? `Podés bajar hasta USD 50 por mes y sigue en ${hc.plan ?? 'Reserva'}.` : 'Con USD 50 por mes, esta cava ya está en el mínimo.'}</p>}
          {hc.otraPlan && hc.otraNombre
            ? <p data-tp="menos-final">Sin compra mensual, el club deja de comprar vino para esta cava. Sigue con <b>precio {hc.otraPlan} por {hc.otraNombre}</b>{hc.otraPlan === 'Gran Reserva' ? ', sin prioridad en los escasos' : ''}.</p>
            : <p data-tp="menos-final">Sin compra mensual, el club deja de comprar vino para esta cava y pasa a <b>precio sugerido, sin descuento</b>{gr ? ' ni prioridad en los escasos' : ''}.</p>}
          <a className="tp-btn-claro tp-wa" data-tp="menos-wa" href={wa(MSJ.menos)} target="_blank" rel="noopener noreferrer">Escribinos por WhatsApp</a>
        </div>
      </Hoja>
    );
  }

  return (
    <section className="banda banda-a tp-banda" data-tp="pantalla"><div className={'banda-in tp' + (tabla ? ' tp-con-tabla' : '')}>
      {volver}
      <h1 className="tp-t" data-tp="titulo">{titulo}</h1>
      <div className="tp-cuerpo">
        <div className="tp-cavas" data-tp="cavas">
          {l.cavas.map(recuadro)}
          {confirmado && deClub && <button type="button" className="tp-btn-claro tp-volver-club" data-tp="volver-club" onClick={onVolverClub}>Volver a la cava del club</button>}
        </div>
        {tabla}
      </div>
      {hojaNodo}
    </div></section>
  );
}
