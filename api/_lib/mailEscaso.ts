// El mail de vino súper escaso (4,7 o más en Vivino): todos los vinos pendientes de una cava en un solo mail, contando botellas.
// Acá sólo se arma el texto y el HTML (sin red); el envío es mandarMails() de sesion.ts. Nunca lleva precios.
// Usa el marco y el botón de los mails de la juntada; todo lo que viene de la base se escapa.
import { C, SANS, SERIF, boton, esc, linkCava, marco, type Mail } from './mailJuntada.js';

export interface VinoEscaso { vino: string; anada: number | null; bodega: string; region: string; vivino: number; botellas: number }

const vivTxt = (v: number) => v.toFixed(1).replace('.', ',');
const nombre = (v: VinoEscaso) => (v.anada ? `${v.vino} ${v.anada}` : v.vino);
const botTxt = (n: number) => (n === 1 ? '1 botella' : `${n} botellas`);
// por Vivino; después más botellas, añada más vieja y nombre
export const ordenEscasos = (vs: VinoEscaso[]) => [...vs].sort((a, b) => b.vivino - a.vivino || b.botellas - a.botellas || (a.anada ?? 9999) - (b.anada ?? 9999) || a.vino.localeCompare(b.vino, 'es'));
// "Tu cava acaba de recibir un vino súper escaso" / "… 3 vinos súper escasos"
export const asuntoEscaso = (botellas: number) => (botellas === 1 ? 'Tu cava acaba de recibir un vino súper escaso' : `Tu cava acaba de recibir ${botellas} vinos súper escasos`);

export function armarMailEscaso(cava: string, lista: VinoEscaso[], op: { app: string; prueba?: boolean }): Mail {
  const vs = ordenEscasos(lista);
  const bot = vs.reduce((t, v) => t + v.botellas, 0);
  const titulo = asuntoEscaso(bot);
  const asunto = `${op.prueba ? 'PRUEBA · ' : ''}${titulo}`;
  const nombres = vs.length === 1 ? nombre(vs[0]) : vs.length === 2 ? `${nombre(vs[0])} y ${nombre(vs[1])}` : `${nombre(vs[0])} y ${vs.length - 1} más`;
  const previa = `${vivTxt(vs[0]?.vivino ?? 0)} en Vivino: ${nombres}`;
  const guardado = bot === 1 ? 'Ya está guardado en tu cava.' : 'Ya están guardados en tu cava.';
  const link = linkCava(op.app, cava, 'compras');
  const caja = (v: VinoEscaso, ultima: boolean) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 ${ultima ? 18 : 10}px;border:1px solid ${C.linea};border-radius:10px;background:#fbf6ea"><tr>
<td width="76" align="center" style="padding:14px 0 12px 12px;font-family:${SERIF};font-size:34px;line-height:1;font-weight:bold;color:${C.bordo}">${esc(vivTxt(v.vivino))}<div style="margin-top:4px;font-family:${SANS};font-size:11px;font-weight:bold;letter-spacing:.06em;color:${C.dorado}">VIVINO</div></td>
<td style="padding:14px 16px 12px 12px"><div style="font-family:${SERIF};font-size:18px;line-height:1.25;font-weight:bold">${esc(nombre(v))}</div>${[v.bodega, v.region].filter(Boolean).length ? `<div style="font-size:13px;color:${C.gris}">${esc([v.bodega, v.region].filter(Boolean).join(' · '))}</div>` : ''}<div style="font-size:13px;font-weight:bold;color:${C.tinta}">${botTxt(v.botellas)}</div></td></tr></table>`;
  const html = marco(`
<div style="font-size:12px;font-weight:bold;letter-spacing:.08em;color:${C.dorado}">${esc(cava.toUpperCase())}</div>
<div style="margin:6px 0 10px;font-family:${SERIF};font-size:24px;line-height:1.25;font-weight:bold">${esc(titulo)}</div>
<div style="margin:0 0 16px;color:${C.gris}">Top 0,1&nbsp;% de los vinos del mundo en Vivino.</div>
${vs.map((v, i) => caja(v, i === vs.length - 1)).join('\n')}
<div style="margin:0 0 18px">${guardado}</div>
${boton(link, bot === 1 ? 'Verlo en la app' : 'Verlos en la app', true)}`, previa);
  const text = [
    cava.toUpperCase(), '', titulo, 'Top 0,1 % de los vinos del mundo en Vivino.', '',
    ...vs.map(v => `${vivTxt(v.vivino)} en Vivino · ${nombre(v)}${[v.bodega, v.region].filter(Boolean).length ? ` · ${[v.bodega, v.region].filter(Boolean).join(' · ')}` : ''} · ${botTxt(v.botellas)}`), '',
    guardado, '', `${bot === 1 ? 'Verlo en la app' : 'Verlos en la app'}: ${link}`,
  ].join('\n');
  return { asunto, html, text };
}
