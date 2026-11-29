// El cartel del vino súper escaso (4,7 o más en Vivino) arriba de Compras: la tarjeta oscura con dorado de la invitación a Gran Reserva
// (estilos .vi-gr de tarjeta-valor.css, sólo retocados dentro de .av-escaso). Arriba el escudo y el rótulo; el título y "Top 0,1 %…";
// después un renglón por vino, como los recuadros del mail: el Vivino a la izquierda y el vino, la bodega y las botellas a la derecha.
// Tocar un renglón abre la ficha de ese vino (si sigue en la cava). En compu, dos columnas como la invitación en Valor.
// La × lo cierra como los otros avisos (la clave la decide quien lo usa).
import { vivinoTxt, type AvisoCompras } from './avisos';
import './tarjeta-valor.css';

const MAX = 3;
export default function AvisoEscaso({ a, enCava, onAbrir, onCerrar }: {
  a: AvisoCompras; enCava: (vino: string, anada: number | null) => boolean; onAbrir: (vino: string, anada: number | null) => void; onCerrar: () => void;
}) {
  const vinos = a.vinos ?? [];
  const vistos = vinos.slice(0, MAX), resto = vinos.length - vistos.length;
  return (
    <aside className="vi-gr av-escaso" data-aviso="escaso" aria-label="Vino súper escaso">
      <div className="vi-gr-izq">
        <div className="vi-rot vi-gr-marca"><svg className="vi-gr-escudo" aria-hidden="true"><use href="#crest" /></svg>{vinos.length === 1 ? 'ETIQUETA DE COLECCIÓN' : 'ETIQUETAS DE COLECCIÓN'}</div>
        <h3 className="av-esc-t" data-aviso="escaso-t">{a.titulo}</h3>
        <p className="av-esc-top" data-aviso="escaso-top">Top 0,1 % de los vinos del mundo en Vivino.</p>
      </div>
      <div className="vi-gr-acc av-esc-vinos" data-aviso="escaso-vinos">
        {vistos.map(v => {
          const nombre = v.anada ? `${v.vino} ${v.anada}` : v.vino;
          const dato = [v.bodega, v.botellas === 1 ? '1 botella' : `${v.botellas} botellas`].filter(Boolean).join(' · ');
          const cuerpo = <>
            <span className="av-esc-n"><b>{vivinoTxt(v.vivino)}</b><small className="vi-rot">VIVINO</small></span>
            <span className="av-esc-d"><b>{nombre}</b><small>{dato}</small></span>
          </>;
          return enCava(v.vino, v.anada)
            ? <button key={nombre} type="button" className="av-esc-v" data-escaso-vino={nombre} onClick={() => onAbrir(v.vino, v.anada)}>{cuerpo}<span className="av-esc-f" aria-hidden="true">›</span></button>
            : <div key={nombre} className="av-esc-v" data-escaso-vino={nombre}>{cuerpo}</div>;
        })}
        {resto > 0 && <div className="av-esc-v av-esc-mas" data-escaso-mas>y {resto} más</div>}
      </div>
      <button type="button" className="vi-gr-x" data-aviso-x aria-label="Cerrar el aviso" onClick={onCerrar}>×</button>
    </aside>
  );
}
