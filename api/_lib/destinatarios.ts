// Quiénes reciben los mails de una cava: nombre y mail de cada persona (el mail nunca sale del servidor).
// Lo usan la invitación a la juntada (api/juntadas.ts) y el mail de vino súper escaso (api/_lib/escasos.ts).
// Vive en _lib para que Vercel no lo cuente como función.
import { FLD, TBL, listar, normalizarMail } from './sesion.js';
import { primerNombre } from './mailJuntada.js';

const porIds = (ids: string[]) => ids.length ? `OR(${ids.map(i => `RECORD_ID()='${i.replace(/[^A-Za-z0-9]/g, '')}'`).join(',')})` : 'FALSE()';

// las personas con mail entre esos ids: { id, nombre (el primero), email }
export async function destinatarios(ids: string[]): Promise<{ id: string; nombre: string; email: string }[]> {
  if (!ids.length) return [];
  const us = await listar(TBL.usuarios, [FLD.uNombre, FLD.uEmail], porIds([...new Set(ids)]));
  return us.map(x => ({ id: x.id, nombre: primerNombre(String(x.fields[FLD.uNombre] ?? '')), email: normalizarMail(x.fields[FLD.uEmail]) }))
    .filter((x): x is { id: string; nombre: string; email: string } => !!x.email);
}
