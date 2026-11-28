// El cartel del vino súper escaso (4,7 o más en Vivino) arriba de Compras: la tarjeta oscura con dorado de la invitación a Gran Reserva
// (InformeValor.tsx, estilos .vi-gr de tarjeta-valor.css): el escudo y el rótulo, el 4,7 grande con "en Vivino", el título y el vino,
// el botón "Ver el vino" y la letra chica. La × lo cierra como los otros avisos (la clave la decide quien lo usa).
import { vivinoTxt, type AvisoCompras } from './avisos';
import './tarjeta-valor.css';

export default function AvisoEscaso({ a, onBoton, onCerrar }: { a: AvisoCompras; onBoton?: () => void; onCerrar: () => void }) {
  return (
    <aside className="vi-gr av-escaso" data-aviso="escaso" aria-label="Vino súper escaso">
      <div className="vi-gr-izq">
        <div className="vi-rot vi-gr-marca"><svg className="vi-gr-escudo" aria-hidden="true"><use href="#crest" /></svg>VINO SÚPER ESCASO</div>
        <div className="vi-big vi-gr-fila">
          <span className="vi-gr-num"><span className="tv-num" data-aviso="escaso-num">{vivinoTxt(a.vivino ?? 0)}</span></span>
          <div className="vi-der"><span className="vi-menos vi-gr-t">en Vivino</span></div>
        </div>
        <div className="vi-der av-escaso-txt">
          <h3 className="vi-menos vi-gr-t" data-aviso="escaso-t">{a.titulo}</h3>
          <p className="vi-plan vi-gr-s" data-aviso="escaso-vinos">{a.texto}</p>
        </div>
      </div>
      <div className="vi-gr-acc">
        {onBoton && <button type="button" className="vi-gr-btn" data-aviso-boton onClick={onBoton}>Ver el vino</button>}
        <p className="vi-gr-letra">Top 0,1 % de los vinos del mundo en Vivino.</p>
      </div>
      <button type="button" className="vi-gr-x" data-aviso-x aria-label="Cerrar el aviso" onClick={onCerrar}>×</button>
    </aside>
  );
}
