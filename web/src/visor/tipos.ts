// Tipos del visor 3D. La ficha (textos del panel) va con la vitrina; la escena (geometría y
// animación) se descarga aparte, solo cuando alguien abre ese repuesto.

import type { ComponentType } from 'react';

export interface InfoParte {
  id: string;
  nombre: string;
  detalle: string;
  /** Solo se ve con el interruptor de la ficha encendido (por dentro, en corte…). */
  interna?: boolean;
}

/** Ícono del interruptor: corte o despiece, calor o montaje en el motor. */
export type IconoAlternar = 'corte' | 'calor' | 'motor';

export interface Ficha {
  partes: readonly InfoParte[];
  alternar: {
    nombre: string;
    descripcion: string;
    /** Rótulo corto que acompaña a las partes internas en la lista. */
    etiqueta: string;
    icono: IconoAlternar;
  };
  /** Aclaración honesta bajo la lista: el modelo es ilustrativo. */
  nota: string;
}

export interface Vista {
  objetivo: [number, number, number];
  direccion: [number, number, number];
  distancia: number;
}

/** Lo que recibe cada modelo desde la vitrina. */
export interface PropsModelo {
  /** Interruptor de la ficha: por dentro, en corte, caliente… */
  alterno: boolean;
  seleccionada: string | null;
  resaltada: string | null;
  reducido: boolean;
  onResaltar: (parte: string | null) => void;
  onSeleccionar: (parte: string) => void;
}

export interface DefinicionModelo {
  Componente: ComponentType<PropsModelo>;
  vistas: {
    inicial: Vista;
    /** Encuadre con el interruptor encendido, si hace falta otro. */
    alterna?: Vista;
    partes: Record<string, Vista>;
  };
  /** Huella sobre el piso para la sombra de contacto, en unidades de la escena. */
  base: { ancho: number; fondo: number; radio?: number };
}
