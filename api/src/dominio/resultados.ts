import type { CierreResultado, ResumenResultados, Resultados, Segmento } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';

// Ganancias y pérdidas para gerencia: lo que dejó cada venta frente a su costo y lo que se dejó de
// vender en cada cotización perdida. Solo lectura. El costo es el costo promedio del inventario
// (INV-01): la ganancia es bruta, antes de gastos de operación y de pauta.

const pct = (parte: number, total: number): number | null => (total > 0 ? Math.round((parte / total) * 1000) / 10 : null);

interface Linea {
  ganada: boolean;
  motivo: string | null;
  valor: number;
  costo: number;
}

function resumir(lineas: Linea[]): ResumenResultados {
  const ganadas = lineas.filter((l) => l.ganada);
  const perdidas = lineas.filter((l) => !l.ganada);
  const vendidoCop = ganadas.reduce((s, l) => s + l.valor, 0);
  const costoCop = ganadas.reduce((s, l) => s + l.costo, 0);
  const perdidoCop = perdidas.reduce((s, l) => s + l.valor, 0);
  return {
    ganadas: ganadas.length,
    vendidoCop,
    costoCop,
    gananciaCop: vendidoCop - costoCop,
    margenPct: pct(vendidoCop - costoCop, vendidoCop),
    perdidas: perdidas.length,
    perdidoCop,
    gananciaPerdidaCop: perdidoCop - perdidas.reduce((s, l) => s + l.costo, 0),
  };
}

export function crearResultados(db: BaseDatos, reloj: () => Date) {
  // Expediente: lo vendido sale de VTA-01; lo perdido, de la cantidad por el precio de lista.
  const historico = db.prepare(`
    SELECT h.estado = 'Ganada' AS ganada, h.motivo_perdida AS motivo,
           COALESCE(v.valor_cop, h.cantidad * r.precio_cop) AS valor,
           h.cantidad * i.costo_promedio_cop AS costo
    FROM historico_cotizaciones h
    JOIN referencias r ON r.sku = h.sku
    JOIN inventario i ON i.sku = h.sku
    LEFT JOIN historico_ventas v ON v.cotizacion_id = h.cotizacion_id
  `);
  // MVP: una perdida sin precio (esperaba al asesor) se valora al precio de lista.
  const cotizaciones = db.prepare(`
    SELECT c.codigo, c.estado, c.tipo_cliente AS segmento, c.sku, r.producto, c.cantidad,
           c.motivo_perdida AS motivo, c.cerrada_en AS cerradaEn, u.nombre AS cerradaPor,
           COALESCE(c.total_cop, c.cantidad * c.precio_lista_cop) AS valor,
           c.cantidad * c.precio_lista_cop AS valorLista,
           c.cantidad * i.costo_promedio_cop AS costo
    FROM cotizaciones c
    JOIN referencias r ON r.sku = c.sku
    JOIN inventario i ON i.sku = c.sku
    LEFT JOIN usuarios u ON u.id = c.cerrada_por
  `);

  return function resultados(): Resultados {
    const base = (historico.all() as { ganada: number; motivo: string | null; valor: number; costo: number }[]).map((f) => ({
      ...f,
      ganada: f.ganada === 1,
    }));
    const hoy = cotizaciones.all() as {
      codigo: string;
      estado: 'respondida' | 'pendiente_asesor' | 'ganada' | 'perdida';
      segmento: Segmento;
      sku: string;
      producto: string;
      cantidad: number;
      motivo: string | null;
      cerradaEn: string | null;
      cerradaPor: string | null;
      valor: number;
      valorLista: number;
      costo: number;
    }[];

    const cerradas = hoy.filter((c) => c.estado === 'ganada' || c.estado === 'perdida');
    const abiertas = hoy.filter((c) => c.estado === 'respondida' || c.estado === 'pendiente_asesor');
    const cierres: CierreResultado[] = cerradas
      .map((c) => {
        const ganada = c.estado === 'ganada';
        return {
          codigo: c.codigo,
          cerradaEn: c.cerradaEn as string,
          cerradaPor: c.cerradaPor,
          segmento: c.segmento,
          sku: c.sku,
          producto: c.producto,
          cantidad: c.cantidad,
          estado: ganada ? ('ganada' as const) : ('perdida' as const),
          motivo: c.motivo,
          valorCop: c.valor,
          costoCop: c.costo,
          gananciaCop: c.valor - c.costo,
          descuentoCop: ganada ? c.valorLista - c.valor : 0,
        };
      })
      .sort((a, b) => b.cerradaEn.localeCompare(a.cerradaEn));

    const motivos = new Map<string, Resultados['motivos'][number]>();
    const sumar = (motivo: string | null, serie: 'historico' | 'mvp', valor: number) => {
      const clave = motivo ?? 'Sin motivo';
      const fila = motivos.get(clave) ?? { motivo: clave, historico: { perdidas: 0, valorCop: 0 }, mvp: { perdidas: 0, valorCop: 0 } };
      fila[serie].perdidas += 1;
      fila[serie].valorCop += valor;
      motivos.set(clave, fila);
    };
    for (const f of base) if (!f.ganada) sumar(f.motivo, 'historico', f.valor);
    for (const c of cierres) if (c.estado === 'perdida') sumar(c.motivo, 'mvp', c.valorCop);

    return {
      actualizadoEn: reloj().toISOString(),
      historico: resumir(base),
      mvp: {
        ...resumir(cierres.map((c) => ({ ganada: c.estado === 'ganada', motivo: c.motivo, valor: c.valorCop, costo: c.costoCop }))),
        descuentosCop: cierres.reduce((s, c) => s + c.descuentoCop, 0),
        abiertas: abiertas.length,
        enJuegoCop: abiertas.reduce((s, c) => s + c.valor, 0),
      },
      motivos: [...motivos.values()].sort((a, b) => b.historico.valorCop + b.mvp.valorCop - (a.historico.valorCop + a.mvp.valorCop)),
      cierres,
    };
  };
}
