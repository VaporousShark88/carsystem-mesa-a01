import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';

// Todo mensaje que la API decide enviar queda registrado en la tabla mensajes.
// La API decide a quién, cuándo y con qué datos; Make elige la plantilla y entrega el correo.
// Si no hay webhook configurado, el mensaje queda como evidencia sin enviarse.

export type TipoMensaje = 'cotizacion' | 'aviso_asesor' | 'recordatorio' | 'oferta' | 'encuesta';

/** Las plantillas que existen en el escenario de Make (make/generar.mjs). */
export type Plantilla = 'cotizacion' | 'en_revision' | 'aviso_asesor' | 'recordatorio' | 'oferta' | 'encuesta';

/** Los datos con los que Make llena la plantilla. Van en limpio: escapar es tarea de este servicio. */
export interface DatosPlantilla {
  plantilla: Plantilla;
  titular: string;
  mensaje: string;
  nombre: string;
  codigo: string;
  producto: string;
  sku: string;
  cantidad: number;
  precioUnitario?: number;
  total?: number;
  vigenteHasta?: Date;
  segmento?: string;
  existencias?: number;
  enlaceBaja?: string;
  version?: 'A' | 'B';
  fechaRecompra?: string;
}

export interface MensajeNuevo {
  cotizacionId: number;
  tipo: TipoMensaje;
  destinatario: string;
  asunto: string;
  /** Versión en texto plano: es la que queda en la base como evidencia. */
  cuerpo: string;
  plantilla: DatosPlantilla;
}

const pesos = new Intl.NumberFormat('es-CO');
const fechaLarga = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' });

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Las plantillas de Make son HTML: nada de lo que escribe un cliente o un asesor llega como marcado. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (caracter) => ENTIDADES[caracter] as string);
}

const dinero = (valor: number | undefined): string => (valor === undefined ? '' : `$${pesos.format(valor)}`);

/** El cuerpo que recibe el webhook: los mismos campos que declara el escenario de Make. */
export function camposParaMake(mensaje: MensajeNuevo, urlApp: string): Record<string, string | number> {
  const datos = mensaje.plantilla;
  return {
    plantilla: datos.plantilla,
    tipo: mensaje.tipo,
    destinatario: mensaje.destinatario,
    asunto: mensaje.asunto,
    titular: escaparHtml(datos.titular),
    mensaje: escaparHtml(datos.mensaje).replace(/\r?\n/g, '<br>'),
    nombre: escaparHtml(datos.nombre),
    codigo: datos.codigo,
    enlace: `${urlApp}/cotizacion/${datos.codigo}`,
    enlace_baja: datos.enlaceBaja ?? '',
    enlace_bandeja: `${urlApp}/app/bandeja`,
    producto: escaparHtml(datos.producto),
    sku: datos.sku,
    cantidad: datos.cantidad,
    precio_unitario: dinero(datos.precioUnitario),
    total: dinero(datos.total),
    vigencia: datos.vigenteHasta ? fechaLarga.format(datos.vigenteHasta) : '',
    segmento: datos.segmento ?? '',
    existencias: datos.existencias ?? '',
    version: datos.version ?? '',
    fecha_recompra: datos.fechaRecompra ?? '',
  };
}

export function crearServicioMensajes(
  db: BaseDatos,
  config: Config,
  reloj: () => Date,
  enSegundoPlano: (tarea: Promise<unknown>) => void = (tarea) => void tarea,
) {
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
        headers: {
          'Content-Type': 'application/json',
          // Si el webhook de Make exige clave, viaja en la cabecera que Make revisa.
          ...(config.make.clave ? { 'x-make-apikey': config.make.clave } : {}),
        },
        body: JSON.stringify(camposParaMake(mensaje, config.urlApp)),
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

  const tokenDeBaja = db.prepare('SELECT baja_token FROM cotizaciones WHERE id = ?');

  /**
   * Todo correo al cliente lleva su enlace de baja, no solo los de seguimiento. El aviso al asesor
   * es interno: va al equipo, no a un cliente.
   */
  function conEnlaceDeBaja(mensaje: MensajeNuevo): MensajeNuevo {
    if (mensaje.tipo === 'aviso_asesor' || mensaje.plantilla.enlaceBaja) return mensaje;
    const fila = tokenDeBaja.get(mensaje.cotizacionId) as { baja_token: string } | undefined;
    if (!fila) return mensaje;
    const enlaceBaja = `${config.urlApp}/baja/${fila.baja_token}`;
    return {
      ...mensaje,
      cuerpo: `${mensaje.cuerpo}\nPara no recibir más mensajes: ${enlaceBaja}`,
      plantilla: { ...mensaje.plantilla, enlaceBaja },
    };
  }

  return {
    /** Registra el mensaje y lo entrega a Make sin detener la respuesta al cliente. */
    registrar(nuevo: MensajeNuevo): number {
      const mensaje = conEnlaceDeBaja(nuevo);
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
      if (url) enSegundoPlano(entregar(id, url, mensaje));
      return id;
    },
  };
}

export type ServicioMensajes = ReturnType<typeof crearServicioMensajes>;
