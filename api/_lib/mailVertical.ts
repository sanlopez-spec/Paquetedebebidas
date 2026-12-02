// El mail de colección vertical (el mismo vino en 3 o más añadas): todas las verticales pendientes de una cava en un solo mail.
// Acá sólo se arma el texto y el HTML (sin red); el envío es mandarMailsConIds() de sesion.ts. Nunca lleva precios.
// Usa el marco y el botón de los mails de la juntada; todo lo que viene de la base se escapa.
import { C, SANS, SERIF, boton, esc, linkCava, marco, type Mail } from './mailJuntada.js';

export interface VerticalMail {
  vino: string; bodega: string; region: string;
  anios: { an: number; botellas: number; nueva: boolean }[];   // de la más vieja a la más nueva
  botellas: number;
  yaExistia: boolean;       // ya había 3 o más añadas que no son "nueva": el asunto dice cuántas suma; si no, la vertical nace ahora
  sumadas: number;          // cuántas añadas son "nueva"
}

const BAJADA = 'La misma etiqueta en distintas cosechas. Guardadas juntas, se pueden abrir lado a lado y ver qué cambia de un año a otro.';
// "2022, 2023 y 2024"
const enumerar = (xs: (string | number)[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
const resumen = (v: VerticalMail) => `${v.anios.length} añadas · ${v.botellas} ${v.botellas === 1 ? 'botella' : 'botellas'}`;
const origenDe = (v: VerticalMail) => [v.bodega, v.region].filter(Boolean).join(' · ');

export function asuntoVertical(lista: VerticalMail[]): string {
  if (lista.length > 1) return `Tu cava acaba de sumar ${lista.length} colecciones verticales`;
  const v = lista[0];
  if (v?.yaExistia) return `Tu colección vertical de ${v.vino} suma ${v.sumadas > 1 ? `${v.sumadas} añadas` : 'una añada'}`;
  return 'Tu cava acaba de sumar una colección vertical';
}

export function armarMailVertical(cava: string, lista: VerticalMail[], op: { app: string; prueba?: boolean }): Mail {
  const titulo = asuntoVertical(lista);
  const asunto = `${op.prueba ? 'PRUEBA · ' : ''}${titulo}`;
  const una = lista.length === 1;
  const primera = lista[0];
  const previa = `${primera.vino} en ${primera.anios.length} añadas: ${enumerar(primera.anios.map(a => a.an))}${una ? '' : ` y ${lista.length - 1} más`}`;
  const guardada = una ? 'Ya está guardada en tu cava.' : 'Ya están guardadas en tu cava.';
  const textoBoton = una ? 'Verla en la app' : 'Verlas en la app';
  const link = linkCava(op.app, cava, 'colecciones');

  const anio = (a: VerticalMail['anios'][number]) => `<span style="display:inline-block;vertical-align:top;margin:0 6px 6px 0;padding:7px 6px 6px;min-width:44px;border:1px solid ${C.linea};border-radius:8px;background:${C.crema};text-align:center"><span style="display:block;font-family:${SERIF};font-size:17px;line-height:1.2;font-weight:bold">${a.an}</span><span style="display:block;font-size:11px;line-height:1.3;font-weight:bold;color:${C.dorado}">${a.nueva ? 'nueva' : '&nbsp;'}</span></span>`;
  const caja = (v: VerticalMail, ultima: boolean) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 ${ultima ? 18 : 10}px;border:1px solid ${C.linea};border-radius:10px;background:#fbf6ea"><tr><td style="padding:14px 16px">
<div style="font-family:${SERIF};font-size:18px;line-height:1.25;font-weight:bold">${esc(v.vino)}</div>${origenDe(v) ? `<div style="font-size:13px;color:${C.gris}">${esc(origenDe(v))}</div>` : ''}
<div style="margin:10px 0 2px">${v.anios.map(anio).join('')}</div>
<div style="font-size:13px;font-weight:bold;color:${C.tinta}">${resumen(v)}</div></td></tr></table>`;

  const html = marco(`
<div style="font-size:12px;font-weight:bold;letter-spacing:.08em;color:${C.dorado}">${esc(cava.toUpperCase())}</div>
<div style="margin:6px 0 10px;font-family:${SERIF};font-size:24px;line-height:1.25;font-weight:bold">${esc(titulo)}</div>
<div style="margin:0 0 16px;color:${C.gris}">${BAJADA}</div>
${lista.map((v, i) => caja(v, i === lista.length - 1)).join('\n')}
<div style="margin:0 0 18px">${guardada}</div>
<div style="font-family:${SANS}">${boton(link, textoBoton, true)}</div>`, previa);

  const text = [
    cava.toUpperCase(), '', titulo, BAJADA, '',
    ...lista.flatMap(v => [
      v.vino, ...(origenDe(v) ? [origenDe(v)] : []),
      v.anios.map(a => (a.nueva ? `${a.an} (nueva)` : `${a.an}`)).join(' · '),
      resumen(v), '',
    ]),
    guardada, '', `${textoBoton}: ${link}`,
  ].join('\n');
  return { asunto, html, text };
}
