#!/usr/bin/env node
// Genera public/club/og-club.jpg (1200 × 630, JPEG 84): la imagen de la vista previa al compartir edb.com.ar/club.
//
//   node scripts/og-club.mjs
//
// La imagen se arma con scripts/og-club.html. Se sirve el repo con un servidor local (y no con file://) para que
// Chromium cargue las tipografías; las rutas del HTML apuntan a archivos de public/.
import { chromium } from 'playwright';
import http from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(ROOT, 'public/club/og-club.jpg');
const TIPOS = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

const servidor = http.createServer((req, res) => {
  const f = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => servidor.listen(0, r));
const { port } = servidor.address();

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`http://localhost:${port}/scripts/og-club.html`, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
    const fondo = getComputedStyle(document.querySelector('.og')).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1];
    if (fondo) await new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = fondo; });
  });
  const fuentes = await page.evaluate(() => [...document.fonts].map(f => `${f.family}:${f.status}`));
  if (fuentes.some(f => !f.endsWith(':loaded'))) throw new Error('No cargaron las tipografías: ' + fuentes.join(', '));
  await page.locator('.og').screenshot({ path: SALIDA, type: 'jpeg', quality: 84 });
  console.log(`  listo: public/club/og-club.jpg (${Math.round(readFileSync(SALIDA).length / 1024)} KB)`);
} finally {
  await browser.close();
  servidor.close();
}
