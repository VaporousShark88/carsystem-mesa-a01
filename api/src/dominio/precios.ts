import type { ReglaAplicada, Segmento } from '@shared/tipos';

// Reglas de precio. Viven en la API y en la tabla reglas_precio, nunca en la pantalla.
// La IA no participa: el precio sale solo de esta función.

export interface ReglaPrecio {
  codigo: string;
  tipo: 'segmento' | 'oferta';
  nombre: string;
  /** null en una oferta = aplica a todos los segmentos. */
  segmento: Segmento | null;
  descuentoPct: number;
  /** Fechas AAAA-MM-DD en hora de Colombia, ambas inclusive. */
  vigenteDesde: string | null;
  vigenteHasta: string | null;
  activa: boolean;
}

export interface EntradaPrecio {
  precioLista: number;
  costo: number;
  segmento: Segmento;
  cantidad: number;
  reglas: ReglaPrecio[];
  margenMinimoPct: number;
  vigenciaHoras: number;
  ahora: Date;
}

export interface ResultadoPrecio {
  precioLista: number;
  precioUnitario: number;
  total: number;
  /** Suma de los descuentos de las reglas, antes de revisar el margen. */
  descuentoSolicitadoPct: number;
  /** Descuento que quedó después de respetar el margen mínimo. */
  descuentoEfectivoPct: number;
  reglasAplicadas: ReglaAplicada[];
  /** true cuando el margen mínimo recortó el descuento. */
  limitadoPorMargen: boolean;
  /** Precio más bajo que conserva el margen mínimo. */
  precioMinimo: number;
  margenPct: number;
  vigenteHasta: Date;
}

const ZONA = 'America/Bogota';
const formatoFecha = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA });

/** Fecha AAAA-MM-DD en hora de Colombia. */
export function fechaColombia(instante: Date): string {
  return formatoFecha.format(instante);
}

function vigente(regla: ReglaPrecio, hoy: string): boolean {
  if (!regla.activa) return false;
  if (regla.vigenteDesde && hoy < regla.vigenteDesde) return false;
  if (regla.vigenteHasta && hoy > regla.vigenteHasta) return false;
  return true;
}

function mayorDescuento(reglas: ReglaPrecio[]): ReglaPrecio | null {
  return reglas.reduce<ReglaPrecio | null>(
    (mejor, regla) => (mejor === null || regla.descuentoPct > mejor.descuentoPct ? regla : mejor),
    null,
  );
}

const redondear = (valor: number): number => Math.round(valor / 100) * 100;
const redondearArriba = (valor: number): number => Math.ceil(valor / 100) * 100;
const unDecimal = (valor: number): number => Math.round(valor * 10) / 10;

/**
 * Calcula el precio de una cotización.
 * 1. Aplica la regla del segmento y, si hay una oferta vigente, la suma.
 * 2. Nunca baja del precio que conserva el margen mínimo sobre el costo.
 * 3. Nunca sube del precio de lista.
 */
export function calcularPrecio(entrada: EntradaPrecio): ResultadoPrecio {
  const hoy = fechaColombia(entrada.ahora);
  const vigentes = entrada.reglas.filter((regla) => vigente(regla, hoy));

  const reglaSegmento = mayorDescuento(
    vigentes.filter((r) => r.tipo === 'segmento' && r.segmento === entrada.segmento),
  );
  const oferta = mayorDescuento(
    vigentes.filter((r) => r.tipo === 'oferta' && (r.segmento === null || r.segmento === entrada.segmento)),
  );

  const aplicadas = [reglaSegmento, oferta].filter(
    (regla): regla is ReglaPrecio => regla !== null && regla.descuentoPct > 0,
  );
  const descuentoSolicitadoPct = aplicadas.reduce((suma, regla) => suma + regla.descuentoPct, 0);

  const precioConDescuento = redondear(entrada.precioLista * (1 - descuentoSolicitadoPct / 100));
  const precioMinimo = redondearArriba(entrada.costo / (1 - entrada.margenMinimoPct / 100));

  const precioUnitario = Math.min(entrada.precioLista, Math.max(precioConDescuento, precioMinimo));
  const limitadoPorMargen = precioConDescuento < precioMinimo;

  // La cotización vale el plazo configurado, pero no sobrevive a la oferta que la abarató.
  let vigenteHasta = new Date(entrada.ahora.getTime() + entrada.vigenciaHoras * 3_600_000);
  if (oferta && oferta.descuentoPct > 0 && oferta.vigenteHasta) {
    const finOferta = new Date(`${oferta.vigenteHasta}T23:59:59-05:00`);
    if (finOferta < vigenteHasta) vigenteHasta = finOferta;
  }

  return {
    precioLista: entrada.precioLista,
    precioUnitario,
    total: precioUnitario * entrada.cantidad,
    descuentoSolicitadoPct,
    descuentoEfectivoPct: unDecimal((1 - precioUnitario / entrada.precioLista) * 100),
    reglasAplicadas: aplicadas.map((r) => ({ codigo: r.codigo, nombre: r.nombre, descuentoPct: r.descuentoPct })),
    limitadoPorMargen,
    precioMinimo,
    margenPct: unDecimal(((precioUnitario - entrada.costo) / precioUnitario) * 100),
    vigenteHasta,
  };
}
