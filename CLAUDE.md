# EDB Estación de Bebidas — Cotizador

## Qué es
Wizard de 5 pasos para cotizar paquetes de bebidas para eventos (casamientos, cumpleaños, eventos corporativos, juntadas). Calcula cantidades automáticamente y captura leads hacia Google Sheets.

## Stack
- Vite + React + TypeScript, deployado en **Vercel**
- Vercel Functions en `api/` (Node.js serverless)
- Google Sheets API via `googleapis` (env vars: `GOOGLE_CREDENTIALS_BASE64`, `SHEET_ID`)

## Regla de negocio crítica — NUNCA violar
**Las cantidades calculadas por categoría (botellas, porrones, litros, unidades) son el activo propietario del negocio y NUNCA deben salir del frontend.** No van en payloads a `/api/lead`, no van en la URL del PDF, no van en el mensaje de WhatsApp, no van a ningún servicio externo. Solo viajan: elecciones del usuario (labels legibles), precios brutos (`precioPorPersona`, `total`), y datos del lead (nombre, teléfono).

## Archivos clave
- `src/app/App.tsx` — wizard completo + PdfModal + toda la lógica de UI
- `src/app/calculator.ts` — motor de cálculo (cantidades); sus resultados NUNCA salen del frontend
- `src/app/quoter-config.ts` — configuración de precios, duraciones, intensidades, estilos, vidriera
- `src/app/utils.ts` — helpers de analytics: `trackClarity`, `trackGA`, `trackPixel`
- `api/lead.ts` — Vercel Function que escribe leads en Google Sheets (columnas A–P)
- `public/pdf/cotizacion.html` — template standalone del PDF (CSS+JS inline, sin bundler)
- `public/pdf-assets/` — logo y watermark PNG para el PDF

## Analytics instalados (no tocar los snippets en index.html)
- **Microsoft Clarity** — ID `x4545s8v61`
- **Google Analytics 4** — ID `G-4WTYC93V71`
- **Meta Pixel** — ID `1385468086833929`

## Flujos principales
1. **WhatsApp CTA**: genera mensaje con `vidriera` (showcase text), llama `/api/lead` (fire-and-forget), abre `wa.me`
2. **Modal PDF**: captura nombre + teléfono + fecha, llama `/api/lead` con `linkPdf` (URL del template con query params)
3. **PDF template**: lee query params (`plan`, `estilo`, `tipoEvento`, `personas`, `duracion`, `intensidad`, `nombre`, `fechaEvento`, `ppBase/Premium/Icon`, `totalBase/Premium/Icon`); fallback a `DATOS_PRUEBA` si faltan

## Convenciones
- Labels legibles de las selecciones ya existen en `quoterConfig` y `packageConfig`
- Mapping estilo: `completo→experiencia_completa`, `cocktails→barra_cerveza`, `bodega→vinos_espumantes`
- `buildPdfUrl(quality, nombre, fechaEvento)` está definida en App.tsx como closure sobre el estado del wizard

## Mockups de referencia (app del club)
Los mockups visuales viven en `docs/mockups/` (HTML autónomos, se abren en el navegador). Cuando un prompt diga "mirá docs/mockups/<archivo>", leé ese archivo antes de tocar código. Son guía visual: se implementan con los componentes reales de la app, no se copia el HTML. Antes de cada ronda, traé lo último del repo (`git pull`).

## Home y locales
La home (`/`) es el mosaico de `src/home/` (`Home.tsx` y `home.css`, armados del diseño «Final · Kraft» y escalados con la unidad `--u`): desde 1100 px de ancho, la versión de computadora (diseño de 1440 × 800); por debajo de 1100 px, la de celular (diseño de 390 × 700), que en tablets y ventanas angostas va en una columna centrada. El celular también es un mosaico: Tienda y Club a lo ancho, y abajo Locales y Degustaciones lado a lado. La letra chica tiene mínimos en px (por ejemplo `max(12px, calc(13 * var(--u)))`) para que no quede diminuta en notebooks; el chequeo 10 de `scripts/check-home.mjs` avisa si un texto baja del mínimo. `/locales` está en `src/locales/Locales.tsx`.

**Un mosaico, un destino.** Todo el mosaico lleva a su sección: el link del título (`.hm-cover`) lo cubre entero con su `::after` (`position: absolute; inset: 0`), que se ubica contra el mosaico (`.hm-t`, con `position: relative` e `isolation: isolate`). Por eso nada entre el link del título y el mosaico puede tener `position`: un contenedor intermedio con `position: relative` encierra al `::after` y el resto del mosaico deja de responder (pasaba con `.hm-club-txt` y el título de Locales). El fondo (foto, velo, emblema) va debajo con `z-index: -1`; lo que tiene destino propio (buscador, categorías, box, botellas, PedidosYa) va encima, en `.hm-up` y `.hm-py`. Los huecos de `.hm-up` dejan pasar el toque (`pointer-events: none`), salvo los carruseles (`.hm-pista` y, en celular, `.hm-chips`), que lo capturan para poder arrastrarse desde cualquier punto. Los chequeos 12 y 14 lo miden.

**Celular.** Los bordes finos usan `--linea` (`.67px`: dos píxeles reales en un iPhone de 3x y uno en pantallas comunes; con la densidad emulada de Playwright se ve como `1px`, y para medirlo hay que lanzar Chrome con `--force-device-scale-factor=3`). En Locales no hay píldora "Abierto ahora": cada local lleva un punto, verde si está abierto y gris si no, que sale del `data-abierto` que `Home.tsx` pone en el `<strong>` del nombre con el estado en vivo.

Lo que cambia seguido:
- **Horarios**: `horarios` de cada local en `src/comun/locales.ts`, de domingo (0) a sábado (6): `[abre, cierra]` en horas (`10.5` = 10:30) o `null` si ese día cierra. Los usan la home (abierto/cerrado en vivo) y `/locales` (renglones y JSON-LD).
- **Feriados y días especiales**: `excepciones` del local, en el mismo archivo, por fecha: `{ '2026-12-25': null, '2026-12-24': [10, 20] }` (`null` = cerrado). La home las usa para el abierto/cerrado, y `/locales` las muestra solas, en dorado debajo del horario de cada local, durante los 21 días previos (y el mismo día): `Jueves 24/12 de 10 a 19 h`, `Viernes 25/12 cerrado`.
- **PedidosYa**: `pedidosYa` del local, en el mismo archivo. Vacío = no hay botón; con link, el botón aparece solo mientras el local está abierto.
- **Box del carrusel**: `box` en `src/home/datos.ts` (`slug` de la tienda, nombre e imagen de respaldo en `public/home/<slug>.jpg`). El nombre, el precio y el stock vienen solos de la tienda por `/api/tienda`; una box sin stock no se muestra.
- Para ver otro día y hora: `?ahora=AAAA-MM-DDTHH:MM` (hora de Buenos Aires), también en producción.
