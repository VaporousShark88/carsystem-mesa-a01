import { lazy, Suspense } from 'react';
import { Link, Redirect, Route, Switch } from 'wouter';
import { Inicio } from './paginas/Inicio';

// El catálogo público carga de inmediato; el ingreso y la aplicación interna, solo si se visitan.
const Ingreso = lazy(() => import('./paginas/Ingreso').then((m) => ({ default: m.Ingreso })));
const Armazon = lazy(() => import('./interno/Armazon').then((m) => ({ default: m.Armazon })));

function NoEncontrada() {
  return (
    <main className="contenedor flex min-h-dvh flex-col items-start justify-center gap-4">
      <p className="font-mono text-xs font-medium tracking-[0.08em] text-texto-suave uppercase">Error 404</p>
      <h1 className="text-[40px] leading-[1.05] font-bold tracking-[-0.04em]">Esta página no existe.</h1>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center rounded-full bg-accion px-5 text-[15px] font-semibold text-sobre-accion"
      >
        Ir al catálogo
      </Link>
    </main>
  );
}

export function App() {
  return (
    <Suspense fallback={null}>
      <Switch>
        <Route path="/" component={Inicio} />
        <Route path="/ingresar" component={Ingreso} />
        <Route path="/app">{() => <Redirect to="/app/bandeja" />}</Route>
        <Route path="/app/*" component={Armazon} />
        <Route component={NoEncontrada} />
      </Switch>
    </Suspense>
  );
}
