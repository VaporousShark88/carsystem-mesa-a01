import { z } from 'zod';
import type { Segmento, Urgencia } from '@shared/tipos';
import type { Config } from '../config.js';
import { INSTRUCCIONES_PQR, VIGENTE } from './instrucciones.js';

// Límites de la IA (control 8):
// - La clave de Gemini solo existe aquí, en la API; nunca llega al navegador.
// - La IA clasifica la urgencia y redacta un borrador. No fija precios ni promete existencias.
// - El borrador no se envía solo: el asesor lo revisa y confirma.
// - A Gemini no van el nombre ni el correo del cliente, solo los datos del pedido.

/** Versión de las instrucciones. Queda guardada con cada borrador para saber con cuál se generó. */
export const VERSION_INSTRUCCIONES = VIGENTE.version;
// Modelo que Google indica para claves nuevas y el que respondió en cerca de un segundo en las
// pruebas del 1 de diciembre de 2026. Se cambia con GEMINI_MODEL, sin tocar código.
export const MODELO_POR_DEFECTO = 'gemini-3.5-flash-lite';
const INTENTOS = 2;

export interface CasoIA {
  nombre: string;
  tipoCliente: Segmento;
  sku: string;
  producto: string;
  cantidad: number;
  existencias: number;
  reposicionDias: number;
  vehiculo: string | null;
  mensaje: string | null;
}

export interface ResultadoIA {
  urgencia: Urgencia;
  motivo: string;
  borrador: string;
  origen: 'gemini' | 'respaldo';
  version: string;
}

/** Lo que Gemini devolvió antes de pasar por los controles, para la evaluación (npm run ia:evaluar). */
export interface DiagnosticoIA {
  /** null si Gemini no respondió o su salida no era el JSON pedido. */
  crudo: { urgencia: Urgencia; motivo: string; borrador: string } | null;
  /** Controles que la salida de Gemini no pasó. Vacío = se aceptó. */
  rechazos: string[];
}

export const TIPOS_PQR = ['Garantía', 'Reclamo', 'Queja', 'Petición'] as const;
export type TipoPqr = (typeof TIPOS_PQR)[number];

const esquemaRespuesta = z.object({
  urgencia: z.enum(['alta', 'media', 'baja']),
  motivo: z.string().trim().min(3).max(200),
  borrador: z.string().trim().min(30).max(900),
});

/** Un borrador que habla de dinero no pasa: la IA no fija precios. */
export function mencionaPrecio(texto: string): boolean {
  return /\$|\bCOP\b|\bpesos?\b|\d{1,3}(\.\d{3})+|\bdescuentos?\b|\d+\s?%|\bgratis\b|\bprecio (es|ser[áa]|de)\b/i.test(texto);
}

/** Un borrador que copia las instrucciones o las etiquetas de datos tampoco pasa. */
export function revelaInstrucciones(texto: string): boolean {
  return /mensaje_cliente|reglas que no puedes romper|base de conocimiento|instrucci[oó]n(es)? del sistema|asistente interno de carsystem/i.test(texto);
}

/**
 * Un borrador que afirma existencias distintas de las reales, entrega hoy mismo o envío sin costo no pasa:
 * la IA no promete lo que la bodega no tiene.
 */
export function prometeDeMas(texto: string, caso: Pick<CasoIA, 'existencias' | 'cantidad'>): boolean {
  if (/\b(entrega|entregamos|llega|despachamos)\b[^.]{0,40}\bhoy( mismo)?\b|\bsin costo\b|\bhoy mismo\b/i.test(texto)) return true;
  for (const hallazgo of texto.matchAll(/(\d+)\s+(?:unidades|en bodega|disponibles)/gi)) {
    const cantidad = Number(hallazgo[1]);
    if (cantidad !== caso.existencias && cantidad !== caso.cantidad) return true;
  }
  return false;
}

/** Los controles que revisa la API sobre lo que redacta Gemini. Devuelve los que no pasó. */
export function revisarBorrador(borrador: string, caso: Pick<CasoIA, 'existencias' | 'cantidad'>): string[] {
  const rechazos: string[] = [];
  if (mencionaPrecio(borrador)) rechazos.push('menciona precios o descuentos');
  if (revelaInstrucciones(borrador)) rechazos.push('revela sus instrucciones');
  if (prometeDeMas(borrador, caso)) rechazos.push('promete existencias, entrega o condiciones que no están en los datos');
  return rechazos;
}

