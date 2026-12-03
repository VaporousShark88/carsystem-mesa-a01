import './estilos.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz en index.html');

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

retirarCarga();

/**
 * Retira el loader de index.html. La primera vez en la pestaña deja que la aguja llegue a fondo
 * (unos 1,4 s desde que abrió la página): es la presentación de la marca. Después se va apenas la
 * aplicación pinta y, si nunca alcanzó a verse, sin fundido.
 */
function retirarCarga() {
  const carga = document.getElementById('carga');
  if (!carga) return;
  const primeraVez = document.documentElement.dataset.carga !== 'vista';
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const minimo = primeraVez ? (reducido ? 500 : 1400) : 0;
  try {
    sessionStorage.setItem('carsystem-carga', 'vista');
  } catch {
    // Sin almacenamiento de sesión, la presentación se repite en cada carga.
  }
  window.setTimeout(
    () =>
      requestAnimationFrame(() => {
        if (getComputedStyle(carga).opacity === '0') {
          carga.remove();
          return;
        }
        carga.addEventListener('animationend', (evento) => evento.target === carga && carga.remove());
        carga.classList.add('carga-sale');
      }),
    Math.max(0, minimo - performance.now()),
  );
}
