// Horarios de los locales: funciones puras (salvo ahoraBA, que lee el reloj y la dirección).
// Los datos (horarios, excepciones) viven en src/comun/locales.ts.
//
//   horarios:    siete entradas de domingo (0) a sábado (6); cada una [abre, cierra] en horas (10.5 = 10:30) o null (cerrado)
//   excepciones: por fecha AAAA-MM-DD, pisan el horario de ese día (null = cerrado)

export type Horario = [number, number] | null;
export type Semana = [Horario, Horario, Horario, Horario, Horario, Horario, Horario];
export type ConHorarios = { horarios: Semana; excepciones: Record<string, Horario> };

// Un momento en Buenos Aires: la fecha del calendario, el día de la semana y la hora con decimales
export type Momento = {
  fecha: string; // AAAA-MM-DD
  dia: number;   // 0 = domingo … 6 = sábado
  hora: number;  // 19.5 = 19:30
  mes: number;   // 1 … 12
};

export type Estado = { abierto: boolean; texto: string };

const ZONA = 'America/Argentina/Buenos_Aires';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const dos = (n: number) => String(n).padStart(2, '0');
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Día de la semana de una fecha AAAA-MM-DD (del calendario, sin husos horarios)
function diaDe(fecha: string): number {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

// La fecha AAAA-MM-DD que está n días después
function sumarDias(fecha: string, n: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}`;
}

// ?ahora=AAAA-MM-DDTHH:MM, leído como hora de Buenos Aires. Si no es una fecha y hora válidas, null.
function momentoDeTexto(texto: string): Momento | null {
  const p = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto.trim());
  if (!p) return null;
  const [a, m, d, h, min] = p.slice(1).map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d || h > 23 || min > 59) return null;
  return { fecha: `${p[1]}-${p[2]}-${p[3]}`, dia: f.getUTCDay(), hora: h + min / 60, mes: m };
}

// La fecha y la hora de Buenos Aires. Con ?ahora=AAAA-MM-DDTHH:MM en la dirección, ese momento (para probar).
export function ahoraBA(busqueda: string = typeof location === 'undefined' ? '' : location.search, reloj: Date = new Date()): Momento {
  const forzado = new URLSearchParams(busqueda).get('ahora');
  const m = forzado ? momentoDeTexto(forzado) : null;
  if (m) return m;
  const partes: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(reloj)) partes[p.type] = p.value;
  const fecha = `${partes.year}-${partes.month}-${partes.day}`;
  return { fecha, dia: diaDe(fecha), hora: (Number(partes.hour) % 24) + Number(partes.minute) / 60, mes: Number(partes.month) };
}

// El horario de ese día (AAAA-MM-DD), con las excepciones
export function horarioDe(local: ConHorarios, fecha: string): Horario {
  if (Object.prototype.hasOwnProperty.call(local.excepciones, fecha)) return local.excepciones[fecha];
  return local.horarios[diaDe(fecha)];
}

// 22 → "22"; 10.5 → "10:30"
export function textoHora(h: number): string {
  let hs = Math.floor(h), min = Math.round((h - hs) * 60);
  if (min === 60) { hs += 1; min = 0; }
  return min ? `${hs}:${dos(min)}` : String(hs);
}

// Abierto o cerrado ahora, y el texto: "abierto hasta las 22", "abre a las 10", "abre mañana a las 12",
// "abre el lunes a las 12" o "cerrado" (si no abre en los próximos siete días)
export function estadoDe(local: ConHorarios, ahora: Momento): Estado {
  const hoy = horarioDe(local, ahora.fecha);
  if (hoy && ahora.hora >= hoy[0] && ahora.hora < hoy[1]) return { abierto: true, texto: `abierto hasta las ${textoHora(hoy[1])}` };
  if (hoy && ahora.hora < hoy[0]) return { abierto: false, texto: `abre a las ${textoHora(hoy[0])}` };
  for (let n = 1; n <= 7; n++) {
    const fecha = sumarDias(ahora.fecha, n);
    const h = horarioDe(local, fecha);
    if (!h) continue;
    const cuando = n === 1 ? 'mañana' : `el ${DIAS[diaDe(fecha)]}`;
    return { abierto: false, texto: `abre ${cuando} a las ${textoHora(h[0])}` };
  }
  return { abierto: false, texto: 'cerrado' };
}

// Los renglones para /locales, de lunes a domingo, agrupando días seguidos con el mismo horario:
// ['Lunes a sábado de 10 a 22 h', 'Domingo de 11 a 20 h']. Dos días se unen con "y"; tres o más, con "a".
export function textoHorarios(horarios: Semana): string[] {
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const igual = (a: Horario, b: Horario) => (a === null || b === null ? a === b : a[0] === b[0] && a[1] === b[1]);
  const grupos: { dias: number[]; h: Horario }[] = [];
  for (const d of orden) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && igual(ultimo.h, horarios[d])) ultimo.dias.push(d);
    else grupos.push({ dias: [d], h: horarios[d] });
  }
  return grupos.map(({ dias, h }) => {
    const primero = mayuscula(DIAS[dias[0]]), ultimo = DIAS[dias[dias.length - 1]];
    const cuales = dias.length === 1 ? primero : `${primero} ${dias.length === 2 ? 'y' : 'a'} ${ultimo}`;
    return h ? `${cuales} de ${textoHora(h[0])} a ${textoHora(h[1])} h` : `${cuales} cerrado`;
  });
}

// Los días especiales que vienen: un renglón por cada excepción entre hoy y hoy + dias (hoy incluido), en orden de fecha.
// El último día también entra: con dias = 21, una excepción aparece 21 días antes. Ejemplo, el 20/12/2026:
// ['Jueves 24/12 de 10 a 19 h', 'Viernes 25/12 cerrado', 'Jueves 31/12 de 10 a 19 h', 'Viernes 1/1 cerrado']
export function textoExcepciones(local: ConHorarios, ahora: Momento, dias = 21): string[] {
  const hasta = sumarDias(ahora.fecha, dias);
  return Object.keys(local.excepciones)
    .filter(fecha => /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= ahora.fecha && fecha <= hasta)
    .sort()
    .map(fecha => {
      const h = local.excepciones[fecha];
      const [, mes, dia] = fecha.split('-').map(Number);
      const cuando = `${mayuscula(DIAS[diaDe(fecha)])} ${dia}/${mes}`;
      return h ? `${cuando} de ${textoHora(h[0])} a ${textoHora(h[1])} h` : `${cuando} cerrado`;
    });
}
