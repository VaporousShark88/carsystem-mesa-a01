import type { ReactNode } from 'react';
import type { EstadoCotizacion, Urgencia } from '@shared/tipos';
import { IconoAviso } from './iconos';

// Piezas del sistema. El catálogo público y la aplicación interna usan estas mismas:
// un solo estilo de etiqueta, de botón, de campo, de control segmentado y de aviso.

type Tono = 'neutro' | 'senal' | 'atencion' | 'disponible';

const TONOS: Record<Tono, string> = {
  neutro: 'bg-superficie text-texto-suave',
  senal: 'bg-senal-fondo text-senal-texto',
  atencion: 'bg-atencion-fondo text-atencion-texto',
  disponible: 'bg-disponible-fondo text-disponible-texto',
};

const PUNTOS: Record<Tono, string> = {
  neutro: 'bg-texto-suave',
  senal: 'bg-senal',
  atencion: 'bg-atencion',
  disponible: 'bg-disponible',
};

export function Etiqueta({ tono = 'neutro', punto = false, children }: { tono?: Tono; punto?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex min-h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${TONOS[tono]}`}>
      {punto && <span aria-hidden="true" className={`size-1.5 rounded-full ${PUNTOS[tono]}`} />}
      {children}
    </span>
  );
}

const ESTADOS: Record<EstadoCotizacion, { texto: string; tono: Tono }> = {
  pendiente_asesor: { texto: 'Espera respuesta', tono: 'senal' },
  respondida: { texto: 'Respondida', tono: 'neutro' },
  ganada: { texto: 'Ganada', tono: 'disponible' },
  perdida: { texto: 'Perdida', tono: 'atencion' },
};

export function EtiquetaEstado({ estado }: { estado: EstadoCotizacion }) {
  const { texto, tono } = ESTADOS[estado];
  return (
    <Etiqueta tono={tono} punto>
      {texto}
    </Etiqueta>
  );
}

const URGENCIAS: Record<Urgencia, { texto: string; tono: Tono }> = {
  alta: { texto: 'Urgencia alta', tono: 'senal' },
  media: { texto: 'Urgencia media', tono: 'atencion' },
  baja: { texto: 'Urgencia baja', tono: 'neutro' },
};

export function EtiquetaUrgencia({ urgencia }: { urgencia: Urgencia }) {
  const { texto, tono } = URGENCIAS[urgencia];
  return <Etiqueta tono={tono}>{texto}</Etiqueta>;
}

/** Color del punto de urgencia en la lista. */
export const PUNTO_URGENCIA: Record<Urgencia, string> = {
  alta: 'bg-senal',
  media: 'bg-atencion',
  baja: 'bg-linea-fuerte',
};

/** Lo que ve la persona cuando la API rechaza una operación: el mensaje de la API, tal cual. */
export function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-senal-fondo p-3.5 text-sm font-medium text-senal-texto">
      <IconoAviso className="mt-px shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export const claseBoton =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm pointer-coarse:min-h-11 font-semibold whitespace-nowrap transition-[scale,background-color,border-color,opacity] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45';
export const botonPrincipal = `${claseBoton} bg-accion text-sobre-accion`;
export const botonSecundario = `${claseBoton} border border-linea-fuerte hover:bg-superficie`;
export const botonGrande = 'min-h-12 px-6 text-base';
export const botonIcono =
  'inline-flex size-10 shrink-0 cursor-pointer pointer-coarse:size-11 items-center justify-center rounded-lg text-texto-suave transition-[background-color,color,scale] duration-150 hover:bg-superficie hover:text-texto active:scale-95';

export const claseCampo =
  'min-h-11 w-full rounded-campo border border-borde-campo bg-fondo px-3.5 text-base transition-[border-color,box-shadow] duration-150 placeholder:text-texto-suave hover:border-texto-suave focus:border-texto focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--texto)_10%,transparent)] aria-[invalid=true]:border-senal';
/** Nombre anterior; se conserva para no tocar cada importación. */
export const claseCampoInterno = claseCampo;
export const claseEtiquetaCampo = 'text-sm font-semibold';
export const claseErrorCampo = 'text-[13px] font-medium text-senal-texto';

/** Contenedor de página: usa el 90 % del ancho del panel. */
export function Pagina({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-[90%] max-w-[1680px] flex-col gap-7 py-8 pb-16">{children}</div>;
}

export function Encabezado({ titulo, descripcion, children }: { titulo: string; descripcion: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-[1.05] font-bold tracking-[-0.04em]">{titulo}</h1>
        <p className="max-w-2xl text-[15px] leading-snug text-texto-suave">{descripcion}</p>
      </div>
      {children}
    </header>
  );
}

/** Control segmentado: dos o tres opciones excluyentes. Son botones con estado, no pestañas. */
export function Segmentado<T extends string>({
  nombre,
  opciones,
  valor,
  onCambio,
  ancho = false,
}: {
  nombre: string;
  opciones: { valor: T; etiqueta: ReactNode }[];
  valor: T;
  onCambio: (valor: T) => void;
  ancho?: boolean;
}) {
  return (
    <div role="group" aria-label={nombre} className={`gap-1 rounded-xl bg-superficie p-1 ${ancho ? 'grid auto-cols-fr grid-flow-col' : 'inline-flex w-fit self-start'}`}>
      {opciones.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          aria-pressed={valor === opcion.valor}
          onClick={() => onCambio(opcion.valor)}
          className={`flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 text-sm pointer-coarse:min-h-11 font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.98] ${
            valor === opcion.valor ? 'bg-panel text-texto shadow-ficha' : 'text-texto-suave hover:text-texto'
          }`}
        >
          {opcion.etiqueta}
        </button>
      ))}
    </div>
  );
}

/** Grupo de opciones excluyentes a la vista (canal, motivo, marca…). Son botones de opción nativos: funcionan con flechas. */
export function Opciones<T extends string | number>({
  nombre,
  opciones,
  valor,
  onElegir,
  tamano = 'md',
  className = '',
}: {
  nombre: string;
  opciones: readonly T[];
  valor: T | null;
  onElegir: (opcion: T) => void;
  tamano?: 'md' | 'lg';
  className?: string;
}) {
  const medida = tamano === 'lg' ? 'min-h-10 px-4 text-[15px]' : 'min-h-9 px-3.5 text-sm';
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {opciones.map((opcion) => {
        const elegida = valor !== null && String(valor) === String(opcion);
        return (
          <label key={opcion} className="cursor-pointer">
            <input
              type="radio"
              name={nombre}
              className="peer sr-only"
              checked={elegida}
              onChange={() => onElegir(opcion)}
              onClick={() => elegida && onElegir(opcion)}
            />
            <span
              className={`flex items-center rounded-full border border-borde-campo font-medium transition-[background-color,border-color,color,scale] duration-150 pointer-coarse:min-h-11 peer-checked:border-accion peer-checked:bg-accion peer-checked:font-semibold peer-checked:text-sobre-accion peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco hover:border-texto active:scale-[0.97] ${medida}`}
            >
              {opcion}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Resumen en una sola franja: cifras con su rótulo, sin tarjetas. */
export function Resumen({ datos }: { datos: { etiqueta: string; valor: ReactNode; nota?: string }[] }) {
  return (
    <dl className="m-0 flex flex-wrap gap-x-12 gap-y-4 border-y border-linea py-4">
      {datos.map((dato) => (
        <div key={dato.etiqueta} className="flex flex-col gap-1">
          <dt className="text-xs font-semibold text-texto-suave">{dato.etiqueta}</dt>
          <dd className="m-0 flex items-baseline gap-2">
            <span className="text-xl leading-none font-bold tracking-[-0.02em] tabular-nums">{dato.valor}</span>
            {dato.nota && <span className="text-[13px] text-texto-suave">{dato.nota}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Silueta de carga: filas con la forma del contenido que viene. */
export function Esqueleto({ filas = 4 }: { filas?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="flex animate-pulse flex-col gap-2 motion-reduce:animate-none">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl p-3">
          <div className="size-9 shrink-0 rounded-full bg-superficie" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-3 w-2/5 rounded-full bg-superficie" />
            <div className="h-3 w-3/5 rounded-full bg-superficie" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Ficha de la columna de contexto. */
export function Ficha({ titulo, icono, children }: { titulo: string; icono?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5 rounded-2xl border border-linea p-5">
      <h3 className="flex items-center gap-2 text-xs font-semibold tracking-[0.04em] text-texto-suave uppercase">
        {icono}
        {titulo}
      </h3>
      {children}
    </section>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1.5 rounded-2xl border border-dashed border-linea-fuerte p-6">
      <p className="text-[15px] font-semibold">{titulo}</p>
      <p className="max-w-lg text-sm leading-snug text-texto-suave">{children}</p>
    </div>
  );
}

/** Dos letras para el círculo de quien pide: «Taller 24 Horas» → «T2». */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const primera = palabras[0]?.[0] ?? '?';
  const segunda = palabras[1]?.[0] ?? palabras[0]?.[1] ?? '';
  return (primera + segunda).toUpperCase();
}
