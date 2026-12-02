import { randomInt } from 'node:crypto';
import type { Solicitud } from '@shared/esquemas';
import type { CotizacionPublica, EstadoCotizacion, RamaCotizacion, ReglaAplicada, Segmento } from '@shared/tipos';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import { ErrorHttp } from '../errores.js';
import type { ServicioMensajes } from '../servicios/mensajes.js';
import type { Tarifas } from './tarifas.js';

// El recorrido de una cotización. Con existencias suficientes la API responde sola con precio
// y vigencia; sin ellas, la solicitud queda para el asesor.

interface FilaReferencia {
  sku: string;
  producto: string;
  precio_cop: number;
  existencias: number;
  costo_promedio_cop: number;
}

interface FilaCotizacion {
  id: number;
  codigo: string;
  creada_en: string;
  nombre: string;
  tipo_cliente: Segmento;
  sku: string;
  producto: string;
  cantidad: number;
  rama: RamaCotizacion;
  estado: EstadoCotizacion;
  precio_lista_cop: number;
  precio_unitario_cop: number | null;
  total_cop: number | null;
  descuento_pct: number | null;
  reglas_aplicadas: string | null;
  vigente_hasta: string | null;
  segundos_respuesta: number | null;
  nota: string | null;
}

// Sin 0, 1, I ni O: el código se dicta por teléfono sin confusiones.
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function nuevoCodigo(): string {
  let sufijo = '';
  for (let i = 0; i < 6; i += 1) sufijo += ALFABETO[randomInt(ALFABETO.length)];
  return `CS-${sufijo}`;
}

const pesos = new Intl.NumberFormat('es-CO');
const fechaLarga = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

function aPublica(fila: FilaCotizacion): CotizacionPublica {
  const conPrecio = fila.precio_unitario_cop !== null && fila.total_cop !== null && fila.vigente_hasta !== null;
  return {
    codigo: fila.codigo,
    creadaEn: fila.creada_en,
    rama: fila.rama,
    estado: fila.estado,
    nombre: fila.nombre,
    tipoCliente: fila.tipo_cliente,
    sku: fila.sku,
    producto: fila.producto,
    cantidad: fila.cantidad,
    precio: conPrecio
      ? {
          lista: fila.precio_lista_cop,
          unitario: fila.precio_unitario_cop as number,
          total: fila.total_cop as number,
          ahorroPct: fila.descuento_pct ?? 0,
          reglas: fila.reglas_aplicadas ? (JSON.parse(fila.reglas_aplicadas) as ReglaAplicada[]) : [],
          vigenteHasta: fila.vigente_hasta as string,
        }
      : null,
    segundosRespuesta: fila.segundos_respuesta,
    nota: fila.nota,
  };
}

