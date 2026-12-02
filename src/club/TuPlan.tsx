// Tu plan (#plan): el socio sube lo que pone por mes en su cava personal. La cuota nueva rige desde el mes siguiente; el plan (precios y
// prioridad en los escasos) sube al confirmar. Desde acá sólo se sube: bajar, pausar o deshacer va por WhatsApp con Santiago.
// Todo sale de /api/montos?accion=plan (api/_lib/tu-plan.ts), que también valida el pedido.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { EVT_PLAN, formatPesos, recargarMontos } from './montos';
import { WA } from './Colecciones';
import { nombreMes } from './CavaClub';
import './tarjeta-valor.css';
import './tu-plan.css';

type Plan = 'Reserva' | 'Gran Reserva';
export interface LecturaPlan {
  mes: string; mesSig: string; dolar: { mes: string; valor: number } | null;
  personal: { id: string; numero: string } | null; cuotaActual: number;
  cavas: { id: string; nombre: string; usd: number; personal: boolean; grupal: boolean }[];
  sumaHoy: number; sumaOtras: number; plan: Plan | null;
  pendiente: { usd: number; desde: string; plan: Plan } | null;
}
const OPCIONES = [50, 75, 100, 150, 200];
const USD_MIN = 50, USD_MAX = 2000, UMBRAL_GR = 100;
const MENSAJE_CAMBIAR = 'Hola Santiago, quiero cambiar mi plan del Club EDB.';
const urlCambiar = () => `https://wa.me/${WA}?text=${encodeURIComponent(MENSAJE_CAMBIAR)}`;
const usdTxt = (n: number) => `USD ${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ── la lectura y el pedido ──
export function useTuPlan(activo: boolean, cavaId: string | null) {
  const [l, setL] = useState<LecturaPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    setError(null);
    fetch(`/api/montos?accion=plan${cavaId ? `&cava=${encodeURIComponent(cavaId)}` : ''}`, { credentials: 'same-origin' })
      .then(x => (x.ok ? x.json() : Promise.reject(new Error(String(x.status)))))
      .then(d => { if (vivo) setL(d && Array.isArray(d.cavas) ? d : null); })
      .catch(() => { if (vivo) setError('No pudimos cargar tu plan. Probá de nuevo en un rato.'); });
    return () => { vivo = false; };
  }, [activo, cavaId]);
  const pedir = useCallback(async (usd: number): Promise<{ ok: true; antes: Plan | null; l: LecturaPlan } | { ok: false; error: string }> => {
    try {
      const x = await fetch('/api/montos?accion=plan', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usd, cava: l?.personal?.id }) });
      const d = await x.json().catch(() => ({}));
      if (!x.ok) return { ok: false, error: String(d?.error ?? 'No pudimos guardar el cambio. Probá de nuevo.') };
      setL(d);
      recargarMontos();
      window.dispatchEvent(new Event(EVT_PLAN));
      return { ok: true, antes: d.antes ?? null, l: d };
    } catch { return { ok: false, error: 'No pudimos guardar el cambio. Probá de nuevo.' }; }
  }, [l?.personal?.id]);
  return { l, error, pedir };
}

type Panel = (p: { clave: string; titulo: string; subtitulo: string; cajas: { n: string; l: string }[]; lineas: ReactNode[]; cuerpo?: ReactNode; onClose: () => void }) => ReactNode;

export function PantallaTuPlan({ l, error, pedir, onVolver, deClub, onVolverClub, panel }: {
  l: LecturaPlan | null; error: string | null; pedir: ReturnType<typeof useTuPlan>['pedir'];
  onVolver: () => void; deClub: boolean; onVolverClub: () => void; panel: Panel;
}) {
  const [sel, setSel] = useState<number | 'otro' | null>(null);
  const [otro, setOtro] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorHoja, setErrorHoja] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [elegidaAlAbrir, setElegidaAlAbrir] = useState(false);
  const cuotaActual = l?.cuotaActual ?? 0;
  const opciones = OPCIONES.filter(o => o >= cuotaActual);
  const planCon = (usd: number): Plan => ((l?.sumaOtras ?? 0) + usd >= UMBRAL_GR ? 'Gran Reserva' : 'Reserva');
  // elegida al abrir: la menor que lo lleva a Gran Reserva (si ya es Gran Reserva, ninguna)
  useEffect(() => {
    if (!l || elegidaAlAbrir) return;
    setElegidaAlAbrir(true);
    if (l.plan === 'Gran Reserva') return;
    const o = opciones.find(x => x > cuotaActual && planCon(x) === 'Gran Reserva');
    if (o) setSel(o);
  }, [l]);   // eslint-disable-line react-hooks/exhaustive-deps

  const pesos = (usd: number) => (l?.dolar ? formatPesos(Math.round((usd * l.dolar.valor) / 100) * 100) : usdTxt(usd));
  const otroN = Number(otro);
  const otroMal = sel === 'otro' && otro.trim() !== ''
    ? (!Number.isInteger(otroN) || otroN < USD_MIN ? `Mínimo USD ${USD_MIN}, sin decimales.` : otroN > USD_MAX ? `Máximo USD ${USD_MAX.toLocaleString('es-AR')}.`
      : otroN <= cuotaActual ? `Tiene que ser más de ${usdTxt(cuotaActual)}.` : null) : null;
  const elegido = sel === 'otro' ? (otro.trim() !== '' && !otroMal ? otroN : null) : sel;
  const planNuevo = elegido != null ? planCon(elegido) : null;
  const pasaAGR = planNuevo === 'Gran Reserva' && l?.plan !== 'Gran Reserva';

  const volver = <button type="button" className="ccl-volver tp-volver" data-tp="volver" onClick={onVolver}>‹ Volver</button>;
  const escribinos = (
    <a className="tp-escribinos" href={urlCambiar()} target="_blank" rel="noopener noreferrer" data-tp="escribinos">¿Querés bajar, pausar o cambiar tu plan? Escribinos ›</a>
  );
  if (!l) return (
    <section className="banda banda-a tp-banda" data-tp="pantalla"><div className="banda-in tp">
      {volver}<h1 className="tp-t">Tu plan</h1>
      {error ? <p className="ses-error" role="alert">{error}</p> : <p className="tp-nota" role="status">Cargando…</p>}
    </div></section>
  );
  const mes = nombreMes(l.mes), sig = nombreMes(l.mesSig);
  const conGrupal = l.cavas.some(c => c.grupal);
  const desglose = l.cavas.length > 1 && l.cavas.some(c => !c.personal && c.usd > 0)
    ? [...l.cavas].sort((a, z) => Number(a.personal) - Number(z.personal)).map(c => `${usdTxt(c.usd)} en ${c.personal ? 'tu cava personal' : c.nombre}`).join(' · ') : null;

  const hoy = (
    <div className="tarjeta-clara tp-hoy" data-tp="hoy">
      <span className="tp-rot">HOY</span>
      <h2 className="tp-hoy-t" data-tp="hoy-t">{l.plan ? (l.sumaHoy > 0 ? `${l.plan} · ${usdTxt(l.sumaHoy)} por mes` : l.plan) : 'Sin plan'}</h2>
      <p className="tp-det">{l.sumaHoy > 0 ? `${pesos(l.sumaHoy)} al dólar de ${mes}` : 'Tu cava personal, solo catálogo'}</p>
      <p className="tp-det">{l.plan === 'Gran Reserva' ? 'Hasta 40 % de descuento' : l.plan === 'Reserva' ? 'Hasta 30 % de descuento' : 'Pagás el precio sugerido'}</p>
      {desglose && <p className="tp-det" data-tp="desglose">{desglose}</p>}
      {l.pendiente && (
        <div className="tp-pend" data-tp="pendiente">
          <span className="tp-rot">DESDE {nombreMes(l.pendiente.desde).toUpperCase()}</span>
          <p className="tp-pend-t">{usdTxt(l.sumaOtras + l.pendiente.usd)} por mes · {l.pendiente.plan}</p>
        </div>
      )}
    </div>
  );

  const enviar = async () => {
    if (elegido == null || enviando) return;
    setEnviando(true); setErrorHoja(null);
    const r = await pedir(elegido);
    setEnviando(false);
    if (!r.ok) { setErrorHoja(r.error); return; }
    setConfirmar(false);
    setListo(r.l.plan === 'Gran Reserva' && r.antes !== 'Gran Reserva' ? 'Listo. Desde hoy sos Gran Reserva.' : `Listo. Desde ${sig}, ${usdTxt(elegido)} por mes.`);
  };

  return (
    <section className="banda banda-a tp-banda" data-tp="pantalla"><div className="banda-in tp">
      {volver}
      <h1 className="tp-t">Tu plan</h1>
      {!l.personal ? escribinos : <>
        {hoy}
        {listo && (
          <div className="tp-listo" data-tp="listo" role="status">
            <p>{listo}</p>
            {deClub && <button type="button" className="tp-btn-claro" data-tp="volver-club" onClick={onVolverClub}>Volver a la cava del club</button>}
          </div>
        )}
        {l.pendiente ? escribinos : <>
          <p className="tp-etq" data-tp="etiqueta">{conGrupal ? `Lo que ponés en tu cava personal, desde ${sig}` : `Tu presupuesto por mes, desde ${sig}`}</p>
          <div className="tp-ops" role="radiogroup" aria-label="USD por mes" data-tp="opciones">
            {opciones.map(o => {
              const ahora = o === cuotaActual;
              return (
                <button key={o} type="button" role="radio" aria-checked={sel === o} disabled={ahora} className={'tp-op' + (sel === o ? ' on' : '') + (ahora ? ' ahora' : '')}
                  data-tp-op={o} onClick={() => setSel(o)}>
                  <b>{usdTxt(o)}</b><small>{ahora ? 'ahora' : pesos(o)}</small>
                </button>
              );
            })}
            <button type="button" role="radio" aria-checked={sel === 'otro'} className={'tp-op' + (sel === 'otro' ? ' on' : '')} data-tp-op="otro" onClick={() => setSel('otro')}>
              <b>Otro</b><small>elegís vos</small>
            </button>
          </div>
          {sel === 'otro' && (
            <label className="tp-otro" data-tp="otro">
              <span>USD por mes</span>
              <input className="ses-input" type="number" inputMode="numeric" min={USD_MIN} max={USD_MAX} step={1} value={otro} autoFocus
                onChange={e => setOtro(e.target.value)} aria-invalid={!!otroMal} />
              {otroMal && <em className="tp-otro-mal" role="alert" data-tp="otro-error">{otroMal}</em>}
            </label>
          )}
          {planNuevo === 'Gran Reserva' && (
            <div className="vi-gr tp-plan" data-tp="plan-gr">
              <div className="vi-gr-izq tp-plan-in">
                <div className="vi-rot vi-gr-marca"><svg className="vi-gr-escudo" aria-hidden="true"><use href="#crest" /></svg>GRAN RESERVA</div>
                <div className="vi-big vi-gr-fila">
                  <span className="vi-gr-num"><small>hasta</small><span className="tv-num">40 %</span></span>
                  <div className="vi-der"><span className="vi-menos vi-gr-t">de descuento en tu vino, y las primeras 48 h en los vinos escasos.</span></div>
                </div>
              </div>
            </div>
          )}
          {planNuevo === 'Reserva' && (
            <div className="tarjeta-clara tp-plan tp-reserva" data-tp="plan-reserva">
              <span className="tp-rot">RESERVA</span>
              <p>Hasta 30 % de descuento en tu vino.</p>
            </div>
          )}
          <button type="button" className="tp-btn" data-tp="subir" disabled={elegido == null} onClick={() => { setErrorHoja(null); setConfirmar(true); }}>
            {elegido == null ? 'Elegí cuánto por mes' : `${cuotaActual > 0 ? 'Subir a' : 'Empezar con'} ${usdTxt(elegido)} desde ${sig}`}
          </button>
          {confirmar && elegido != null && panel({
            clave: `tp-${elegido}`, titulo: cuotaActual > 0 ? `Subir a ${usdTxt(elegido)}` : `Empezar con ${usdTxt(elegido)}`, subtitulo: `Desde el 1 de ${sig}`,
            cajas: [], lineas: [],
            cuerpo: (
              <div className="tp-conf" data-tp="confirmar">
                <p>Desde el 1 de {sig}, tu cava personal suma {usdTxt(elegido)} por mes ({pesos(elegido)} al dólar de {mes}; cada mes, al dólar de ese mes).</p>
                {pasaAGR && <p><b>Gran Reserva rige desde hoy.</b></p>}
                {errorHoja && <p className="ses-error" role="alert" data-tp="error">{errorHoja}</p>}
                <div className="tp-conf-bot">
                  <button type="button" className="tp-btn" data-tp="confirmar-si" disabled={enviando} onClick={enviar}>{enviando ? 'Guardando…' : 'Confirmar'}</button>
                  <button type="button" className="tp-btn-claro" data-tp="confirmar-no" disabled={enviando} onClick={() => setConfirmar(false)}>Cancelar</button>
                </div>
              </div>
            ),
            onClose: () => setConfirmar(false),
          })}
          <p className="tp-nota" data-tp="nota">{pasaAGR ? 'Gran Reserva rige desde que confirmás. ' : ''}{cap(mes)} sigue igual. Desde el 1 de {sig} se cobra la cuota nueva, al dólar de cada mes.</p>
          {escribinos}
        </>}
      </>}
    </div></section>
  );
}
