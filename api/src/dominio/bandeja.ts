import type { Cierre } from '@shared/esquemas';
import type {
  Canal,
  DetalleBandeja,
  EstadoCotizacion,
  MotivoPerdida,
  RamaCotizacion,
  ReglaAplicada,
  Segmento,
  SeguimientoEnviado,
  SolicitudBandeja,
  Urgencia,
  UsuarioSesion,
} from '@shared/tipos';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import { ErrorHttp } from '../errores.js';
import type { Auditoria } from '../servicios/auditoria.js';
import type { ServicioIA } from '../servicios/ia.js';
import type { ServicioMensajes } from '../servicios/mensajes.js';
import type { Tarifas } from './tarifas.js';

// La bandeja del asesor: ver las solicitudes, responder las que no tuvieron precio automático
// (con el borrador de la IA como punto de partida) y cerrar cada una como ganada o perdida.

interface Fila {
  id: number;
  codigo: string;
  creada_en: string;
  rama: RamaCotizacion;
  estado: EstadoCotizacion;
  nombre: string;
  correo: string;
  tipo_cliente: Segmento;
  canal: Canal;
  campana: string | null;
  sku: string;
  producto: string;
  cantidad: number;
  existencias: number;
  costo_promedio_cop: number;
  tiempo_reposicion_dias: number;
  vehiculo_marca: string | null;
  vehiculo_linea: string | null;
  vehiculo_anio: number | null;
  mensaje: string | null;
  autoriza_seguimiento: number;
  baja_en: string | null;
  urgencia: Urgencia | null;
  urgencia_motivo: string | null;
  borrador: string | null;
  ia_origen: 'gemini' | 'respaldo' | null;
  ia_version: string | null;
  respuesta_asesor: string | null;
  precio_lista_cop: number;
  precio_unitario_cop: number | null;
  total_cop: number | null;
  descuento_pct: number | null;
  reglas_aplicadas: string | null;
  vigente_hasta: string | null;
  respondida_en: string | null;
  cerrada_en: string | null;
  motivo_perdida: MotivoPerdida | null;
}

const COLUMNAS = `
  c.id, c.codigo, c.creada_en, c.rama, c.estado, c.nombre, c.correo, c.tipo_cliente, c.canal, c.campana,
  c.sku, r.producto, c.cantidad, i.existencias, i.costo_promedio_cop, i.tiempo_reposicion_dias,
  c.vehiculo_marca, c.vehiculo_linea, c.vehiculo_anio, c.mensaje, c.autoriza_seguimiento, c.baja_en,
  c.urgencia, c.urgencia_motivo, c.borrador, c.ia_origen, c.ia_version, c.respuesta_asesor,
  c.precio_lista_cop, c.precio_unitario_cop, c.total_cop, c.descuento_pct, c.reglas_aplicadas,
  c.vigente_hasta, c.respondida_en, c.cerrada_en, c.motivo_perdida
  FROM cotizaciones c
  JOIN referencias r ON r.sku = c.sku
  JOIN inventario i ON i.sku = c.sku`;

const pesos = new Intl.NumberFormat('es-CO');
const fechaLarga = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' });

function vehiculoDe(fila: Fila): string | null {
  const partes = [fila.vehiculo_marca, fila.vehiculo_linea, fila.vehiculo_anio].filter(Boolean);
  return partes.length > 0 ? partes.join(' ') : null;
}

function aSolicitud(fila: Fila): SolicitudBandeja {
  return {
    codigo: fila.codigo,
    creadaEn: fila.creada_en,
    rama: fila.rama,
    estado: fila.estado,
    nombre: fila.nombre,
    tipoCliente: fila.tipo_cliente,
    canal: fila.canal,
    campana: fila.campana,
    sku: fila.sku,
    producto: fila.producto,
    cantidad: fila.cantidad,
    existencias: fila.existencias,
    urgencia: fila.urgencia,
    total: fila.total_cop,
  };
}

