import { useState, useRef, useEffect, useLayoutEffect, lazy, Suspense, type MouseEvent, type Ref } from 'react';
import { useSearchParams, Link } from 'react-router';
import './club.css';
import './landing.css';
import { trackClarity, trackGA, trackPixel } from '../app/utils';
import { club001, club001Resumen, buildResumen, type CavaResumen } from './data/cava-stats';
import { lockScroll, unlockScroll } from './scroll-lock';
import { BotonSesion } from './Sesion';
import { ponerDolar, useDinero } from './montos';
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


export default function Club() {
  const [searchParams] = useSearchParams();
  const [modo, setModo] = useState<Modo>(() => (searchParams.get('modo') === 'amigos' ? 'amigos' : 'vos'));
  const [quieto] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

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
            <Selector modo={modo} onModo={setModo} clase="lnd-sw-d" />
            <a className="lnd-tienda lnd-foco" href="https://www.estaciondebebidas.com/" target="_blank" rel="noopener noreferrer">Tienda online</a>
            <BotonSesion variante="claro" />
          </div>
        </div>
        <div className="lnd-sw-barra">
          <div className="lnd-w lnd-sw-barra-w"><Selector modo={modo} onModo={setModo} /></div>
        </div>
      </header>

      {/* Hero */}
      <section className="lnd-sec lnd-hero">
        <div className="lnd-w lnd-hero-w">
          <div className="lnd-hero-txt">
            <Selector modo={modo} onModo={setModo} swRef={heroSwRef} />
            <h1 className="lnd-h1">{HERO[modo].titulo}</h1>
            <p className="lnd-lead">{HERO[modo].bajada}</p>
            <div className="lnd-ctas">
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

      {/* Colecciones — tablero del club */}
      <section id="colecciones" className="wrap">
        <div className="tab-grid">
          <div>
            <h2 className="sec-title">Así vas a ver tu cava</h2>
            <p className="sec-intro">
              Este es el tablero de Barraquitas, donde empezó todo: cada botella que guardan
              y que consumieron. Es la misma herramienta que vas a tener vos.
            </p>
            <div className="tab-stats">
              <div><div className="n">{resumen.enGuarda}</div><div className="l">botellas en guarda</div></div>
              <div><div className="n">{resumen.abiertas}</div><div className="l">botellas abiertas</div></div>
              <div><div className="n">{club001.desde}</div><div className="l">guardando desde</div></div>
              <div><div className="n">{q(50)}</div><div className="l">por socio, por mes</div></div>
            </div>
            <div className="tab-cta">
              <button className="btn btn-solid" type="button" onClick={openModal}>Abrir el tablero</button>
            </div>
          </div>

          <div className="phone-wrap">
            <div className="phone" aria-label="Así se ve el tablero en el celular">
              <div className="screen shots">
                <div
                  className="slider"
                  onTouchStart={e => { touchX0.current = e.touches[0].clientX; }}
                  onTouchEnd={e => {
                    if (touchX0.current === null) return;
                    const dx = e.changedTouches[0].clientX - touchX0.current;
                    if (Math.abs(dx) > 40) goSlide(slide + (dx < 0 ? 1 : -1));
                    touchX0.current = null;
                  }}
                >
                  <div
                    className="slides"
                    style={{ transform: `translateX(-${slide * 100}%)` }}
                  >
                    {SLIDES.map(s => (
                      <div className="slide" key={s.alt}>
                        {s.src
                          ? <img src={s.src} alt={s.alt} draggable={false} />
                          : <ResumenSlide r={resumen} label={s.alt} />}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="dots">
              {SLIDES.map((s, j) => (
                <button
                  key={j}
                  className={`dot${slide === j ? ' on' : ''}`}
                  aria-label={s.alt}
                  onClick={() => goSlide(j)}
                />
              ))}
            </div>
            <p className="phone-note">Así se ve el tablero de Barraquitas.</p>
          </div>
        </div>
      </section>

      {/* Beneficios */}
      <section id="beneficios" className="wrap">
        <h2 className="sec-title">Beneficios de Club EDB</h2>
        <div className="bgroups">
          <div className="bgroup">
            <h3>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.4" />
              </svg>
              Pagás menos
            </h3>
            <div className="bitem">
              <b>Hasta 40% de descuento sobre sugerido de bodega</b>
              <span>Ves el ahorro en cada botella.</span>
            </div>
            <div className="bitem">
              <b>Todos los estilos y regiones</b>
              <span>Íconos, joyitas de gama media y todas las cepas, sin importar tu presupuesto.</span>
            </div>
          </div>
          <div className="bgroup">
            <h3>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9" />
              </svg>
              Añejás más
            </h3>
            <div className="bitem">
              <b>Guarda profesional incluida</b>
              <span>Cuidamos tus vinos como si fueran nuestros, sin ocupar lugar en tu casa.</span>
            </div>
            <div className="bitem">
              <b>Tu cava en el celular</b>
              <span>Qué tenés, cuánto lleva guardada cada botella, y un informe de tu colección cada año.</span>
            </div>
          </div>
          <div className="bgroup">
            <h3>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 3h10c0 5-1.5 8-5 8S7 8 7 3zM12 11v9M8 21h8" />
              </svg>
              Tomás mejor
            </h3>
            <div className="bitem">
              <b>Tu colección arranca con años encima</b>
              <span>Desde el primer mes te asignamos botellas añejadas.</span>
            </div>
            <div className="bitem">
              <b>Aprendemos tu gusto</b>
              <span>Puntuás lo que abrís y afinamos lo que te asignamos.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Planes */}
      <section id="planes" className="selector">
        <div className="wrap">
          <h2 className="sec-title">Planes y formatos</h2>
          <div className="compare">
            <table>
              <thead>
                <tr>
                  <th className="feat"></th>
                  <th>
                    <div className="plan-tab"><span className="pname">Reserva</span></div>
                  </th>
                  <th className="hot">
                    <div className="plan-tab plan-tab-hot"><span className="pname">Gran Reserva</span></div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="pricerow">
                  <td className="feat">
                    <span className="pricerow-label">Presupuesto mensual</span>
                    <span className="compare-feat-note">El monto lo elegís vos</span>
                  </td>
                  <td className="pricerow-amt">Desde {q(50)} por mes</td>
                  <td className="hot pricerow-amt">Desde {q(100)} por mes</td>
                </tr>
                <tr>
                  <td className="feat">Descuento sobre sugerido de bodega</td>
                  <td>Hasta 30%</td>
                  <td className="hot">Hasta 40%</td>
                </tr>
                <tr>
                  <td className="feat">Guarda incluida</td>
                  <td>30 botellas</td>
                  <td className="hot">60 botellas</td>
                </tr>
                <tr>
                  <td className="feat">Guarda extra, por botella al mes</td>
                  <td>{qChico(0.15)}</td>
                  <td className="hot">{qChico(0.10)}</td>
                </tr>
                <tr>
                  <td className="feat">Tablero de tu cava en el celular</td>
                  <td>✓</td>
                  <td className="hot">✓</td>
                </tr>
                <tr>
                  <td className="feat">Prioridad en vinos escasos</td>
                  <td className="no">—</td>
                  <td className="hot">✓</td>
                </tr>
              </tbody>
            </table>
          </div>
          <LineaComercial texto="landing" />

          <div className="fmt3">
            <span className="fmt3-label">Solo o con amigos</span>
            <div className="fmt3-grid">
              <div className="fo">
                <div className="fh">
                  <svg><use href="#ic-person" /></svg>
                  Individual
                </div>
                <p>Tu presupuesto, tu cava.</p>
                <div className="num"><b>{q(50)}*</b><small>por mes</small></div>
              </div>
              <div className="fo">
                <div className="fh">
                  <svg><use href="#ic-group" /></svg>
                  Grupal
                </div>
                <p>Suman cuotas y llegan más fácil a Gran Reserva.</p>
                <div className="num"><b>{qVeces(50, 7)}*</b><small>7 × {q(50)} por mes</small></div>
              </div>
            </div>
            <p className="fmt-note">* Montos de ejemplo.</p>
          </div>
        </div>
      </section>

      {/* Alta */}
      <section id="alta" className="signup">
        <div className="wrap">
          <h2 className="sec-title">Anotate y coordinamos</h2>

          {!submitted ? (
            <div className="su-grid">
              <div className="suform">
                {/* Formato */}
                <div className="field">
                  <span>Cómo entrás</span>
                  <div className="opts">
                    {(['Individual', 'Grupal'] as const).map(f => (
                      <div
                        key={f}
                        className={`opt${fmt === f ? ' on' : ''}`}
                        onClick={() => setFmt(f)}
                      >
                        <b>{f}</b>
                        <small>{f === 'Individual' ? 'Tu cava' : 'Con amigos'}</small>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Count — Grupal only */}
                {isGrupal && (
                  <div className="field">
                    <span>¿Cuántos son?</span>
                    <input
                      className="in"
                      type="number"
                      min={2}
                      step={1}
                      value={count}
                      inputMode="numeric"
                      onChange={e => setCount(Math.max(2, parseInt(e.target.value, 10) || 2))}
                    />
                  </div>
                )}

                {/* Budget */}
                <div className="field">
                  <span>{isGrupal ? 'Cuánto pone cada uno por mes' : 'Cuánto ponés por mes'}</span>
                  <div className="budget-row">
                    <span className="cur">USD</span>
                    <input
                      className="in"
                      type="number"
                      min={50}
                      step={5}
                      value={budget}
                      inputMode="numeric"
                      onChange={e => setBudget(Math.max(50, parseInt(e.target.value, 10) || 50))}
                    />
                    <span className="bandtag reg">{planLabel(total)}</span>
                  </div>
                  {isGrupal && budget > 0 && count > 0 ? (
                    <div className="gtotal">
                      Cada uno: <b>{q(budget)}</b> · Total del grupo: <b>{qVeces(budget, count)} por mes</b>
                    </div>
                  ) : (
                    <div className="gtotal">Hoy: <b>{q(budget)} por mes</b></div>
                  )}
                </div>

                {/* Home wine */}
                <div className="field">
                  <span>¿Ya guardás vino en tu casa?</span>
                  <div className="opts">
                    {['Sí', 'No'].map(h => (
                      <div
                        key={h}
                        className={`opt inline${home === h ? ' on' : ''}`}
                        onClick={() => setHome(h)}
                      >
                        <b>{h}</b>
                        <small>{h === 'Sí' ? 'tengo cava o guardo' : 'arranco de cero'}</small>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Name */}
                <div className="field tight">
                  <input
                    ref={nameRef}
                    className="in"
                    type="text"
                    placeholder="Nombre"
                    aria-label="Nombre"
                    autoComplete="name"
                    value={name}
                    onChange={e => setName(e.target.value)}
                  />
                </div>

                {/* Contact */}
                <div className="field tight">
                  <input
                    ref={contactRef}
                    className="in"
                    type="tel"
                    placeholder="Celular"
                    aria-label="Celular"
                    autoComplete="tel"
                    inputMode="tel"
                    value={contact}
                    onChange={e => setContact(e.target.value)}
                  />
                </div>

                {/* Referral */}
                <div className="field">
                  <input
                    className="in"
                    type="text"
                    placeholder="¿Quién te recomendó? (opcional)"
                    aria-label="Quién te recomendó (opcional)"
                    value={refVal}
                    onChange={e => setRefVal(e.target.value)}
                  />
                </div>

                <button
                  className="btn btn-solid"
                  style={{ width: '100%', padding: '14px' }}
                  onClick={handleSubmit}
                  disabled={submitting}
                >
                  {submitting ? 'Enviando…' : 'Quiero sumarme'}
                </button>
                {submitError && (
                  <div className="submit-error">
                    <p>{submitError}</p>
                    <a
                      className="btn btn-ghost"
                      href="https://wa.me/5491165803342"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ marginTop: 10, display: 'inline-block' }}
                    >Escribir por WhatsApp</a>
                  </div>
                )}
              </div>

              {/* Live plan panel — hidden ≤820px via CSS */}
              <aside className="receipt plan-live" aria-live="polite">
                <h3>Tu plan</h3>
                <div className="rline">
                  <span>Cómo entrás</span>
                  <b>{isGrupal ? (count ? `Grupal, ${count} personas` : 'Grupal') : 'Individual'}</b>
                </div>
                <div className="rline">
                  <span>Por mes</span>
                  <b>{isGrupal ? `${qVeces(budget, count)} el grupo` : q(budget)}</b>
                </div>
                <div className="rline">
                  <span>Plan</span>
                  <b>{isGR ? 'Gran Reserva' : 'Reserva'}</b>
                </div>
                <div className="rline">
                  <span>Descuento sobre sugerido</span>
                  <b>{isGR ? 'Hasta 40%' : 'Hasta 30%'}</b>
                </div>
                <div className="rline">
                  <span>Guarda incluida</span>
                  <b>{isGR ? '60 botellas' : '30 botellas'}</b>
                </div>
                <div className="rline">
                  <span>Prioridad en vinos escasos</span>
                  <b>{isGR ? 'Sí' : '—'}</b>
                </div>
              </aside>
            </div>
          ) : (
            /* Confirmation */
            <div
              className="receipt confirm"
              style={{ display: 'block', maxWidth: 560, marginTop: 34 }}
              aria-live="polite"
            >
              <h3>Listo, te anotamos</h3>
              <div className="rline"><span>Nombre</span><b>{name}</b></div>
              <div className="rline">
                <span>Cómo entrás</span>
                <b>{isGrupal ? 'Grupal · cava compartida' : 'Individual'}</b>
              </div>
              {isGrupal && (
                <div className="rline"><span>Integrantes</span><b>{count}</b></div>
              )}
              <div className="rline">
                <span>Por mes</span>
                <b>
                  {isGrupal
                    ? `${q(budget)} cada uno · ${qVeces(budget, count)} el grupo`
                    : q(budget)}
                </b>
              </div>
              <div className="rline"><span>Plan</span><b>{planLabel(total)}</b></div>
              <div className="rline"><span>Guarda en casa</span><b>{home || '—'}</b></div>
              {refVal && (
                <div className="rline"><span>Te recomendó</span><b>{refVal}</b></div>
              )}
              <div className="stamp">
                Te escribimos por {confirmChannel} para arrancar.
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="wrap">
        <div className="frow">
          <div className="brandmark">
            <svg className="crest" style={{ color: 'var(--burgundy)', width: 26, height: 31 }}>
              <use href="#crest" />
            </svg>
            <span><b>Club EDB</b> — una sección de Estación de Bebidas</span>
          </div>
          <span className="reg">Vinos de guarda · desde 2021</span>
        </div>
        <p style={{ margin: '18px 0 0' }}>
          <Link className="ref" to="/club/referidos">Programa de referidos</Link>
          {' · '}
          <Link className="ref" to="/club/condiciones">Condiciones del club</Link>
        </p>
      </footer>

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
