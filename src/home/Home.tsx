import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import './home.css';
import {
  TIENDA, INSTAGRAM, BOX_TODAS, MENSAJE_DEGUSTACIONES, FOTO_LOCALES,
  categorias, box, botellas, enTienda, enWhatsApp,
} from './datos';
import { useEstadoLocales, esDeDia } from './useEstadoLocales';
import { useBoxTienda, textoPrecio } from './useBoxTienda';
import { usePagina } from '../comun/usePagina';
import { trackClarity, trackGA } from '../app/utils';

// Home de edb.com.ar: el mosaico kraft (Tienda online, Club EDB, Locales y Degustaciones) en una sola pantalla.
// El diseño es el de la maqueta; los datos están en datos.ts y en src/comun/locales.ts.

const BUSCA_LARGA = 'Buscá entre más de 1.300 productos. Envío gratis en CABA desde $160.000';
const BUSCA_CORTA = 'Buscá entre más de 1.300 productos';

// links viejos de la home anterior: ahora viven en /locales
const ANCLAS_VIEJAS: Record<string, string> = {
  '#local-barracas': '/locales#barracas',
  '#local-flores': '/locales#flores',
};

const Flecha = ({ className }: { className: string }) => (
  <span className={className} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
  </span>
);

const Tilde = () => (
  <svg className="hm-tilde" viewBox="0 0 24 24" fill="none" stroke="#F2B544" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export default function Home() {
  const { hash } = useLocation();
  const destino = ANCLAS_VIEJAS[hash];
  if (destino) return <Navigate to={destino} replace />;
  return <Mosaico />;
}

function Mosaico() {
  usePagina({
    titulo: 'EDB Estación de Bebidas · Vinoteca en Barracas y Flores',
    descripcion: 'Vinos, espumantes, whisky y destilados. Tienda online con envío, Club EDB para comprar y guardar vinos, y locales en Barracas y Flores. Desde 2013.',
    canonical: 'https://edb.com.ar/',
  });

  // fondo kraft también detrás de la página (rebote del scroll, barra del navegador en el celular)
  useEffect(() => {
    document.body.style.backgroundColor = '#CBB189';
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#CBB189';
    document.head.appendChild(meta);
    return () => { document.body.style.backgroundColor = ''; meta.remove(); };
  }, []);

  useEffect(() => { trackGA('home_vista'); trackClarity('home_vista'); }, []);

  // una sola escucha de clics: cada link medible lleva data-ev="destino" o "destino:detalle"
  const alClic = (e: MouseEvent<HTMLDivElement>) => {
    const el = (e.target as Element).closest('[data-ev]');
    if (!el) return;
    const [destino, ...resto] = (el.getAttribute('data-ev') ?? '').split(':');
    const detalle = resto.join(':');
    trackGA('home_clic', detalle ? { destino, detalle } : { destino });
    trackClarity('home_clic_' + destino);
  };

  // ---- buscador: frase larga si entra (caja de al menos 11,3 veces su alto y pantalla de 1100 o más) ----
  const formRef = useRef<HTMLFormElement>(null);
  const qRef = useRef<HTMLInputElement>(null);
  const [larga, setLarga] = useState(true);
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const medir = () => {
      const { width, height } = form.getBoundingClientRect();
      setLarga(window.innerWidth >= 1100 && height > 0 && width >= 11.3 * height);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(form);
    return () => ro.disconnect();
  }, []);
  const alBuscar = (e: FormEvent<HTMLFormElement>) => {
    const termino = qRef.current?.value.trim() ?? '';
    if (!termino) { e.preventDefault(); qRef.current?.focus(); return; }
    trackGA('home_busqueda', { termino });
    trackClarity('home_busqueda');
  };

  // ---- EDB Box: scroll nativo; en computadora, flechas de a dos tarjetas ----
  const cajas = useBoxTienda(box);
  const pistaRef = useRef<HTMLDivElement>(null);
  const [bordes, setBordes] = useState({ inicio: true, fin: false });
  useEffect(() => {
    const pista = pistaRef.current;
    if (!pista) return;
    const medir = () => setBordes({
      inicio: pista.scrollLeft <= 2,
      fin: pista.scrollLeft + pista.clientWidth >= pista.scrollWidth - 2,
    });
    medir();
    pista.addEventListener('scroll', medir, { passive: true });
    const ro = new ResizeObserver(medir);
    ro.observe(pista);
    return () => { pista.removeEventListener('scroll', medir); ro.disconnect(); };
  }, [cajas.length]);
  const mover = (sentido: 1 | -1) => {
    const pista = pistaRef.current;
    const tarjeta = pista?.querySelector<HTMLElement>('.hm-box');
    if (!pista || !tarjeta) return;
    const paso = tarjeta.offsetWidth + (parseFloat(getComputedStyle(pista).columnGap) || 0);
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pista.scrollBy({ left: sentido * 2 * paso, behavior: quieto ? 'auto' : 'smooth' });
  };

  // ---- locales: abierto/cerrado en vivo; la foto de día solo si hay, algún local abierto y es de día ----
  const { ahora, locales, algunoAbierto } = useEstadoLocales();
  const foto = FOTO_LOCALES.dia && algunoAbierto && esDeDia(ahora) ? FOTO_LOCALES.dia : FOTO_LOCALES.noche;

  return (
    <div className="hm-fondo">
      <div className="hm" onClick={alClic}>
        <header className="hm-cab">
          <a className="hm-pildora" href={INSTAGRAM} target="_blank" rel="noopener noreferrer" data-ev="instagram">Instagram</a>
          <Link className="hm-logo" to="/" aria-label="EDB, inicio">
            <img src="/home/logo-edb.png" alt="EDB Estación de Bebidas" width={640} height={193} decoding="async" />
            <span className="hm-desde">Desde 2013</span>
          </Link>
          <a className="hm-pildora hm-pildora-negra" href={enWhatsApp()} target="_blank" rel="noopener noreferrer" data-ev="whatsapp">WhatsApp</a>
        </header>

        <main className="hm-mosaico">
          {/* ---------------- Tienda online ---------------- */}
          <article className={`hm-t hm-tienda${larga ? '' : ' hm-busca-corta'}`}>
            <Flecha className="hm-go" />
            <h2 className="hm-titulo"><a className="hm-cover" href={enTienda('/', 'titulo')} data-ev="tienda:titulo">Tienda online</a></h2>

            <form ref={formRef} className="hm-busca hm-up" action={`${TIENDA}/search/`} method="get" role="search" onSubmit={alBuscar}>
              <label className="hm-oculto" htmlFor="hm-q">Buscar en la tienda</label>
              <input ref={qRef} className="hm-q" id="hm-q" name="q" type="search" autoComplete="off" placeholder={larga ? BUSCA_LARGA : BUSCA_CORTA} />
              <input type="hidden" name="utm_source" value="edb.com.ar" />
              <input type="hidden" name="utm_medium" value="home" />
              <input type="hidden" name="utm_content" value="busqueda" />
              <button className="hm-lupa" type="submit" aria-label="Buscar en la tienda">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.6-3.6" /></svg>
              </button>
            </form>
            <p className="hm-envio">Envío gratis en CABA desde $160.000</p>

            <div className="hm-chips hm-up">
              {categorias.map(c => (
                <a key={c.id} className="hm-chip" href={enTienda(c.ruta, `categoria-${c.id}`)} data-ev={`tienda:categoria:${c.id}`}>{c.nombre}</a>
              ))}
            </div>

            <div className="hm-boxes hm-up">
              <div className="hm-boxes-cab">
                <p><strong>EDB Box</strong> <span>· Regalos armados</span></p>
                <div className="hm-boxes-nav">
                  <a className="hm-ver-todas" href={enTienda(BOX_TODAS, 'box-todas')} data-ev="tienda:box:todas">Ver todas</a>
                  <button className="hm-paso" type="button" aria-label="Anteriores" disabled={bordes.inicio} onClick={() => mover(-1)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                  </button>
                  <button className="hm-paso" type="button" aria-label="Siguientes" disabled={bordes.fin} onClick={() => mover(1)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                  </button>
                </div>
              </div>
              <div className="hm-pista" ref={pistaRef}>
                <a className="hm-box-todas" href={enTienda(BOX_TODAS, 'box-todas')} data-ev="tienda:box:todas">
                  <span className="hm-box-todas-txt"><strong>EDB Box</strong><span>Regalos armados</span></span>
                  <span className="hm-box-todas-ver">Ver todas</span>
                </a>
                {cajas.map(b => (
                  <a key={b.slug} className="hm-box" href={enTienda(`/productos/${b.slug}/`, b.slug)} data-ev={`tienda:box:${b.slug}`}>
                    <img
                      src={b.imagen} alt="" width={300} height={240} loading="lazy" decoding="async"
                      onError={e => { const img = e.currentTarget; if (!img.dataset.respaldo) { img.dataset.respaldo = '1'; img.src = b.imagenLocal; } }}
                    />
                    <span className="hm-box-txt">
                      <span className="hm-box-nombre">{b.nombre}</span>
                      <span className="hm-box-precio">{b.precio != null ? textoPrecio(b.precio) : ''}</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>

            <div className="hm-botellas hm-up">
              {botellas.map(b => (
                <a
                  key={b.id} className="hm-botella" href={enTienda(`/search/?q=${b.busqueda}`, `botella-${b.id}`)}
                  aria-label={b.nombre} data-ev={`tienda:botella:${b.id}`} style={{ '--alto': b.alto } as CSSProperties}
                >
                  <img src={b.imagen} alt="" width={b.ancho} height={b.altoImg} loading="lazy" decoding="async" />
                </a>
              ))}
            </div>
          </article>

          {/* ---------------- Club EDB ---------------- */}
          <article className="hm-t hm-club">
            <img className="hm-emblema" src="/home/emblema-edb.png" alt="" aria-hidden="true" width={158} height={193} decoding="async" />
            <div className="hm-club-txt">
              <span className="hm-nuevo">Nuevo</span>
              <h2 className="hm-titulo"><a className="hm-cover" href="/club" data-ev="club">Club EDB</a></h2>
              <p className="hm-club-sub">Club de compra y guarda de vinos</p>
              <ul className="hm-club-lista">
                <li><Tilde /><span>Comprá con hasta 40 % de descuento</span></li>
                <li><Tilde /><span>Guardá tus vinos en una cava profesional</span></li>
                <li><Tilde /><span>Seguí tu cava en nuestra app</span></li>
              </ul>
            </div>
            <div className="hm-tel hm-tel-1" aria-hidden="true"><img src="/home/club-app-1.jpg" alt="" width={560} height={992} decoding="async" /></div>
            <div className="hm-tel hm-tel-2" aria-hidden="true"><img src="/home/club-app-2.jpg" alt="" width={560} height={992} loading="lazy" decoding="async" /></div>
            <Flecha className="hm-go" />
          </article>

          {/* ---------------- Locales ---------------- */}
          <article className="hm-t hm-locales" data-abierto={algunoAbierto ? 'si' : 'no'}>
            <img className="hm-foto" src={foto} alt="Frente del local de Barracas" width={1200} height={900} decoding="async" />
            <div className="hm-velo" aria-hidden="true" />
            <span className="hm-estado"><span className="hm-punto" aria-hidden="true" /><span>{algunoAbierto ? 'Abierto ahora' : 'Cerrado ahora'}</span></span>
            <Flecha className="hm-go" />
            <h2 className="hm-titulo"><Link className="hm-cover" to="/locales" data-ev="locales">Locales</Link></h2>
            <div className="hm-renglones">
              {locales.map(({ local, estado }) => (
                <Fragment key={local.id}>
                  <strong>{local.nombre}</strong>
                  <span>{estado.texto}</span>
                  <span className="hm-py-lugar">
                    {estado.abierto && local.pedidosYa ? (
                      <a className="hm-py" href={local.pedidosYa} target="_blank" rel="noopener noreferrer" data-ev={`pedidosya:${local.id}`}>
                        <span className="hm-py-punto" aria-hidden="true" />PedidosYa
                      </a>
                    ) : null}
                  </span>
                </Fragment>
              ))}
            </div>
          </article>

          {/* ---------------- Degustaciones ---------------- */}
          <article className="hm-t hm-degu">
            <h2>Degustaciones</h2>
            <div className="hm-degu-txt">
              <p className="hm-degu-chico">Comienzan en</p>
              <p className="hm-degu-fecha">Febrero 2027</p>
              <a className="hm-cover hm-avisame" href={enWhatsApp(MENSAJE_DEGUSTACIONES)} target="_blank" rel="noopener noreferrer" data-ev="degustaciones">Avisame</a>
            </div>
          </article>
          <a className="hm-t hm-degu-barra" href={enWhatsApp(MENSAJE_DEGUSTACIONES)} target="_blank" rel="noopener noreferrer" data-ev="degustaciones">
            <span><strong>Degustaciones</strong> · desde febrero 2027</span>
            <span className="hm-degu-boton">Avisame</span>
          </a>
        </main>

        <footer className="hm-pie">
          <h1>Vinoteca en Barracas y Flores</h1>
          <span>Beber con moderación. Prohibida su venta a menores de 18 años.</span>
        </footer>
      </div>
    </div>
  );
}
