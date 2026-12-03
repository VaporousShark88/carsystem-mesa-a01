import { lazy, Suspense } from 'react';
import { Route, Switch } from 'wouter';
import { Cargando } from './componentes/Marca';
import { Inicio } from './paginas/Inicio';

// El catálogo público carga de inmediato; el ingreso y la aplicación interna, solo si se visitan.
const ZonaPrivada = lazy(() => import('./ZonaPrivada').then((m) => ({ default: m.ZonaPrivada })));
// Las páginas a las que se llega desde un correo.
const Cotizacion = lazy(() => import('./paginas/Cotizacion').then((m) => ({ default: m.Cotizacion })));
const Ayuda = lazy(() => import('./paginas/Ayuda').then((m) => ({ default: m.Ayuda })));
const Baja = lazy(() => import('./paginas/Baja').then((m) => ({ default: m.Baja })));

export function App() {
  return (
    <Suspense fallback={<Cargando />}>
      <Switch>
        <Route path="/" component={Inicio} />
        <Route path="/cotizacion/:codigo" component={Cotizacion} />
        <Route path="/baja/:token" component={Baja} />
        <Route path="/ayuda" component={Ayuda} />
        <Route component={ZonaPrivada} />
      </Switch>
    </Suspense>
  );
}
