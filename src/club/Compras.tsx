// Pantalla Compras para socios: tarjeta del mes (navegable), cuotas, lo último que entró, lo que compró el club y regalos.
// Todos los montos y deudas vienen de /api/montos (sólo con sesión); sin sesión esta pantalla no se arma.
import { useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { formatMonto, formatPesos } from './montos';
import { WA } from './Colecciones';
import type { ComprasInforme, ComprasMes, CuotasInforme } from './montos';
import SelectorFlechas from './SelectorFlechas';
import './compras.css';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (ym: string) => MESES[(Number(ym.slice(5, 7)) || 1) - 1];
const mesDe = (ym: string, delta: number) => { const [a, m] = ym.split('-').map(Number); const i = a * 12 + (m - 1) + delta; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const mesAnio = (ym: string) => `${nombreMes(ym)} ${ym.slice(0, 4)}`;
// saldo con signo: "+$12.300" / "−$12.300" (la tarjeta del mes lo usa en "incluye +$… de {mes}")
const conSigno = (fmt: (n: number) => string, n: number) => (n < 0 ? fmt(n) : '+' + fmt(n));
// pesos a la centena, como los muestra formatMonto (la mitad para arriba, con signo), para sumar montos ya redondeados
const aCentena = (n: number) => Math.sign(n) * Math.floor(Math.abs(n) / 100 + 0.5 + 1e-9) * 100;
// los montos de la cuenta corriente (ComprasMes) ya están en pesos: se muestran a la centena, siempre en pesos (también con el botón en USD)
export const pesosCentena = (n: number) => formatPesos(aCentena(n));
const botellas = (n: number) => `${n} ${n === 1 ? 'botella' : 'botellas'}`;
const mesesTxt = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;

// Cuánto del presupuesto del mes ya está asignado. Lo usan la tarjeta del mes (sección Compras) y la caja de Compras del Inicio.
// "Completo" = la barra llena: lo asignado alcanzó lo que hay para gastar en el mes.
export function progresoMes(c: ComprasMes) {
  const disp = c.disponible;
  const pasado = c.asignado > disp;
  const pct = disp > 0 ? Math.min(100, (c.asignado / disp) * 100) : c.asignado > 0 ? 100 : 0;
  const dorado = pasado ? (Math.max(disp, 0) / c.asignado) * 100 : pct;
  return { disp, pasado, pct, dorado, completo: c.asignado > 0 && pct >= 100 };
}

// "$X de $Y" y la barra: la misma en la sección Compras y en el Inicio.
// dispTexto: el "de $Y" ya armado (la tarjeta del mes lo pasa cuando el mes trae saldo del anterior, con cada parte a su dólar)
export function BarraAsignado({ c, formato, dispTexto, soloBarra = false }: { c: ComprasMes; formato?: (pesos: number) => string; dispTexto?: string; soloBarra?: boolean }) {
  const fmt = formato ?? pesosCentena;   // los montos de ComprasMes ya son pesos (cuenta corriente): a la centena
  const { disp, pasado, pct, dorado } = progresoMes(c);
  return (
    <>
      {!soloBarra && <div className="cm-num"><b>{fmt(c.asignado)}</b><span>de {dispTexto ?? fmt(disp)}</span></div>}
      <div className="cm-barra" data-cm="barra" data-pct={Math.round(pasado ? 100 : pct)}>
        <i style={{ width: `${dorado}%` }} />
        {pasado && <i className="exc" style={{ width: `${100 - dorado}%` }} />}
      </div>
    </>
  );
}

// El renglón de estado de la tarjeta del mes (debajo de la barra), con la línea "incluye ±$X de {mes}" si el mes arranca con saldo.
// Lo usan la sección Compras y la ficha del Panel Admin: así el Admin lee exactamente lo mismo que el socio.
// vistos: lo que queda y el saldo que trae, en los pesos que se ven en la tarjeta (pesosVistos). Con ellos, "Sobró/Se pasó/Faltan $X" =
// comprado − "de $Y" tal como se leen, y el "incluye" es el mismo $X del mes anterior. Todo en pesos (cuenta corriente).
// Sin vistos (Admin, pesos exactos), cada monto se formatea con fmt.
export function estadoMes(c: ComprasMes, esActual: boolean, fmt: (usd: number) => string, vistos?: { queda: number; saldo: number | null }): { pie: string; estado: string; sinCompras: boolean } {
  const mes = nombreMes(c.mes), sig = nombreMes(mesDe(c.mes, 1));
  // Los cinco casos (el alto es el mismo en todos, sin renglones reservados): el rótulo lleva el mes y, si hay, las botellas; abajo de la barra
  // SIEMPRE el estado, y el mes que arranca con saldo del anterior suma "incluye ±$X de {mes}" al final de ese mismo renglón.
  const sinCompras = esActual && c.asignado === 0;
  const q = vistos ? vistos.queda : c.queda;
  const f = vistos ? (n: number) => formatPesos(n) : fmt;
  const saldo = vistos ? vistos.saldo : c.saldoAnterior;
  const estado = !esActual   // mes terminado: pase lo que pase, su saldo pasa al mes siguiente (cuenta corriente)
    ? (q >= 0
      ? `Sobró ${f(q)}${c.arrastre ? ` · pasa a ${sig}` : ''}`
      : `Se pasó ${f(-q)}${c.arrastre ? ` · se descuenta de ${sig}` : ''}`)
    : sinCompras ? `Estamos eligiendo tus vinos de ${mes}.`
    : q < 0 ? `Se pasó ${f(-q)}` : `Faltan ${f(q)} · seguimos eligiendo`;   // el mes en curso todavía no pasa nada
  const pie = c.saldoAnterior !== null && saldo !== null && saldo !== 0 ? `${estado} · incluye ${conSigno(f, saldo)} de ${nombreMes(mesDe(c.mes, -1))}` : estado;
  return { pie, estado, sinCompras };
}

// Los pesos que se ven en la tarjeta de cada mes, en cadena desde el primero. La cuenta ya viene en pesos (calcularCompras); acá sólo se
// redondea a la centena: comprado y el presupuesto a la centena, y el "de $Y" = presupuesto + el saldo que trae, donde ese saldo es el
// "queda" del mes anterior tal como se leyó allá (el mismo $X). Así cada tarjeta cierra con lo que muestra: queda = de $Y − comprado,
// y el "Sobró / Se pasó $X" de un mes es exactamente el "incluye ±$X" del siguiente.
function pesosVistos(meses: ComprasMes[]): { presupuesto: number; inicial: number | null; asignado: number; disp: number; queda: number; saldo: number | null }[] {
  let quedaAnt: number | null = null;
  return meses.map(c => {
    const saldo = c.saldoAnterior !== null ? (quedaAnt ?? aCentena(c.saldoAnterior)) : null;
    const asignado = aCentena(c.asignado), presupuesto = aCentena(c.cuota);
    const inicial = c.saldoInicial != null ? aCentena(c.saldoInicial) : null;
    const disp = saldo !== null ? presupuesto + saldo : inicial !== null ? presupuesto + inicial : aCentena(c.disponible);
    const queda = disp - asignado;
    quedaAnt = queda;
    return { presupuesto, inicial, asignado, disp, queda, saldo };
  });
}

// Las compras siguen aunque haya deuda (lo que no se envía son las botellas): no hay "pausa" en la app.
// textoEligiendo: el renglón del mes en curso sin compras (con la cava del club, del 1 al 10: "Asigná tus vinos hasta el 10…")
export function TarjetaMeses({ meses, textoEligiendo }: { meses: ComprasMes[]; textoEligiendo?: string }) {
  const [i, setI] = useState(meses.length - 1);          // siempre arranca en el mes actual
  const toque = useRef<number | null>(null);
  const ir = (d: number) => setI(x => Math.min(meses.length - 1, Math.max(0, x + d)));
  const c = meses[i];
  if (!c) return null;
  const esActual = i === meses.length - 1;
  const mes = nombreMes(c.mes);
  // la cuenta corriente ya viene en pesos: la tarjeta va siempre en pesos (aunque el botón $ / USD de Valor esté en USD) y cierra con lo que
  // muestra: "de $Y" − comprado = "Sobró/Se pasó $X", y ese mismo $X es el "incluye" del mes siguiente (pesosVistos)
  const v = pesosVistos(meses)[i];
  const { sinCompras } = estadoMes(c, esActual, pesosCentena, v);
  // la cuenta del mes en celdas, como la tarjeta azul del Panel Admin (a la centena): Presupuesto · Saldo de {mes} o Saldo inicial ·
  // Para comprar · Comprado · N % · Pasa a {mes siguiente}. Antes de "Saldo desde", sólo Comprado.
  const conSigno = (n: number) => (n > 0 ? '+' + formatPesos(n) : formatPesos(n));
  const pct = c.disponible > 0 ? Math.round((c.asignado / c.disponible) * 100) : null;
  const arranque = meses.find(m => m.arrastre)?.mes;
  const celda = (rot: string, monto: string, neg: boolean, tot = false, dato?: string) =>
    <div className={'cc-t' + (tot ? ' tot' : '')} data-cc={dato}><span>{rot}</span><b className={neg ? 'neg' : undefined}>{monto}</b></div>;
  // el mes en curso todavía sin compras: la cuenta llega hasta "Para comprar" y, en lugar de Comprado, "Pasa a" y la barra, el renglón de la copa
  const eligiendo = esActual && c.botellas === 0 && c.asignado === 0;
  const rotulo = `${c.futuro ? 'TU PRIMER MES · ' : esActual ? 'ESTE MES · ' : ''}${mes.toUpperCase()} ${c.mes.slice(0, 4)}${c.botellas > 0 ? ` · ${c.botellas} ${c.botellas === 1 ? 'BOTELLA' : 'BOTELLAS'}` : ''}`;
  return (
    <>
    <div className="cm cm-cc" data-cm="mes" data-mes={c.mes} data-estado={!esActual ? (c.queda >= 0 ? 'sobro' : 'paso') : sinCompras ? 'eligiendo' : 'medias'}>
      <SelectorFlechas variante="rotulo" tono="oscuro" rotulo={rotulo} data={{ rotulo: 'rot', prev: 'prev', next: 'next' }}
        onPrev={() => ir(-1)} onNext={() => ir(1)} sinPrev={i === 0} sinNext={esActual} etiquetaPrev="Mes anterior" etiquetaNext="Mes siguiente"
        onTouchStart={e => { toque.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          if (toque.current === null) return;
          const dx = e.changedTouches[0].clientX - toque.current; toque.current = null;
          if (Math.abs(dx) > 50) ir(dx > 0 ? -1 : 1);
        }} />
      {c.arrastre ? (
        <div className="cc-cuenta" data-cm="cuenta">
          {celda('Presupuesto', formatPesos(v.presupuesto), false, false, 'presupuesto')}
          {v.inicial !== null ? celda('Saldo inicial', conSigno(v.inicial), v.inicial < 0, false, 'saldo')
            : celda(`Saldo de ${nombreMes(mesDe(c.mes, -1))}`, conSigno(v.saldo ?? 0), (v.saldo ?? 0) < 0, false, 'saldo')}
          {celda('Para comprar', formatPesos(v.disp), v.disp < 0, true, 'para-comprar')}
          {eligiendo ? (
            <p className="cc-elige" data-cm="eligiendo"><svg className="cc-elige-copa" aria-hidden="true"><use href="#nv-consumos" /></svg><span>{textoEligiendo ?? `Estamos eligiendo tus vinos de ${mes}.`}</span></p>
          ) : (<>
            {celda(`Comprado${pct !== null ? ` · ${pct} %` : ''}`, formatPesos(v.asignado), false, false, 'comprado')}
            {celda(`Pasa a ${nombreMes(mesDe(c.mes, 1))}`, esActual ? formatPesos(v.queda) : conSigno(v.queda), v.queda < 0, true, 'queda')}
          </>)}
        </div>
      ) : (
        <div className="cc-cuenta cc-sola" data-cm="cuenta">
          {celda('Comprado', formatPesos(v.asignado), false, false, 'comprado')}
          <p className="cc-sin">{arranque ? `Sin cuenta corriente (arranca en ${nombreMes(arranque)} ${arranque.slice(0, 4)})` : 'Sin cuenta corriente'}</p>
        </div>
      )}
      {c.arrastre && !eligiendo && <BarraAsignado c={c} formato={pesosCentena} soloBarra />}
    </div>
    </>
  );
}

export function BloqueCuotas({ c, grupal }: { c: CuotasInforme; grupal: boolean }) {
  // debe y aFavor ya vienen en pesos (exactos); sin dólar vienen en USD
  const $ = (n: number) => formatPesos(n, c.enUsd);
  const estado = (s: CuotasInforme['socios'][number], yo: boolean) => s.alDia
    ? (s.aFavor > 0 ? `A favor ${$(s.aFavor)}` : 'Al día')
    : `${yo && !grupal ? 'Debés' : 'Debe'} ${mesesTxt(s.meses)} · ${$(s.debe)}`;
  const debenTodos = c.socios.reduce((t, s) => t + (s.alDia ? 0 : s.debe), 0);
  if (!grupal) {
    const s = c.socios[0];
    if (!s) return null;
    const mia = !c.vos || c.vos === s.id;   // un admin que mira la cava de otra persona ve el nombre del dueño
    return (
      <div className="tpanel" data-cm="cuotas">
        <h3>Cuotas</h3>
        <div className={'cm-yo' + (s.alDia ? ' ok' : ' debe')}>{s.alDia ? `${mia ? 'Tu cuota' : `Cuota de ${s.nombre}`}: ${s.aFavor > 0 ? `al día · a favor ${$(s.aFavor)}` : 'al día'}` : estado(s, mia)}</div>
      </div>
    );
  }
  return (
    <div className="tpanel" data-cm="cuotas">
      <h3>Cuotas <span>{c.alDia} de {c.total} al día</span>{debenTodos > 0
        ? <b className="cm-cuo-est debe" data-cm="cuotas-deben">Deben {$(debenTodos)}</b>
        : <b className="cm-cuo-est ok" data-cm="cuotas-deben">✓ Todos al día</b>}</h3>
      <p className="cm-sub" data-cm="cuotas-sub">Cada uno, por mes: cuota {$(c.cuotaPesos)} ({formatMonto(c.cuotaSocio, { moneda: 'USD', dolar: null, redondeo: 'cuota' })}) + guarda {$(c.guardaPesos)} = {$(c.totalPesos)}</p>
      <div className="cm-socios">
        {c.socios.map(s => {
          const yo = s.id === c.vos;
          return (
            <div key={s.id} className="cm-socio" data-socio={s.id}>
              <span className="cm-socio-n">{s.nombre}{yo && <i className="cm-vos">Vos</i>}</span>
              <b className={s.alDia ? 'ok' : 'debe'}>{estado(s, yo)}</b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LoUltimoQueEntro({ ultimas, onVer }: { ultimas: ComprasInforme['ultimas']; onVer: () => void }) {
  if (!ultimas.length) return null;
  return (
    <div className="tpanel" data-cm="ultimo">
      <h3>Lo último que entró <button type="button" className="cm-link" onClick={onVer}>Ver en Mi cava ›</button></h3>
      <div className="cm-lista">
        {ultimas.map((e, i) => (
          <div key={i} className="cm-it">
            <span className="cm-cuad">{e.botellas}</span>
            <span className="cm-it-txt">
              <b>{e.vino}{e.anada ? ` · ${e.anada}` : ''}</b>
              <small>{[e.bodega, e.cepa].filter(Boolean).join(' · ')}</small>
            </span>
            <span className="cm-nuevo">NUEVO</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Botellas que no son compra del club (regalos y aportes), sin montos. Las 4 más recientes en una grilla de 2 × 2; con más de 4
// etiquetas, "Ver las N ›" abre la lista completa (de la más nueva a la más vieja). Con 1 a 4 se muestran las que haya y sin botón.
// El Presidente y el Admin de una cava grupal ven "+ Cargar" (onCargar) y el bloque, aunque todavía no haya nada.
export function RegalosYAportes({ items, onCargar }: { items: ComprasInforme['regalos']; onCargar?: () => void }) {
  const [todos, setTodos] = useState(false);
  if (!items.length && !onCargar) return null;
  const total = items.reduce((s, e) => s + e.botellas, 0);
  const hayMas = items.length > 4;
  return (
    <div className="tpanel" data-cm="regalos">
      <h3>Regalos y aportes {items.length > 0 && <span>{botellas(total)}</span>}{onCargar && <button type="button" className="cm-link" data-cm="regalos-cargar" onClick={onCargar}>+ Cargar</button>}</h3>
      {!items.length ? null : todos ? (
        <div className="cm-lista" data-cm="regalos-lista">
          {items.map((e, i) => (
            <div key={i} className="cm-reg">
              <span className="cm-it-txt">
                <b>{e.vino}{e.anada ? ` · ${e.anada}` : ''}</b>
                <small>{[e.bodega, e.cepa].filter(Boolean).join(' · ')}</small>
                <em className="cm-origen">{e.origen}</em>
              </span>
              <span className="cm-reg-n">{e.botellas}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="cm-reg-grilla" data-cm="regalos-grilla">
          {items.slice(0, 4).map((e, i) => (
            <div key={i} className="cm-reg-card">
              <em className="cm-origen">{e.origen}</em>
              <b className="cm-reg-vino">{e.vino}{e.anada ? ` · ${e.anada}` : ''}</b>
              <small>{[e.bodega, e.cepa].filter(Boolean).join(' · ')}</small>
              {e.botellas > 1 && <span className="cm-reg-n">{e.botellas}</span>}
            </div>
          ))}
        </div>
      )}
      {hayMas && <button type="button" className="acc-todos" data-cm="regalos-ver" onClick={() => setTodos(t => !t)}>{todos ? 'Ver menos ›' : `Ver las ${total} ›`}</button>}
    </div>
  );
}

// Compras de una cava solo catálogo: la invitación a que el club compre por la persona, con la tarjeta oscura de la invitación a Gran
// Reserva de Valor (.vi-gr). "desde" = USD 50 al dólar del mes, a la centena. Sin ×. "Quiero empezar" también va en Valor.
export const MENSAJE_EMPEZAR = 'Hola Santiago, quiero que el club compre vinos para mi cava.';
export const urlEmpezar = () => `https://wa.me/${WA}?text=${encodeURIComponent(MENSAJE_EMPEZAR)}`;
// onEmpezar: en una cava personal propia abre Tu plan (#plan) con esa cava, para empezar solo; si no, el WhatsApp de siempre
export function BotonEmpezar({ onEmpezar }: { onEmpezar?: () => void }) {
  if (onEmpezar) return (
    <button type="button" className="vi-gr-btn tp-entrada" data-cm="empezar" onClick={onEmpezar}>
      <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />Quiero empezar
    </button>
  );
  return (
    <a className="vi-gr-btn" data-cm="empezar" href={urlEmpezar()} target="_blank" rel="noopener noreferrer">
      <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />Quiero empezar
    </a>
  );
}
export function InvitacionClub({ dolar, onEmpezar }: { dolar: number | null; onEmpezar?: () => void }) {
  const desde = dolar ? formatPesos(Math.round((50 * dolar) / 100) * 100) : 'USD 50';
  return (
    <div className="vi-gr" data-cm="invitacion">
      <div className="vi-gr-izq">
        <div className="vi-rot vi-gr-marca"><svg className="vi-gr-escudo" aria-hidden="true"><use href="#crest" /></svg>EL CLUB COMPRA POR VOS</div>
        <div className="vi-big vi-gr-fila">
          <span className="vi-gr-num"><small>desde</small><span className="tv-num" data-cm="desde">{desde}</span></span>
          <div className="vi-der">
            <span className="vi-menos vi-gr-t">por mes, en vinos a precio de club</span>
            <small className="vi-plan vi-gr-s">Los elegimos, los compramos y los guardamos en esta cava.</small>
          </div>
        </div>
      </div>
      <div className="vi-gr-acc">
        <BotonEmpezar onEmpezar={onEmpezar} />
        <p className="vi-gr-letra">Vos elegís cuánto vino comprar por mes.</p>
      </div>
    </div>
  );
}
