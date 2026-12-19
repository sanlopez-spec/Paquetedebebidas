import { useState, useEffect, type Dispatch, type SetStateAction } from 'react';
import {
  MapPin, Clock, Phone, ChevronRight, ExternalLink,
  Wine, ShoppingBag, ChevronLeft, X,
} from 'lucide-react';
import SiteHeader from '../site/SiteHeader';
import Footer from '../site/Footer';
import { LOCALES, LISTA_LOCALES, type Local, type LocalId } from '../comun/locales';
import { ahoraBA, textoExcepciones, textoHorarios, type Semana } from '../comun/horarios';
import { usePagina } from '../comun/usePagina';
import { trackClarity, trackGA } from '../app/utils';

// /locales: los dos locales, con el diseño oscuro que tenían en la home vieja.
// Los datos (dirección, horarios, teléfonos, fotos, reseña) están en src/comun/locales.ts.

type LightboxState = { id: LocalId; idx: number } | null;

const SITIO = 'https://edb.com.ar';

// ── Datos estructurados (JSON-LD) de los dos locales, armados desde src/comun/locales.ts ──

const DIAS_SCHEMA = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

// un renglón por horario distinto, con los días que lo tienen
function horariosSchema(horarios: Semana) {
  const grupos = new Map<string, { dias: string[]; opens: string; closes: string }>();
  [1, 2, 3, 4, 5, 6, 0].forEach(d => {
    const h = horarios[d];
    if (!h) return;
    const clave = `${h[0]}-${h[1]}`;
    if (!grupos.has(clave)) grupos.set(clave, { dias: [], opens: hhmm(h[0]), closes: hhmm(h[1]) });
    grupos.get(clave)!.dias.push(DIAS_SCHEMA[d]);
  });
  return [...grupos.values()].map(g => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: g.dias, opens: g.opens, closes: g.closes }));
}

function jsonLdLocales() {
  return {
    '@context': 'https://schema.org',
    '@graph': LISTA_LOCALES.map(l => ({
      '@type': 'LiquorStore',
      '@id': `${SITIO}/locales#${l.id}`,
      name: `EDB Estación de Bebidas · ${l.nombre}`,
      url: `${SITIO}/locales#${l.id}`,
      image: `${SITIO}${l.banner}`,
      telephone: l.contacts[0].href.replace('tel:', ''),
      address: {
        '@type': 'PostalAddress',
        streetAddress: l.address.split(',')[0].trim(),
        addressLocality: 'Ciudad Autónoma de Buenos Aires',
        addressRegion: 'CABA',
        addressCountry: 'AR',
      },
      hasMap: l.mapsUrl,
      openingHoursSpecification: horariosSchema(l.horarios),
    })),
  };
}

// ── Star rating helpers ───────────────────────────────────────────────────────

function StarSvg({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={color} style={{ flexShrink: 0 }} aria-hidden="true">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  );
}

function StarRating({
  rating,
  reviews,
  variant = 'default',
}: {
  rating: number;
  reviews: number;
  variant?: 'default' | 'banner';
}) {
  const pct = `${((rating / 5) * 100).toFixed(1)}%`;
  const isBanner = variant === 'banner';
  const emptyColor = isBanner ? '#58585e' : '#3a3a40';
  return (
    <div className="flex items-center gap-3">
      <span className={`font-display text-3xl font-semibold leading-none ${isBanner ? 'text-white' : 'text-edb-text'}`}>
        {rating.toFixed(1).replace('.', ',')}
      </span>
      <div className="flex flex-col gap-1">
        {/* Gray base + gold overlay clipped to rating percentage */}
        <div className="relative inline-flex">
          <div className="flex gap-[2px]">
            {[0,1,2,3,4].map(i => <StarSvg key={i} color={emptyColor} />)}
          </div>
          <div className="absolute top-0 left-0 h-full overflow-hidden" style={{ width: pct }}>
            <div className="flex gap-[2px]">
              {[0,1,2,3,4].map(i => <StarSvg key={i} color="#e7a500" />)}
            </div>
          </div>
        </div>
        <span className={`text-xs ${isBanner ? 'text-white/70' : 'text-edb-muted'}`}>
          {reviews} opiniones en Google
        </span>
      </div>
    </div>
  );
}

// ── Gallery photo tile ────────────────────────────────────────────────────────

