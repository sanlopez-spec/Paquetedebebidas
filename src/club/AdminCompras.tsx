// Sección "Compras" de la ficha de la cava (Panel Admin): las líneas de compra de un mes, editables en la misma celda.
// Cantidad, costo y sugerido se corrigen tocando el valor (se guarda solo al salir de la celda o con Enter; Esc deshace).
// El vino y la añada no se editan: definen la etiqueta. Montos en pesos del mes de compra; el USD es el de ese mes.
import { useEffect, useRef, useState } from 'react';
import { formatPesos } from './montos';
import { Campo, Guardar, Hoja, useEnvio } from './Admin';
import './admin-compras.css';

interface Linea { id: string; vino: string; anada: number | null; bodega: string; cepa: string; cantidad: number; abiertas: number; costoArs: number; sugeridoArs: number; vivino?: number | null; mailEscaso?: string | null; vertical?: { estado: 'pendiente' | 'mandado'; fecha?: string } | null }
interface Opciones { cepa: string[]; region: string[]; provincia: string[]; tipo: string[]; formato: string[] }
export interface Presupuesto { mes: string; botellas: number; cuota: number; asignado: number; saldoAnterior: number | null; disponible: number; queda: number; arrastre: boolean; dolar: number | null }
export interface Datos { cava: string; mes: string; meses: { mes: string; botellas: number }[]; dolar: number | null; lineas: Linea[]; presupuesto: Presupuesto | null; opciones: Opciones;
  saldoDesde?: string; mesHoy?: string; mesHoyAR?: string; escaso?: { socios: number; cava: string } | null; vertical?: { socios: number; cava: string } | null }
interface VinoRef { ref: string; vino: string; bodega: string; cepa: string; region: string; vivinos?: Record<string, number> }
// el Vivino que se copia: el de la misma añada; si no está, el de la añada más nueva que tenga; si no hay, vacío (como addLinea)
const vivinoSugerido = (viv: Record<string, number> | undefined, anada: string) => {
  if (!viv) return '';
  const a = anada.trim(), ks = Object.keys(viv).map(Number).sort((x, z) => z - x);
  const v = a && viv[a] > 0 ? viv[a] : ks.length ? viv[String(ks[0])] : null;
  return v == null ? '' : String(v).replace('.', ',');
};

