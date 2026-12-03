import type { PedidoProveedor, Reorden, UsuarioSesion } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';
import { ErrorHttp } from '../errores.js';
import type { Auditoria } from '../servicios/auditoria.js';
import { fechaColombia } from './precios.js';

// Inventario y pedidos al proveedor (frente de E-Commerce). El punto de reorden dice cuándo pedir y
// el pedido sugerido, cuánto. Solo gerencia pide y registra llegadas (lo decide la ruta). Cada paso
// queda en auditoría, y la llegada suma a las existencias en la misma transacción.

/** Días del trimestre del expediente: 1 de julio a 30 de septiembre de 2026. */
const DIAS_TRIMESTRE = 92;
/** El pedido sugerido deja la bodega en el punto de reorden más un mes de ventas. */
const DIAS_DE_PEDIDO = 30;

interface Fila {
  sku: string;
  producto: string;
  existencias: number;
  stockMinimo: number;
  reposicionDias: number;
  vendidasTrimestre: number;
  pedidoId: number | null;
  pedidoUnidades: number | null;
  pedidoEn: string | null;
  llegaEn: string | null;
}

/** «2026-12-03» más 10 días: «2026-12-13». */
function sumarDias(fecha: string, dias: number): string {
  const dia = new Date(`${fecha}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

export function crearInventario(db: BaseDatos, reloj: () => Date, auditoria: Auditoria) {
  const consulta = `
    SELECT r.sku, r.producto, i.existencias, i.stock_minimo AS stockMinimo, i.tiempo_reposicion_dias AS reposicionDias,
           i.unidades_vendidas_jul_sep AS vendidasTrimestre,
           p.id AS pedidoId, p.unidades AS pedidoUnidades, p.pedido_en AS pedidoEn, p.llega_en AS llegaEn
    FROM inventario i JOIN referencias r ON r.sku = i.sku
    LEFT JOIN pedidos_proveedor p ON p.sku = i.sku AND p.recibido_en IS NULL`;
  const todas = db.prepare(`${consulta} ORDER BY r.sku`);
  const una = db.prepare(`${consulta} WHERE i.sku = ?`);
  const insertarPedido = db.prepare('INSERT INTO pedidos_proveedor (sku, unidades, pedido_en, llega_en) VALUES (?, ?, ?, ?)');
  const cerrarPedido = db.prepare('UPDATE pedidos_proveedor SET recibido_en = ?, recibidas = ? WHERE id = ? AND recibido_en IS NULL');
  const sumarExistencias = db.prepare('UPDATE inventario SET existencias = existencias + ? WHERE sku = ?');

  /**
   * Punto de reorden: el stock mínimo (colchón de seguridad) más lo que se vende mientras llega
   * el pedido, al ritmo del trimestre. Si las existencias están en ese punto o por debajo y nadie
   * ha pedido, toca pedir.
   */
  function aReorden(fila: Fila, hoy: string): Reorden {
    const ventaDiaria = fila.vendidasTrimestre / DIAS_TRIMESTRE;
    const puntoReorden = fila.stockMinimo + Math.ceil(ventaDiaria * fila.reposicionDias);
    const objetivo = puntoReorden + Math.ceil(ventaDiaria * DIAS_DE_PEDIDO);
    const pedido: PedidoProveedor | null =
      fila.pedidoId === null
        ? null
        : { unidades: fila.pedidoUnidades!, pedidoEn: fila.pedidoEn!, llegaEn: fila.llegaEn!, porRecibir: fila.llegaEn! <= hoy };
    return {
      sku: fila.sku,
      producto: fila.producto,
      existencias: fila.existencias,
      stockMinimo: fila.stockMinimo,
      reposicionDias: fila.reposicionDias,
      vendidasTrimestre: fila.vendidasTrimestre,
      puntoReorden,
      diasCobertura: ventaDiaria > 0 ? Math.floor(fila.existencias / ventaDiaria) : null,
      pedir: pedido === null && fila.existencias <= puntoReorden,
      sugerido: Math.max(1, objetivo - fila.existencias),
      pedido,
    };
  }

  function leer(sku: string): Fila {
    const fila = una.get(sku) as Fila | undefined;
    if (!fila) throw new ErrorHttp(404, 'referencia_no_encontrada', 'Esa referencia no existe en el catálogo.');
    return fila;
  }

  return {
    estado(): Reorden[] {
      const hoy = fechaColombia(reloj());
      return (todas.all() as Fila[]).map((fila) => aReorden(fila, hoy));
    },

    /** Pide al proveedor. La llegada se estima con el tiempo de reposición de la referencia. */
    pedir(sku: string, unidades: number, usuario: UsuarioSesion): Reorden {
      const ahora = reloj();
      const hoy = fechaColombia(ahora);
      return db.transaction(() => {
        const fila = leer(sku);
        if (fila.pedidoId !== null) {
          throw new ErrorHttp(
            409,
            'pedido_en_camino',
            `Ya hay un pedido de ${fila.pedidoUnidades} unidades en camino. Registra su llegada antes de pedir otro.`,
          );
        }
        const llegaEn = sumarDias(hoy, fila.reposicionDias);
        insertarPedido.run(sku, unidades, ahora.toISOString(), llegaEn);
        auditoria.registrar({
          usuario,
          accion: 'pedir_reposicion',
          entidad: 'inventario',
          entidadId: sku,
          antes: { existencias: fila.existencias },
          despues: { pedido: unidades, llegaEn },
        });
        return aReorden(leer(sku), hoy);
      })();
    },

    /** Registra la llegada del pedido en camino: cierra el pedido y suma lo recibido a la bodega. */
    recibir(sku: string, unidades: number, usuario: UsuarioSesion): Reorden {
      const ahora = reloj();
      const hoy = fechaColombia(ahora);
      return db.transaction(() => {
        const fila = leer(sku);
        if (fila.pedidoId === null) {
          throw new ErrorHttp(409, 'sin_pedido', 'Esta referencia no tiene un pedido en camino. Pídela primero.');
        }
        cerrarPedido.run(ahora.toISOString(), unidades, fila.pedidoId);
        sumarExistencias.run(unidades, sku);
        auditoria.registrar({
          usuario,
          accion: 'recibir_pedido',
          entidad: 'inventario',
          entidadId: sku,
          antes: { existencias: fila.existencias },
          despues: { existencias: fila.existencias + unidades, recibidas: unidades, pedido: fila.pedidoUnidades },
        });
        return aReorden(leer(sku), hoy);
      })();
    },
  };
}

export type ServicioInventario = ReturnType<typeof crearInventario>;
