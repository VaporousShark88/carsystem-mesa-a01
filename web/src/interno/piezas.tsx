import type { ReactNode } from 'react';
import type { EstadoCotizacion, Urgencia } from '@shared/tipos';
import { IconoAviso } from '../componentes/iconos';

// Piezas compartidas de la aplicación interna. Un solo estilo de etiqueta, de botón, de ficha y de aviso.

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
  atencion: 'bg-atencion-texto',
  disponible: 'bg-disponible',
};

export function Etiqueta({ tono = 'neutro', punto = false, children }: { tono?: Tono; punto?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${TONOS[tono]}`}>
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
  media: 'bg-atencion-texto',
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
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-[scale,background-color,border-color,opacity] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45';
export const botonPrincipal = `${claseBoton} bg-accion text-sobre-accion`;
export const botonSecundario = `${claseBoton} border border-linea-fuerte hover:bg-superficie`;
export const botonIcono =
  'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-texto-suave transition-[background-color,color,scale] duration-150 hover:bg-superficie hover:text-texto active:scale-95';

export const claseCampoInterno =
  'min-h-11 w-full rounded-campo border border-linea-fuerte bg-fondo px-3.5 text-[15px] transition-[border-color,box-shadow] duration-150 placeholder:text-texto-suave/70 hover:border-texto-suave focus:border-texto focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--texto)_10%,transparent)]';

/** Contenedor de página: usa el 90 % del ancho del panel. */
export function Pagina({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-[90%] max-w-[1680px] flex-col gap-7 py-8 pb-16">{children}</div>;
}

export function Encabezado({ titulo, descripcion, children }: { titulo: string; descripcion: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em]">{titulo}</h1>
        <p className="max-w-2xl text-[15px] leading-snug text-texto-suave">{descripcion}</p>
      </div>
      {children}
    </header>
  );
}

/** Cifra de resumen sobre una tabla o una lista. */
export function Cifra({ etiqueta, valor, nota }: { etiqueta: string; valor: ReactNode; nota?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl bg-superficie px-5 py-4">
      <span className="text-xs font-semibold text-texto-suave">{etiqueta}</span>
      <span className="text-[26px] leading-none font-bold tracking-[-0.035em] tabular-nums">{valor}</span>
      {nota && <span className="text-xs text-texto-suave">{nota}</span>}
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
