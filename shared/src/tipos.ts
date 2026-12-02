// Tipos que comparten la API y la interfaz. La interfaz nunca toca la base: solo conoce estas formas.

export const CATEGORIAS = [
  'Frenos',
  'Motor',
  'Suspensión',
  'Eléctrico',
  'Refrigeración',
  'Filtros',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const SEGMENTOS = ['Taller', 'Particular'] as const;
export type Segmento = (typeof SEGMENTOS)[number];

/** Vehículo o familia de vehículos con la que una referencia es compatible. */
export interface Compatibilidad {
  marca: string;
  linea: string;
  /** null cuando la ficha del proveedor no indica años. */
  anioDesde: number | null;
  anioHasta: number | null;
  nota: string | null;
}

/** Referencia del catálogo tal como la ve el público: sin costo ni margen. */
export interface Referencia {
  sku: string;
  producto: string;
  categoria: Categoria;
  marca: string;
  referenciaFabricante: string;
  especificacion: string;
  garantiaMeses: number;
  precioCop: number;
  /** Unidades del conteo físico (INV-01), no de la hoja. */
  existencias: number;
  compatibilidadTexto: string;
  compatibilidades: Compatibilidad[];
}

export interface RespuestaSalud {
  ok: true;
  referencias: number;
  version: string;
}

/** Forma única de los errores de la API. */
export interface ErrorApi {
  error: {
    codigo: string;
    mensaje: string;
  };
}
