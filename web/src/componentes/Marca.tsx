import { useState, type CSSProperties } from 'react';

/*
  Identidad de Carsystem CONNECT, dibujada con código.

  El símbolo mezcla dos ideas: una «C» gruesa que también es un disco de freno visto de frente, y la
  aguja de un tacómetro que va a fondo y deja el punto naranja de la marca en la abertura. Habla de
  la promesa del MVP: la cotización pasa de horas a segundos.

  El loader es el barrido de agujas que hace el tablero de un carro al encenderlo. Su CSS y una
  copia del SVG viven en index.html, porque se ve antes de que cargue la aplicación (main.tsx lo
  retira); si cambia la geometría de aquí, hay que copiarla allá.
*/

const R = 15;
const GROSOR = 7;
/** La «C» va de -1° a 291°; la abertura queda arriba a la derecha. */
const INICIO = -1;
const FIN = 291;
/** El punto descansa a 325°, en el centro de la abertura. */
const META = 325;
const ANILLO = 'M39 23.74A15 15 0 1 1 29.38 10';
/** Duración de una vuelta del loader; debe coincidir con la de index.html. */
const CICLO_MS = 2600;

type PropsSimbolo = { tamano?: number; animado?: boolean; className?: string };

export function Simbolo({ tamano = 24, animado = false, className = '' }: PropsSimbolo) {
  // Quieto se recorta al disco para que se vea más grande; animado deja aire para el pulso del punto.
  return (
    <svg
      viewBox={animado ? '0 0 48 48' : '4 4 40 40'}
      width={tamano}
      height={tamano}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      {animado && <path d={ANILLO} fill="none" strokeWidth={GROSOR} className="carga-pista" />}
      <path
        d={ANILLO}
        pathLength={FIN - INICIO}
        fill="none"
        strokeWidth={GROSOR}
        className={animado ? 'carga-avance' : undefined}
        stroke={animado ? undefined : 'currentColor'}
      />
      <g className={animado ? 'carga-aguja' : undefined} transform={animado ? undefined : `rotate(${META} 24 24)`}>
        <line x1="24" y1="24" x2={24 + R} y2="24" strokeWidth={3.2} strokeLinecap="round" className={animado ? 'carga-senal' : 'stroke-senal'} />
        <circle cx={24 + R} cy="24" r={4.6} className={animado ? 'carga-punto' : 'fill-senal'} />
      </g>
      <circle cx="24" cy="24" r={3.2} className={animado ? 'carga-cubo' : undefined} fill={animado ? undefined : 'currentColor'} />
    </svg>
  );
}

/** El símbolo con el nombre. Toma el tamaño de letra de quien lo contiene. */
export function Marca({ tamano = 24, className = '' }: { tamano?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap ${className}`}>
      <Simbolo tamano={tamano} />
      <span className="font-bold tracking-[-0.03em]">
        Carsystem{' '}
        <span className="mr-[-0.2em] ml-px align-[0.12em] text-[0.62em] font-semibold tracking-[0.2em] text-texto-suave">CONNECT</span>
      </span>
    </span>
  );
}

/**
 * Pantalla de carga. A pantalla completa sigue al loader de index.html: si la página ya lleva más
 * de 300 ms cargando, aparece sin esperar y en la misma fase del barrido, para que no parpadee.
 * Dentro del contenido espera siempre 300 ms, así una carga rápida no muestra nada.
 */
export function Cargando({ en = 'pantalla' }: { en?: 'pantalla' | 'contenido' }) {
  const [estilo] = useState<CSSProperties | undefined>(() => {
    if (en !== 'pantalla') return undefined;
    const transcurrido = performance.now();
    return {
      animationDelay: `${Math.max(0, 300 - transcurrido)}ms`,
      '--carga-fase': `${-Math.round(transcurrido % CICLO_MS)}ms`,
    } as CSSProperties;
  });
  return (
    <div role="status" className={en === 'pantalla' ? 'carga' : 'carga carga-contenido'} style={estilo}>
      <Simbolo tamano={en === 'pantalla' ? 56 : 40} animado />
      <span className="carga-texto">Cargando…</span>
    </div>
  );
}
