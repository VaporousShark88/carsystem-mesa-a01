import './estilos.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorDeApi } from './api';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz en index.html');

const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Un rechazo de la API (sin sesión, sin permiso, no existe) no se arregla reintentando.
      retry: (intentos, error) => !(error instanceof ErrorDeApi && error.estado >= 400 && error.estado < 500) && intentos < 2,
    },
  },
});

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
