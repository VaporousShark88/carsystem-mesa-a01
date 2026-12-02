import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import type { BaseDatos } from './conexion.js';

// Carga única desde los CSV del expediente (control 5: uso exclusivo de datos del caso).
// Solo corre cuando la base está vacía; el orden respeta las llaves foráneas.

type Tipo = 'texto' | 'entero' | 'real';

interface Columna {
  /** Nombre de la columna en el CSV. */
  csv: string;
  /** Nombre en la tabla, si es distinto. */
  col?: string;
  tipo?: Tipo;
}

interface Tabla {
  tabla: string;
  archivo: string;
  columnas: Columna[];
}

const t = (csv: string, col?: string): Columna => ({ csv, col, tipo: 'texto' });
const n = (csv: string, col?: string): Columna => ({ csv, col, tipo: 'entero' });
const r = (csv: string, col?: string): Columna => ({ csv, col, tipo: 'real' });

const TABLAS: Tabla[] = [
  {
    tabla: 'referencias',
    archivo: 'expediente/productos.csv',
    columnas: [
      t('sku'), t('producto'), t('categoria'), n('precio_cop'), t('marca'),
      t('referencia_fabricante'), t('compatibilidad'), t('especificacion'),
      n('garantia_meses'), t('proveedor'),
    ],
  },
  {
    tabla: 'inventario',
    archivo: 'expediente/inventario.csv',
    columnas: [
      t('sku'), t('ubicacion'), n('stock_registrado'), n('stock_fisico', 'existencias'),
      n('stock_minimo'), n('tiempo_reposicion_dias'), n('costo_promedio_cop'),
      t('ultima_actualizacion_hoja'), t('fecha_conteo_fisico'), n('unidades_vendidas_jul_sep'),
    ],
  },
  {
    tabla: 'compatibilidades',
    archivo: 'derivados/compatibilidades.csv',
    columnas: [t('sku'), t('tipo'), t('marca'), t('linea'), n('anio_desde'), n('anio_hasta'), t('nota')],
  },
  {
    tabla: 'reglas_precio',
    archivo: 'derivados/reglas_precio.csv',
    columnas: [
      t('codigo'), t('tipo'), t('nombre'), t('segmento'), r('descuento_pct'), t('vigente_desde'),
      t('vigente_hasta'), n('activa'),
    ],
  },
  {
    tabla: 'parametros',
    archivo: 'derivados/parametros.csv',
    columnas: [t('clave'), t('valor'), t('descripcion')],
  },
  {
    tabla: 'clientes',
    archivo: 'expediente/clientes.csv',
    columnas: [
      t('cliente_id'), t('nombre'), t('segmento'), t('canal_preferido'), t('ciudad'), t('zona'),
      t('fecha_registro'), t('contacto'), t('telefono'), t('vehiculo_o_especialidad'),
      t('condicion_pago'), t('autoriza_tratamiento_datos', 'autoriza_tratamiento'),
    ],
  },
  {
    tabla: 'campanas',
    archivo: 'expediente/campanas.csv',
    columnas: [
      t('campana_id'), t('nombre'), t('canal'), t('tipo'), t('fecha_inicio'), t('fecha_fin'),
      t('objetivo_declarado'), n('inversion_cop'), n('publicaciones'), n('alcance'),
      n('interacciones'), n('clics'), n('mensajes_recibidos_plataforma'),
      n('contactos_registrados'), n('cotizaciones_con_origen'), n('ventas_con_origen'),
      n('valor_ventas_con_origen_cop'), t('nota_medicion'),
    ],
  },
  {
    tabla: 'campanas_mvp',
    archivo: 'derivados/campanas_mvp.csv',
    columnas: [
      t('campana_id'), t('nombre'), t('canal'), t('tipo'), t('fecha_inicio'), t('fecha_fin'),
      t('objetivo_declarado'), n('inversion_cop'), t('nota_medicion'),
    ],
  },
  {
    tabla: 'conocimiento',
    archivo: 'derivados/conocimiento.csv',
    columnas: [t('id'), t('categoria'), t('pregunta'), t('respuesta'), t('fuente')],
  },
  {
    tabla: 'reglas_rfm',
    archivo: 'derivados/reglas_rfm.csv',
    columnas: [t('segmento'), t('descripcion'), t('accion'), r('descuento_max_pct')],
  },
  {
    tabla: 'rfm',
    archivo: 'derivados/rfm.csv',
    columnas: [
      t('cliente_id'), n('recencia_dias'), n('frecuencia'), n('monto_cop'), n('r'), n('f'), n('m'),
      n('puntaje'), t('segmento'),
    ],
  },
  {
    tabla: 'historico_cotizaciones',
    archivo: 'expediente/cotizaciones.csv',
    columnas: [
      t('cotizacion_id'), t('fecha'), t('cliente_id'), t('sku'), n('cantidad'), t('canal'),
      r('horas_respuesta'), t('estado'), t('motivo_perdida'),
    ],
  },
  {
    tabla: 'historico_ventas',
    archivo: 'expediente/ventas.csv',
    columnas: [
      t('venta_id'), t('cotizacion_id'), t('fecha'), t('cliente_id'), t('sku'), n('cantidad'),
      n('valor_cop'),
    ],
  },
  {
    tabla: 'historico_interacciones',
    archivo: 'expediente/interacciones.csv',
    columnas: [
      t('interaccion_id'), t('fecha'), t('hora_entrada'), t('canal'), t('cliente_id'),
      t('origen_contacto'), t('campana_id'), t('asesor_id'), t('motivo'), t('cotizacion_id'),
      t('sku_consultado'), n('minutos_primera_respuesta'), n('minutos_envio_precio'),
      t('resultado'),
    ],
  },
  {
    tabla: 'publicaciones',
    archivo: 'expediente/publicaciones.csv',
    columnas: [
      t('post_id'), t('fecha'), t('red'), t('formato'), t('tema'), t('texto'), t('campana_id'),
      t('pagada'), n('alcance'), n('me_gusta'), n('comentarios'), n('compartidos'),
      n('guardados'), n('interacciones'), n('clics_enlace'), n('mensajes_directos'),
    ],
  },
  {
    tabla: 'pqr',
    archivo: 'expediente/pqr.csv',
    columnas: [
      t('pqr_id'), t('fecha'), t('cliente_id'), t('venta_id'), t('cotizacion_id'), t('sku'),
      t('tipo'), t('canal'), t('descripcion'), t('estado'), n('dias_resolucion'),
      t('responsable'),
    ],
  },
];

