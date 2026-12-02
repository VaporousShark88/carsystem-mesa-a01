import type { RespuestaEncuesta } from '@shared/esquemas';
import type { Categoria, EstadoBaja, Segmento } from '@shared/tipos';
import type { Config } from '../config.js';
import { sinTildes, type BaseDatos } from '../db/conexion.js';
import { ErrorHttp } from '../errores.js';
import type { Auditoria } from '../servicios/auditoria.js';
import type { ServicioMensajes } from '../servicios/mensajes.js';
import { mesDeRecompra, nuevoCodigo, nuevoTokenBaja } from './cotizaciones.js';
import type { Tarifas } from './tarifas.js';

// Motor de seguimiento. Cada vez que el reloj lo despierta revisa tres casos:
//   - recordatorio: la cotización tiene precio y el cliente no ha decidido;
//   - oferta: se perdió por precio y todavía hay margen para mejorarlo;
//   - encuesta: se ganó; se pregunta cómo le fue y se sugiere la fecha de recompra.
// Solo escribe a quien dio la autorización separada, nunca más de dos veces por cotización,
// y cada mensaje lleva su enlace de baja. Las mismas reglas están en la base (esquema.ts).

interface Candidata {
  id: number;
  codigo: string;
  nombre: string;
  correo: string;
  tipo_cliente: Segmento;
  sku: string;
  producto: string;
  categoria: Categoria;
  cantidad: number;
  existencias: number;
  costo_promedio_cop: number;
  precio_unitario_cop: number;
  total_cop: number;
  vigente_hasta: string;
  cerrada_en: string | null;
  baja_token: string;
}

export interface ResultadoSeguimiento {
  recordatorios: number;
  ofertas: number;
  encuestas: number;
}

const COLUMNAS = `
  c.id, c.codigo, c.nombre, c.correo, c.tipo_cliente, c.sku, r.producto, r.categoria, c.cantidad, i.existencias,
  i.costo_promedio_cop, c.precio_unitario_cop, c.total_cop, c.vigente_hasta, c.cerrada_en, c.baja_token
  FROM cotizaciones c
  JOIN referencias r ON r.sku = c.sku
  JOIN inventario i ON i.sku = c.sku`;

/** Condiciones comunes: autorización separada, sin baja, sin ese mensaje y con menos de dos enviados. */
const puedeRecibir = (tipo: string): string => `
  c.autoriza_seguimiento = 1 AND c.baja_en IS NULL AND c.precio_unitario_cop IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM seguimientos s WHERE s.cotizacion_id = c.id AND s.tipo = '${tipo}')
  AND (SELECT COUNT(*) FROM seguimientos s WHERE s.cotizacion_id = c.id) < 2`;

const pesos = new Intl.NumberFormat('es-CO');
const fechaLarga = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' });

/** «compras@example.com» → «co•••@example.com»: la página de baja no revela el correo completo. */
function ocultarCorreo(correo: string): string {
  const [usuario = '', dominio = ''] = correo.split('@');
  return `${usuario.slice(0, 2)}•••@${dominio}`;
}