async function pedirC<T = any>(action: string, cuerpo?: object, query = ''): Promise<T> {
  const r = await fetch(`/api/admin-cavas?action=${action}${query}`, cuerpo
    ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }
    : { credentials: 'same-origin' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? 'No pudimos completar el pedido. Probá de nuevo.');
  return d as T;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const mesNombre = (ym: string) => MESES[(Number(ym.slice(5, 7)) || 1) - 1] ?? '';
const puntos = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pesos = (n: number) => `$${puntos(n)}`;
const usd = (ars: number, dolar: number | null) => (dolar ? `USD ${(ars / dolar).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '');
// "83100", "83.100" o "$83.100" → 83100
export const leerMonto = (s: string) => Number(s.replace(/[$\s]/g, '').replace(/\./g, '').replace(',', '.'));
// "45", "45 %" o "47,5" → 45 / 47.5; fuera de 0–99 o sin número → NaN (no se guarda)
export const leerDesc = (s: string) => { const t = s.replace(/[%\s]/g, '').replace(',', '.'); const n = t === '' ? NaN : Number(t); return n >= 0 && n <= 99 ? n : NaN; };
const costoDe = (sug: number, d: number) => Math.round(sug * (1 - d / 100));
const descExacto = (l: Linea) => (l.sugeridoArs > 0 ? (1 - l.costoArs / l.sugeridoArs) * 100 : 0);
const descTxt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const desc = (l: Linea) => (l.sugeridoArs > 0 ? Math.round((1 - l.costoArs / l.sugeridoArs) * 100) : 0);
const descRaro = (l: Linea) => { const d = desc(l); return d < 25 || d > 60; };
// Los números del mes, en pesos exactos (sin redondear a la centena) y todos de la misma suma de las líneas: los usan la tarjeta azul de la
// ficha, el total de la tabla y el renglón del presupuesto. Devuelve null si la cava no tiene presupuesto.
export function numerosMes(d: Datos) {
  const p = d.presupuesto;
  if (!p) return null;
  // la cuenta corriente ya viene en pesos (calcularCompras); Comprado = la suma de las líneas (la misma cuenta, al peso)
  const asignado = d.lineas.reduce((t, l) => t + l.cantidad * l.costoArs, 0);
  const disponible = p.disponible, saldo = p.saldoAnterior;
  return { asignado, disponible, queda: disponible - asignado, saldo, fmt: (n: number) => formatPesos(Math.round(n)) };
}
// Aviso sólo para el Admin: lo que queda (pesos) pasa 1,5 veces el Presupuesto del mes (pesos), a favor o en contra. No bloquea nada.
export function avisoSaldo(queda: number, cuota: number): string | null {
  if (!(cuota > 0)) return null;
  return queda > 1.5 * cuota ? 'Saldo muy alto: conviene comprar' : queda < -1.5 * cuota ? 'Saldo muy negativo: conviene frenar' : null;
}
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();

function useAncha() {
  const q = '(min-width: 900px)';
  const [v, setV] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setV(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return v;
}

// una celda que se ve como texto y se edita en el lugar
function Celda({ valor, mostrar, aTexto, leer, onGuardar, etiqueta, tipo, sub, fijo = false }: {
  valor: number; mostrar: (n: number) => string; aTexto: (n: number) => string; leer: (s: string) => number;
  onGuardar: (n: number) => Promise<void>; etiqueta: string; tipo: 'cant' | 'costo' | 'sugerido' | 'desc'; sub?: string;
  fijo?: boolean;   // Admin lectura: el valor se ve como texto y no se puede editar
}) {
  const [txt, setTxt] = useState<string | null>(null);   // null = no se está editando
  const ref = useRef<HTMLInputElement>(null);
  const cerrar = () => { setTxt(null); ref.current?.blur(); };
  async function salir() {
    if (txt === null) return;
    const n = leer(txt);
    setTxt(null);
    if (!Number.isFinite(n) || n === valor || txt.trim() === '' || txt.trim() === aTexto(valor)) return;
    try { await onGuardar(n); } catch { /* la fila muestra el error y el valor vuelve atrás */ }
  }
  if (fijo) return <><span className="ac-fijo" data-celda={tipo}>{mostrar(valor)}</span>{sub && <span className="ac-sub">{sub}</span>}</>;
  return (
    <>
      <input ref={ref} className={'ac-e' + (txt !== null ? ' foco' : '')} data-celda={tipo} aria-label={etiqueta} inputMode={tipo === 'cant' ? 'numeric' : 'decimal'}
        value={txt ?? mostrar(valor)} onFocus={e => { setTxt(aTexto(valor)); const t = e.currentTarget; setTimeout(() => t.select(), 0); }}
        onChange={e => setTxt(e.target.value)} onBlur={salir}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); ref.current?.blur(); } else if (e.key === 'Escape') { e.preventDefault(); cerrar(); } }} />
      {sub && <span className="ac-sub">{sub}</span>}
    </>
  );
}

// La tabla del mes (el que se eligió en la tarjeta azul de la ficha): recibe los datos y devuelve los nuevos después de cada cambio.
// soloLectura (Admin lectura): la tabla se ve igual pero sin editar, sin tacho, sin "+ Agregar vino" y sin los botones de los mails
export default function AdminCompras({ cavaId, datos: d, onDatos, soloLectura = false }: { cavaId: string; datos: Datos; onDatos: (d: Datos) => void; soloLectura?: boolean }) {
  const setD = onDatos;
  const [est, setEst] = useState<Record<string, { e: 'g' | 'ok' | 'err'; msg?: string }>>({});
  const [agregar, setAgregar] = useState<null | { t: 'buscar' } | { t: 'fila'; v: VinoRef } | { t: 'nuevo'; sembrar?: string }>(null);
  const ancha = useAncha();
  useEffect(() => { setAgregar(null); setEst({}); }, [cavaId, d.mes]);

  const marcar = (id: string, e: { e: 'g' | 'ok' | 'err'; msg?: string }) => setEst(p => ({ ...p, [id]: e }));
  async function guardar(id: string, campo: 'cantidad' | 'costo' | 'sugerido', valor: number) {
    marcar(id, { e: 'g' });
    try {
      const nuevo = await pedirC<Datos>('updateLinea', { id, campo, valor });
      setD(nuevo); marcar(id, { e: 'ok' });
      setTimeout(() => setEst(p => (p[id]?.e === 'ok' ? { ...p, [id]: undefined as any } : p)), 2500);
    } catch (e) { marcar(id, { e: 'err', msg: e instanceof Error ? e.message : 'No se pudo guardar.' }); throw e; }
  }
  async function borrar(l: Linea) {
    if (!window.confirm(`¿Borrar ${l.vino}${l.anada ? ' ' + l.anada : ''} (${l.cantidad} ${l.cantidad === 1 ? 'botella' : 'botellas'}) de este mes?`)) return;
    marcar(l.id, { e: 'g' });
    try { setD(await pedirC<Datos>('deleteLinea', { id: l.id })); } catch (e) { marcar(l.id, { e: 'err', msg: e instanceof Error ? e.message : 'No se pudo borrar.' }); }
  }

  const ls = d.lineas;
  const bot = ls.reduce((t, l) => t + l.cantidad, 0);
  const costo = ls.reduce((t, l) => t + l.cantidad * l.costoArs, 0), sug = ls.reduce((t, l) => t + l.cantidad * l.sugeridoArs, 0);
  const pct = sug > 0 ? Math.round((1 - costo / sug) * 100) : 0;
  // fila en rojo sólo cuando el descuento queda fuera de 25–60 %
  const alerta = (l: Linea) => descRaro(l);
  const dolar = d.dolar;

  const agregarUI = soloLectura ? null : (
    <>
    {agregar === null && <button type="button" className="ac-mas" data-accion="agregar" onClick={() => setAgregar({ t: 'buscar' })}>+ Agregar vino</button>}
    {agregar?.t === 'buscar' && <Buscador onCancelar={() => setAgregar(null)} onElegir={v => setAgregar({ t: 'fila', v })} onNuevo={q => setAgregar({ t: 'nuevo', sembrar: q })} />}
    {agregar?.t === 'fila' && <FilaNueva v={agregar.v} mes={d.mes} cava={cavaId} onCancelar={() => setAgregar(null)} onGuardado={n => { setD(n); setAgregar(null); }} />}
    {agregar?.t === 'nuevo' && <HojaVinoNuevo mes={d.mes} cava={cavaId} opciones={d.opciones} sembrar={agregar.sembrar ?? ''} onCerrar={() => setAgregar(null)}
      onUsar={v => setAgregar({ t: 'fila', v })} onGuardado={n => { setD(n); setAgregar(null); }} />}

    </>
  );
  const celdas = (l: Linea) => ({
    cant: (
      <Celda fijo={soloLectura} valor={l.cantidad} mostrar={n => String(n)} aTexto={n => String(n)} leer={s => Number(s.trim())} tipo="cant" etiqueta={`Cantidad de ${l.vino}`} onGuardar={n => guardar(l.id, 'cantidad', n)} />
    ),
    costo: (
      <Celda fijo={soloLectura} valor={l.costoArs} mostrar={pesos} aTexto={n => String(n)} leer={leerMonto} tipo="costo" etiqueta={`Costo por botella de ${l.vino}`} onGuardar={n => guardar(l.id, 'costo', n)} sub={ancha ? usd(l.costoArs, dolar) : undefined} />
    ),
    desc: l.sugeridoArs > 0 ? (
      <Celda fijo={soloLectura} valor={descExacto(l)} mostrar={n => `${Math.round(n)} %`} aTexto={descTxt} leer={leerDesc} tipo="desc" etiqueta={`Descuento de ${l.vino}`} onGuardar={n => guardar(l.id, 'costo', costoDe(l.sugeridoArs, n))} />
    ) : <span className="ac-calc">—</span>,
    sug: (
      <Celda fijo={soloLectura} valor={l.sugeridoArs} mostrar={pesos} aTexto={n => String(n)} leer={leerMonto} tipo="sugerido" etiqueta={`Sugerido por botella de ${l.vino}`} onGuardar={n => guardar(l.id, 'sugerido', n)} sub={ancha ? usd(l.sugeridoArs, dolar) : undefined} />
    ),
  });
  const Estado = ({ l }: { l: Linea }) => { const e = est[l.id]; return <span className={'ac-est ' + (e?.e ?? '')} data-estado={e?.e ?? ''} role="status">{e?.e === 'g' ? '…' : e?.e === 'ok' ? '✓' : ''}</span>; };
  const Tacho = ({ l }: { l: Linea }) => soloLectura ? null : (
    <button type="button" className="ac-tacho" data-accion="borrar" disabled={l.abiertas > 0} aria-label={`Borrar ${l.vino}`}
      title={l.abiertas > 0 ? `Ya se abrieron ${l.abiertas} ${l.abiertas === 1 ? 'botella' : 'botellas'} de esta línea` : 'Borrar la línea'} onClick={() => borrar(l)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3" /></svg>
    </button>
  );
  const MsgErr = ({ l }: { l: Linea }) => est[l.id]?.e === 'err' ? <div className="ac-err" role="alert" data-linea-err={l.id}>{est[l.id]!.msg}</div> : null;

  return (
    <div className="tpanel ac" data-adm="compras-mes-sec" data-mes={d.mes}>
      {ancha && (
        <table className="ac-tabla">
          <thead><tr><th className="v">Vino</th><th>Añada</th><th className="n">Cant.</th><th className="n">Costo c/u</th><th className="n">Sugerido c/u</th><th className="n">Desc.</th><th /><th /></tr></thead>
          <tbody>
            {ls.map(l => (
              <tr key={l.id} className={alerta(l) ? 'alerta' : ''} data-linea={l.id}>
                <td className="v"><span className="ac-fijo">{l.vino}</span><RenglonEscaso l={l} d={d} onDatos={setD} lectura={soloLectura} /><RenglonVertical l={l} d={d} onDatos={setD} lectura={soloLectura} /><MsgErr l={l} /></td>
                <td className="a"><span className="ac-fijo">{l.anada ?? ''}</span></td>
                <td className="n c1">{celdas(l).cant}</td>
                <td className="n c2">{celdas(l).costo}</td>
                <td className="n c2">{celdas(l).sug}</td>
                <td className="d"><div className={descRaro(l) ? 'raro' : ''} data-desc>{celdas(l).desc}</div></td>
                <td className="x"><Estado l={l} /></td>
                <td className="x"><Tacho l={l} /></td>
              </tr>
            ))}
            {!ls.length && <tr><td colSpan={8} className="ac-vacio">No hay compras cargadas este mes.</td></tr>}
            <tr className="ac-agregar"><td colSpan={8}>{agregarUI}</td></tr>
          </tbody>
          <tfoot><tr data-fila="total"><td className="v">Total del mes</td><td /><td className="n">{bot}</td><td className="n">{pesos(costo)}</td><td className="n">{pesos(sug)}</td><td className="n">{pct} %</td><td /><td /></tr></tfoot>
        </table>
      )}
      {!ancha && (
        <div className="ac-lineas">
          {ls.map(l => (
            <div key={l.id} className={'ac-lin' + (alerta(l) ? ' alerta' : '')} data-linea={l.id}>
              <div className="r1"><b>{l.vino}{l.anada ? ` · ${l.anada}` : ''}</b><Estado l={l} /><Tacho l={l} /></div>
              <RenglonEscaso l={l} d={d} onDatos={setD} lectura={soloLectura} />
              <RenglonVertical l={l} d={d} onDatos={setD} lectura={soloLectura} />
              <div className="ac-grid">
                <label><span>Cant.</span>{celdas(l).cant}</label>
                <label><span>Costo c/u</span>{celdas(l).costo}</label>
                <label><span>Sugerido c/u</span>{celdas(l).sug}</label>
              </div>
              <div className="ac-desc"><label className={descRaro(l) ? 'raro' : ''}><span>Desc.</span>{celdas(l).desc}</label></div>
              <MsgErr l={l} />
            </div>
          ))}
          {!ls.length && <p className="adm-gris ac-vacio">No hay compras cargadas este mes.</p>}
          {agregarUI}
        </div>
      )}

      {(
        <>
          {!ancha && (
            <div className="mp-pie ac-pie-cel">
              <div className="mp-l"><span>A precio sugerido</span><b data-fila="sugerido">{pesos(sug)}</b></div>
              <div className="mp-l"><span>Al costo</span><b data-fila="costo">{pesos(costo)}</b></div>
            </div>
          )}
          <div className="mp-aho ac-aho" data-fila="ahorro"><span>Ahorro club<em>{pct} %</em></span><b>{pesos(sug - costo)}</b></div>
          <div className="ac-pie" data-fila="pie">
            <span>Montos en pesos del mes de compra</span>
          </div>
        </>
      )}
    </div>
  );
}

// ── los mails automáticos (vino súper escaso, 4,7 o más en Vivino, y colección vertical), debajo del nombre del vino: si ya salió o si está
// pendiente, con la prueba y "Mandar ahora" (que pide confirmar en la misma fila). Sólo para los vinos dentro de la ventana del mail (el mes en
// curso o el anterior). Si el vino es las dos cosas, van los dos renglones.
const VIVINO_ESCASO = 4.7;
interface ResultadoEscaso { vinos: number; mails: number; error?: string; ids?: string[]; para?: string[] }
interface EstadoResend { mail: { estado: string | null; evento: string | null; error?: string } | null; dominio: { dominio: string; verificado: boolean | null; pendientes: string[]; error?: string } | null }
const mesAnt = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
type PropsRenglon = { l: Linea; d: Datos; onDatos: (d: Datos) => void; lectura?: boolean };
function RenglonEscaso({ l, d, onDatos, lectura }: PropsRenglon) {
  const hoy = d.mesHoyAR ?? '';
  if (!d.escaso || !hoy || !(l.vivino != null && l.vivino >= VIVINO_ESCASO - 1e-9) || (d.mes !== hoy && d.mes !== mesAnt(hoy))) return null;
  const f = l.mailEscaso;
  return <RenglonMail lectura={lectura} tipo="escaso" d={d} onDatos={onDatos} para={d.escaso} titulo="Mail a los socios" nada="No hay vinos de 4,7 para mandar en esta cava."
    mandado={f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : ''} />;
}
function RenglonVertical({ l, d, onDatos, lectura }: PropsRenglon) {
  const v = l.vertical;
  if (!v || !d.vertical) return null;
  const f = v.estado === 'mandado' ? v.fecha ?? '' : '';
  return <RenglonMail lectura={lectura} tipo="vertical" d={d} onDatos={onDatos} para={d.vertical} titulo="Mail de colección vertical" nada="No hay colecciones verticales para mandar en esta cava."
    mandado={f ? `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}` : ''} />;
}
function RenglonMail({ tipo, d, onDatos, para, titulo, nada, mandado, lectura = false }: {
  lectura?: boolean;   // Admin lectura: sólo dice si ya salió o está pendiente, sin los botones de prueba ni "Mandar ahora"
  tipo: 'escaso' | 'vertical'; d: Datos; onDatos: (d: Datos) => void; para: { socios: number; cava: string }; titulo: string; nada: string;
  mandado: string;   // la fecha como se lee; vacío = pendiente
}) {
  const [paso, setPaso] = useState<'' | 'confirmar' | 'mandando' | 'probando'>('');
  const [msg, setMsg] = useState<{ t: string; mal: boolean } | null>(null);
  // la prueba: el id que le dio Resend y lo que se sabe de ese mail y del dominio (se pregunta a los 10 s; tocar el estado vuelve a preguntar)
  const [mailId, setMailId] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoResend | null>(null);
  const consultar = (id: string) => { setEstado(null); pedirC<EstadoResend>('escasosEstado', undefined, `&id=${encodeURIComponent(id)}`).then(setEstado).catch(e => setEstado({ mail: { estado: null, evento: null, error: e instanceof Error ? e.message : 'No se pudo consultar.' }, dominio: null })); };
  useEffect(() => {
    if (!mailId) return;
    const t = setTimeout(() => consultar(mailId), 10000);
    return () => clearTimeout(t);
  }, [mailId]);
  const n = para.socios;
  const marca = (k: string, v: string | boolean = true) => ({ [`data-${tipo}${k}`]: v });
  const pedido = (extra: object = {}) => pedirC<{ cavas: ResultadoEscaso[] }>('escasos', { cava: d.cava, ...(tipo === 'vertical' ? { tipo } : {}), ...extra });
  // lo que pasó de verdad, según lo que devolvió la acción (nunca un "listo" si Resend dio error o si no había nada para mandar)
  const prueba = async () => {
    setPaso('probando'); setMsg(null); setMailId(null); setEstado(null);
    try {
      const c = (await pedido({ prueba: 1 })).cavas[0];
      if (!c || !c.vinos) setMsg({ t: nada, mal: true });
      else if (c.error) setMsg({ t: c.error, mal: true });
      else if (!c.mails) setMsg({ t: 'No se mandó: tu usuario no tiene mail.', mal: true });
      else { setMsg({ t: `Prueba aceptada por el servidor de mails para ${(c.para ?? []).join(', ')}.`, mal: false }); if (c.ids?.[0]) setMailId(c.ids[0]); }
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : 'No se pudo mandar.', mal: true }); }
    setPaso('');
  };
  const mandar = async () => {
    setPaso('mandando'); setMsg(null);
    try {
      const c = (await pedido()).cavas[0];
      if (!c || !c.vinos) setMsg({ t: nada, mal: true });
      else if (c.error) setMsg({ t: c.error, mal: true });
      else if (!c.mails) setMsg({ t: 'No se mandó: ningún socio de la cava tiene mail.', mal: true });
      else setMsg({ t: `Mandado a ${c.mails} ${c.mails === 1 ? 'socio' : 'socios'}.`, mal: false });
      onDatos(await pedirC<Datos>('comprasMes', undefined, `&cava=${encodeURIComponent(d.cava)}&mes=${d.mes}`));
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : 'No se pudo mandar.', mal: true }); }
    setPaso('');
  };
  if (lectura) return <div className="ac-esc" {...marca('', mandado ? 'mandado' : 'pendiente')}><span>{titulo}: {mandado ? `mandado el ${mandado}` : 'pendiente (sale solo a las 11)'}</span></div>;
  return (
    <div className="ac-esc" {...marca('', mandado ? 'mandado' : 'pendiente')}>
      {paso === 'confirmar'
        ? <span>¿Mandar {n === 1 ? 'al socio' : `a los ${n} socios`} de {para.cava}? <button type="button" className="ac-esc-l" {...marca('-si')} onClick={mandar}>Sí</button> · <button type="button" className="ac-esc-l" onClick={() => setPaso('')}>No</button></span>
        : <span>{titulo}: {mandado ? `mandado el ${mandado}` : 'pendiente (sale solo a las 11)'}
          {' · '}<button type="button" className="ac-esc-l" {...marca('-prueba')} disabled={!!paso} onClick={prueba}>{paso === 'probando' ? 'Mandando…' : 'Mandarme una prueba'}</button>
          {!mandado && <>{' · '}<button type="button" className="ac-esc-l" {...marca('-mandar')} disabled={!!paso} onClick={() => setPaso('confirmar')}>{paso === 'mandando' ? 'Mandando…' : 'Mandar ahora'}</button></>}</span>}
      {msg && <span className={'ac-esc-msg' + (msg.mal ? ' mal' : '')} role="status" {...marca('-msg')}> {msg.t}</span>}
      {mailId && <div className="ac-esc-estado" {...marca('-estado')}>
        {!estado ? 'Estado del mail: consultando en unos segundos…'
          : <button type="button" className="ac-esc-l" title="Volver a consultar" onClick={() => consultar(mailId)}>{estado.mail?.estado ? `Estado del mail: ${estado.mail.estado}` : estado.mail?.error ?? 'Estado del mail: sin datos'}</button>}
        {estado?.dominio && <div {...marca('-dominio')}>{estado.dominio.error && estado.dominio.verificado === null ? estado.dominio.error
          : estado.dominio.verificado ? `Dominio ${estado.dominio.dominio}: verificado`
          : `Dominio ${estado.dominio.dominio}: falta verificar (SPF/DKIM)${estado.dominio.pendientes.length ? ` · pendientes: ${estado.dominio.pendientes.join(', ')}` : estado.dominio.error ? ` · ${estado.dominio.error}` : ''}`}</div>}
      </div>}
    </div>
  );
}

// ── buscador de vinos existentes ──
function Buscador({ onCancelar, onElegir, onNuevo }: { onCancelar: () => void; onElegir: (v: VinoRef) => void; onNuevo: (q: string) => void }) {
  const [q, setQ] = useState(''), [res, setRes] = useState<VinoRef[] | null>(null), [error, setError] = useState('');
  useEffect(() => {
    if (norm(q).length < 2) { setRes(null); return; }
    let vivo = true;
    const t = setTimeout(() => { pedirC<{ vinos: VinoRef[] }>('vinos', undefined, `&q=${encodeURIComponent(q)}`).then(r => { if (vivo) { setRes(r.vinos); setError(''); } }).catch(e => vivo && setError(e.message)); }, 200);
    return () => { vivo = false; clearTimeout(t); };
  }, [q]);
  return (
    <div className="ac-busca" data-adm="buscador">
      <input className="ac-busca-in" autoFocus placeholder="Buscá un vino que ya exista…" aria-label="Buscar vino" value={q} onChange={e => setQ(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') onCancelar(); }} />
      {error && <p className="ses-error" role="alert">{error}</p>}
      {res !== null && (
        <div className="ac-res" role="listbox">
          {res.map(v => (
            <button key={v.ref} type="button" role="option" className="ac-res-i" data-vino-ref={v.ref} onClick={() => onElegir(v)}>
              <b>{v.vino}</b><small>{[v.bodega, v.cepa, v.region].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
          <button type="button" className="ac-res-i nuevo" data-accion="vino-nuevo" onClick={() => onNuevo(q.trim())}>+ Vino nuevo (no está en la lista)</button>
        </div>
      )}
      <button type="button" className="ac-cancelar" onClick={onCancelar}>Cancelar</button>
    </div>
  );
}

// costo, sugerido y descuento de un vino nuevo: con sugerido + descuento el costo se completa; si se escribe el costo, el descuento muestra lo que da
function useCostoDesc() {
  const [v, setV] = useState({ costo: '', sug: '', desc: '' }), [ult, setUlt] = useState<'costo' | 'desc'>('costo');
  const recalc = (n: typeof v, u: 'costo' | 'desc') => {
    const s = leerMonto(n.sug);
    if (u === 'desc') { const d = leerDesc(n.desc); return s > 0 && Number.isFinite(d) && n.desc.trim() !== '' ? { ...n, costo: String(costoDe(s, d)) } : n; }
    const c = leerMonto(n.costo);
    return s > 0 && c > 0 && n.costo.trim() !== '' ? { ...n, desc: descTxt((1 - c / s) * 100) } : n;
  };
  return {
    ...v,
    onCosto: (x: string) => { setUlt('costo'); setV(p => recalc({ ...p, costo: x }, 'costo')); },
    onSug: (x: string) => setV(p => recalc({ ...p, sug: x }, ult)),
    onDesc: (x: string) => { setUlt('desc'); setV(p => recalc({ ...p, desc: x }, 'desc')); },
  };
}

// ── la fila nueva de un vino elegido de la lista ──
function FilaNueva({ v, mes, cava, onCancelar, onGuardado }: { v: VinoRef; mes: string; cava: string; onCancelar: () => void; onGuardado: (d: Datos) => void }) {
  const [anada, setAnada] = useState(''), [cant, setCant] = useState('1'), cd = useCostoDesc(), costo = cd.costo, sug = cd.sug;
  const [viv, setViv] = useState<string | null>(null);   // null = sin tocar: el que se copiaría del mismo vino
  const vivino = viv ?? vivinoSugerido(v.vivinos, anada);
  const { trabajando, error, enviar } = useEnvio(async () => {
    onGuardado(await pedirC<Datos>('addLinea', { cava, mes, fuente: v.ref, anada: anada.trim() === '' ? null : Number(anada), cantidad: Number(cant), costo: leerMonto(costo), sugerido: leerMonto(sug), vivino: vivino.trim() }));
  });
  return (
    <form className="ac-nueva" data-adm="fila-nueva" onSubmit={enviar}>
      <div className="ac-nueva-v"><b>{v.vino}</b><small>{[v.bodega, v.cepa, v.region].filter(Boolean).join(' · ')}</small></div>
      <div className="ac-nueva-g">
        <label><span>Añada</span><input className="ac-e campo" inputMode="numeric" value={anada} onChange={e => setAnada(e.target.value)} data-nueva="anada" /></label>
        <label><span>Cant.</span><input className="ac-e campo" inputMode="numeric" value={cant} onChange={e => setCant(e.target.value)} data-nueva="cantidad" /></label>
        <label><span>Costo c/u</span><input className="ac-e campo" inputMode="decimal" placeholder="$" value={costo} onChange={e => cd.onCosto(e.target.value)} data-nueva="costo" /></label>
        <label><span>Sugerido c/u</span><input className="ac-e campo" inputMode="decimal" placeholder="$" value={sug} onChange={e => cd.onSug(e.target.value)} data-nueva="sugerido" /></label>
        <label><span>Desc. %</span><input className="ac-e campo" inputMode="decimal" placeholder="%" value={cd.desc} onChange={e => cd.onDesc(e.target.value)} data-nueva="desc" /></label>
        <label><span>Vivino</span><input className="ac-e campo" inputMode="decimal" placeholder="4,5" value={vivino} onChange={e => setViv(e.target.value)} data-nueva="vivino" /></label>
      </div>
      <div className="ac-nueva-acc">
        <button type="button" className="ac-cancelar" onClick={onCancelar}>Cancelar</button>
        <div><Guardar trabajando={trabajando} error={error} /></div>
      </div>
    </form>
  );
}

// ── "+ Vino nuevo" ──
function HojaVinoNuevo({ mes, cava, opciones, sembrar, onCerrar, onUsar, onGuardado }: {
  mes: string; cava: string; opciones: Opciones; sembrar: string; onCerrar: () => void; onUsar: (v: VinoRef) => void; onGuardado: (d: Datos) => void;
}) {
  const [f, setF] = useState({ vino: sembrar, bodega: '', cepa: '', region: '', provincia: '', tipo: '', formato: opciones.formato.includes('750') ? '750' : '', linea: '', anada: '', cant: '1', vivino: '' });
  const cd = useCostoDesc();
  const [parecido, setParecido] = useState<VinoRef | null>(null), [descartado, setDescartado] = useState<string[]>([]);
  const poner = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  const { trabajando, error, enviar } = useEnvio(async () => {
    // antes de crear: ¿ya hay uno parecido?
    const k = norm(f.vino);
    if (k && !descartado.includes(k)) {
      const r = await pedirC<{ vinos: VinoRef[] }>('vinos', undefined, `&q=${encodeURIComponent(f.vino)}`);
      const p = r.vinos.find(x => { const n = norm(x.vino); return n.includes(k) || k.includes(n); });
      if (p) { setParecido(p); return; }
    }
    onGuardado(await pedirC<Datos>('addLinea', { cava, mes, nuevo: { vino: f.vino, bodega: f.bodega, cepa: f.cepa, region: f.region, provincia: f.provincia, tipo: f.tipo, formato: f.formato, linea: f.linea },
      anada: f.anada.trim() === '' ? null : Number(f.anada), cantidad: Number(f.cant), costo: leerMonto(cd.costo), sugerido: leerMonto(cd.sug), vivino: f.vivino.trim() }));
  });
  const sel = (k: 'cepa' | 'region' | 'provincia' | 'tipo' | 'formato', rotulo: string) => (
    <Campo rotulo={rotulo}>
      <select className="ses-input" value={f[k]} onChange={poner(k)} aria-label={rotulo}>
        <option value="">{k === 'formato' ? '—' : 'Elegí'}</option>
        {opciones[k].map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </Campo>
  );
  return (
    <Hoja titulo="Vino nuevo" onCerrar={onCerrar}>
      <form className="ses-form" onSubmit={enviar} data-adm="vino-nuevo">
        <Campo rotulo="Nombre del vino"><input className="ses-input" value={f.vino} onChange={e => { poner('vino')(e); setParecido(null); }} autoComplete="off" /></Campo>
        {parecido && (
          <div className="ac-parecido" role="alert" data-adm="parecido">
            <b>¿Es «{parecido.vino}»?</b>
            <div><button type="button" className="adm-boton" onClick={() => onUsar(parecido)}>Sí, usar ese</button>
              <button type="button" className="adm-boton adm-boton-claro" onClick={() => { setDescartado(d => [...d, norm(f.vino)]); setParecido(null); }}>No, es otro</button></div>
          </div>
        )}
        <Campo rotulo="Bodega"><input className="ses-input" value={f.bodega} onChange={poner('bodega')} autoComplete="off" /></Campo>
        <div className="jt-fila2">{sel('cepa', 'Cepa')}{sel('tipo', 'Tipo')}</div>
        <div className="jt-fila2">{sel('region', 'Región')}{sel('provincia', 'Provincia / país')}</div>
        <div className="jt-fila2">{sel('formato', 'Formato')}<Campo rotulo="Línea (opcional)"><input className="ses-input" value={f.linea} onChange={poner('linea')} autoComplete="off" /></Campo></div>
        <div className="jt-fila2"><Campo rotulo="Añada"><input className="ses-input" inputMode="numeric" value={f.anada} onChange={poner('anada')} /></Campo><Campo rotulo="Cantidad"><input className="ses-input" inputMode="numeric" value={f.cant} onChange={poner('cant')} /></Campo></div>
        <div className="jt-fila2"><Campo rotulo="Costo c/u ($)"><input className="ses-input" inputMode="decimal" value={cd.costo} onChange={e => cd.onCosto(e.target.value)} /></Campo><Campo rotulo="Sugerido c/u ($)"><input className="ses-input" inputMode="decimal" value={cd.sug} onChange={e => cd.onSug(e.target.value)} /></Campo></div>
        <div className="jt-fila2"><Campo rotulo="Desc. %"><input className="ses-input" inputMode="decimal" value={cd.desc} onChange={e => cd.onDesc(e.target.value)} aria-label="Descuento" /></Campo><Campo rotulo="Vivino (opcional)"><input className="ses-input" inputMode="decimal" placeholder="4,5" value={f.vivino} onChange={poner('vivino')} data-nueva="vivino" /></Campo></div>
        <Guardar trabajando={trabajando} error={error} texto="Crear vino y línea" />
      </form>
    </Hoja>
  );
}
