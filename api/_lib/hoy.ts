// "Hoy" del club: la fecha en hora de Argentina (America/Argentina/Buenos_Aires), no en UTC. Con UTC, todas las noches de 21 a 24 h el
// servidor ya estaba en el día siguiente y, a fin de mes, en el mes siguiente (cerraba el mes y marcaba cuotas como debidas antes de tiempo).
// Todo lo que necesite "hoy" o el mes en curso lo toma de acá; las cuentas sobre fechas que ya vienen de la base no.
export function hoyAR(): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
// el mes en curso en Argentina: AAAA-MM
export const mesHoyAR = () => hoyAR().slice(0, 7);
// la fecha y la hora en Argentina (para las ventanas que abren y cierran a una hora: la cava del club)
export function ahoraAR(): { fecha: string; hora: number; minuto: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, minuto: Number(p.minute) };
}