export function crearServicioSeguimiento(
  db: BaseDatos,
  config: Config,
  tarifas: Tarifas,
  mensajes: ServicioMensajes,
  auditoria: Auditoria,
  reloj: () => Date,
) {
  const paraRecordatorio = db.prepare(`
    SELECT ${COLUMNAS}
    WHERE c.estado = 'respondida' AND c.respondida_en <= @limite AND c.vigente_hasta > @ahora
      AND i.existencias >= c.cantidad AND ${puedeRecibir('recordatorio')}
    ORDER BY c.respondida_en
  `);
  const paraOferta = db.prepare(`
    SELECT ${COLUMNAS}
    WHERE c.estado = 'perdida' AND c.motivo_perdida = 'Precio' AND c.cerrada_en <= @limite
      AND i.existencias >= c.cantidad AND ${puedeRecibir('oferta')}
    ORDER BY c.cerrada_en
  `);
  const paraEncuesta = db.prepare(`
    SELECT ${COLUMNAS}
    WHERE c.estado = 'ganada' AND c.cerrada_en <= @limite AND ${puedeRecibir('encuesta')}
    ORDER BY c.cerrada_en
  `);
  const contarRecordatorios = db.prepare("SELECT COUNT(*) AS total FROM seguimientos WHERE tipo = 'recordatorio'");
  const insertar = db.prepare(`
    INSERT INTO seguimientos (cotizacion_id, tipo, version, enviado_en, precio_unitario_cop, total_cop, vigente_hasta, fecha_recompra)
    VALUES (@cotizacionId, @tipo, @version, @enviadoEn, @unitario, @total, @vigenteHasta, @fechaRecompra)
  `);
  const enlazarMensaje = db.prepare('UPDATE seguimientos SET mensaje_id = ? WHERE id = ?');
  const leerParametro = db.prepare('SELECT valor FROM parametros WHERE clave = ?');

  const porToken = db.prepare('SELECT codigo, correo, baja_en FROM cotizaciones WHERE baja_token = ?');
  const marcarBaja = db.prepare('UPDATE cotizaciones SET baja_en = ? WHERE correo = ? AND baja_en IS NULL');

  const ofertaDe = db.prepare(`
    SELECT s.id, s.precio_unitario_cop, s.total_cop, s.vigente_hasta, s.aceptada_en,
           c.id AS cotizacion_id, c.nombre, c.correo, c.sku, r.producto, c.cantidad, c.precio_lista_cop, i.existencias
    FROM seguimientos s
    JOIN cotizaciones c ON c.id = s.cotizacion_id
    JOIN referencias r ON r.sku = c.sku
    JOIN inventario i ON i.sku = c.sku
    WHERE c.codigo = ? AND s.tipo = 'oferta'
  `);
  const aceptar = db.prepare("UPDATE seguimientos SET aceptada_en = ? WHERE id = ? AND aceptada_en IS NULL");
  const existeCodigo = db.prepare('SELECT 1 FROM cotizaciones WHERE codigo = ?');
  // La cotización nueva copia los datos de la original y lleva el precio de la oferta. No autoriza
  // más seguimiento: esa persona ya recibió los mensajes de la primera.
  const derivar = db.prepare(`
    INSERT INTO cotizaciones (
      codigo, creada_en, nombre, correo, tipo_cliente, canal, campana, sku, cantidad,
      vehiculo_marca, vehiculo_linea, vehiculo_anio, acepta_tratamiento, autoriza_seguimiento,
      rama, estado, precio_lista_cop, precio_unitario_cop, total_cop, descuento_pct, reglas_aplicadas,
      vigente_hasta, respondida_en, segundos_respuesta, baja_token, baja_en, origen_codigo, origen_tipo
    )
    SELECT @codigo, @ahora, nombre, correo, tipo_cliente, canal, campana, sku, cantidad,
      vehiculo_marca, vehiculo_linea, vehiculo_anio, 1, 0,
      'automatica', 'respondida', precio_lista_cop, @unitario, @total, @descuentoPct, @reglas,
      @vigenteHasta, @respondidaEn, @segundos, @token, baja_en, codigo, 'oferta'
    FROM cotizaciones WHERE id = @id
  `);

  const encuestaDe = db.prepare(`
    SELECT s.id, s.respondida_en FROM seguimientos s JOIN cotizaciones c ON c.id = s.cotizacion_id
    WHERE c.codigo = ? AND s.tipo = 'encuesta'
  `);
  const guardarEncuesta = db.prepare(`
    UPDATE seguimientos SET calificacion = @calificacion, comentario = @comentario, respondida_en = @respondidaEn
    WHERE id = @id AND respondida_en IS NULL
  `);

  function parametro(clave: string, porDefecto: number): number {
    const valor = Number((leerParametro.get(clave) as { valor: string } | undefined)?.valor);
    return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
  }

  const enlaceBaja = (token: string): string => `${config.urlApp}/baja/${token}`;
  const pieTexto = (token: string): string =>
    `Te escribimos porque autorizaste el seguimiento. Para no recibir más mensajes: ${enlaceBaja(token)}`;

  /** Registra el seguimiento y su mensaje en una sola transacción: o quedan los dos o ninguno. */
  function enviar(
    fila: Candidata,
    seguimiento: { tipo: 'recordatorio' | 'oferta' | 'encuesta'; version?: 'A' | 'B'; unitario?: number; total?: number; vigenteHasta?: Date; fechaRecompra?: string },
    correo: { asunto: string; titular: string; mensaje: string; renglones: string[] },
  ): void {
    db.transaction(() => {
      const { lastInsertRowid } = insertar.run({
        cotizacionId: fila.id,
        tipo: seguimiento.tipo,
        version: seguimiento.version ?? null,
        enviadoEn: reloj().toISOString(),
        unitario: seguimiento.unitario ?? null,
        total: seguimiento.total ?? null,
        vigenteHasta: seguimiento.vigenteHasta?.toISOString() ?? null,
        fechaRecompra: seguimiento.fechaRecompra ?? null,
      });
      const mensajeId = mensajes.registrar({
        cotizacionId: fila.id,
        tipo: seguimiento.tipo,
        destinatario: fila.correo,
        asunto: correo.asunto,
        cuerpo: [correo.mensaje, ...correo.renglones, `${config.urlApp}/cotizacion/${fila.codigo}`, '', pieTexto(fila.baja_token)].join('\n'),
        plantilla: {
          plantilla: seguimiento.tipo,
          titular: correo.titular,
          mensaje: correo.mensaje,
          nombre: fila.nombre,
          codigo: fila.codigo,
          producto: fila.producto,
          sku: fila.sku,
          cantidad: fila.cantidad,
          precioUnitario: seguimiento.unitario ?? fila.precio_unitario_cop,
          total: seguimiento.total ?? fila.total_cop,
          vigenteHasta: seguimiento.vigenteHasta ?? new Date(fila.vigente_hasta),
          enlaceBaja: enlaceBaja(fila.baja_token),
          version: seguimiento.version,
          fechaRecompra: seguimiento.fechaRecompra ? mesDeRecompra(seguimiento.fechaRecompra) : undefined,
        },
      });
      enlazarMensaje.run(mensajeId, lastInsertRowid);
      auditoria.registrar({
        usuario: null,
        accion: `seguimiento_${seguimiento.tipo}`,
        entidad: 'cotizacion',
        entidadId: fila.codigo,
        despues: {
          ...(seguimiento.version ? { version: seguimiento.version } : {}),
          ...(seguimiento.total ? { total: seguimiento.total } : {}),
        },
      });
    })();
  }

  function recordar(fila: Candidata, version: 'A' | 'B'): void {
    const vence = fechaLarga.format(new Date(fila.vigente_hasta));
    const total = `$${pesos.format(fila.total_cop)}`;
    enviar(
      fila,
      { tipo: 'recordatorio', version },
      version === 'A'
        ? {
            asunto: `Tu precio de ${fila.codigo} vence pronto`,
            titular: 'Tu precio vence pronto',
            mensaje: `Hola, ${fila.nombre}. Hasta el ${vence} te sostenemos el precio de ${total} por ${fila.cantidad} × ${fila.producto}. Después de esa fecha habría que cotizar de nuevo.`,
            renglones: [`Total: ${total}. Vigente hasta el ${vence}`],
          }
        : {
            asunto: `Tu repuesto sigue disponible · ${fila.codigo}`,
            titular: 'Tu repuesto sigue en bodega',
            mensaje: `Hola, ${fila.nombre}. Todavía tenemos ${fila.existencias === 1 ? 'la última unidad' : `${fila.existencias} unidades`} de ${fila.producto} en bodega, listas para entrega. Tu cotización por ${total} sigue vigente.`,
            renglones: [`Total: ${total}. Vigente hasta el ${vence}`],
          },
    );
  }

  /** La oferta baja el precio un porcentaje fijo sin cruzar el margen mínimo. Si no hay espacio, no se envía. */
  function ofrecer(fila: Candidata, ahora: Date): boolean {
    const descuento = parametro('oferta_recuperacion_pct', 5);
    const minimo = tarifas.precioMinimo(fila.costo_promedio_cop);
    const unitario = Math.max(minimo, Math.round((fila.precio_unitario_cop * (1 - descuento / 100)) / 100) * 100);
    if (unitario >= fila.precio_unitario_cop) return false;

    const total = unitario * fila.cantidad;
    const vigenteHasta = new Date(ahora.getTime() + parametro('vigencia_cotizacion_horas', 48) * 3_600_000);
    const vence = fechaLarga.format(vigenteHasta);
    enviar(
      fila,
      { tipo: 'oferta', unitario, total, vigenteHasta },
      {
        asunto: `Mejoramos el precio de tu cotización ${fila.codigo}`,
        titular: 'Revisamos tu precio',
        mensaje: `Hola, ${fila.nombre}. Sabemos que el precio pesó en tu decisión. Revisamos la cotización de ${fila.cantidad} × ${fila.producto} y podemos dejártela en $${pesos.format(total)}, antes $${pesos.format(fila.total_cop)}.`,
        renglones: [`Nuevo precio unitario: $${pesos.format(unitario)}. Nuevo total: $${pesos.format(total)}.`, `Oferta válida hasta el ${vence}`],
      },
    );
    return true;
  }

  function encuestar(fila: Candidata): void {
    const meses = parametro(`recompra_meses_${sinTildes(fila.categoria)}`, 12);
    const recompra = new Date(fila.cerrada_en as string);
    recompra.setUTCMonth(recompra.getUTCMonth() + meses);
    const fechaRecompra = recompra.toISOString().slice(0, 10);
    enviar(
      fila,
      { tipo: 'encuesta', fechaRecompra },
      {
        asunto: `¿Cómo te fue con tu compra ${fila.codigo}?`,
        titular: '¿Cómo te fue con tu compra?',
        mensaje: `Hola, ${fila.nombre}. Gracias por comprar ${fila.producto} en Carsystem. Cuéntanos en un minuto cómo te fue: con eso mejoramos. Por el uso típico, el próximo cambio sería hacia ${mesDeRecompra(fechaRecompra)}.`,
        renglones: [`Próximo cambio sugerido: ${mesDeRecompra(fechaRecompra)}.`],
      },
    );
  }

  /** Una pasada del motor. La llama el reloj local o la tarea programada de la nube. */
  function procesar(): ResultadoSeguimiento {
    const ahora = reloj();
    const corte = { limite: new Date(ahora.getTime() - config.seguimientoMinutos * 60_000).toISOString() };
    const resultado: ResultadoSeguimiento = { recordatorios: 0, ofertas: 0, encuestas: 0 };

    // A y B se alternan: las dos versiones reciben la misma cantidad de envíos.
    let enviados = (contarRecordatorios.get() as { total: number }).total;
    for (const fila of paraRecordatorio.all({ ...corte, ahora: ahora.toISOString() }) as Candidata[]) {
      recordar(fila, enviados % 2 === 0 ? 'A' : 'B');
      enviados += 1;
      resultado.recordatorios += 1;
    }
    for (const fila of paraOferta.all(corte) as Candidata[]) {
      if (ofrecer(fila, ahora)) resultado.ofertas += 1;
    }
    for (const fila of paraEncuesta.all(corte) as Candidata[]) {
      encuestar(fila);
      resultado.encuestas += 1;
    }
    return resultado;
  }

  function buscarBaja(token: string) {
    const fila = porToken.get(token) as { codigo: string; correo: string; baja_en: string | null } | undefined;
    if (!fila) throw new ErrorHttp(404, 'enlace_no_valido', 'Este enlace de baja no es válido.');
    return fila;
  }

  return {
    procesar,

    estadoBaja(token: string): EstadoBaja {
      const fila = buscarBaja(token);
      return { correo: ocultarCorreo(fila.correo), deBaja: fila.baja_en !== null };
    },

    /** La baja vale para todas las cotizaciones de ese correo. Repetirla no cambia nada. */
    darDeBaja(token: string): EstadoBaja {
      const fila = buscarBaja(token);
      if (fila.baja_en === null) {
        db.transaction(() => {
          marcarBaja.run(reloj().toISOString(), fila.correo);
          auditoria.registrar({
            usuario: null,
            actor: 'cliente',
            accion: 'baja_seguimiento',
            entidad: 'cotizacion',
            entidadId: fila.codigo,
            antes: { seguimiento: 'autorizado' },
            despues: { seguimiento: 'de baja' },
          });
        })();
      }
      return { correo: ocultarCorreo(fila.correo), deBaja: true };
    },

    /** El cliente acepta la oferta: nace una cotización nueva con ese precio, lista para cerrar. */
    aceptarOferta(codigo: string, inicio: number): string {
      const oferta = ofertaDe.get(codigo) as
        | {
            id: number;
            precio_unitario_cop: number;
            total_cop: number;
            vigente_hasta: string;
            aceptada_en: string | null;
            cotizacion_id: number;
            nombre: string;
            correo: string;
            sku: string;
            producto: string;
            cantidad: number;
            precio_lista_cop: number;
            existencias: number;
          }
        | undefined;
      if (!oferta) throw new ErrorHttp(404, 'sin_oferta', 'Esta cotización no tiene una oferta.');
      if (oferta.aceptada_en) throw new ErrorHttp(409, 'oferta_aceptada', 'Ya aceptaste esta oferta.');
      const ahora = reloj();
      if (new Date(oferta.vigente_hasta) <= ahora) {
        throw new ErrorHttp(409, 'oferta_vencida', 'Esta oferta ya venció. Cotiza de nuevo en el catálogo y te damos el precio de hoy.');
      }
      if (oferta.existencias < oferta.cantidad) {
        throw new ErrorHttp(409, 'sin_existencias', 'Ya no tenemos esa cantidad en bodega. Cotiza de nuevo y un asesor te responde.');
      }

      const nuevo = db.transaction((): { id: number; codigo: string } => {
        const { changes } = aceptar.run(ahora.toISOString(), oferta.id);
        if (changes === 0) throw new ErrorHttp(409, 'oferta_aceptada', 'Ya aceptaste esta oferta.');
        for (let intento = 0; intento < 5; intento += 1) {
          const codigoNuevo = nuevoCodigo();
          if (existeCodigo.get(codigoNuevo)) continue;
          const segundos = Math.max(0.001, Math.round(performance.now() - inicio) / 1000);
          const { lastInsertRowid } = derivar.run({
            id: oferta.cotizacion_id,
            codigo: codigoNuevo,
            ahora: ahora.toISOString(),
            unitario: oferta.precio_unitario_cop,
            total: oferta.total_cop,
            descuentoPct: Math.round((1 - oferta.precio_unitario_cop / oferta.precio_lista_cop) * 1000) / 10,
            reglas: JSON.stringify([
              { codigo: 'RECUPERACION', nombre: 'Oferta de recuperación', descuentoPct: parametro('oferta_recuperacion_pct', 5) },
            ]),
            vigenteHasta: oferta.vigente_hasta,
            respondidaEn: new Date(ahora.getTime() + segundos * 1000).toISOString(),
            segundos,
            token: nuevoTokenBaja(),
          });
          auditoria.registrar({
            usuario: null,
            actor: 'cliente',
            accion: 'aceptar_oferta',
            entidad: 'cotizacion',
            entidadId: codigoNuevo,
            antes: { origen: codigo },
            despues: { estado: 'respondida', total: oferta.total_cop },
          });
          return { id: Number(lastInsertRowid), codigo: codigoNuevo };
        }
        throw new ErrorHttp(503, 'sin_codigo', 'No pudimos registrar la oferta. Intenta de nuevo.');
      })();

      const vigenteHasta = new Date(oferta.vigente_hasta);
      mensajes.registrar({
        cotizacionId: nuevo.id,
        tipo: 'cotizacion',
        destinatario: oferta.correo,
        asunto: `Tu oferta quedó lista: cotización ${nuevo.codigo}`,
        cuerpo: [
          `Hola, ${oferta.nombre}.`,
          `Aceptaste la oferta por ${oferta.cantidad} × ${oferta.producto} (${oferta.sku}).`,
          `Precio unitario: $${pesos.format(oferta.precio_unitario_cop)}. Total: $${pesos.format(oferta.total_cop)}.`,
          `El precio se mantiene hasta el ${fechaLarga.format(vigenteHasta)}.`,
          `Consulta tu cotización: ${config.urlApp}/cotizacion/${nuevo.codigo}`,
        ].join('\n'),
        plantilla: {
          plantilla: 'cotizacion',
          titular: 'Tu oferta quedó lista',
          mensaje: `Hola, ${oferta.nombre}. Aceptaste la oferta y te apartamos el precio. Un asesor te contacta para coordinar el pago y la entrega.`,
          nombre: oferta.nombre,
          codigo: nuevo.codigo,
          producto: oferta.producto,
          sku: oferta.sku,
          cantidad: oferta.cantidad,
          precioUnitario: oferta.precio_unitario_cop,
          total: oferta.total_cop,
          vigenteHasta,
        },
      });
      return nuevo.codigo;
    },

    responderEncuesta(codigo: string, respuesta: RespuestaEncuesta): void {
      const encuesta = encuestaDe.get(codigo) as { id: number; respondida_en: string | null } | undefined;
      if (!encuesta) throw new ErrorHttp(404, 'sin_encuesta', 'Esta cotización no tiene una encuesta pendiente.');
      const { changes } = guardarEncuesta.run({
        id: encuesta.id,
        calificacion: respuesta.calificacion,
        comentario: respuesta.comentario || null,
        respondidaEn: reloj().toISOString(),
      });
      if (changes === 0) throw new ErrorHttp(409, 'encuesta_respondida', 'Ya recibimos tu respuesta. Gracias.');
    },
  };
}

export type ServicioSeguimiento = ReturnType<typeof crearServicioSeguimiento>;