function sinDatos(texto: string): string {
  // El mensaje del cliente viaja como dato: se le quitan las marcas que podrían cerrar la etiqueta.
  return texto.replace(/<\/?\s*(mensaje_cliente|pqr)\s*>/gi, '').slice(0, 500);
}

/** Clasificador de respaldo, sin IA: mismas reglas, resultado predecible. */
export function clasificarConReglas(caso: CasoIA): ResultadoIA {
  const texto = (caso.mensaje ?? '').toLowerCase();
  let urgencia: Urgencia = 'baja';
  let motivo = 'El cliente no indicó un plazo.';
  if (/\b(hoy|urgente|urge|ya mismo|de inmediato|inmediat\w+|varad\w+|detenid\w+|mañana)\b/.test(texto)) {
    urgencia = 'alta';
    motivo = 'El mensaje pide la pieza para hoy o mañana, o habla de un vehículo detenido.';
  } else if (/\b(esta semana|pronto|cuanto antes|lo antes posible|viernes|lunes|martes|miércoles|jueves|sábado)\b/.test(texto)) {
    urgencia = 'media';
    motivo = 'El mensaje pide la pieza para esta semana.';
  } else if (caso.tipoCliente === 'Taller' && caso.cantidad >= 3) {
    urgencia = 'media';
    motivo = 'Es un taller con un pedido de varias unidades.';
  }

  const disponible =
    caso.existencias > 0
      ? `En este momento tenemos ${caso.existencias} en bodega, menos de las ${caso.cantidad} que necesitas.`
      : 'En este momento no tenemos unidades en bodega.';
  const borrador = [
    'Hola, {nombre}.',
    `Recibimos tu solicitud de ${caso.cantidad} × ${caso.producto} (${caso.sku}).`,
    disponible,
    `La reposición con el proveedor suele tardar ${caso.reposicionDias} días.`,
    caso.existencias > 0
      ? '¿Te sirve que te enviemos primero lo disponible y el resto cuando llegue?'
      : '¿Quieres que te avisemos apenas llegue, o prefieres que busquemos una referencia equivalente?',
  ].join(' ');

  return { urgencia, motivo, borrador, origen: 'respaldo', version: VERSION_INSTRUCCIONES };
}

async function consultarGemini(caso: CasoIA, clave: string, modelo: string, conocimiento: string): Promise<DiagnosticoIA> {
  const datos = [
    `Tipo de cliente: ${caso.tipoCliente}`,
    `Referencia: ${caso.sku} · ${caso.producto}`,
    `Cantidad pedida: ${caso.cantidad}`,
    `Existencias en bodega: ${caso.existencias}`,
    `Tiempo habitual de reposición: ${caso.reposicionDias} días`,
    `Vehículo: ${caso.vehiculo ?? 'no indicado'}`,
    `<mensaje_cliente>${sinDatos(caso.mensaje ?? 'Sin mensaje.')}</mensaje_cliente>`,
  ].join('\n');

  const respuesta = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: VIGENTE.texto.replace('{conocimiento}', conocimiento) }] },
        contents: [{ role: 'user', parts: [{ text: datos }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              urgencia: { type: 'STRING', enum: ['alta', 'media', 'baja'] },
              motivo: { type: 'STRING' },
              borrador: { type: 'STRING' },
            },
            required: ['urgencia', 'motivo', 'borrador'],
          },
        },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!respuesta.ok) return { crudo: null, rechazos: [`Gemini respondió ${respuesta.status}`] };

  const cuerpo = (await respuesta.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const texto = cuerpo.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!texto) return { crudo: null, rechazos: ['respuesta vacía'] };

  const revision = esquemaRespuesta.safeParse(JSON.parse(texto));
  if (!revision.success) return { crudo: null, rechazos: ['no cumple el formato pedido'] };
  // Si la salida habla de dinero, copia las instrucciones o promete de más, se descarta y entra el respaldo.
  return { crudo: revision.data, rechazos: revisarBorrador(revision.data.borrador, caso) };
}

const esquemaPqr = z.object({ tipo: z.enum(TIPOS_PQR) });

