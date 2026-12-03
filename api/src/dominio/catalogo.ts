import type { Busqueda } from '@shared/esquemas';
import type {
  Categoria,
  Coincidencia,
  Compatibilidad,
  MarcaVehiculo,
  Referencia,
  TipoCompatibilidad,
} from '@shared/tipos';
import { sinTildes, type BaseDatos } from '../db/conexion.js';

// El catálogo público: la búsqueda por texto o por vehículo y los vehículos que cubre. Lo usan la
// ruta /api/referencias y el asistente, así los dos ven exactamente lo mismo.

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
  tipo: TipoCompatibilidad;
  marca: string;
  linea: string;
  anio_desde: number | null;
  anio_hasta: number | null;
  nota: string | null;
}

/** Explica por qué la referencia sirve para el vehículo buscado. */
function coincidencia(compatibilidades: Compatibilidad[], busqueda: Busqueda): Coincidencia | undefined {
  if (!busqueda.marca) return undefined;
  const marca = sinTildes(busqueda.marca);
  const linea = busqueda.linea ? sinTildes(busqueda.linea) : null;

  const deLaMarca = compatibilidades.filter((c) => c.tipo !== 'universal' && sinTildes(c.marca) === marca);
  const modelo = deLaMarca.find((c) => c.tipo === 'modelo' && (linea === null || sinTildes(c.linea) === linea));
  if (modelo) {
    const anioConfirmado = busqueda.anio === undefined || linea === null || modelo.anioDesde !== null;
    return { tipo: 'modelo', anioConfirmado, nota: modelo.nota };
  }
  const motor = deLaMarca.find((c) => c.tipo === 'motor');
  if (motor) return { tipo: 'motor', anioConfirmado: true, nota: motor.linea };
  const universal = compatibilidades.find((c) => c.tipo === 'universal');
  if (universal) return { tipo: 'universal', anioConfirmado: true, nota: universal.nota };
  return undefined;
}

export function crearCatalogo(db: BaseDatos) {
  // Búsqueda con parámetros enlazados: el texto del usuario nunca se concatena en el SQL (control 3).
  // El costo y el margen no salen de la API pública: solo precio y existencias.
  const buscar = db.prepare(`
    SELECT r.sku, r.producto, r.categoria, r.marca, r.referencia_fabricante, r.especificacion,
           r.garantia_meses, r.precio_cop, i.existencias, r.compatibilidad
    FROM referencias r
    JOIN inventario i ON i.sku = r.sku
    WHERE (@patron IS NULL
           OR sin_tildes(r.sku) LIKE @patron ESCAPE '\\'
           OR sin_tildes(r.producto) LIKE @patron ESCAPE '\\'
           OR sin_tildes(r.marca) LIKE @patron ESCAPE '\\'
           OR sin_tildes(r.categoria) LIKE @patron ESCAPE '\\'
           OR sin_tildes(r.referencia_fabricante) LIKE @patron ESCAPE '\\'
           OR sin_tildes(r.compatibilidad) LIKE @patron ESCAPE '\\')
      AND (@marca IS NULL OR EXISTS (
            SELECT 1 FROM compatibilidades c
            WHERE c.sku = r.sku
              AND (c.tipo = 'universal'
                   OR (sin_tildes(c.marca) = @marca
                       AND (@linea IS NULL
                            OR c.tipo = 'motor'
                            OR (sin_tildes(c.linea) = @linea
                                AND (@anio IS NULL OR c.anio_desde IS NULL
                                     OR @anio BETWEEN c.anio_desde AND c.anio_hasta)))))))
    ORDER BY r.sku
  `);
  const compatibilidades = db.prepare(`
    SELECT sku, tipo, marca, linea, anio_desde, anio_hasta, nota
    FROM compatibilidades
    ORDER BY sku, tipo, marca, linea
  `);
  const vehiculos = db.prepare(`
    SELECT marca, linea, MIN(anio_desde) AS anio_desde, MAX(anio_hasta) AS anio_hasta,
           SUM(anio_desde IS NULL) AS sin_anio
    FROM compatibilidades
    WHERE tipo = 'modelo'
    GROUP BY marca, linea
    ORDER BY marca, linea
  `);

  return {
    /** Referencias que cumplen la búsqueda, con su compatibilidad y, si se buscó un vehículo, por qué sirven. */
    buscar(busqueda: Busqueda): Referencia[] {
      const texto = busqueda.q ? sinTildes(busqueda.q) : '';

      const filas = buscar.all({
        patron: texto ? `%${texto.replace(/[\\%_]/g, '\\$&')}%` : null,
        marca: busqueda.marca ? sinTildes(busqueda.marca) : null,
        linea: busqueda.marca && busqueda.linea ? sinTildes(busqueda.linea) : null,
        anio: busqueda.marca && busqueda.linea ? (busqueda.anio ?? null) : null,
      }) as FilaReferencia[];

      const porSku = new Map<string, Compatibilidad[]>();
      for (const fila of compatibilidades.all() as FilaCompatibilidad[]) {
        const lista = porSku.get(fila.sku) ?? [];
        lista.push({
          tipo: fila.tipo,
          marca: fila.marca,
          linea: fila.linea,
          anioDesde: fila.anio_desde,
          anioHasta: fila.anio_hasta,
          nota: fila.nota,
        });
        porSku.set(fila.sku, lista);
      }

      const referencias: Referencia[] = filas.map((fila) => {
        const lista = porSku.get(fila.sku) ?? [];
        return {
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
          compatibilidades: lista,
          coincidencia: coincidencia(lista, busqueda),
        };
      });
      return referencias;
    },
    /** Marcas, líneas y años que el catálogo cubre, para armar el buscador por vehículo. */
    vehiculos(): MarcaVehiculo[] {
      const marcas = new Map<string, MarcaVehiculo>();
      for (const fila of vehiculos.all() as {
        marca: string;
        linea: string;
        anio_desde: number | null;
        anio_hasta: number | null;
        sin_anio: number;
      }[]) {
        const marca = marcas.get(fila.marca) ?? { marca: fila.marca, lineas: [] };
        // Si alguna referencia de esa línea no indica años, no se limita el rango.
        const abierta = fila.sin_anio > 0;
        marca.lineas.push({
          linea: fila.linea,
          anioDesde: abierta ? null : fila.anio_desde,
          anioHasta: abierta ? null : fila.anio_hasta,
        });
        marcas.set(fila.marca, marca);
      }
      return [...marcas.values()];
    },
  };
}

export type Catalogo = ReturnType<typeof crearCatalogo>;
