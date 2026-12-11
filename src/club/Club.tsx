import { useState, useRef, useEffect, useLayoutEffect, lazy, Suspense, type MouseEvent, type Ref } from 'react';
import { useSearchParams, Link } from 'react-router';
import './club.css';
import './landing.css';
import { trackClarity, trackGA, trackPixel } from '../app/utils';
import { club001, club001Resumen, buildResumen, type CavaResumen } from './data/cava-stats';
import { lockScroll, unlockScroll } from './scroll-lock';
import { BotonSesion } from './Sesion';
import { formatPesos, ponerDolar, useDinero } from './montos';
import { LineaComercial } from './Dinero';

const LazyClubCava = lazy(() => import('./ClubCava'));

// "Para vos" (cava individual) o "Con amigos" (cava del grupo): cambia el hero, el video, las capturas de la app, los planes y el mensaje
type Modo = 'vos' | 'amigos';
const VIDEOS: Record<Modo, string> = { vos: '/club/landing/asi-funciona.mp4', amigos: '/club/landing/con-amigos.mp4' };
const HERO: Record<Modo, { titulo: string; bajada: string }> = {
  vos: {
    titulo: 'Una cava que crece sola.',
    bajada: 'Elegís cuánto vino comprar por mes y lo conseguís con hasta 40\u00a0% de descuento. Nosotros guardamos las botellas en la cava del club y vos seguís tu colección desde el celular, hasta el día que decidas abrirlas.',
  },
  amigos: {
    titulo: 'Los mejores vinos se abren con amigos.',
    bajada: 'Compartan una cava con su grupo: compran entre todos con hasta 40\u00a0% de descuento y nosotros guardamos las botellas. En cada juntada, la app registra qué abrieron, quiénes fueron y qué puntaje le puso cada uno.',
  },
};

// First slide is rendered live (ResumenSlide) so its numbers match /api/cava; the rest are screenshots
const SLIDES = [
  { src: '', alt: 'Tablero: Resumen de la cava' },
  { src: '/club/tablero-cepas.jpg', alt: 'Tablero: Cepas' },
  { src: '/club/tablero-anadas.jpg', alt: 'Tablero: Añadas' },
  { src: '/club/tablero-etiquetas.jpg', alt: 'Tablero: Etiquetas' },
];

function planLabel(total: number) {
  return total >= 100 ? 'Plan Gran Reserva' : 'Plan Reserva';
}


// WhatsApp: el único contacto. Las tres entradas (Planes, el cierre y el botón fijo) usan el mismo link.
const WHATSAPP = '5491165803342';
const MENSAJE: Record<Modo, string> = {
  vos: 'Hola, quiero empezar a coleccionar vinos con Club EDB.',
  amigos: 'Hola, queremos empezar una cava entre amigos con Club EDB.',
};

// Precios: el sugerido de cada vino; el de socios es el 60 % (40 % de descuento) y el total, la suma de lo que se ahorra
// precio sugerido de bodega, diciembre 2026
const PRECIOS: { vino: string; sugerido: number }[] = [
  { vino: 'El Enemigo Malbec', sugerido: 34500 },
  { vino: 'Angélica Zapata Malbec', sugerido: 49900 },
  { vino: 'Luca Malbec', sugerido: 47800 },
  { vino: 'Salentein Numina Malbec', sugerido: 20800 },
];
const precioSocio = (sugerido: number) => Math.round(sugerido * 0.6);
const AHORRO = PRECIOS.reduce((t, v) => t + v.sugerido - precioSocio(v.sugerido), 0);

// La app: las pestañas y la captura de cada una (public/club/landing/pantallas/), según el formato
const PANTALLAS: Record<Modo, { nombre: string; img: string; alt: string }[]> = {
  vos: [
    { nombre: 'Mi cava', img: 'micava-vos.jpg', alt: 'Mi cava en la app del club' },
    { nombre: 'Consumos', img: 'consumos-vos.jpg', alt: 'Consumos en la app del club' },
    { nombre: 'Compras', img: 'club.jpg', alt: 'Compras en la app del club' },
    { nombre: 'Valor', img: 'valor-vos.jpg', alt: 'Valor de la cava en la app del club' },
  ],
  amigos: [
    { nombre: 'Mi cava', img: 'micava-grupo.jpg', alt: 'Mi cava del grupo en la app del club' },
    { nombre: 'Juntadas', img: 'juntada.jpg', alt: 'Una juntada en la app del club' },
    { nombre: 'Compras', img: 'club.jpg', alt: 'Compras en la app del club' },
    { nombre: 'Valor', img: 'valor-grupo.jpg', alt: 'Valor de la cava del grupo en la app del club' },
  ],
};