export function crearServicioCotizaciones(
  db: BaseDatos,
  config: Config,
  mensajes: ServicioMensajes,
  tarifas: Tarifas,
  reloj: () => Date,
  /** Se llama cuando una solicitud queda para el asesor, para pedir urgencia y borrador a la IA. */
  alPasarAAsesor?: (id: number) => void,
) {
  const buscarReferencia = db.prepare(`
    SELECT r.sku, r.producto, r.precio_cop, i.existencias, i.costo_promedio_cop
    FROM referencias r JOIN inventario i ON i.sku = r.sku
    WHERE r.sku = ?
  `);
  const insertar = db.prepare(`
    INSERT INTO cotizaciones (
      codigo, creada_en, nombre, correo, tipo_cliente, canal, campana, sku, cantidad,
      vehiculo_marca, vehiculo_linea, vehiculo_anio, mensaje, acepta_tratamiento, autoriza_seguimiento,
      rama, estado, precio_lista_cop, precio_unitario_cop, total_cop, descuento_pct, reglas_aplicadas,
      vigente_hasta, respondida_en, segundos_respuesta
    ) VALUES (
      @codigo, @creadaEn, @nombre, @correo, @tipoCliente, @canal, @campana, @sku, @cantidad,
      @vehiculoMarca, @vehiculoLinea, @vehiculoAnio, @mensaje, @aceptaTratamiento, @autorizaSeguimiento,
      @rama, @estado, @precioLista, @precioUnitario, @total, @descuentoPct, @reglasAplicadas,
      @vigenteHasta, @respondidaEn, @segundosRespuesta
    )
  `);
  const porCodigo = db.prepare(`
    SELECT c.id, c.codigo, c.creada_en, c.nombre, c.tipo_cliente, c.sku, r.producto, c.cantidad, c.rama,
           c.estado, c.precio_lista_cop, c.precio_unitario_cop, c.total_cop, c.descuento_pct,
           c.reglas_aplicadas, c.vigente_hasta, c.segundos_respuesta,
           (SELECT nota FROM compatibilidades k WHERE k.sku = c.sku AND k.tipo = 'universal' LIMIT 1) AS nota
    FROM cotizaciones c JOIN referencias r ON r.sku = c.sku
    WHERE c.codigo = ?
  `);

  const codigosPorCorreo = db.prepare(
    'SELECT codigo FROM cotizaciones WHERE correo = ? ORDER BY creada_en DESC LIMIT 50',
  );

  /** Las cotizaciones de un cliente con cuenta, de la más reciente a la más antigua. */
  function listarPorCorreo(correo: string): CotizacionPublica[] {
    return (codigosPorCorreo.all(correo.toLowerCase()) as { codigo: string }[])
      .map((fila) => obtener(fila.codigo))
      .filter((cotizacion): cotizacion is CotizacionPublica => cotizacion !== null);
  }

  function obtener(codigo: string): CotizacionPublica | null {
    const fila = porCodigo.get(codigo) as FilaCotizacion | undefined;
    return fila ? aPublica(fila) : null;
  }

  /**
   * Registra la solicitud. `inicio` es la marca de tiempo (performance.now) con la que llegó la
   * petición, para medir cuánto tardó el cliente en recibir el precio.
   */
  function crear(solicitud: Solicitud, inicio: number): CotizacionPublica {
    const referencia = buscarReferencia.get(solicitud.sku) as FilaReferencia | undefined;
    if (!referencia) {
      throw new ErrorHttp(404, 'referencia_no_encontrada', 'Esa referencia no existe en el catálogo.');
    }

    const ahora = reloj();
    const hayExistencias = referencia.existencias >= solicitud.cantidad;
    const precio = hayExistencias
      ? tarifas.calcular({
          precioLista: referencia.precio_cop,
          costo: referencia.costo_promedio_cop,
          segmento: solicitud.tipoCliente,
          cantidad: solicitud.cantidad,
          ahora,
        })
      : null;

    const guardar = db.transaction((): { id: number; codigo: string } => {
      for (let intento = 0; intento < 5; intento += 1) {
        const codigo = nuevoCodigo();
        if (porCodigo.get(codigo)) continue;
        const segundos = Math.max(0.001, Math.round(performance.now() - inicio) / 1000);
        const { lastInsertRowid } = insertar.run({
          codigo,
          creadaEn: ahora.toISOString(),
          nombre: solicitud.nombre,
          correo: solicitud.correo.toLowerCase(),
          tipoCliente: solicitud.tipoCliente,
          canal: solicitud.canal,
          campana: solicitud.campana ?? null,
          sku: referencia.sku,
          cantidad: solicitud.cantidad,
          vehiculoMarca: solicitud.vehiculo?.marca ?? null,
          vehiculoLinea: solicitud.vehiculo?.linea ?? null,
          vehiculoAnio: solicitud.vehiculo?.anio ?? null,
          mensaje: solicitud.mensaje || null,
          aceptaTratamiento: solicitud.aceptaTratamiento ? 1 : 0,
          autorizaSeguimiento: solicitud.autorizaSeguimiento ? 1 : 0,
          rama: precio ? 'automatica' : 'asesor',
          estado: precio ? 'respondida' : 'pendiente_asesor',
          precioLista: referencia.precio_cop,
          precioUnitario: precio?.precioUnitario ?? null,
          total: precio?.total ?? null,
          descuentoPct: precio?.descuentoEfectivoPct ?? null,
          reglasAplicadas: precio ? JSON.stringify(precio.reglasAplicadas) : null,
          vigenteHasta: precio?.vigenteHasta.toISOString() ?? null,
          respondidaEn: precio ? new Date(ahora.getTime() + segundos * 1000).toISOString() : null,
          segundosRespuesta: precio ? segundos : null,
        });
        return { id: Number(lastInsertRowid), codigo };
      }
      throw new ErrorHttp(503, 'sin_codigo', 'No pudimos registrar la solicitud. Intenta de nuevo.');
    });

    const { id, codigo } = guardar();
    const enlace = `${config.urlApp}/cotizacion/${codigo}`;
    const detalle = `${solicitud.cantidad} × ${referencia.producto} (${referencia.sku})`;
    const ficha = {
      nombre: solicitud.nombre,
      codigo,
      producto: referencia.producto,
      sku: referencia.sku,
      cantidad: solicitud.cantidad,
    };

    if (precio) {
      mensajes.registrar({
        cotizacionId: id,
        tipo: 'cotizacion',
        destinatario: solicitud.correo.toLowerCase(),
        asunto: `Tu cotización ${codigo} de Carsystem`,
        cuerpo: [
          `Hola, ${solicitud.nombre}.`,
          `Tenemos disponible ${detalle}.`,
          `Precio unitario: $${pesos.format(precio.precioUnitario)}. Total: $${pesos.format(precio.total)}.`,
          `El precio se mantiene hasta el ${fechaLarga.format(precio.vigenteHasta)}.`,
          `Consulta tu cotización: ${enlace}`,
        ].join('\n'),
        plantilla: {
          ...ficha,
          plantilla: 'cotizacion',
          titular: 'Tu precio está listo',
          mensaje: `Hola, ${solicitud.nombre}. Tenemos en bodega lo que pediste y este es tu precio de hoy.`,
          precioUnitario: precio.precioUnitario,
          total: precio.total,
          vigenteHasta: precio.vigenteHasta,
        },
      });
    } else {
      mensajes.registrar({
        cotizacionId: id,
        tipo: 'cotizacion',
        destinatario: solicitud.correo.toLowerCase(),
        asunto: `Recibimos tu solicitud ${codigo}`,
        cuerpo: [
          `Hola, ${solicitud.nombre}.`,
          `Recibimos tu solicitud de ${detalle}.`,
          'En este momento no tenemos esa cantidad en bodega. Un asesor revisa alternativas y te responde.',
          `Sigue tu solicitud: ${enlace}`,
        ].join('\n'),
        plantilla: {
          ...ficha,
          plantilla: 'en_revision',
          titular: 'Recibimos tu solicitud',
          mensaje: `Hola, ${solicitud.nombre}. En este momento no tenemos esa cantidad en bodega. Un asesor revisa alternativas y te responde por este medio.`,
        },
      });
      if (config.correoPruebas) {
        mensajes.registrar({
          cotizacionId: id,
          tipo: 'aviso_asesor',
          destinatario: config.correoPruebas,
          asunto: `Solicitud ${codigo} sin existencias suficientes`,
          cuerpo: [
            `${solicitud.nombre} (${solicitud.tipoCliente}) pidió ${detalle}.`,
            `En bodega hay ${referencia.existencias}.`,
            `Ábrela en la bandeja: ${config.urlApp}/app/bandeja`,
          ].join('\n'),
          plantilla: {
            ...ficha,
            plantilla: 'aviso_asesor',
            titular: 'Una solicitud espera tu respuesta',
            mensaje:
              'No hay existencias suficientes para responder con precio automático. La bandeja ya tiene la urgencia y un borrador para que confirmes la respuesta.',
            segmento: solicitud.tipoCliente,
            existencias: referencia.existencias,
          },
        });
      }
      alPasarAAsesor?.(id);
    }

    const creada = obtener(codigo);
    if (!creada) throw new ErrorHttp(500, 'error_interno', 'No pudimos leer la cotización recién creada.');
    return creada;
  }

  return { crear, obtener, listarPorCorreo };
}

export type ServicioCotizaciones = ReturnType<typeof crearServicioCotizaciones>;
