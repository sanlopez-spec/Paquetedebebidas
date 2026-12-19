// Entrada de socios: botón "Entrar", hoja con mail → código, y la sesión compartida por toda la app del club.
// La sesión vive en una cookie del servidor (api/auth.ts); acá sólo se lee quién es y a qué cavas entra.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import './sesion.css';

// propia: es de la persona (la hace miembro o dueña); dueno: nombre del dueño en las individuales
// titulo: el nombre que se muestra (Alias del grupo; "Cava personal" en las individuales). nombre es el interno y no se muestra.
// avatar: tiene foto (avatarV cambia al subir una nueva); puedeAvatar: la persona puede cambiarla.
export interface CavaAcceso { id: string; nombre: string; tipo: string; miembros: number; propia: boolean; dueno: string; titulo: string; avatar: boolean; puedeAvatar: boolean; avatarV?: number }
export const esGrupal = (c: Pick<CavaAcceso, 'tipo'> | null | undefined) => !!c && c.tipo.toLowerCase().includes('grup');
// admin: puede ver y editar todo. lectura: "Admin lectura", ve todo lo del Admin y no cambia nada (si tiene las dos casillas, el servidor manda lectura: false).
export interface UsuarioSesion { nombre: string; email: string; admin: boolean; lectura?: boolean }
export const puedeVerAdmin = (u: UsuarioSesion | null | undefined) => !!u && (u.admin || u.lectura === true);
export const esSoloLectura = (u: UsuarioSesion | null | undefined) => !!u && !u.admin && u.lectura === true;
interface EstadoSesion { listo: boolean; sesion: boolean; usuario: UsuarioSesion | null; cavas: CavaAcceso[]; cavaId: string | null; linkListo: boolean }

// ── el estado compartido (el botón de la landing y el del tablero ven lo mismo) ──
let estado: EstadoSesion = { listo: false, sesion: false, usuario: null, cavas: [], cavaId: null, linkListo: false };
const oyentes = new Set<() => void>();
const poner = (p: Partial<EstadoSesion>) => { estado = { ...estado, ...p }; oyentes.forEach(f => f()); };
const GUARDADA = 'edb_cava';
const leerGuardada = () => { try { return localStorage.getItem(GUARDADA); } catch { return null; } };
const guardar = (id: string) => { try { localStorage.setItem(GUARDADA, id); } catch { /* sin almacenamiento, no pasa nada */ } };

// ── ?cava=005: el botón de los mails de una cava ──
// Se lee una sola vez, al cargar la página, así no se pierde si antes de entrar se anda por la cava pública. Con sesión (ya abierta o recién
// iniciada), si la persona entra a esa cava (la suya, o cualquiera si es Admin) queda elegida como en el selector; si no, se abre como siempre.
// linkListo avisa que ya se resolvió: ahí la app vuelve al # del link y saca el parámetro de la URL.
const numeroDe = (nombre: string) => { const m = nombre.match(/#\s*(\d+)/); return m ? Number(m[1]) : null; };
function leerLink(): { numero: number; hash: string } | null {
  if (typeof window === 'undefined' || window.location.pathname.replace(/\/$/, '') !== '/club/cava') return null;
  const n = new URLSearchParams(window.location.search).get('cava') ?? '';
  return /^\d{1,4}$/.test(n) ? { numero: Number(n), hash: window.location.hash } : null;
}
let link = leerLink();
let porAbrir: number | null = link?.numero ?? null;
export const linkDelMail = () => link;
export const cerrarLinkDelMail = () => { link = null; };

function aplicar(d: any) {
  if ((d?.sesion || d?.ok) && d.usuario) {
    const cavas: CavaAcceso[] = d.cavas ?? [];
    const guardada = leerGuardada();
    // arranca en la última elegida si sigue siendo suya; si no, en la grupal; si no, en la primera
    const suyas = cavas.filter(c => c.propia);
    let cavaId = suyas.find(c => c.id === guardada)?.id ?? suyas.find(esGrupal)?.id ?? suyas[0]?.id ?? cavas.find(c => c.nombre.includes('001'))?.id ?? cavas[0]?.id ?? null;
    // la cava del link del mail manda sobre la guardada
    let linkListo = estado.linkListo;
    if (porAbrir !== null) {
      const delLink = suyas.find(c => numeroDe(c.nombre) === porAbrir);
      if (delLink) { cavaId = delLink.id; guardar(delLink.id); }
      if (delLink || !puedeVerAdmin(d.usuario)) { porAbrir = null; linkListo = true; }
    }
    poner({ listo: true, sesion: true, usuario: d.usuario, cavas, cavaId, linkListo });
    if (puedeVerAdmin(d.usuario)) cargarOtras().then(() => {
      // el Admin con el link de una cava ajena: recién con la lista de las demás se puede elegir (como en el selector, no se recuerda)
      if (porAbrir === null) return;
      const ajena = estado.cavas.find(c => numeroDe(c.nombre) === porAbrir);
      porAbrir = null;
      poner({ ...(ajena ? { cavaId: ajena.id } : {}), linkListo: true });
    });
  } else {
    poner({ listo: true, sesion: false, usuario: null, cavas: [], cavaId: null });
  }
}
// Sólo el Admin y el Admin lectura: las cavas ajenas (a las que entra desde el Panel Admin, no desde el selector) vienen de su propio endpoint (que valida las casillas) y se suman a la lista con propia: false.
function cargarOtras(): Promise<void> {
  return fetch('/api/admin-cavas', { credentials: 'same-origin' })
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d?.cavas) poner({ cavas: [...estado.cavas.filter(c => c.propia), ...(d.cavas as CavaAcceso[])] }); })
    .catch(() => { /* sin la lista, el Admin sigue con sus cavas */ });
}
export const recargarOtras = () => (puedeVerAdmin(estado.usuario) ? cargarOtras() : Promise.resolve());
// true si la persona tiene sólo la casilla Admin lectura: el Panel Admin y las cavas ajenas se ven sin ningún control de edición
export const useSoloLectura = () => esSoloLectura(useSesion().usuario);
let pedida = false;
function cargarSesion() {
  if (pedida) return;
  pedida = true;
  fetch('/api/auth?accion=sesion', { credentials: 'same-origin' })
    .then(r => r.json()).then(aplicar).catch(() => poner({ listo: true }));
}
export function useSesion(): EstadoSesion {
  const e = useSyncExternalStore(
    cb => { oyentes.add(cb); return () => { oyentes.delete(cb); }; },
    () => estado, () => estado);
  useEffect(cargarSesion, []);
  return e;
}
export const cavasPropias = (cavas: CavaAcceso[]) => cavas.filter(c => c.propia);
export const nombreCava = (c: CavaAcceso) => esGrupal(c) ? c.titulo : 'Cava personal';
export function marcarAvatar(id: string) {
  poner({ cavas: estado.cavas.map(c => c.id === id ? { ...c, avatar: true, avatarV: Date.now() } : c) });
}
export function elegirCava(id: string) {
  // una cava ajena (Admin) no se recuerda: al volver a entrar arranca en una propia
  const propia = estado.cavas.find(c => c.id === id)?.propia !== false;
  if (propia) guardar(id);
  poner({ cavaId: id });
}

