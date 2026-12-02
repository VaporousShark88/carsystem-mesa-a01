import { useCallback, useEffect, useState } from 'react';
import type { Referencia } from '@shared/tipos';
import { obtenerReferencias } from './api';

// Pantalla base del andamiaje: comprueba el recorrido interfaz → API → base con los dos temas.
// Las pantallas del flujo (búsqueda, solicitud, bandeja y tablero) la reemplazan.

type Tema = 'claro' | 'oscuro';
type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; referencias: Referencia[] };

const pesos = new Intl.NumberFormat('es-CO');

export function App() {
  const [tema, setTema] = useState<Tema>('claro');
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);

  const cargar = useCallback(() => {
    setEstado({ tipo: 'cargando' });
    obtenerReferencias()
      .then((referencias) => setEstado({ tipo: 'listo', referencias }))
      .catch((error: unknown) =>
        setEstado({
          tipo: 'error',
          mensaje: error instanceof Error ? error.message : 'No pudimos cargar el catálogo.',
        }),
      );
  }, []);

  useEffect(cargar, [cargar]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1240px] flex-col gap-12 px-5 py-8 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-senal" />
          Carsystem CONNECT
        </div>
        <button
          type="button"
          onClick={() => setTema(tema === 'claro' ? 'oscuro' : 'claro')}
          className="min-h-11 cursor-pointer rounded-full border border-linea-fuerte px-5 text-[15px] font-semibold transition-colors duration-150 hover:bg-superficie active:scale-[0.97]"
        >
          {tema === 'claro' ? 'Ver tema oscuro' : 'Ver tema claro'}
        </button>
      </header>

      <main className="flex flex-col gap-10">
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.95] font-bold tracking-[-0.05em] text-balance">
            Tu repuesto, <span className="text-senal">sin vueltas.</span>
          </h1>
          <p className="text-xl leading-snug tracking-tight text-texto-suave text-pretty">
            Las 12 referencias del catálogo, con precio de lista y existencias del conteo físico.
          </p>
        </div>

        {estado.tipo === 'cargando' && (
          <p role="status" className="text-texto-suave">
            Cargando el catálogo…
          </p>
        )}

        {estado.tipo === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-4 rounded-tarjeta bg-superficie p-8">
            <p className="text-lg font-semibold">No pudimos cargar el catálogo</p>
            <p className="text-texto-suave">{estado.mensaje}</p>
            <button
              type="button"
              onClick={cargar}
              className="min-h-12 cursor-pointer rounded-full bg-accion px-7 font-semibold text-sobre-accion transition-transform duration-150 active:scale-[0.97]"
            >
              Intentar de nuevo
            </button>
          </div>
        )}

        {estado.tipo === 'listo' && (
          <ul className="grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {estado.referencias.map((referencia) => (
              <li key={referencia.sku} className="flex flex-col gap-4 rounded-tarjeta bg-superficie p-7">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-medium text-texto-suave">{referencia.sku}</span>
                  <Existencias unidades={referencia.existencias} />
                </div>
                <h2 className="text-2xl leading-[1.08] font-bold tracking-[-0.03em]">{referencia.producto}</h2>
                <p className="text-[15px] leading-snug text-texto-suave">
                  {referencia.marca} · {referencia.referenciaFabricante}
                  <br />
                  {referencia.compatibilidadTexto}
                </p>
                <div className="mt-auto flex flex-col gap-1 pt-2">
                  <span className="text-sm font-semibold text-texto-suave">Precio de lista</span>
                  <span className="text-[2.75rem] leading-none font-bold tracking-[-0.05em] tabular-nums">
                    ${pesos.format(referencia.precioCop)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

function Existencias({ unidades }: { unidades: number }) {
  if (unidades === 0) {
    return (
      <span className="rounded-full bg-atencion-fondo px-3 py-1.5 text-sm font-semibold text-atencion-texto">
        Sin existencias
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2 rounded-full bg-disponible-fondo px-3 py-1.5 text-sm font-semibold text-disponible-texto">
      <span aria-hidden="true" className="size-2 rounded-full bg-disponible" />
      {unidades} en bodega
    </span>
  );
}
