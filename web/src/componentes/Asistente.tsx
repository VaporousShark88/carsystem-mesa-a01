import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import type { Referencia } from '@shared/tipos';
import { IconoAsistente, IconoCerrar } from './iconos';

// El panel se descarga la primera vez que alguien abre el asistente. Después queda montado (oculto
// al cerrarlo) para que la conversación siga ahí al volver.
const PanelAsistente = lazy(() => import('./PanelAsistente'));

/** El saludo sale una vez por pestaña, unos segundos después de entrar, y se va solo. */
const CLAVE_SALUDO = 'carsystem-saludo-asistente';
const SALUDO_TRAS_MS = 4000;
const SALUDO_DURA_MS = 12000;

function saludoYaVisto(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_SALUDO) === '1';
  } catch {
    return true;
  }
}

function marcarSaludo() {
  try {
    sessionStorage.setItem(CLAVE_SALUDO, '1');
  } catch {
    // Sin almacenamiento el saludo puede repetirse; no pasa nada.
  }
}

/**
 * La cara del asistente: el globo de chat con puntos (alguien escribe) sobre el naranja de la marca,
 * con el punto verde de «en línea». La usan el botón flotante y el encabezado del panel.
 */
export function AvatarAsistente({ tamano = 44, latido = false }: { tamano?: number; latido?: boolean }) {
  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0" style={{ width: tamano, height: tamano }}>
      <span className="flex size-full items-center justify-center rounded-full bg-sobre-insignia/15 text-sobre-insignia ring-1 ring-sobre-insignia/25 [.avatar-claro_&]:bg-insignia [.avatar-claro_&]:ring-0">
        <IconoAsistente size={Math.round(tamano * 0.52)} />
      </span>
      <span className="absolute -right-0.5 -bottom-0.5 flex size-3.5">
        {latido && <span className="en-linea absolute inset-0 rounded-full bg-disponible" />}
        <span className="relative size-3.5 rounded-full border-2 border-insignia bg-disponible [.avatar-claro_&]:border-elevada" />
      </span>
    </span>
  );
}

interface Props {
  /** Abre la hoja de cotización de siempre con la referencia y la cantidad que propuso el asistente. */
  onCotizar: (referencia: Referencia, cantidad: number) => void;
}

/** Botón flotante del asesor virtual: invita a preguntar y deja claro que hay alguien disponible. */
export function Asistente({ onCotizar }: Props) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [montado, setMontado] = useState(false);
  const [saludo, setSaludo] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (saludoYaVisto()) return;
    const mostrar = window.setTimeout(() => setSaludo(true), SALUDO_TRAS_MS);
    const ocultar = window.setTimeout(() => setSaludo(false), SALUDO_TRAS_MS + SALUDO_DURA_MS);
    return () => {
      window.clearTimeout(mostrar);
      window.clearTimeout(ocultar);
    };
  }, []);

  useEffect(() => {
    if (saludo) marcarSaludo();
  }, [saludo]);

  function alternar() {
    setSaludo(false);
    setMontado(true);
    setAbierto(!abierto);
  }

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

      {saludo && !abierto && (
        <div
          role="status"
          className="aparecer fixed right-4 bottom-[88px] z-40 flex max-w-[min(300px,calc(100vw-32px))] items-start gap-2 rounded-2xl rounded-br-md border border-linea bg-elevada py-3 pr-2 pl-4 shadow-flotante sm:right-6 sm:bottom-[100px]"
        >
          <button type="button" onClick={alternar} className="cursor-pointer text-left text-sm leading-snug text-pretty">
            <span className="font-semibold">Hola, ¿buscas un repuesto?</span> Dime tu carro y te digo cuál le sirve y cómo
            cotizarlo.
          </button>
          <button
            type="button"
            onClick={() => setSaludo(false)}
            aria-label="Cerrar el saludo"
            className="-mt-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-texto-suave hover:bg-superficie hover:text-texto"
          >
            <IconoCerrar size={14} />
          </button>
        </div>
      )}

      <button
        ref={boton}
        type="button"
        aria-expanded={abierto}
        aria-controls={montado ? id : undefined}
        aria-label={abierto ? 'Cerrar el asesor virtual' : undefined}
        onClick={alternar}
        className={`group fixed right-4 bottom-4 z-40 inline-flex min-h-14 cursor-pointer items-center gap-3 rounded-full bg-insignia p-1.5 text-sobre-insignia shadow-[0_1px_2px_var(--sombra-suave),0_12px_32px_color-mix(in_srgb,var(--insignia)_45%,transparent)] transition-[scale,box-shadow] duration-150 hover:scale-[1.03] active:scale-95 motion-reduce:transition-none sm:right-6 sm:bottom-6 ${abierto ? 'max-sm:hidden sm:pr-1.5' : 'sm:pr-5'}`}
      >
        {abierto ? (
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-sobre-insignia/15">
            <IconoCerrar size={20} />
          </span>
        ) : (
          <>
            <AvatarAsistente latido />
            <span className="sr-only sm:not-sr-only sm:flex sm:flex-col sm:items-start sm:leading-tight">
              <span className="text-[15px] font-semibold">¿Te ayudo a cotizar?</span>
              <span className="text-xs font-medium text-sobre-insignia/85">En línea · responde al instante</span>
            </span>
          </>
        )}
      </button>
    </>
  );
}
