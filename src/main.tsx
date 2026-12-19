
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, Outlet, useLocation } from "react-router";
import { useEffect, lazy, Suspense } from "react";
import Home from "./home/Home";
import "./styles/index.css";

// la home viaja en el paquete principal; /paquetes, /locales y el club se cargan aparte, cuando se entra
const Site = lazy(() => import("./site/Site"));
const Locales = lazy(() => import("./locales/Locales"));
const Club = lazy(() => import("./club/Club"));
const ClubCava = lazy(() => import("./club/ClubCava"));
const ClubReferidos = lazy(() => import("./club/ClubReferidos"));
const ClubNegocios = lazy(() => import("./club/negocios/ClubNegocios"));
const ClubCondiciones = lazy(() => import("./club/ClubCondiciones"));

// Al cambiar de página: sin #, arriba de todo. Con # (por ejemplo /locales#flores), baja hasta ese elemento
// apenas aparece, y lo mantiene arriba mientras la página termina de cargar (secciones e imágenes), hasta que la persona toca algo.
function RootLayout() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return; }
    const id = decodeURIComponent(hash.slice(1));
    const ir = () => { document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior }); };
    const mo = new MutationObserver(ir);
    const ro = new ResizeObserver(ir);
    const eventos = ["wheel", "touchstart", "keydown", "mousedown"];
    const fin = () => { mo.disconnect(); ro.disconnect(); clearTimeout(t); eventos.forEach(e => window.removeEventListener(e, fin)); };
    const t = window.setTimeout(fin, 3000);
    mo.observe(document.body, { childList: true, subtree: true });
    ro.observe(document.body);
    eventos.forEach(e => window.addEventListener(e, fin, { passive: true }));
    ir();
    return fin;
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Outlet />;
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: "/",                element: <Home /> },
      { path: "/paquetes",        element: <Suspense fallback={null}><Site /></Suspense> },
      { path: "/locales",         element: <Suspense fallback={null}><Locales /></Suspense> },
      { path: "/club",            element: <Suspense fallback={null}><Club /></Suspense> },
      { path: "/club/cava",       element: <Suspense fallback={null}><ClubCava /></Suspense> },
      { path: "/club/referidos",  element: <Suspense fallback={null}><ClubReferidos /></Suspense> },
      { path: "/club/negocios",   element: <Suspense fallback={null}><ClubNegocios /></Suspense> },
      { path: "/club/condiciones", element: <Suspense fallback={null}><ClubCondiciones /></Suspense> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />
);