function GalleryPhoto({ src, alt, onClick }: { src: string; alt: string; onClick: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative overflow-hidden rounded-xl aspect-[4/3] bg-edb-card border border-edb-border/50 hover:border-edb-gold/30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-edb-gold-cta w-full"
      aria-label={alt}
    >
      {failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5">
          <Wine size={18} className="text-edb-gold opacity-30" aria-hidden="true" />
          <span className="text-[10px] text-edb-border">Foto próximamente</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={() => setFailed(true)}
        />
      )}
    </button>
  );
}

// ── Local section component ───────────────────────────────────────────────────

function LocalSection({
  local,
  id,
  sectionClass,
  setLightbox,
}: {
  local: Local;
  id: string;
  sectionClass: string;
  setLightbox: Dispatch<SetStateAction<LightboxState>>;
}) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const isLeft = local.infoSide === 'left';
  // feriados y días especiales de las próximas tres semanas (excepciones de src/comun/locales.ts); ?ahora= sirve para probar
  const especiales = textoExcepciones(local, ahoraBA());

  return (
    <section
      id={id}
      className={`${sectionClass} border-t border-edb-border scroll-mt-14`}
    >
      {/* 1. BANNER — foto de fachada full-width, nombre grande + rating montados.
          w-full: sin él, en celular el min-h estira el ancho por el aspect-ratio (572 px) y la página scrollea de costado */}
      <div className="relative overflow-hidden w-full aspect-[2.6/1] min-h-[220px] lg:min-h-0">
        {bannerFailed ? (
          <div className="w-full h-full bg-edb-card flex flex-col items-center justify-center gap-3">
            <ShoppingBag size={32} className="text-edb-gold opacity-30" aria-hidden="true" />
            <span className="text-edb-border text-sm">
              Foto fachada · {local.nameWhite}{local.nameGold}
            </span>
          </div>
        ) : (
          <img
            src={local.banner}
            alt={`Fachada ${local.nameWhite}${local.nameGold}`}
            className="w-full h-full object-cover"
            onError={() => setBannerFailed(true)}
          />
        )}
        {/* Gradiente de abajo hacia arriba para legibilidad del texto */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(to top, rgba(8,8,10,.92) 0%, transparent 75%)' }}
        />
        {/* Nombre GRANDE + rating, alineados abajo-izquierda */}
        <div className="absolute bottom-0 left-0 right-0 px-4 sm:px-8 pb-8">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display text-[2.1rem] sm:text-[2.8rem] lg:text-[3.25rem] font-semibold leading-none tracking-[-0.025em] mb-3">
              <span className="text-white">{local.nameWhite}</span>
              <span className="text-edb-gold-readable">{local.nameGold}</span>
            </h2>
            <StarRating rating={local.rating} reviews={local.reviews} variant="banner" />
          </div>
        </div>
      </div>

      {/* 2. Split + 3. Reseña + 4. Galería */}
      <div className="max-w-6xl mx-auto px-4 py-10 flex flex-col gap-10">

        {/* 2. Split info / mapa */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-[34px] items-stretch">

          {/* Info column — justify-center centra si el mapa resulta más alto */}
          <div className={`flex flex-col justify-center gap-4${!isLeft ? ' lg:order-2' : ''}`}>
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <MapPin size={15} className="text-edb-gold-readable flex-shrink-0 mt-0.5" />
                <span className="text-edb-text text-sm">{local.address}</span>
              </div>
              <div className="flex items-start gap-3">
                <Clock size={15} className="text-edb-gold-readable flex-shrink-0 mt-0.5" />
                <div className="text-edb-muted text-sm space-y-0.5">
                  {textoHorarios(local.horarios).map((h, i) => <p key={i}>{h}</p>)}
                  {especiales.map(t => <p key={t} className="text-edb-gold-readable">{t}</p>)}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone size={15} className="text-edb-gold-readable flex-shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  {local.contacts.map((c, i) => (
                    <a
                      key={i}
                      href={c.href}
                      className="text-edb-text text-sm hover:text-edb-gold-readable transition-colors"
                    >
                      {c.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={local.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-edb-gold-cta text-edb-base font-bold px-6 py-3 rounded-xl hover:brightness-110 transition-all text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-edb-gold-cta"
              >
                Cómo llegar
                <ExternalLink size={14} />
              </a>
              {/* reviewsUrl: completar con la URL de la ficha de Google */}
              <a
                href={local.reviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-edb-border text-edb-text font-semibold px-6 py-3 rounded-xl hover:border-edb-gold hover:text-edb-gold-readable transition-all text-sm"
              >
                Ver reseñas en Google
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          {/* Mapa — h-[280px] mobile; en desktop min-h garantiza generosidad,
              items-stretch del grid estira hasta el alto de la info si es mayor */}
          <div className={`h-[280px] lg:h-auto lg:min-h-[280px]${!isLeft ? ' lg:order-1' : ''}`}>
            <iframe
              src={local.embedUrl}
              title={`Mapa ${local.nameWhite}${local.nameGold}`}
              width="100%"
              height="100%"
              loading="lazy"
              className="block w-full h-full rounded-2xl"
              style={{ border: 0 }}
              allowFullScreen
            />
          </div>

        </div>

        {/* 3. Reseña destacada */}
        <div className="bg-edb-card border border-edb-border rounded-xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-edb-gold/10 border border-edb-gold/20 flex items-center justify-center flex-shrink-0">
              <span className="text-edb-gold-readable font-bold text-sm">{local.review.initials}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <p className="text-edb-text font-semibold text-sm leading-tight">{local.review.author}</p>
              <div className="flex gap-[2px]">
                {[0,1,2,3,4].map(i => <StarSvg key={i} color="#e7a500" />)}
              </div>
            </div>
          </div>
          <blockquote className="text-edb-muted text-sm leading-relaxed">
            &ldquo;{local.review.text}&rdquo;
          </blockquote>
        </div>

        {/* 4. Galería — 2 cols mobile, 3 sm+, 6 desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {local.photos.map((src, i) => (
            <GalleryPhoto
              key={i}
              src={src}
              alt={`${local.nameWhite}${local.nameGold} — foto ${i + 1}`}
              onClick={() => setLightbox({ id: local.id, idx: i })}
            />
          ))}
        </div>

      </div>
    </section>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────

export default function Locales() {
  const [lightbox, setLightbox] = useState<LightboxState>(null);

  usePagina({
    titulo: 'Locales en Barracas y Flores · EDB Estación de Bebidas',
    descripcion: 'Av. Martín García 695, Barracas, y Av. Carabobo 338, Flores. Horarios, teléfonos, cómo llegar y fotos de los dos locales de EDB Estación de Bebidas.',
    canonical: `${SITIO}/locales`,
  });

  useEffect(() => {
    trackGA('locales_vista');
    trackClarity('locales_vista');
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lightbox]);

  const lightboxLocal = lightbox ? LOCALES[lightbox.id] : null;
  const lightboxTotal = lightboxLocal ? lightboxLocal.photos.length : 0;

  return (
    <div className="bg-edb-base text-edb-text min-h-screen">
      <SiteHeader openInNewTab={false} />

      <main className="pt-14">
        <LocalSection
          local={LOCALES.barracas}
          id="barracas"
          sectionClass="bg-edb-elevated"
          setLightbox={setLightbox}
        />
        <LocalSection
          local={LOCALES.flores}
          id="flores"
          sectionClass="bg-edb-base"
          setLightbox={setLightbox}
        />
      </main>

      <Footer />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdLocales()).replace(/</g, '\\u003c') }} />

      {/* ── Lightbox ──────────────────────────────────────────────────────── */}
      {lightbox !== null && lightboxLocal !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center text-white hover:text-edb-gold-readable transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full"
            onClick={() => setLightbox(null)}
            aria-label="Cerrar galería"
          >
            <X size={24} />
          </button>
          <button
            type="button"
            className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-white hover:text-edb-gold-readable transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full"
            onClick={(e) => {
              e.stopPropagation();
              setLightbox(lb => lb ? { ...lb, idx: (lb.idx - 1 + lightboxTotal) % lightboxTotal } : null);
            }}
            aria-label="Foto anterior"
          >
            <ChevronLeft size={32} />
          </button>
          <img
            src={lightboxLocal.photos[lightbox.idx]}
            alt={`${lightboxLocal.nameWhite}${lightboxLocal.nameGold} foto ${lightbox.idx + 1}`}
            className="max-w-[90vw] max-h-[85vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-white hover:text-edb-gold-readable transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full"
            onClick={(e) => {
              e.stopPropagation();
              setLightbox(lb => lb ? { ...lb, idx: (lb.idx + 1) % lightboxTotal } : null);
            }}
            aria-label="Foto siguiente"
          >
            <ChevronRight size={32} />
          </button>
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/60 text-sm select-none">
            {lightbox.idx + 1} / {lightboxTotal}
          </span>
        </div>
      )}
    </div>
  );
}
