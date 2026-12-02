import { Router } from 'express';
import type { Categoria, Compatibilidad, Referencia } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';

interface FilaReferencia {
  sku: string;
  producto: string;
  categoria: Categoria;
  marca: string;
  referencia_fabricante: string;
  especificacion: string;
  garantia_meses: number;
  precio_cop: number;
  existencias: number;
  compatibilidad: string;
}

interface FilaCompatibilidad {
  sku: string;
  marca: string;
  linea: string;
  anio_desde: number | null;
  anio_hasta: number | null;
  nota: string | null;
}

export function rutasReferencias(db: BaseDatos): Router {
  const router = Router();

  // El costo y el margen no salen de la API pública: solo precio y existencias.
  const listar = db.prepare(`
    SELECT r.sku, r.producto, r.categoria, r.marca, r.referencia_fabricante, r.especificacion,
           r.garantia_meses, r.precio_cop, i.existencias, r.compatibilidad
    FROM referencias r
    JOIN inventario i ON i.sku = r.sku
    ORDER BY r.sku
  `);
  const compatibilidades = db.prepare(`
    SELECT sku, marca, linea, anio_desde, anio_hasta, nota
    FROM compatibilidades
    ORDER BY sku, marca, linea
  `);

  router.get('/', (_req, res) => {
    const porSku = new Map<string, Compatibilidad[]>();
    for (const fila of compatibilidades.all() as FilaCompatibilidad[]) {
      const lista = porSku.get(fila.sku) ?? [];
      lista.push({
        marca: fila.marca,
        linea: fila.linea,
        anioDesde: fila.anio_desde,
        anioHasta: fila.anio_hasta,
        nota: fila.nota,
      });
      porSku.set(fila.sku, lista);
    }

    const referencias: Referencia[] = (listar.all() as FilaReferencia[]).map((fila) => ({
      sku: fila.sku,
      producto: fila.producto,
      categoria: fila.categoria,
      marca: fila.marca,
      referenciaFabricante: fila.referencia_fabricante,
      especificacion: fila.especificacion,
      garantiaMeses: fila.garantia_meses,
      precioCop: fila.precio_cop,
      existencias: fila.existencias,
      compatibilidadTexto: fila.compatibilidad,
      compatibilidades: porSku.get(fila.sku) ?? [],
    }));

    res.json({ referencias });
  });

  return router;
}
