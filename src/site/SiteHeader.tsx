import { Link } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { TIENDA_URL } from '../app/data';

interface SiteHeaderProps {
  openInNewTab?: boolean;
}

// Cabecera de /locales y /paquetes: Inicio, Club EDB, Locales y Tienda online.
// Con openInNewTab (en /paquetes, para no perder el cotizador) los links se abren en otra pestaña.
export default function SiteHeader({ openInNewTab = false }: SiteHeaderProps) {
  const ext = { target: '_blank' as const, rel: 'noopener noreferrer' };
  const nueva = openInNewTab ? ext : {};
  const linkClass = 'text-edb-muted hover:text-edb-text transition-colors';

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-40 bg-edb-base/85 backdrop-blur-md border-b border-edb-border"
      aria-label="Navegación principal"
    >
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">

        {/* Logo */}
        {openInNewTab ? (
          <a href="/" {...ext}>
            <img src="/logo-edb-blanco.png" alt="EDB Estación de Bebidas" className="h-8 w-auto" />
          </a>
        ) : (
          <Link to="/">
            <img src="/logo-edb-blanco.png" alt="EDB Estación de Bebidas" className="h-8 w-auto" />
          </Link>
        )}

        {/* Nav links */}
        <div className="flex items-center gap-2 sm:gap-5 text-sm">

          {/* Inicio — hidden on mobile (logo serves the same purpose) */}
          {openInNewTab ? (
            <a href="/" {...ext} className={`hidden sm:block ${linkClass}`}>
              Inicio
            </a>
          ) : (
            <Link to="/" className={`hidden sm:block ${linkClass}`}>
              Inicio
            </Link>
          )}

          {/* Club EDB — <a> común: carga club.html, con su título y su vista previa */}
          <a href="/club" className={linkClass} {...nueva}>
            Club EDB
          </a>

          {/* Locales */}
          {openInNewTab ? (
            <a href="/locales" {...ext} className={linkClass}>
              Locales
            </a>
          ) : (
            <Link to="/locales" className={linkClass}>
              Locales
            </Link>
          )}

          {/* Tienda online — always new tab, visually highlighted */}
          <a
            href={TIENDA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-edb-text border border-edb-border px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg hover:border-edb-gold hover:text-edb-gold-readable transition-all"
          >
            <span className="sm:hidden">Tienda</span>
            <span className="hidden sm:inline">Tienda online</span>
            <ExternalLink size={11} />
          </a>

        </div>
      </div>
    </nav>
  );
}
