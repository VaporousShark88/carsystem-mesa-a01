import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';

// Todo mensaje que la API decide enviar queda registrado en la tabla mensajes.
// Si hay webhook de Make configurado, Make lo entrega; si no, queda como evidencia sin enviarse.

export type TipoMensaje = 'cotizacion' | 'aviso_asesor' | 'recordatorio' | 'oferta' | 'encuesta';

export interface MensajeNuevo {
  cotizacionId: number;
  tipo: TipoMensaje;
  destinatario: string;
  asunto: string;
  cuerpo: string;
  /** Datos estructurados para que Make arme la plantilla. */
  datos: Record<string, unknown>;
}

export function crearServicioMensajes(db: BaseDatos, config: Config, reloj: () => Date) {
  const insertar = db.prepare(`
    INSERT INTO mensajes (cotizacion_id, tipo, destinatario, asunto, cuerpo, estado, creado_en)
    VALUES (@cotizacionId, @tipo, @destinatario, @asunto, @cuerpo, @estado, @creadoEn)
  `);
  const marcar = db.prepare(`
    UPDATE mensajes SET estado = @estado, enviado_en = @enviadoEn, detalle = @detalle WHERE id = @id
  `);

  function webhookPara(tipo: TipoMensaje): string | null {
    return tipo === 'cotizacion' || tipo === 'aviso_asesor' ? config.make.cotizacion : config.make.seguimiento;
  }

  async function entregar(id: number, url: string, mensaje: MensajeNuevo): Promise<void> {
    try {
      const respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: mensaje.tipo,
          destinatario: mensaje.destinatario,
          asunto: mensaje.asunto,
          cuerpo: mensaje.cuerpo,
          ...mensaje.datos,
        }),
        signal: AbortSignal.timeout(8000),
      });
      marcar.run({
        id,
        estado: respuesta.ok ? 'enviado' : 'fallido',
        enviadoEn: respuesta.ok ? reloj().toISOString() : null,
        detalle: respuesta.ok ? null : `Make respondió ${respuesta.status}`,
      });
    } catch (error) {
      marcar.run({
        id,
        estado: 'fallido',
        enviadoEn: null,
        detalle: error instanceof Error ? error.message.slice(0, 200) : 'Error desconocido',
      });
    }
  }

  return {
    /** Registra el mensaje y lo entrega a Make sin detener la respuesta al cliente. */
    registrar(mensaje: MensajeNuevo): number {
      const url = webhookPara(mensaje.tipo);
      const { lastInsertRowid } = insertar.run({
        cotizacionId: mensaje.cotizacionId,
        tipo: mensaje.tipo,
        destinatario: mensaje.destinatario,
        asunto: mensaje.asunto,
        cuerpo: mensaje.cuerpo,
        estado: url ? 'pendiente' : 'sin_webhook',
        creadoEn: reloj().toISOString(),
      });
      const id = Number(lastInsertRowid);
      if (url) void entregar(id, url, mensaje);
      return id;
    },
  };
}

export type ServicioMensajes = ReturnType<typeof crearServicioMensajes>;
