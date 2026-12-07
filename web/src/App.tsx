import { lazy, Suspense, useEffect } from 'react';
import { Route, Switch, useLocation } from 'wouter';
import { Cargando } from './componentes/Marca';
import { Inicio } from './paginas/Inicio';

// El catálogo público carga de inmediato; el ingreso y la aplicación interna, solo si se visitan.
const ZonaPrivada = lazy(() => import('./ZonaPrivada').then((m) => ({ default: m.ZonaPrivada })));
// Las páginas a las que se llega desde un correo.
const Cotizacion = lazy(() => import('./paginas/Cotizacion').then((m) => ({ default: m.Cotizacion })));
const Ayuda = lazy(() => import('./paginas/Ayuda').then((m) => ({ default: m.Ayuda })));
const Baja = lazy(() => import('./paginas/Baja').then((m) => ({ default: m.Baja })));
// Las páginas de la empresa, desde el menú y el pie.
const Nosotros = lazy(() => import('./paginas/Nosotros').then((m) => ({ default: m.Nosotros })));
const Privacidad = lazy(() => import('./paginas/Privacidad').then((m) => ({ default: m.Privacidad })));

export function App() {
  const [ubicacion] = useLocation();
  // Al cambiar de página se empieza arriba, salvo que el enlace lleve un ancla (#derechos).
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [ubicacion]);

  return (
    <Suspense fallback={<Cargando />}>
      <Switch>
        <Route path="/" component={Inicio} />
        <Route path="/cotizacion/:codigo" component={Cotizacion} />
        <Route path="/baja/:token" component={Baja} />
        <Route path="/ayuda" component={Ayuda} />
        <Route path="/nosotros" component={Nosotros} />
        <Route path="/privacidad" component={Privacidad} />
        <Route component={ZonaPrivada} />
      </Switch>
    </Suspense>
  );
}
