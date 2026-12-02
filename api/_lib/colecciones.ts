// La regla de las colecciones, en un solo lugar: la usan la app (api/cava.ts: Colecciones, Añadas, Cepas y estilos, la tarjeta del Inicio)
// y el mail de colección vertical (api/_lib/verticales.ts). Puro, sin nada del servidor.

// Una colección necesita al menos esta cantidad de etiquetas: añadas distintas (vertical) o vinos distintos (horizontal).
export const MIN_COLECCION = 3;

// El Magnum y el 750 del mismo vino cuentan como un vino.
export const sinFormato = (v: string) => v.replace(/\s+(doble magnum|magnum|jeroboam|salmanazar)$/i, '').trim();

// Con qué se agrupa una vertical: el nombre del vino, sin formato y sin mayúsculas.
export const claveVertical = (vino: string) => sinFormato(vino.trim()).toLowerCase();