export function crearServicioBandeja(
  db: BaseDatos,
  config: Config,
  tarifas: Tarifas,
  ia: ServicioIA,
  mensajes: ServicioMensajes,
  auditoria: Auditoria,
  reloj: () => Date,
) {
  // Primero lo que espera al asesor, de mayor a menor urgencia y de más antiguo a más nuevo.
  const abiertas = db.prepare(`
    SELECT ${COLUMNAS}
    WHERE c.estado IN ('pendiente_asesor', 'respondida')
    ORDER BY (c.estado = 'pendiente_asesor') DESC,
             CASE c.urgencia WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END,
             c.creada_en
  `);
  const cerradas = db.prepare(`
    SELECT ${COLUMNAS}
    WHERE c.estado IN ('ganada', 'perdida')
    ORDER BY c.cerrada_en DESC
    LIMIT 100
  `);
  const porCodigo = db.prepare(`SELECT ${COLUMNAS} WHERE c.codigo = ?`);
  const porId = db.prepare(`SELECT ${COLUMNAS} WHERE c.id = ?`);
  const guardarBorrador = db.prepare(`
    UPDATE cotizaciones
    SET urgencia = @urgencia, urgencia_motivo = @motivo, borrador = @borrador, ia_origen = @origen, ia_version = @version
    WHERE id = @id AND estado = 'pendiente_asesor'
  `);
  const guardarRespuesta = db.prepare(`
    UPDATE cotizaciones
    SET estado = 'respondida', respuesta_asesor = @mensaje, respondida_por = @usuarioId, respondida_en = @respondidaEn,
        segundos_respuesta = @segundos, precio_unitario_cop = @unitario, total_cop = @total,
        descuento_pct = @descuentoPct, reglas_aplicadas = @reglas, vigente_hasta = @vigenteHasta
    WHERE id = @id AND estado = 'pendiente_asesor'
  `);
  const guardarCierre = db.prepare(`
    UPDATE cotizaciones
    SET estado = @estado, motivo_perdida = @motivo, cerrada_en = @cerradaEn, cerrada_por = @usuarioId
    WHERE id = @id AND estado IN ('pendiente_asesor', 'respondida')
  `);
  const seguimientosDe = db.prepare(`
    SELECT tipo, version, enviado_en AS enviadoEn FROM seguimientos WHERE cotizacion_id = ? ORDER BY id
  `);
  const descontar = db.prepare(`
    UPDATE inventario SET existencias = existencias - @cantidad
    WHERE sku = @sku AND existencias >= @cantidad
  `);

  function buscar(codigo: string): Fila {
    const fila = porCodigo.get(codigo) as Fila | undefined;
    if (!fila) throw new ErrorHttp(404, 'cotizacion_no_encontrada', 'No encontramos una cotización con ese código.');
    return fila;
  }

  function detalle(codigo: string): DetalleBandeja {
    const fila = buscar(codigo);
    const conPrecio = fila.precio_unitario_cop !== null && fila.total_cop !== null && fila.vigente_hasta !== null;
    return {
      ...aSolicitud(fila),
      correo: fila.correo,
      vehiculo: vehiculoDe(fila),
      mensaje: fila.mensaje,
      autorizaSeguimiento: fila.autoriza_seguimiento === 1,
      deBaja: fila.baja_en !== null,
      seguimientos: seguimientosDe.all(fila.id) as SeguimientoEnviado[],
      urgenciaMotivo: fila.urgencia_motivo,
      borrador: fila.borrador?.replaceAll('{nombre}', fila.nombre) ?? null,
      iaOrigen: fila.ia_origen,
      iaVersion: fila.ia_version,
      respuestaAsesor: fila.respuesta_asesor,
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
      respondidaEn: fila.respondida_en,
      cerradaEn: fila.cerrada_en,
      motivoPerdida: fila.motivo_perdida,
      reposicionDias: fila.tiempo_reposicion_dias,
      historial: auditoria.deEntidad('cotizacion', fila.codigo),
    };
  }

  /** Pide a la IA la urgencia y el borrador de una solicitud pendiente. Nada se envía al cliente. */
  async function prepararBorrador(id: number): Promise<void> {
    const fila = porId.get(id) as Fila | undefined;
    if (!fila || fila.estado !== 'pendiente_asesor') return;
    const resultado = await ia.clasificar({
      nombre: fila.nombre,
      tipoCliente: fila.tipo_cliente,
      sku: fila.sku,
      producto: fila.producto,
      cantidad: fila.cantidad,
      existencias: fila.existencias,
      reposicionDias: fila.tiempo_reposicion_dias,
      vehiculo: vehiculoDe(fila),
      mensaje: fila.mensaje,
    });
    guardarBorrador.run({ id, ...resultado });
  }

  /**
   * El asesor confirma la respuesta. Recién aquí sale un mensaje al cliente (control 8).
   * El precio lo calcula la API con las reglas; ni el asesor ni la IA lo escriben.
   */
  function responder(codigo: string, mensaje: string, usuario: UsuarioSesion): DetalleBandeja {
    const fila = buscar(codigo);
    if (fila.estado !== 'pendiente_asesor') {
      throw new ErrorHttp(409, 'ya_respondida', 'Esta solicitud ya fue respondida.');
    }

    const ahora = reloj();
    const precio = tarifas.calcular({
      precioLista: fila.precio_lista_cop,
      costo: fila.costo_promedio_cop,
      segmento: fila.tipo_cliente,
      cantidad: fila.cantidad,
      ahora,
    });

    db.transaction(() => {
      const { changes } = guardarRespuesta.run({
        id: fila.id,
        mensaje,
        usuarioId: usuario.id,
        respondidaEn: ahora.toISOString(),
        segundos: Math.max(0.001, (ahora.getTime() - new Date(fila.creada_en).getTime()) / 1000),
        unitario: precio.precioUnitario,
        total: precio.total,
        descuentoPct: precio.descuentoEfectivoPct,
        reglas: JSON.stringify(precio.reglasAplicadas),
        vigenteHasta: precio.vigenteHasta.toISOString(),
      });
      if (changes === 0) throw new ErrorHttp(409, 'ya_respondida', 'Esta solicitud ya fue respondida.');
      auditoria.registrar({
        usuario,
        accion: 'responder',
        entidad: 'cotizacion',
        entidadId: fila.codigo,
        antes: { estado: 'pendiente_asesor' },
        despues: { estado: 'respondida', precioUnitario: precio.precioUnitario, total: precio.total },
      });
    })();

    mensajes.registrar({
      cotizacionId: fila.id,
      tipo: 'cotizacion',
      destinatario: fila.correo,
      asunto: `Respuesta a tu solicitud ${fila.codigo}`,
      cuerpo: [
        mensaje,
        '',
        `Precio unitario: $${pesos.format(precio.precioUnitario)}. Total por ${fila.cantidad}: $${pesos.format(precio.total)}.`,
        `El precio se mantiene hasta el ${fechaLarga.format(precio.vigenteHasta)}.`,
        `Consulta tu cotización: ${config.urlApp}/cotizacion/${fila.codigo}`,
      ].join('\n'),
      plantilla: {
        plantilla: 'cotizacion',
        titular: 'Ya tenemos respuesta para ti',
        mensaje,
        nombre: fila.nombre,
        codigo: fila.codigo,
        producto: fila.producto,
        sku: fila.sku,
        cantidad: fila.cantidad,
        precioUnitario: precio.precioUnitario,
        total: precio.total,
        vigenteHasta: precio.vigenteHasta,
      },
    });

    return detalle(codigo);
  }

  /** Cierre con motivo. Una venta ganada descuenta existencias en la misma transacción. */
  function cerrar(codigo: string, cierre: Cierre, usuario: UsuarioSesion): DetalleBandeja {
    const fila = buscar(codigo);
    if (fila.estado === 'ganada' || fila.estado === 'perdida') {
      throw new ErrorHttp(409, 'ya_cerrada', 'Esta cotización ya está cerrada.');
    }
    if (cierre.resultado === 'ganada' && fila.estado !== 'respondida') {
      throw new ErrorHttp(409, 'sin_respuesta', 'Responde la solicitud con precio antes de cerrarla como ganada.');
    }

    db.transaction(() => {
      let existenciasDespues = fila.existencias;
      if (cierre.resultado === 'ganada') {
        const { changes } = descontar.run({ sku: fila.sku, cantidad: fila.cantidad });
        if (changes === 0) {
          throw new ErrorHttp(
            409,
            'sin_existencias',
            `No se puede cerrar la venta: se necesitan ${fila.cantidad} y en bodega hay ${fila.existencias}.`,
          );
        }
        existenciasDespues = fila.existencias - fila.cantidad;
      }
      const { changes } = guardarCierre.run({
        id: fila.id,
        estado: cierre.resultado,
        motivo: cierre.resultado === 'perdida' ? cierre.motivo : null,
        cerradaEn: reloj().toISOString(),
        usuarioId: usuario.id,
      });
      if (changes === 0) throw new ErrorHttp(409, 'ya_cerrada', 'Esta cotización ya está cerrada.');
      auditoria.registrar({
        usuario,
        accion: cierre.resultado === 'ganada' ? 'cerrar_ganada' : 'cerrar_perdida',
        entidad: 'cotizacion',
        entidadId: fila.codigo,
        antes: { estado: fila.estado, existencias: fila.existencias },
        despues: {
          estado: cierre.resultado,
          existencias: existenciasDespues,
          ...(cierre.resultado === 'perdida' ? { motivo: cierre.motivo } : {}),
        },
      });
    })();

    return detalle(codigo);
  }

  return {
    listar(vista: 'abiertas' | 'cerradas'): SolicitudBandeja[] {
      return ((vista === 'cerradas' ? cerradas : abiertas).all() as Fila[]).map(aSolicitud);
    },
    detalle,
    prepararBorrador,
    responder,
    cerrar,
  };
}

export type ServicioBandeja = ReturnType<typeof crearServicioBandeja>;
