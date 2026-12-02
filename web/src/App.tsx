import { lazy, Suspense } from 'react';
import { Route, Switch } from 'wouter';
import { Inicio } from './paginas/Inicio';

// El catálogo público carga de inmediato; el ingreso y la aplicación interna, solo si se visitan.
const ZonaPrivada = lazy(() => import('./ZonaPrivada').then((m) => ({ default: m.ZonaPrivada })));

export function App() {
  return (
    <Suspense fallback={null}>
      <Switch>
        <Route path="/" component={Inicio} />
        <Route component={ZonaPrivada} />
      </Switch>
    </Suspense>
  );
}
