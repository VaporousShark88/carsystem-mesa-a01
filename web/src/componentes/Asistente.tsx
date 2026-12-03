import { lazy, Suspense, useId, useRef, useState } from 'react';
import type { Referencia } from '@shared/tipos';
import { IconoAsistente, IconoCerrar } from './iconos';

// El panel se descarga la primera vez que alguien abre el asistente. Después queda montado (oculto
// al cerrarlo) para que la conversación siga ahí al volver.
const PanelAsistente = lazy(() => import('./PanelAsistente'));

interface Props {
  /** Abre la hoja de cotización de siempre con la referencia y la cantidad que propuso el asistente. */
  onCotizar: (referencia: Referencia, cantidad: number) => void;
}

/** Botón flotante del asistente del catálogo. */
export function Asistente({ onCotizar }: Props) {
  const id = useId();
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
      <button
        ref={boton}
        type="button"
        aria-expanded={abierto}
        aria-controls={montado ? id : undefined}
        onClick={() => {
          setMontado(true);
          setAbierto(!abierto);
        }}
        className={`fixed right-4 bottom-4 z-40 inline-flex min-h-14 min-w-14 cursor-pointer items-center justify-center gap-2 rounded-full bg-accion px-4 text-[15px] font-semibold text-sobre-accion shadow-flotante transition-[scale] duration-150 hover:scale-[1.03] active:scale-95 motion-reduce:transition-none sm:right-6 sm:bottom-6 sm:px-5 ${abierto ? 'max-sm:hidden' : ''}`}
      >
        {abierto ? <IconoCerrar size={20} /> : <IconoAsistente size={22} />}
        <span className="sr-only sm:not-sr-only">{abierto ? 'Cerrar el asistente' : 'Asistente'}</span>
      </button>
    </>
  );
}
