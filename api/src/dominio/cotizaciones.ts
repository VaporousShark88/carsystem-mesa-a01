import { randomBytes, randomInt } from 'node:crypto';
import type { Solicitud } from '@shared/esquemas';
import type { CotizacionPublica, EncuestaPublica, EstadoCotizacion, RamaCotizacion, ReglaAplicada, Segmento } from '@shared/tipos';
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
  garantia_meses: number;
  cerrada_en: string | null;
  oferta_unitario: number | null;
  oferta_total: number | null;
  oferta_vigente_hasta: string | null;
  oferta_aceptada_como: string | null;
  encuesta_enviada: number;
  encuesta_calificacion: number | null;
  encuesta_recompra: string | null;
}

// Sin 0, 1, I ni O: el código se dicta por teléfono sin confusiones.
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function nuevoCodigo(): string {
  let sufijo = '';
  for (let i = 0; i < 6; i += 1) sufijo += ALFABETO[randomInt(ALFABETO.length)];
  return `CS-${sufijo}`;
}

/** El enlace de baja de cada cotización: 22 caracteres que no se pueden adivinar. */
export const nuevoTokenBaja = (): string => randomBytes(16).toString('base64url');

const mesLargo = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
/** «2027-06-05» → «junio de 2027». */
export function mesDeRecompra(fecha: string): string {
  return mesLargo.format(new Date(`${fecha}T12:00:00-05:00`));
}

const pesos = new Intl.NumberFormat('es-CO');
const fechaLarga = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

const diaEnBogota = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });
/**
 * Último día que cubre la garantía: el día de la venta (hora de Colombia) más los meses de la
 * referencia. Si el mes de llegada es más corto, queda en su último día: 31 de agosto + 6 = 28 de febrero.
 */
export function finDeGarantia(cerradaEn: string, meses: number): string {
  const [anio, mes, dia] = diaEnBogota.format(new Date(cerradaEn)).split('-').map(Number) as [number, number, number];
  const ultimoDia = new Date(Date.UTC(anio, mes - 1 + meses + 1, 0)).getUTCDate();
  const fin = new Date(Date.UTC(anio, mes - 1 + meses, Math.min(dia, ultimoDia)));
  return fin.toISOString().slice(0, 10);
}

function aPublica(fila: FilaCotizacion, sugeridas: EncuestaPublica['sugeridas']): CotizacionPublica {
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
    garantiaMeses: fila.garantia_meses,
    garantiaHasta: fila.estado === 'ganada' && fila.cerrada_en ? finDeGarantia(fila.cerrada_en, fila.garantia_meses) : null,
    oferta:
      fila.oferta_unitario !== null && fila.oferta_total !== null && fila.oferta_vigente_hasta !== null
        ? {
            unitario: fila.oferta_unitario,
            total: fila.oferta_total,
            vigenteHasta: fila.oferta_vigente_hasta,
            aceptadaComo: fila.oferta_aceptada_como,
          }
        : null,
    encuesta: fila.encuesta_enviada
      ? {
          calificacion: fila.encuesta_calificacion,
          fechaRecompra: fila.encuesta_recompra ? mesDeRecompra(fila.encuesta_recompra) : null,
          sugeridas,
        }
      : null,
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
      vigente_hasta, respondida_en, segundos_respuesta, baja_token, origen_codigo, origen_tipo
    ) VALUES (
      @codigo, @creadaEn, @nombre, @correo, @tipoCliente, @canal, @campana, @sku, @cantidad,
      @vehiculoMarca, @vehiculoLinea, @vehiculoAnio, @mensaje, @aceptaTratamiento, @autorizaSeguimiento,
      @rama, @estado, @precioLista, @precioUnitario, @total, @descuentoPct, @reglasAplicadas,
      @vigenteHasta, @respondidaEn, @segundosRespuesta, @bajaToken, @origenCodigo, @origenTipo
    )
  `);
  const porCodigo = db.prepare(`
    SELECT c.id, c.codigo, c.creada_en, c.nombre, c.tipo_cliente, c.sku, r.producto, c.cantidad, c.rama,
           c.estado, c.precio_lista_cop, c.precio_unitario_cop, c.total_cop, c.descuento_pct,
           c.reglas_aplicadas, c.vigente_hasta, c.segundos_respuesta, r.garantia_meses, c.cerrada_en,
           (SELECT nota FROM compatibilidades k WHERE k.sku = c.sku AND k.tipo = 'universal' LIMIT 1) AS nota,
           o.precio_unitario_cop AS oferta_unitario, o.total_cop AS oferta_total, o.vigente_hasta AS oferta_vigente_hasta,
           (SELECT d.codigo FROM cotizaciones d WHERE d.origen_codigo = c.codigo AND d.origen_tipo = 'oferta') AS oferta_aceptada_como,
           (e.id IS NOT NULL) AS encuesta_enviada, e.calificacion AS encuesta_calificacion, e.fecha_recompra AS encuesta_recompra
    FROM cotizaciones c JOIN referencias r ON r.sku = c.sku
    LEFT JOIN seguimientos o ON o.cotizacion_id = c.id AND o.tipo = 'oferta'
    LEFT JOIN seguimientos e ON e.cotizacion_id = c.id AND e.tipo = 'encuesta'
    WHERE c.codigo = ?
  `);
  // Venta cruzada: referencias con existencias que sirven al mismo vehículo que la que compró.
  const sugeridasPara = db.prepare(`
    SELECT DISTINCT r.sku, r.producto, r.precio_cop AS precioCop
    FROM compatibilidades a
    JOIN compatibilidades b ON b.marca = a.marca AND b.linea = a.linea AND b.sku <> a.sku
    JOIN referencias r ON r.sku = b.sku
    JOIN inventario i ON i.sku = r.sku
    WHERE a.sku = ? AND a.tipo = 'modelo' AND i.existencias > 0
    ORDER BY r.sku LIMIT 3
  `);
  const origenValido = db.prepare(`
    SELECT 1 FROM cotizaciones c JOIN seguimientos s ON s.cotizacion_id = c.id AND s.tipo = 'encuesta'
    WHERE c.codigo = ? AND c.sku <> ?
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
    if (!fila) return null;
    return aPublica(fila, fila.encuesta_enviada ? (sugeridasPara.all(fila.sku) as EncuestaPublica['sugeridas']) : []);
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

    // Solo cuenta como venta cruzada si viene de una encuesta real y pide otra referencia.
    const origen = solicitud.origen && origenValido.get(solicitud.origen, referencia.sku) ? solicitud.origen : null;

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
          bajaToken: nuevoTokenBaja(),
          origenCodigo: origen,
          origenTipo: origen ? 'encuesta' : null,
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
