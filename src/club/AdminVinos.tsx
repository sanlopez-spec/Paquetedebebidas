// Panel Admin · pestaña "Vinos": todos los vinos con las botellas que hay de cada uno y en qué cavas, y la ficha de cada vino para corregirla.
// Rutas: #admin/vinos (lista; con ?filtro=completar sale filtrada por los que faltan completar) y #admin/vinos/{clave} (ficha).
import { useEffect, useMemo, useState } from 'react';
import { Hoja, pedir } from './Admin';

export interface VinoAdmin {
  clave: string; vino: string; bodega: string; anada: number | null; cepa: string; tipo: string; region: string; provincia: string; formato: string;
  vivino: number | null; linea: string; icono: boolean; revisar: boolean; cargado: string; total: number;
  cavas: { id: string; numero: string; nombre: string; tipo: string; enGuarda: number }[];
}
export interface CatalogoAdmin { vinos: VinoAdmin[]; porCompletar: number; opciones: { cepa: string[]; region: string[]; provincia: string[]; tipo: string[]; formato: string[] } }

// el catálogo, compartido entre la lista y la ficha (se vuelve a pedir después de cada cambio)
let cacheCatalogo: CatalogoAdmin | null = null;
export function useCatalogo() {
  const [cat, setCat] = useState<CatalogoAdmin | null>(cacheCatalogo);
  const [error, setError] = useState('');
  const cargar = () => pedir<CatalogoAdmin>('catalogo').then(d => { cacheCatalogo = d; setCat(d); setError(''); return d; }).catch(e => { setError(e.message); return null; });
  useEffect(() => { void cargar(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return { cat, error, recargar: cargar };
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const viv = (n: number) => String(n).replace('.', ',');
const dm = (f: string) => (f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '');
const puntos = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const nombreVino = (v: VinoAdmin) => `${v.vino}${v.anada ? ` · ${v.anada}` : ''}`;
const Vacio = () => <span className="adm-gris">—</span>;

function HojaCavas({ v, onCerrar, onFicha }: { v: VinoAdmin; onCerrar: () => void; onFicha: () => void }) {
  return (
    <Hoja titulo={nombreVino(v)} onCerrar={onCerrar}>
      <div className="adm-sub">En qué cavas está</div>
      <div className="adm-pagos-cel" data-adm="vino-cavas">
        {v.cavas.map(c => (
          <div key={c.id} className="adm-pago" data-cava={c.id}>
            <div><b>{c.numero} {c.nombre}</b><small>{c.tipo === 'grupal' ? 'Grupal' : c.tipo === 'individual' ? 'Individual' : 'Solo catálogo'}</small></div>
            <div><b>{puntos(c.enGuarda)}</b></div>
          </div>
        ))}
        <div className="adm-pago adm-vino-total"><div><b>Total en guarda</b></div><div><b>{puntos(v.total)}</b></div></div>
      </div>
      <button type="button" className="adm-boton adm-boton-claro adm-vino-ver" data-adm="ver-ficha" onClick={onFicha}>Ver ficha del vino ›</button>
    </Hoja>
  );
}

export function PantallaVinos({ ir, recargarLista }: { ir: (h: string) => void; recargarLista: () => void }) {
  const { cat, error, recargar } = useCatalogo();
  const [q, setQ] = useState(''), [soloFalta, setSoloFalta] = useState(() => /[?&]filtro=completar/.test(location.hash));
  const [hoja, setHoja] = useState<VinoAdmin | null>(null);
  useEffect(() => { recargarLista(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const vinos = useMemo(() => {
    const n = sinTildes(q.trim());
    return (cat?.vinos ?? []).filter(v => (!soloFalta || v.revisar) && (!n || sinTildes(`${v.vino} ${v.bodega}`).includes(n)));
  }, [cat, q, soloFalta]);
  const abrir = (v: VinoAdmin) => ir(`admin/vinos/${encodeURIComponent(v.clave)}`);
  const numero = (v: VinoAdmin) => (
    <button type="button" className="adm-vino-n" data-adm="vino-total" aria-label={`${v.total} botellas en guarda: ver en qué cavas`} onClick={e => { e.stopPropagation(); setHoja(v); }}>{puntos(v.total)}</button>
  );
  return (
    <div className="tshell adm-shell" data-adm="vinos">
      <div className="adm-titulo"><h1>Vinos</h1></div>
      {error && !cat && <p className="ses-error" role="alert">{error} <button className="ses-link" type="button" onClick={() => void recargar()}>Reintentar</button></p>}
      {!cat && !error && <p className="adm-gris adm-cargando" role="status">Cargando…</p>}
      {cat && (
        <>
          <div className="adm-filtros">
            <input className="ses-input adm-buscar" type="search" placeholder="Buscar por vino o bodega" aria-label="Buscar" value={q} onChange={e => setQ(e.target.value)} />
            {cat.porCompletar > 0 && (
              <button type="button" className={'adm-pastilla' + (soloFalta ? ' on' : '')} aria-pressed={soloFalta} data-adm="filtro-completar" onClick={() => setSoloFalta(x => !x)}>Por completar · {cat.porCompletar}</button>
            )}
          </div>
          {!vinos.length && <p className="adm-gris adm-cargando">No hay vinos con esos filtros.</p>}
          {!!vinos.length && (
            <table className="adm-tabla adm-vinos-tabla" data-adm="vinos-tabla">
              <thead><tr><th>Vino</th><th>Bodega</th><th>Cepa</th><th>Región</th><th>Vivino</th><th>Botellas</th></tr></thead>
              <tbody>
                {vinos.map(v => (
                  <tr key={v.clave} data-vino={v.clave} onClick={() => abrir(v)}>
                    <td><b className="adm-vino-t">{nombreVino(v)}</b>{v.revisar && <em className="adm-falta">Faltan datos</em>}</td>
                    <td>{v.bodega || <Vacio />}</td><td>{v.cepa || <Vacio />}</td><td>{v.region || <Vacio />}</td><td>{v.vivino ? viv(v.vivino) : <Vacio />}</td>
                    <td>{numero(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="adm-tarjetas adm-vinos-cel" data-adm="vinos-cel">
            {vinos.map(v => (
              <div key={v.clave} className="adm-vino" data-vino={v.clave} role="link" tabIndex={0} onClick={() => abrir(v)} onKeyDown={e => { if (e.key === 'Enter') abrir(v); }}>
                <div className="adm-vino-txt">
                  <b className="adm-vino-t">{nombreVino(v)}{v.revisar && <em className="adm-falta">Faltan datos</em>}</b>
                  <small>{v.revisar ? [v.bodega, v.cargado && `cargado el ${dm(v.cargado)}`].filter(Boolean).join(' · ')
                    : [v.bodega, v.cepa, v.vivino ? `Vivino ${viv(v.vivino)}` : ''].filter(Boolean).join(' · ')}</small>
                </div>
                {numero(v)}
              </div>
            ))}
          </div>
        </>
      )}
      {hoja && <HojaCavas v={hoja} onCerrar={() => setHoja(null)} onFicha={() => { const v = hoja; setHoja(null); abrir(v); }} />}
    </div>
  );
}
