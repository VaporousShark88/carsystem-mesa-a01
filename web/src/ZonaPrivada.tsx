import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, Redirect, Route, Switch } from 'wouter';
import { ErrorDeApi } from './api';
import { botonPrincipal } from './componentes/ui';
import { Armazon } from './interno/Armazon';
import { Ingreso } from './paginas/Ingreso';
import { useTitulo } from './preferencias';

// Todo lo que exige sesión (y la librería de caché de datos) vive en este bloque, que el catálogo
// público no descarga.
const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Un rechazo de la API (sin sesión, sin permiso, no existe) no se arregla reintentando.
      retry: (intentos, error) => !(error instanceof ErrorDeApi && error.estado >= 400 && error.estado < 500) && intentos < 2,
    },
  },
});

function NoEncontrada() {
  useTitulo('Página no encontrada');
  return (
    <main className="contenedor flex min-h-dvh flex-col items-start justify-center gap-4">
      <h1 className="text-[40px] leading-[1.05] font-bold tracking-[-0.04em]">Esta página no existe.</h1>
      <Link href="/" className={botonPrincipal}>
        Ir al catálogo
      </Link>
    </main>
  );
}

export function ZonaPrivada() {
  return (
    <QueryClientProvider client={consultas}>
      <Switch>
        <Route path="/ingresar" component={Ingreso} />
        <Route path="/app">{() => <Redirect to="/app/bandeja" />}</Route>
        <Route path="/app/*" component={Armazon} />
        <Route component={NoEncontrada} />
      </Switch>
    </QueryClientProvider>
  );
}
