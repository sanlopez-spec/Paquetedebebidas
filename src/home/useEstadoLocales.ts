import { useEffect, useState } from 'react';
import { LISTA_LOCALES, type Local } from '../comun/locales';
import { ahoraBA, estadoDe, type Estado, type Momento } from '../comun/horarios';

// Estado en vivo de los locales (hora de Buenos Aires, o ?ahora= para probar): se recalcula cada 60 segundos
// y al volver a la pestaña.

export type EstadoLocal = { local: Local; estado: Estado };

// de día: desde las 7 hasta el atardecer del mes (enero a diciembre)
const ATARDECER = [20, 19.75, 19.25, 18.5, 18, 17.75, 18, 18.5, 18.75, 19.25, 19.75, 20];
export const esDeDia = (m: Momento) => m.hora >= 7 && m.hora < ATARDECER[m.mes - 1];

function calcular() {
  const ahora = ahoraBA();
  const locales: EstadoLocal[] = LISTA_LOCALES.map(local => ({ local, estado: estadoDe(local, ahora) }));
  return { ahora, locales, algunoAbierto: locales.some(l => l.estado.abierto) };
}

export function useEstadoLocales() {
  const [valor, setValor] = useState(calcular);
  useEffect(() => {
    const refrescar = () => setValor(calcular());
    const reloj = window.setInterval(refrescar, 60_000);
    const alVolver = () => { if (document.visibilityState === 'visible') refrescar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { window.clearInterval(reloj); document.removeEventListener('visibilitychange', alVolver); };
  }, []);
  return valor;
}
