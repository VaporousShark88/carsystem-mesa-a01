import { lazy, Suspense, useId, useRef, useState } from 'react';
import type { Referencia } from '@shared/tipos';
import { IconoAsistente, IconoCerrar } from './iconos';

// El panel se descarga la primera vez que alguien abre el asistente. Después queda montado (oculto
// al cerrarlo) para que la conversación siga ahí al volver.
const PanelAsistente = lazy(() => import('./PanelAsistente'));

/**
 * El punto verde de «en línea». Lleva borde blanco para separarse del naranja y del fondo de la
 * página; el latido se queda quieto con movimiento reducido.
 */
function PuntoEnLinea({ latido = false }: { latido?: boolean }) {
  return (
    <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 flex size-4">
      {latido && <span className="en-linea absolute inset-0 rounded-full bg-[#16a34a]" />}
      <span className="relative size-4 rounded-full border-[2.5px] border-white bg-[#16a34a]" />
    </span>
  );
}

/**
 * La cara del asesor virtual: la diadema sobre el naranja de la marca, con el punto de «en línea».
 * La usan el botón flotante y el encabezado del panel.
 */
export function AvatarAsistente({ tamano = 40 }: { tamano?: number }) {
  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0" style={{ width: tamano, height: tamano }}>
      <span className="flex size-full items-center justify-center rounded-full bg-senal text-white">
        <IconoAsistente size={Math.round(tamano * 0.55)} />
      </span>
      <PuntoEnLinea />
    </span>
  );
}

interface Props {
  /** Abre la hoja de cotización de siempre con la referencia y la cantidad que propuso el asistente. */
  onCotizar: (referencia: Referencia, cantidad: number) => void;
}

/**
 * Botón flotante del asesor virtual: un círculo naranja. Al pasar el mouse (o llegar con el
 * teclado) sale un globo que habla como habla un asesor en el mostrador.
 */
export function Asistente({ onCotizar }: Props) {
  const id = useId();
  const globoId = useId();
  const [abierto, setAbierto] = useState(false);
  const [montado, setMontado] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);

  function cerrar() {
    setAbierto(false);
    boton.current?.focus();
  }

  return (
    <>
      {montado && (
        <Suspense fallback={null}>
          <PanelAsistente
            id={id}
            abierto={abierto}
            onCerrar={cerrar}
            onCotizar={(referencia, cantidad) => {
              setAbierto(false);
              onCotizar(referencia, cantidad);
            }}
          />
        </Suspense>
      )}

      <div className={`group fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6 ${abierto ? 'max-sm:hidden' : ''}`}>
        {!abierto && (
          <p
            id={globoId}
            role="tooltip"
            className="pointer-events-none absolute right-[calc(100%+12px)] bottom-1.5 w-max max-w-[260px] translate-x-1.5 rounded-2xl rounded-br-md border border-linea bg-elevada px-4 py-3 text-sm leading-snug text-pretty opacity-0 shadow-flotante transition-[opacity,translate] duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-has-[:focus-visible]:translate-x-0 group-has-[:focus-visible]:opacity-100 motion-reduce:translate-x-0 motion-reduce:transition-none max-sm:hidden"
          >
            <span className="block font-semibold">¡Hola! ¿Te ayudo a cotizar?</span>
            <span className="block text-texto-suave">Cuéntame qué carro tienes y te digo qué repuesto le sirve.</span>
          </p>
        )}
        <button
          ref={boton}
          type="button"
          aria-label={abierto ? 'Cerrar el asesor virtual' : 'Abrir el asesor virtual'}
          aria-describedby={abierto ? undefined : globoId}
          aria-expanded={abierto}
          aria-controls={montado ? id : undefined}
          onClick={() => {
            setMontado(true);
            setAbierto(!abierto);
          }}
          className="relative flex size-14 cursor-pointer items-center justify-center rounded-full bg-senal text-white shadow-[0_1px_2px_var(--sombra-suave),0_12px_28px_color-mix(in_srgb,var(--senal)_42%,transparent)] transition-[scale] duration-150 hover:scale-[1.06] active:scale-95 motion-reduce:transition-none sm:size-[60px]"
        >
          {abierto ? (
            <IconoCerrar size={22} />
          ) : (
            <>
              <IconoAsistente size={28} />
              <PuntoEnLinea latido />
            </>
          )}
        </button>
      </div>
    </>
  );
}
