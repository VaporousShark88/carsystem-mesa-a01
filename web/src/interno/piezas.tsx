import type { ReactNode } from 'react';
import type { EstadoCotizacion, Urgencia } from '@shared/tipos';
import { IconoAviso } from '../componentes/iconos';

// Piezas compartidas de la aplicación interna. Un solo estilo de etiqueta, de botón y de aviso.

type Tono = 'neutro' | 'senal' | 'atencion' | 'disponible';

const TONOS: Record<Tono, string> = {
  neutro: 'bg-elevada text-texto-suave',
  senal: 'bg-senal-fondo text-senal-texto',
  atencion: 'bg-atencion-fondo text-atencion-texto',
  disponible: 'bg-disponible-fondo text-disponible-texto',
};

export function Etiqueta({ tono = 'neutro', children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONOS[tono]}`}>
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
  return <Etiqueta tono={tono}>{texto}</Etiqueta>;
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
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-[scale,background-color,border-color,opacity] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50';
export const botonPrincipal = `${claseBoton} bg-accion text-sobre-accion`;
export const botonSecundario = `${claseBoton} border border-linea-fuerte hover:bg-elevada`;

export const claseCampoInterno =
  'min-h-11 w-full rounded-campo border border-linea-fuerte bg-fondo px-3.5 text-[15px] transition-[border-color,box-shadow] duration-150 placeholder:text-texto-suave/70 hover:border-texto-suave focus:border-texto focus:shadow-[0_0_0_3px_rgb(242_244_245/0.1)]';

export function Encabezado({ titulo, descripcion, children }: { titulo: string; descripcion: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl leading-tight font-bold tracking-[-0.03em]">{titulo}</h1>
        <p className="max-w-2xl text-sm text-texto-suave">{descripcion}</p>
      </div>
      {children}
    </header>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1.5 rounded-2xl border border-dashed border-linea-fuerte p-6">
      <p className="text-[15px] font-semibold">{titulo}</p>
      <p className="max-w-lg text-sm text-texto-suave">{children}</p>
    </div>
  );
}