function convertir(crudo: string | undefined, columna: Columna, origen: string): string | number | null {
  const valor = (crudo ?? '').trim();
  if (valor === '') return null;
  if (columna.tipo === 'texto') return valor;
  const numero = Number(valor);
  if (!Number.isFinite(numero) || (columna.tipo === 'entero' && !Number.isInteger(numero))) {
    throw new Error(`Valor no numérico «${valor}» en ${origen}, columna ${columna.csv}`);
  }
  return numero;
}

export interface ResultadoCarga {
  cargada: boolean;
  filas: Record<string, number>;
}

/** Carga los CSV si la base está vacía. Devuelve cuántas filas quedaron por tabla. */
export function cargarDatosIniciales(db: BaseDatos, rutaDatos: string): ResultadoCarga {
  const existentes = db.prepare('SELECT COUNT(*) AS total FROM referencias').get() as { total: number };
  const filas: Record<string, number> = {};

  if (existentes.total === 0) {
    const cargar = db.transaction(() => {
      for (const tabla of TABLAS) {
        const contenido = readFileSync(path.join(rutaDatos, tabla.archivo), 'utf8');
        const registros = parse(contenido, { bom: true, columns: true, skip_empty_lines: true }) as Record<string, string>[];
        const nombres = tabla.columnas.map((c) => c.col ?? c.csv);
        // Los nombres de tabla y columna salen de la lista fija de arriba; los valores van como parámetros.
        const insertar = db.prepare(
          `INSERT INTO ${tabla.tabla} (${nombres.join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`,
        );
        for (const registro of registros) {
          insertar.run(tabla.columnas.map((c) => convertir(registro[c.csv], c, tabla.archivo)));
        }
      }
    });
    cargar();
  }

  for (const tabla of TABLAS) {
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM ${tabla.tabla}`).get() as { total: number };
    filas[tabla.tabla] = total;
  }
  return { cargada: existentes.total === 0, filas };
}