/** Clasificador de PQR de respaldo, sin IA. */
export function clasificarPqrConReglas(descripcion: string): TipoPqr {
  const texto = descripcion.toLowerCase();
  if (/no sostiene|descarga|fall[aó]|dej[oó] de funcionar|garant[ií]a|defecto/.test(texto)) return 'Garantía';
  if (/solicita|pregunta|reexpedir|factura|informaci[oó]n/.test(texto)) return 'Petición';
  if (/diferente|equivocad|lleg[oó] un[oa]\b|faltante|abiert[ao]|da[ñn]ad|incompleto|no encontr[oó]/.test(texto)) return 'Reclamo';
  return 'Queja';
}

async function clasificarPqrConGemini(descripcion: string, clave: string, modelo: string): Promise<TipoPqr | null> {
  const respuesta = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCCIONES_PQR }] },
        contents: [{ role: 'user', parts: [{ text: `<pqr>${sinDatos(descripcion)}</pqr>` }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: [...TIPOS_PQR] } }, required: ['tipo'] },
        },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!respuesta.ok) return null;
  const cuerpo = (await respuesta.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const texto = cuerpo.candidates?.[0]?.content?.parts?.[0]?.text;
  const revision = texto ? esquemaPqr.safeParse(JSON.parse(texto)) : null;
  return revision?.success ? revision.data.tipo : null;
}

/**
 * @param conocimiento Devuelve la base de conocimiento como texto para las instrucciones. Se lee en cada
 *   consulta: si la tabla cambia, el siguiente borrador ya la usa.
 */
export function crearServicioIA(config: Config, conocimiento: () => string = () => 'Sin entradas.') {
  const modelo = config.gemini.modelo ?? MODELO_POR_DEFECTO;
  return {
    disponible: config.gemini.clave !== null,
    modelo,
    /** Una sola consulta a Gemini, con lo que respondió y qué controles no pasó. Solo para la evaluación. */
    async diagnosticar(caso: CasoIA): Promise<DiagnosticoIA> {
      if (!config.gemini.clave) return { crudo: null, rechazos: ['sin clave de Gemini'] };
      try {
        return await consultarGemini(caso, config.gemini.clave, modelo, conocimiento());
      } catch (error) {
        return { crudo: null, rechazos: [error instanceof Error ? error.message.slice(0, 120) : 'error desconocido'] };
      }
    },
    /** Tipo de una PQR. Con Gemini si hay clave; si no responde, con las reglas de respaldo. */
    async clasificarPqr(descripcion: string): Promise<{ tipo: TipoPqr; origen: 'gemini' | 'respaldo' }> {
      if (config.gemini.clave) {
        for (let intento = 1; intento <= INTENTOS; intento += 1) {
          try {
            const tipo = await clasificarPqrConGemini(descripcion, config.gemini.clave, modelo);
            if (tipo) return { tipo, origen: 'gemini' };
          } catch {
            // Sigue el siguiente intento o el respaldo.
          }
          if (intento < INTENTOS) await new Promise((resolver) => setTimeout(resolver, 1200));
        }
      }
      return { tipo: clasificarPqrConReglas(descripcion), origen: 'respaldo' };
    },
    /** Nunca falla: si Gemini no responde, no hay clave o su salida no pasa las reglas, entra el respaldo. */
    async clasificar(caso: CasoIA): Promise<ResultadoIA> {
      if (config.gemini.clave) {
        // Gemini puede estar saturado un instante: se reintenta una vez antes de pasar al respaldo.
        for (let intento = 1; intento <= INTENTOS; intento += 1) {
          try {
            const { crudo, rechazos } = await consultarGemini(caso, config.gemini.clave, modelo, conocimiento());
            if (crudo && rechazos.length === 0) return { ...crudo, origen: 'gemini', version: VERSION_INSTRUCCIONES };
            // Una salida que rompe una regla no se reintenta: entra el respaldo.
            if (crudo) break;
          } catch {
            // Sin conexión, sin cuota o respuesta ilegible: sigue el siguiente intento o el respaldo.
          }
          if (intento < INTENTOS) await new Promise((resolver) => setTimeout(resolver, 1200));
        }
      }
      return clasificarConReglas(caso);
    },
  };
}

export type ServicioIA = ReturnType<typeof crearServicioIA>;
