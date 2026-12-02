import type { Cartera, Reorden, Segmento, SegmentoRfm } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';
import type { Tarifas } from './tarifas.js';

// Frente de E-Commerce: la cartera segmentada con RFM, la regla comercial de cada segmento y el
// punto de reorden del inventario. Solo lectura y solo para gerencia (lo decide la ruta).

/** Días del trimestre del expediente: 1 de julio a 30 de septiembre de 2026. */
const DIAS_TRIMESTRE = 92;
const CORTE_RFM = '2026-09-30';

const pct = (parte: number, total: number): number => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);

export function crearCartera(db: BaseDatos, tarifas: Tarifas) {
  const clientes = db.prepare(`
    SELECT c.cliente_id AS id, c.nombre, c.segmento AS tipo, f.recencia_dias AS recenciaDias, f.frecuencia,
           f.monto_cop AS montoCop, f.r, f.f, f.m, f.puntaje, f.segmento
    FROM rfm f JOIN clientes c ON c.cliente_id = f.cliente_id
    ORDER BY f.puntaje DESC, f.monto_cop DESC
  `);
  const reglas = db.prepare(`
    SELECT segmento, descripcion, accion, descuento_max_pct AS descuentoMaxPct FROM reglas_rfm
    ORDER BY CASE segmento WHEN 'Campeones' THEN 0 WHEN 'Leales' THEN 1 WHEN 'En desarrollo' THEN 2 ELSE 3 END
  `);
  const porTipo = db.prepare(`
    SELECT c.segmento AS tipo, COUNT(DISTINCT c.cliente_id) AS clientes, COUNT(*) AS compras, SUM(v.valor_cop) AS montoCop
    FROM historico_ventas v JOIN clientes c ON c.cliente_id = v.cliente_id
    GROUP BY c.segmento ORDER BY montoCop DESC
  `);
  const inventario = db.prepare(`
    SELECT r.sku, r.producto, i.existencias, i.stock_minimo AS stockMinimo, i.tiempo_reposicion_dias AS reposicionDias,
           i.unidades_vendidas_jul_sep AS vendidasTrimestre
    FROM inventario i JOIN referencias r ON r.sku = i.sku
    ORDER BY r.sku
  `);

  return {
    cartera(): Cartera {
      const lista = clientes.all() as Cartera['clientes'];
      const total = lista.reduce((suma, cliente) => suma + cliente.montoCop, 0);
      const tipos = porTipo.all() as { tipo: Segmento; clientes: number; compras: number; montoCop: number }[];
      return {
        corte: CORTE_RFM,
        clientes: lista,
        segmentos: (reglas.all() as { segmento: SegmentoRfm; descripcion: string; accion: string; descuentoMaxPct: number }[]).map((regla) => {
          const delSegmento = lista.filter((cliente) => cliente.segmento === regla.segmento);
          const montoCop = delSegmento.reduce((suma, cliente) => suma + cliente.montoCop, 0);
          return { ...regla, clientes: delSegmento.length, montoCop, participacionPct: pct(montoCop, total) };
        }),
        porTipo: tipos.map((tipo) => ({
          ...tipo,
          ticketCop: Math.round(tipo.montoCop / tipo.compras),
          participacionPct: pct(tipo.montoCop, total),
        })),
        margenMinimoPct: tarifas.margenMinimoPct(),
      };
    },

    /**
     * Punto de reorden: el stock mínimo (colchón de seguridad) más lo que se vende mientras llega
     * el pedido, al ritmo del trimestre. Si las existencias están en ese punto o por debajo, toca pedir.
     */
    reorden(): Reorden[] {
      return (inventario.all() as Omit<Reorden, 'puntoReorden' | 'diasCobertura' | 'pedir'>[]).map((fila) => {
        const ventaDiaria = fila.vendidasTrimestre / DIAS_TRIMESTRE;
        const puntoReorden = fila.stockMinimo + Math.ceil(ventaDiaria * fila.reposicionDias);
        return {
          ...fila,
          puntoReorden,
          diasCobertura: ventaDiaria > 0 ? Math.floor(fila.existencias / ventaDiaria) : null,
          pedir: fila.existencias <= puntoReorden,
        };
      });
    },
  };
}

export type ServicioCartera = ReturnType<typeof crearCartera>;
