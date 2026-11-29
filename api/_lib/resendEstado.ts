// Lo que sabe Resend de un mail y del dominio del remitente (sólo lectura, para el Panel Admin: ?action=escasosEstado).
// GET /emails/{id} → el último evento del mail; GET /domains y /domains/{id} → si el dominio está verificado y qué registros faltan.
// Si la clave de Resend no tiene permiso para leer (una clave sólo de envío), se dice así. Vive en _lib (no es una función de Vercel).
import { remitente } from './sesion.js';

const EVENTOS: Record<string, string> = {
  delivered: 'entregado', opened: 'entregado', clicked: 'entregado',
  bounced: 'rebotó', complained: 'marcado como spam', delivery_delayed: 'demorado',
  sent: 'en camino', queued: 'en camino', scheduled: 'en camino', failed: 'falló', canceled: 'cancelado',
};
type Leido = { ok: true; j: any } | { ok: false; permiso: boolean; error: string };
async function leer(ruta: string): Promise<Leido> {
  const clave = process.env.RESEND_API_KEY;
  if (!clave) return { ok: false, permiso: false, error: 'falta RESEND_API_KEY' };
  const r = await fetch(`https://api.resend.com${ruta}`, { headers: { Authorization: `Bearer ${clave}` } });
  const t = await r.text();
  if (r.ok) { try { return { ok: true, j: JSON.parse(t) }; } catch { return { ok: false, permiso: false, error: 'respuesta rara de Resend' }; } }
  console.error('[resend] GET', ruta.replace(/\/emails\/.*/, '/emails/…'), r.status, t.slice(0, 300));
  let msg = t, nombre = '';
  try { const j = JSON.parse(t); msg = j.message ?? t; nombre = j.name ?? ''; } catch { /* no era JSON */ }
  return { ok: false, permiso: r.status === 401 || r.status === 403 || /restricted/i.test(nombre + msg), error: `Resend ${r.status}: ${String(msg).slice(0, 160)}` };
}

export async function estadoMail(id: string): Promise<{ estado: string | null; evento: string | null; error?: string }> {
  const r = await leer(`/emails/${encodeURIComponent(id)}`);
  if (!r.ok) return { estado: null, evento: null, error: r.permiso ? 'No se pudo leer el estado (permiso de la clave)' : r.error };
  const ev = String(r.j.last_event ?? '');
  return { estado: EVENTOS[ev] ?? (ev || 'en camino'), evento: ev || null };
}

export async function estadoDominio(): Promise<{ dominio: string; verificado: boolean | null; pendientes: string[]; error?: string }> {
  const dominio = (remitente().match(/@([^>\s]+)/)?.[1] ?? '').toLowerCase();
  const l = await leer('/domains');
  if (!l.ok) return { dominio, verificado: null, pendientes: [], error: l.permiso ? 'No se pudo leer el dominio (permiso de la clave)' : l.error };
  const d = ((l.j.data ?? []) as any[]).find(x => String(x.name ?? '').toLowerCase() === dominio);
  if (!d) return { dominio, verificado: false, pendientes: [], error: `El dominio ${dominio} no está cargado en Resend` };
  const det = await leer(`/domains/${encodeURIComponent(d.id)}`);
  const records = det.ok ? ((det.j.records ?? []) as any[]) : [];
  const pendientes = records.filter(x => String(x.status ?? '') !== 'verified').map(x => `${x.record ?? x.type} ${x.name ?? ''}`.trim());
  return { dominio, verificado: String(d.status ?? '') === 'verified', pendientes };
}
