import type { Segmento } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';
import { calcularPrecio, type ReglaPrecio, type ResultadoPrecio } from './precios.js';

// Lee de la base las reglas de precio y los parámetros, y calcula con ellos.
// Es el único camino por el que una cotización obtiene precio.

interface FilaRegla {
  codigo: string;
  tipo: 'segmento' | 'oferta';
  nombre: string;
  segmento: Segmento | null;
  descuento_pct: number;
  vigente_desde: string | null;
  vigente_hasta: string | null;
  activa: number;
}

export interface DatosPrecio {
  precioLista: number;
  costo: number;
  segmento: Segmento;
  cantidad: number;
  ahora: Date;
}

export function crearTarifas(db: BaseDatos) {
  const leerReglas = db.prepare(`
    SELECT codigo, tipo, nombre, segmento, descuento_pct, vigente_desde, vigente_hasta, activa
    FROM reglas_precio
  `);
  const leerParametro = db.prepare('SELECT valor FROM parametros WHERE clave = ?');

  function parametro(clave: string, porDefecto: number): number {
    const fila = leerParametro.get(clave) as { valor: string } | undefined;
    const valor = Number(fila?.valor);
    return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
  }

  function reglas(): ReglaPrecio[] {
    return (leerReglas.all() as FilaRegla[]).map((fila) => ({
      codigo: fila.codigo,
      tipo: fila.tipo,
      nombre: fila.nombre,
      segmento: fila.segmento,
      descuentoPct: fila.descuento_pct,
      vigenteDesde: fila.vigente_desde,
      vigenteHasta: fila.vigente_hasta,
      activa: fila.activa === 1,
    }));
  }

  const margenMinimoPct = (): number => parametro('margen_minimo_pct', 20);

  return {
    margenMinimoPct,
    /** Precio más bajo que conserva el margen mínimo sobre un costo. */
    precioMinimo(costo: number): number {
      return Math.ceil(costo / (1 - margenMinimoPct() / 100) / 100) * 100;
    },
    calcular(datos: DatosPrecio): ResultadoPrecio {
      return calcularPrecio({
        ...datos,
        reglas: reglas(),
        margenMinimoPct: margenMinimoPct(),
        vigenciaHoras: parametro('vigencia_cotizacion_horas', 48),
      });
    },
  };
}

export type Tarifas = ReturnType<typeof crearTarifas>;
