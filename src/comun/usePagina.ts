import { useEffect } from 'react';

// Título, descripción y <link rel="canonical"> de cada página (el canonical se crea si no existe).
// Al salir de la página vuelven los de antes, así una página que no los pone (el club) no queda con los de otra.
export function usePagina({ titulo, descripcion, canonical }: { titulo: string; descripcion: string; canonical: string }) {
  useEffect(() => {
    const tituloAntes = document.title;
    document.title = titulo;

    const metaExistente = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const meta = metaExistente ?? Object.assign(document.createElement('meta'), { name: 'description' });
    if (!metaExistente) document.head.appendChild(meta);
    const descripcionAntes = meta.content;
    meta.content = descripcion;

    const linkExistente = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const link = linkExistente ?? Object.assign(document.createElement('link'), { rel: 'canonical' });
    if (!linkExistente) document.head.appendChild(link);
    const canonicalAntes = link.getAttribute('href');
    link.setAttribute('href', canonical);

    return () => {
      document.title = tituloAntes;
      if (metaExistente) meta.content = descripcionAntes; else meta.remove();
      if (!linkExistente) link.remove();
      else if (canonicalAntes === null) link.removeAttribute('href');
      else link.setAttribute('href', canonicalAntes);
    };
  }, [titulo, descripcion, canonical]);
}