export default function Club() {
  const [searchParams] = useSearchParams();
  const [modo, setModo] = useState<Modo>(() => (searchParams.get('modo') === 'amigos' ? 'amigos' : 'vos'));
  const [quieto] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // el mensaje de WhatsApp (con ?ref=, dice quién lo recomendó)
  const recomendo = (searchParams.get('ref') ?? '').trim();
  const mensaje = MENSAJE[modo] + (recomendo ? ` Me recomendó ${recomendo}.` : '');
  const linkWa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
  function tocarWa() {
    trackGA('Lead', { content_name: 'club_whatsapp_' + modo });
    trackPixel('Lead');
    trackClarity('club_whatsapp');
  }

  // botón fijo (celular): aparece cuando no hay otro botón de acción a la vista y ya se bajó más de 200 px
  const ctasRef = useRef<HTMLDivElement>(null);
  const ctaPlanesRef = useRef<HTMLAnchorElement>(null);
  const cierreRef = useRef<HTMLElement>(null);
  const pieRef = useRef<HTMLElement>(null);
  const [fija, setFija] = useState(false);
  useEffect(() => {
    const els = [ctasRef.current, ctaPlanesRef.current, cierreRef.current, pieRef.current].filter((x): x is HTMLElement => !!x);
    if (!('IntersectionObserver' in window) || !els.length) return;
    const visibles = new Map<Element, boolean>();
    const io = new IntersectionObserver(es => {
      es.forEach(e => visibles.set(e.target, e.isIntersecting));
      setFija(![...visibles.values()].some(Boolean) && window.scrollY > 200);
    }, { threshold: 0 });
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  // las pestañas de la app: avanzan solas cada 4,2 s mientras el celular está a la vista; al tocar una, dejan de avanzar
  const [tab, setTab] = useState(0);
  const autoRef = useRef(true);
  const telRef = useRef<HTMLDivElement>(null);
  function cambiarModo(m: Modo) {
    setModo(m);
    setTab(0);
  }
  useEffect(() => {
    const el = telRef.current;
    if (quieto || !el || !('IntersectionObserver' in window)) return;
    let enVista = false;
    const io = new IntersectionObserver(e => { enVista = e[0].isIntersecting; }, { threshold: 0.45 });
    io.observe(el);
    const t = window.setInterval(() => { if (autoRef.current && enVista) setTab(i => (i + 1) % 4); }, 4200);
    return () => { io.disconnect(); clearInterval(t); };
  }, [quieto]);

  // anclas con scroll suave (sin tocar el # de la URL: el modal del tablero usa el historial)
  function irA(e: MouseEvent, id: string) {
    e.preventDefault();
    const behavior: ScrollBehavior = quieto ? 'auto' : 'smooth';
    const el = id ? document.getElementById(id) : null;
    if (el) el.scrollIntoView({ behavior, block: 'start' });
    else window.scrollTo({ top: 0, behavior });
  }

  // el selector aparece en la cabecera cuando el del hero sale de la pantalla
  const heroSwRef = useRef<HTMLDivElement>(null);
  const [conSw, setConSw] = useState(false);
  useEffect(() => {
    const el = heroSwRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(e => setConSw(!e[0].isIntersecting && e[0].boundingClientRect.top < 100), { rootMargin: '-56px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // la portada: la cava se llena de a bloques en 9 segundos y vuelve a empezar (antes de pintar, para que no se vea llena un instante)
  const posterRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (quieto || !posterRef.current) return;
    const imgs = Array.from(posterRef.current.querySelectorAll<HTMLImageElement>('.lnd-poster-img'));
    const anims = imgs.slice(1).map((im, j) => {
      const a = (900 + (j + 1) * 800) / 9000;
      return im.animate(
        [{ opacity: 0, offset: 0 }, { opacity: 0, offset: a }, { opacity: 1, offset: a + 0.06 }, { opacity: 1, offset: 0.93 }, { opacity: 0, offset: 1 }],
        { duration: 9000, iterations: Infinity },
      );
    });
    return () => anims.forEach(x => x.cancel());
  }, [quieto]);

  // el video: capa a pantalla completa; la X, tocar afuera y Escape la cierran
  const [video, setVideo] = useState<Modo | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  function abrirVideo() {
    setVideo(modo);
    trackGA('club_video', { formato: modo });
    trackClarity('club_video');
  }
  function cerrarVideo() {
    const v = videoRef.current;
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    setVideo(null);
  }
  useEffect(() => {
    if (!video) return;
    lockScroll();
    videoRef.current?.play()?.catch(() => {});
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') cerrarVideo(); }
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); unlockScroll(); };
  }, [video]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slider
  const [slide, setSlide] = useState(0);
  const touchX0 = useRef<number | null>(null);
  const N = SLIDES.length;

  function goSlide(k: number) {
    setSlide(((k % N) + N) % N);
  }

  // Form
  const [fmt, setFmt] = useState<'Individual' | 'Grupal'>('Individual');
  const [home, setHome] = useState('');
  const [budget, setBudget] = useState(50);
  const [count, setCount] = useState(4);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [refVal, setRefVal] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);

  // Tablero modal
  type ModalState = 'closed' | 'open' | 'closing';
  const [modalState, setModalState] = useState<ModalState>('closed');
  const scrollYRef = useRef(0);
  const closingRef = useRef(false);
  const isModalVisible = modalState !== 'closed';

  const closeTimer = useRef<number | null>(null);

  function openModal() {
    // si venía cerrándose, cancelo el cierre pendiente: si no, el timeout
    // viejo cerraría el modal que se acaba de abrir
    if (closeTimer.current !== null) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    closingRef.current = false;
    scrollYRef.current = window.scrollY;
    history.pushState({ tableroModal: true }, '');
    setModalState('open');
    trackClarity('tablero_open');
    trackGA('tablero_open');
    trackPixel('tablero_open');
  }

  function closeModal() {
    if (closingRef.current) return;
    closingRef.current = true;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setModalState('closing');
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      closingRef.current = false;
      setModalState('closed');
      window.scrollTo(0, scrollYRef.current);
    }, reduced ? 0 : 220);
  }

  function closeModalAndPop() {
    if (closingRef.current) return;
    closeModal();
    history.back();
  }

  // El bloqueo del scroll de atrás vive acá y en ningún otro lado: React corre
  // el cleanup al cerrar Y al desmontar, así que no puede quedar colgado.
  useEffect(() => {
    if (!isModalVisible) return;
    lockScroll();
    return unlockScroll;
  }, [isModalVisible]);

  useEffect(() => () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!isModalVisible) return;

    // Si el tablero tiene abierto el panel "Cargar", el "atrás" (y el Escape)
    // lo tiene que cerrar a él, no al modal: el panel empujó su propia entrada
    // de historia y se encarga de consumirla.
    const panelArriba = () => !!document.querySelector('.cargar-abierto');

    function onPop() { if (!panelArriba()) closeModal(); }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !panelArriba()) closeModalAndPop();
    }

    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, [isModalVisible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pre-fill ?ref= URL param
  useEffect(() => {
    const r = searchParams.get('ref');
    if (r) setRefVal(r);
  }, [searchParams]);

  // Landing stats + phone resumen (fetched from /api/cava, fallback to JSON)
  const [resumen, setResumen] = useState<CavaResumen>(club001Resumen);

  // Los montos se muestran en pesos al dólar oficial del mes (viene en /api/cava). Hasta que llega, "…"; si no llega, en USD.
  const din = useDinero();
  const [dolarListo, setDolarListo] = useState(false);
  const q = (usd: number) => (dolarListo ? din.cuota(usd) : '…');
  const qVeces = (usd: number, n: number) => (dolarListo ? din.cuotaVeces(usd, n) : '…');
  const qChico = (usd: number) => (dolarListo ? din.chico(usd) : '…');

  useEffect(() => {
    fetch('/api/cava')
      .then(r => r.json())
      .then((d: any) => {
        ponerDolar(d?.dolar);
        setDolarListo(true);
        if (!d || !d.landing || d.error) return;
        const base = d.perfiles?.grupal && d.data?.grupal
          ? buildResumen(d.perfiles.grupal, d.data.grupal, d.landing.abiertas)
          : club001Resumen;
        setResumen({ ...base, enGuarda: d.landing.enGuarda, abiertas: d.landing.abiertas });
      })
      .catch(() => { setDolarListo(true); });
  }, []);

  // Derived
  const isGrupal = fmt === 'Grupal';
  const total = isGrupal ? budget * count : budget;
  const isGR = total >= 100;

  async function handleSubmit() {
    if (!name.trim()) { nameRef.current?.focus(); return; }
    if (!contact.trim()) { contactRef.current?.focus(); return; }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/club-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre:       name.trim(),
          celular:      contact.trim(),
          formato:      fmt,
          integrantes:  isGrupal ? count : null,
          cuota:        budget,
          guardaEnCasa: home || null,
          recomienda:   refVal.trim() || null,
          urlOrigen:    window.location.href,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error || 'Error del servidor');
      }
      const json = await res.json() as { ok?: boolean };
      if (!json.ok) throw new Error('Error del servidor');
      trackGA('Lead', { content_name: isGR ? 'club_gran_reserva' : 'club_reserva' });
      trackPixel('Lead');
      trackClarity('club_lead');
      setSubmitted(true);
      setTimeout(() => {
        document.getElementById('alta')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    } catch (_e) {
      setSubmitError('No pudimos enviar tus datos. Probá de nuevo o escribínos por WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  }

  const confirmChannel = contact.includes('@') ? 'email' : 'WhatsApp';

  return (
    <div className="club-root">
      {/* la landing va en .lnd; el modal del tablero, afuera, como hermano (BotonSesion monta su panel en .club-root) */}
      <div className="lnd">

      {/* SVG sprite */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <symbol id="crest" viewBox="0 0 60 72">
          <path d="M4 6 H56 V40 C56 56 44 66 30 71 C16 66 4 56 4 40 Z" fill="none" stroke="currentColor" strokeWidth="2.5"/>
          <path d="M4 6 H56 V40 C56 56 44 66 30 71 C16 66 4 56 4 40 Z" fill="rgba(169,132,60,.08)"/>
          <path d="M21 20 H39 M22 20 C22 30 26 34 30 34 C34 34 38 30 38 20" fill="none" stroke="currentColor" strokeWidth="2"/>
          <path d="M30 34 V48 M23 49 H37" fill="none" stroke="currentColor" strokeWidth="2"/>
          <circle cx="30" cy="14" r="1.6" fill="currentColor"/>
        </symbol>
        <symbol id="ic-person" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.8"/>
          <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        </symbol>
        <symbol id="ic-group" viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8"/>
          <path d="M2.5 19c0-3.4 2.9-5.4 6.5-5.4s6.5 2 6.5 5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M16 5.5a3.4 3.4 0 0 1 0 6.6M17.5 13.8c2.6.4 4.5 2.2 4.5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        </symbol>
      </svg>

      {/* Cabecera */}
      <header className={`lnd-top${conSw ? ' lnd-con-sw' : ''}`}>
        <div className="lnd-w lnd-top-w">
          <a className="lnd-marca lnd-foco" href="#" aria-label="Club EDB, inicio" onClick={e => irA(e, '')}>
            <img className="lnd-img lnd-marca-img" src="/logo-edb-negro.png" alt="EDB" width={66} height={22} />
            <span className="lnd-marca-i" aria-hidden="true" />
            <span className="lnd-marca-b">Club</span>
          </a>
          <nav className="lnd-nav" aria-label="Secciones">
            <a className="lnd-nav-a lnd-foco" href="#precios" onClick={e => irA(e, 'precios')}>Precios</a>
            <a className="lnd-nav-a lnd-foco" href="#app" onClick={e => irA(e, 'app')}>La app</a>
            <a className="lnd-nav-a lnd-foco" href="#planes" onClick={e => irA(e, 'planes')}>Planes</a>
          </nav>
          <div className="lnd-der">
            <Selector modo={modo} onModo={cambiarModo} clase="lnd-sw-d" />
            <a className="lnd-tienda lnd-foco" href="https://www.estaciondebebidas.com/" target="_blank" rel="noopener noreferrer">Tienda online</a>
            <BotonSesion variante="claro" />
          </div>
        </div>
        <div className="lnd-sw-barra">
          <div className="lnd-w lnd-sw-barra-w"><Selector modo={modo} onModo={cambiarModo} /></div>
        </div>
      </header>

      {/* Hero */}
      <section className="lnd-sec lnd-hero">
        <div className="lnd-w lnd-hero-w">
          <div className="lnd-hero-txt">
            <Selector modo={modo} onModo={cambiarModo} swRef={heroSwRef} />
            <h1 className="lnd-h1">{HERO[modo].titulo}</h1>
            <p className="lnd-lead">{HERO[modo].bajada}</p>
            <div className="lnd-ctas" ref={ctasRef}>
              <a className="lnd-btn lnd-pri lnd-foco" href="#planes" onClick={e => irA(e, 'planes')}>Ver planes</a>
              <button className="lnd-btn lnd-secu lnd-foco" type="button" onClick={openModal}>Explorá una cava real</button>
            </div>
          </div>
          <button className="lnd-poster lnd-foco" type="button" ref={posterRef} aria-label="Ver el video, 45 segundos" onClick={abrirVideo}>
            {(quieto ? [5] : [0, 1, 2, 3, 4, 5]).map(i => (
              <img key={i} className="lnd-img lnd-poster-img" src={`/club/landing/cava${i}.jpg`} alt="" {...(quieto || i === 0 ? {} : { fetchpriority: 'low' })} />
            ))}
            <span className="lnd-play" />
            <span className="lnd-dur">0:45</span>
          </button>
        </div>
      </section>

      {/* Precios */}
      <section className="lnd-sec lnd-precios" id="precios">
        <div className="lnd-w lnd-precios-cols">
          <h2 className="lnd-h2">Hasta 40{'\u00a0'}% de descuento en todos los vinos</h2>
          <div className="lnd-carta" role="table" aria-label="Precio sugerido de bodega y precio para socios">
            <div className="lnd-carta-f lnd-cab" role="row">
              <span role="columnheader" />
              <span role="columnheader">Sugerido de bodega</span>
              <span role="columnheader" className="lnd-soc">Para socios</span>
            </div>
            {PRECIOS.map(v => (
              <div className="lnd-carta-f lnd-fila" role="row" key={v.vino}>
                <span className="lnd-nm" role="cell">{v.vino}</span>
                <s className="lnd-sug" role="cell">{formatPesos(v.sugerido)}</s>
                <b className="lnd-socio" role="cell">{formatPesos(precioSocio(v.sugerido))}</b>
              </div>
            ))}
          </div>
          <div className="lnd-total">
            <span className="lnd-total-tx">En estas cuatro<br />botellas ahorrás</span>
            <b className="lnd-total-n">{formatPesos(AHORRO)}</b>
          </div>
        </div>
      </section>

      {/* La app */}
      <section className="lnd-sec lnd-app lnd-osc" id="app">
        <div className="lnd-w lnd-app-cols">
          <div className="lnd-izq">
            <h2 className="lnd-h2">Toda tu colección en tu celular</h2>
            <div className="lnd-tabs" role="tablist" aria-label="Secciones de la app">
              {PANTALLAS[modo].map((p, i) => (
                <button key={p.nombre} type="button" role="tab" className="lnd-tab lnd-foco" aria-selected={i === tab}
                  onClick={() => { autoRef.current = false; setTab(i); }}>
                  {p.nombre}
                </button>
              ))}
            </div>
          </div>
          <div className="lnd-tel">
            <div className="lnd-tel-p" ref={telRef}>
              {PANTALLAS[modo].map((p, i) => (
                <img key={modo + p.img} className={`lnd-img lnd-scr${i === tab ? '' : ' lnd-scr-off'}`} src={`/club/landing/pantallas/${p.img}`}
                  alt={p.alt} aria-hidden={i !== tab} width={780} height={1382} loading="lazy" />
              ))}
            </div>
          </div>
          <div className="lnd-app-pie">
            <button className="lnd-btn lnd-linea lnd-foco" type="button" onClick={openModal}>Explorá una cava real</button>
          </div>
        </div>
      </section>

      {/* Planes */}
      <section className="lnd-sec lnd-planes" id="planes">
        <div className="lnd-w lnd-planes-cols">
          <h2 className="lnd-h2">Elegí cuánto vino comprar por mes</h2>
          <div className="lnd-tabla">
            <div className="lnd-tp" role="table" aria-label="Planes del club">
              <div className="lnd-c lnd-hd lnd-vacio" /><div className="lnd-c lnd-hd lnd-r">Reserva</div><div className="lnd-c lnd-hd lnd-g">Gran Reserva</div>
              <div className="lnd-c lnd-l">Vino por mes{modo === 'amigos' && <small className="lnd-tp-s">entre todos</small>}</div>
              <div className="lnd-c lnd-r lnd-precio"><small className="lnd-tp-s">desde</small><b className="lnd-tp-b">{q(50)}</b><small className="lnd-tp-s">USD{'\u00a0'}50 a 99</small></div>
              <div className="lnd-c lnd-g lnd-precio"><small className="lnd-tp-s">desde</small><b className="lnd-tp-b">{q(100)}</b><small className="lnd-tp-s">USD{'\u00a0'}100 o más</small></div>
              <div className="lnd-c lnd-l">Descuento</div><div className="lnd-c lnd-r">hasta 30{'\u00a0'}%</div><div className="lnd-c lnd-g">hasta 40{'\u00a0'}%</div>
              <div className="lnd-c lnd-l">Guarda incluida</div><div className="lnd-c lnd-r">30 botellas</div><div className="lnd-c lnd-g">60 botellas</div>
              <div className="lnd-c lnd-l">Vinos escasos</div><div className="lnd-c lnd-r lnd-no">—</div><div className="lnd-c lnd-g">48{'\u00a0'}h antes</div>
              <div className="lnd-c lnd-l lnd-fin">App del club</div><div className="lnd-c lnd-r lnd-fin"><Incluida /></div><div className="lnd-c lnd-g lnd-fin"><Incluida /></div>
            </div>
            <div className="lnd-cond-linea"><LineaComercial texto="condiciones" /></div>
          </div>
          <div className="lnd-accion">
            <a className="lnd-btn lnd-pri lnd-ancho lnd-foco" ref={ctaPlanesRef} href={linkWa} target="_blank" rel="noopener noreferrer" onClick={tocarWa}>Empezar por WhatsApp</a>
            <Link className="lnd-cond lnd-foco" to="/club/condiciones">Condiciones</Link>
          </div>
        </div>
      </section>

      {/* Cierre */}
      <section className="lnd-sec lnd-cierre" id="empezar" ref={cierreRef}>
        <div className="lnd-w lnd-cierre-w">
          <h2 className="lnd-h2">Empezá con un mensaje</h2>
          <a className="lnd-msj lnd-foco" href={linkWa} target="_blank" rel="noopener noreferrer" aria-label="Mandar este mensaje por WhatsApp" onClick={tocarWa}>
            <span className="lnd-msj-tx">{mensaje}</span>
            <span className="lnd-msj-i">
              <svg className="lnd-msj-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </a>
        </div>
      </section>

      {/* Pie */}
      <footer className="lnd-pie" ref={pieRef}>
        <div className="lnd-w lnd-pie-w">
          <a className="lnd-marca lnd-foco" href="#" aria-label="Club EDB, inicio" onClick={e => irA(e, '')}>
            <img className="lnd-img lnd-marca-img" src="/logo-edb-blanco.png" alt="EDB" width={66} height={22} loading="lazy" />
            <span className="lnd-marca-i" aria-hidden="true" />
            <span className="lnd-marca-b">Club</span>
          </a>
          <ul className="lnd-pie-ul">
            <li><Link className="lnd-pie-a lnd-foco" to="/club/condiciones">Condiciones</Link></li>
            <li><Link className="lnd-pie-a lnd-foco" to="/club/referidos">Referidos</Link></li>
            <li><a className="lnd-pie-a lnd-foco" href="https://www.estaciondebebidas.com/" target="_blank" rel="noopener noreferrer">Tienda online</a></li>
            <li><a className="lnd-pie-a lnd-foco" href="/#local-barracas">Locales</a></li>
          </ul>
          <p className="lnd-legal">Beber con moderación. Prohibida su venta a menores de 18 años.</p>
        </div>
      </footer>

      {/* Botón fijo (solo celular) */}
      <div className={`lnd-fija${fija ? ' lnd-on' : ''}`}>
        <a className="lnd-btn lnd-pri lnd-ancho lnd-foco" href={linkWa} target="_blank" rel="noopener noreferrer" onClick={tocarWa}>Empezar por WhatsApp</a>
      </div>

      {/* El video */}
      {video && (
        <div className="lnd-capa" role="dialog" aria-modal="true" aria-label="Video del club" onClick={e => { if (e.target === e.currentTarget) cerrarVideo(); }}>
          <button className="lnd-x lnd-foco" type="button" aria-label="Cerrar el video" onClick={cerrarVideo}>×</button>
          <video ref={videoRef} className="lnd-video" src={VIDEOS[video]} controls playsInline preload="none" />
        </div>
      )}
      </div>

      {/* Tablero modal — lazy-loaded, opens on "Abrir el tablero" */}
      {isModalVisible && (
        <div
          className={`tablero-overlay${modalState === 'closing' ? ' closing' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Tablero de la cava"
          onClick={closeModalAndPop}
        >
          <div
            className={`tablero-modal-panel${modalState === 'closing' ? ' closing' : ''}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="tablero-modal-body">
              {/* drag handle — mobile only */}
              <div className="tablero-handle" aria-hidden="true" />
              {/* sticky close button — always visible when scrolling */}
              <div className="tablero-close-row">
                <button
                  className="tablero-modal-close"
                  type="button"
                  aria-label="Cerrar"
                  onClick={closeModalAndPop}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <Suspense fallback={<div className="tablero-modal-loading">Cargando tablero…</div>}>
                <LazyClubCava />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Live replica of the tablero "Resumen" screenshot, fed by /api/cava (or the JSON fallback)
function ResumenSlide({ r, label }: { r: CavaResumen; label: string }) {
  return (
    <div className="pres" role="img" aria-label={`${label}: ${r.enGuarda} botellas en guarda, ${r.abiertas} vinos consumidos`}>
      <div className="pres-top">
        <span className="pres-brand"><Crest />Club EDB</span>
        <span className="pres-tag">Tu cava, en tiempo real</span>
      </div>
      <div className="pres-body">
        <div className="pres-pick">
          <div className="on">Cava del club<small>Grupal · del grupo</small></div>
          <div>Cava individual<small>Cartera propia</small></div>
        </div>
        <div className="pres-perfil">
          <span className="pres-av"><Crest /></span>
          <div>
            <div className="pres-name">{r.nombre}{r.alias && <small>{r.alias}</small>}</div>
            <div className="pres-meta">
              Cava grupal · {r.miembros} miembros · Fundada {r.fundado} · {r.abiertas} vinos consumidos
            </div>
          </div>
        </div>
        <div className="pres-stats">
          <div>
            <b>{r.enGuarda}</b><span>botellas en guarda</span>
            {r.eq750 > r.enGuarda && <em>equivalen a {r.eq750} de 750 ml</em>}
          </div>
          <div><b>{r.bodegas}</b><span>bodegas distintas</span></div>
          <div><b>{r.edad} <small>años</small></b><span>edad promedio</span></div>
          <div><b>{r.cepas}</b><span>cepas distintas</span></div>
        </div>
        <div className="pres-lock">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10.5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <div><b>Valor de la cava</b><span>Disponible para miembros del club</span></div>
        </div>
      </div>
    </div>
  );
}

function Crest() {
  return (
    <svg className="pres-crest" viewBox="0 0 60 72" aria-hidden="true">
      <path d="M4 6 H56 V40 C56 56 44 66 30 71 C16 66 4 56 4 40 Z" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M21 20 H39 M22 20 C22 30 26 34 30 34 C34 34 38 30 38 20" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M30 34 V48 M23 49 H37" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

// "Para vos / Con amigos": hay tres (hero, cabecera en compu y segunda fila de la cabecera en celular) y muestran lo mismo
function Selector({ modo, onModo, clase, swRef }: { modo: Modo; onModo: (m: Modo) => void; clase?: string; swRef?: Ref<HTMLDivElement> }) {
  return (
    <div className={`lnd-sw${clase ? ' ' + clase : ''}`} role="group" aria-label="¿Para quién es la cava?" ref={swRef}>
      {(['vos', 'amigos'] as const).map(m => (
        <button key={m} type="button" className="lnd-sw-b lnd-foco" aria-pressed={modo === m} onClick={() => onModo(m)}>
          {m === 'vos' ? 'Para vos' : 'Con amigos'}
        </button>
      ))}
    </div>
  );
}

// el ✓ de la tabla de planes
function Incluida() {
  return (
    <svg className="lnd-tp-ok" viewBox="0 0 15 12" role="img" aria-label="incluida">
      <path d="M1.5 6.3l4 4L13.5 1.7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