async function llamar(accion: string, cuerpo?: object) {
  const r = await fetch(`/api/auth?accion=${accion}`, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo ?? {}),
  });
  let d: any = {};
  try { d = await r.json(); } catch { /* respuesta sin cuerpo */ }
  return { ok: r.ok, estado: r.status, ...d };
}
export const pedirCodigo = (email: string) => llamar('pedir', { email });
export async function entrarConCodigo(codigo: string) {
  const r = await llamar('entrar', { codigo });
  if (r.ok) aplicar(r);
  return r;
}
export async function salir() {
  await llamar('salir');
  aplicar({ sesion: false });
}

// ── la hoja de entrada: mail → código ──
function PanelEntrar({ onCerrar }: { onCerrar: () => void }) {
  const [paso, setPaso] = useState<'mail' | 'codigo'>('mail');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => { campo.current?.focus(); }, [paso]);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onCerrar]);

  async function pedir(ev?: React.FormEvent) {
    ev?.preventDefault();
    if (trabajando) return;
    setError(''); setAviso(''); setTrabajando(true);
    const r = await pedirCodigo(email.trim());
    setTrabajando(false);
    if (!r.ok) { setError(r.error ?? 'No pudimos mandar el código. Probá de nuevo.'); return; }
    setPaso('codigo'); setCodigo('');
    setAviso(r.mensaje ?? 'Si tu mail está registrado, te llega el código.');
  }
  async function entrar(ev?: React.FormEvent) {
    ev?.preventDefault();
    if (trabajando) return;
    setError(''); setTrabajando(true);
    const r = await entrarConCodigo(codigo);
    setTrabajando(false);
    if (r.ok) { onCerrar(); return; }
    setError(r.error ?? 'No pudimos entrar. Probá de nuevo.');
    if (r.nuevo) { setPaso('mail'); setAviso(''); }
    setCodigo('');
  }

  return (
    <div className="ses-back" onClick={onCerrar}>
      <div className="ses-sheet" role="dialog" aria-modal="true" aria-label="Entrar al Club EDB" onClick={e => e.stopPropagation()}>
        <div className="ses-handle" aria-hidden="true" />
        <button className="ses-x" type="button" onClick={onCerrar} aria-label="Cerrar">✕</button>
        <div className="ses-t">Entrar al Club EDB</div>
        {paso === 'mail' ? (
          <form onSubmit={pedir} className="ses-form" data-paso="mail">
            <label className="ses-lbl" htmlFor="ses-mail">Tu mail de socio</label>
            <input id="ses-mail" ref={campo} className="ses-input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
              placeholder="nombre@mail.com" value={email} onChange={e => setEmail(e.target.value)} required />
            <p className="ses-ayuda">Te mandamos un código de 6 números. Sin contraseñas.</p>
            {error && <p className="ses-error" role="alert">{error}</p>}
            <button className="ses-principal" type="submit" disabled={trabajando || !email.trim()}>{trabajando ? 'Enviando…' : 'Enviarme el código'}</button>
          </form>
        ) : (
          <form onSubmit={entrar} className="ses-form" data-paso="codigo">
            <label className="ses-lbl" htmlFor="ses-cod">Código de 6 números</label>
            <input id="ses-cod" ref={campo} className="ses-input ses-codigo" type="text" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]*" maxLength={6} placeholder="000000" value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))} required />
            {aviso && <p className="ses-ayuda">{aviso} Vence en 10 minutos.</p>}
            {error && <p className="ses-error" role="alert">{error}</p>}
            <button className="ses-principal" type="submit" disabled={trabajando || codigo.length !== 6}>{trabajando ? 'Entrando…' : 'Entrar'}</button>
            <div className="ses-links">
              <button type="button" className="ses-link" onClick={() => pedir()}>Mandar otro código</button>
              <button type="button" className="ses-link" onClick={() => { setPaso('mail'); setError(''); setAviso(''); }}>Cambiar el mail</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ── el botón de la cabecera: "Entrar", o el nombre + selector de cava + "Salir" ──
export function BotonSesion({ variante = 'oscuro', abrirAlCargar = false }: { variante?: 'oscuro' | 'claro'; abrirAlCargar?: boolean }) {
  const s = useSesion();
  const [abierto, setAbierto] = useState(false);
  // llega desde un mail (juntada, vino escaso o colección vertical) sin sesión: se abre la entrada de siempre (mail → código)
  const yaAbrio = useRef(false);
  useEffect(() => {
    if (abrirAlCargar && s.listo && !s.sesion && !yaAbrio.current) { yaAbrio.current = true; setAbierto(true); }
  }, [abrirAlCargar, s.listo, s.sesion]);
  if (!s.listo) return <span className={`ses-slot ses-${variante}`} aria-hidden="true" />;
  if (!s.sesion || !s.usuario) {
    return (
      <span className={`ses-slot ses-${variante}`}>
        <button type="button" className="ses-entrar" onClick={() => setAbierto(true)}>Entrar</button>
        {abierto && createPortal(<PanelEntrar onCerrar={() => setAbierto(false)} />, document.querySelector('.club-root') ?? document.body)}
      </span>
    );
  }
  const primero = s.usuario.nombre.split(' ')[0] || 'Socio';
  return (
    <span className={`ses-slot ses-${variante} ses-dentro`}>
      <MenuSocio nombre={primero} email={s.usuario.email} admin={puedeVerAdmin(s.usuario)} flecha={variante === 'oscuro' ? '▼' : '▾'}
        plan={s.cavas.some(c => c.propia && !esGrupal(c))} planes={cavasPropias(s.cavas).length} />
    </span>
  );
}

// Panel Admin (#admin): desde la cava se cambia el hash; desde la landing se va a la página de la cava
function abrirPanelAdmin() {
  if (window.location.pathname === '/club/cava') window.location.hash = 'admin';
  else window.location.assign('/club/cava#admin');
}

// Tu plan (#plan): desde la cava se cambia el hash; desde la landing se va a la página de la cava
export function irATuPlan() {
  if (window.location.pathname === '/club/cava') window.location.hash = 'plan';
  else window.location.assign('/club/cava#plan');
}

// El nombre del socio abre un menú chico con "Tu plan" (si tiene cava personal), "Panel Admin" (Admin) y "Salir" (así no queda al lado de la ✕ del tablero)
// planes: cuántas cavas tiene la persona ("Tu plan" o "Tus planes", igual que el título de #plan)
function MenuSocio({ nombre, email, admin, flecha, plan, planes }: { nombre: string; email: string; admin: boolean; flecha: string; plan: boolean; planes: number }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('pointerdown', fuera);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fuera); window.removeEventListener('keydown', esc); };
  }, [abierto]);
  return (
    <span className="ses-yo" ref={caja}>
      <button type="button" className="ses-nombre-btn" data-ses="nombre" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto(v => !v)}>
        <span className="ses-nombre" title={email}>{nombre}</span><span className="fl" aria-hidden="true">{flecha}</span>
      </button>
      {abierto && (
        <span className="ses-menu" role="menu" data-ses="menu">
          <span className="ses-menu-mail">{email}</span>
          {plan && <button type="button" role="menuitem" data-ses="tu-plan" onClick={() => { setAbierto(false); irATuPlan(); }}>{planes > 1 ? 'Tus planes' : 'Tu plan'}</button>}
          {admin && <button type="button" role="menuitem" data-ses="panel-admin" onClick={() => { setAbierto(false); abrirPanelAdmin(); }}>Panel Admin</button>}
          <button type="button" role="menuitem" className="ses-salir-item" data-ses="salir" onClick={() => { setAbierto(false); salir(); }}>Salir</button>
        </span>
      )}
    </span>
  );
}

