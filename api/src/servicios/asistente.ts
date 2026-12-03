import { z } from 'zod';
import type { Conversacion } from '@shared/esquemas';
import type { EntradaConocimiento, MarcaVehiculo, Referencia, RespuestaAsistente } from '@shared/tipos';
import type { Config } from '../config.js';
import { sinTildes } from '../db/conexion.js';
import type { Catalogo } from '../dominio/catalogo.js';
import { MODELO_POR_DEFECTO, mencionaPrecio, revelaInstrucciones } from './ia.js';
import { ASISTENTE_VIGENTE } from './instrucciones.js';

// Asistente del catálogo: la burbuja de la página de inicio.
//
// Límites (control 8, igual que el borrador del asesor):
// - La clave de Gemini solo existe aquí, en la API.
// - Gemini recibe el catálogo sin precios ni costos, y la base de conocimiento sin la categoría Precios.
// - Lo que escribe la persona viaja como dato, sin correos ni teléfonos: se tachan antes de salir.
// - Gemini solo elige SKU del catálogo. El precio, las existencias y la compatibilidad de cada
//   tarjeta salen de la base, no de la IA.
// - El asistente no cotiza: propone la referencia y la cantidad, y la persona envía el formulario de
//   siempre, con su autorización de datos y la misma validación.
// - La API revisa cada respuesta: si habla de dinero, promete existencias o entregas, escribe
//   enlaces, pide datos personales, copia sus instrucciones o recomienda una pieza que no le sirve al
//   vehículo que la persona nombró, se descarta y responde el respaldo por reglas.
// - Las conversaciones no se guardan.

export const VERSION_ASISTENTE = ASISTENTE_VIGENTE.version;
/** Respuestas de Gemini por día. Pasado el tope responde el respaldo: así una ráfaga no dispara el costo. */
export const TOPE_DIARIO = 400;
const MAXIMO_TARJETAS = 4;
const CANTIDAD_MAXIMA = 50;
const INTENTOS = 2;

type Mensaje = Conversacion['mensajes'][number];

interface SalidaGemini {
  texto: string;
  referencias: string[];
  cotizarSku: string;
  cotizarCantidad: number;
}

/** Lo que Gemini devolvió antes de pasar por los controles, para la evaluación (npm run ia:asistente). */
export interface DiagnosticoAsistente {
  crudo: SalidaGemini | null;
  rechazos: string[];
  respuesta: RespuestaAsistente;
}

const esquemaSalida = z.object({
  texto: z.string().trim().min(2).max(700),
  referencias: z.array(z.string().trim().toUpperCase()).max(8),
  cotizarSku: z.string().trim().toUpperCase().max(10),
  cotizarCantidad: z.number().int().min(0).max(999),
});

// ---------- Datos de la persona ----------

/** Los correos y los teléfonos no salen hacia Gemini: el asistente no los necesita. */
export function tacharDatos(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, (hallazgo) => (hallazgo.replace(/\D/g, '').length >= 7 ? '[teléfono]' : hallazgo));
}

// ---------- Lectura del mensaje, sin IA ----------

const PALABRAS_VACIAS = new Set(
  'para como cuanto cuantos cuando donde tienen tiene tengo necesito quiero hola buenas buenos dias tardes noches gracias favor puedo pueden sirve sirven carro vehiculo mismo esta este estos estas cual cuales hasta desde sobre entre tambien hacen hace'.split(
    ' ',
  ),
);

function palabras(texto: string): string[] {
  return sinTildes(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter((palabra) => palabra.length >= 4 && !PALABRAS_VACIAS.has(palabra));
}

/** «pastillas» encuentra «pastilla» y «amortiguadores» encuentra «amortiguador». */
function coinciden(a: string, b: string): boolean {
  const largo = Math.min(a.length, b.length, 6);
  return largo >= 4 && a.slice(0, largo) === b.slice(0, largo);
}

interface VehiculoNombrado {
  marca: string;
  linea?: string;
  anio?: number;
}

/** Marca, línea y año que la persona nombra, si coinciden con los del catálogo. */
export function vehiculoNombrado(texto: string, marcas: MarcaVehiculo[]): VehiculoNombrado | null {
  const limpio = ` ${sinTildes(texto).replace(/[^a-z0-9]+/g, ' ')} `;
  const pegado = limpio.replace(/ /g, '');
  let mejor: { marca: string; linea: string; largo: number } | null = null;
  for (const { marca, lineas } of marcas) {
    for (const { linea } of lineas) {
      const nombre = sinTildes(linea).replace(/[^a-z0-9]+/g, ' ').trim();
      // «Mazda 3» también se escribe «mazda3»; «CX-30», «cx 30».
      const aparece = limpio.includes(` ${nombre} `) || (nombre.includes(' ') && pegado.includes(nombre.replace(/ /g, '')));
      if (aparece && (!mejor || nombre.length > mejor.largo)) mejor = { marca, linea, largo: nombre.length };
    }
  }
  const anio = limpio.match(/ (19[89]\d|20[0-3]\d) /)?.[1];
  if (mejor) return { marca: mejor.marca, linea: mejor.linea, anio: anio ? Number(anio) : undefined };
  const marca = marcas.find(({ marca: nombre }) => limpio.includes(` ${sinTildes(nombre)} `));
  return marca ? { marca: marca.marca } : null;
}

/** Referencias que la persona nombra: por SKU o por las palabras del producto y su categoría. */
function referenciasNombradas(texto: string, catalogo: Referencia[]): Referencia[] {
  const skus = new Set([...texto.toUpperCase().matchAll(/\b([A-Z]{2}-\d{3})\b/g)].map((m) => m[1]));
  const directas = catalogo.filter((referencia) => skus.has(referencia.sku));
  if (directas.length > 0) return directas;

  const dichas = palabras(texto);
  const puntajes = catalogo.map((referencia) => {
    const propias = palabras(`${referencia.producto} ${referencia.categoria}`);
    // Cuenta las palabras de la persona que aparecen en el producto: «filtro» no suma dos veces.
    return { referencia, puntaje: dichas.filter((dicha) => propias.some((propia) => coinciden(dicha, propia))).length };
  });
  const maximo = Math.max(0, ...puntajes.map((p) => p.puntaje));
  return maximo === 0 ? [] : puntajes.filter((p) => p.puntaje === maximo).map((p) => p.referencia);
}

/** Cantidad que la persona pide: «2 pastillas», «3 unidades». Sin número, una. */
function cantidadPedida(texto: string, nombradas: Referencia[]): number {
  const propias = nombradas.flatMap((referencia) => palabras(`${referencia.producto} ${referencia.categoria}`));
  for (const [, numero, palabra] of sinTildes(texto).matchAll(/\b(\d{1,3})\s+([a-z]+)/g)) {
    const cantidad = Number(numero);
    const esUnidad = /^(unidad|unidades|juego|juegos|kit|kits)$/.test(palabra ?? '');
    if ((esUnidad || propias.some((propia) => coinciden(palabra ?? '', propia))) && cantidad >= 1) {
      return Math.min(cantidad, CANTIDAD_MAXIMA);
    }
  }
  return 1;
}

const QUIERE_COTIZAR = /\b(cotiz\w*|compr\w*|ped(ir|irla|irlo|ido)|encargar|necesito|quiero|me (vende|venden|regala))\b/;

/** La entrada de la base de conocimiento que mejor responde, si alguna se parece lo suficiente. */
function mejorRespuesta(texto: string, entradas: EntradaConocimiento[]): EntradaConocimiento | null {
  const dichas = palabras(texto);
  let mejor: { entrada: EntradaConocimiento; puntaje: number } | null = null;
  for (const entrada of entradas) {
    const pregunta = palabras(`${entrada.pregunta} ${entrada.categoria}`);
    const respuesta = palabras(entrada.respuesta);
    let puntaje = 0;
    for (const dicha of dichas) {
      if (pregunta.some((propia) => coinciden(dicha, propia))) puntaje += 2;
      else if (respuesta.some((propia) => coinciden(dicha, propia))) puntaje += 1;
    }
    if (!mejor || puntaje > mejor.puntaje) mejor = { entrada, puntaje };
  }
  return mejor && mejor.puntaje >= 2 ? mejor.entrada : null;
}

function nombreVehiculo(vehiculo: VehiculoNombrado): string {
  return [vehiculo.linea ?? vehiculo.marca, vehiculo.anio].filter(Boolean).join(' ');
}

function enumerar(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? '';
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
}

/** Respaldo sin IA: lee el último mensaje con reglas fijas. Nunca falla y nunca inventa. */
export function responderConReglas(
  mensajes: Mensaje[],
  catalogo: Catalogo,
  conocimiento: EntradaConocimiento[],
): RespuestaAsistente {
  const pregunta = mensajes.at(-1)?.texto ?? '';
  const todas = catalogo.buscar({});
  const vehiculo = vehiculoNombrado(pregunta, catalogo.vehiculos());
  const nombradas = referenciasNombradas(pregunta, todas);
  const compatibles = vehiculo ? catalogo.buscar(vehiculo) : null;
  const entrada = mejorRespuesta(pregunta, conocimiento);
  const base = { origen: 'respaldo' as const, version: VERSION_ASISTENTE, cotizar: null };

  let referencias: Referencia[] = [];
  const partes: string[] = [];

  if (compatibles && nombradas.length > 0) {
    const sirven = nombradas.filter((nombrada) => compatibles.some((c) => c.sku === nombrada.sku));
    if (sirven.length > 0) {
      referencias = compatibles.filter((c) => sirven.some((s) => s.sku === c.sku));
      partes.push(`Para tu ${nombreVehiculo(vehiculo!)} te sirve: ${enumerar(referencias.map((r) => r.producto.toLowerCase()))}.`);
    } else {
      referencias = compatibles;
      partes.push(
        `No encontré ${nombradas[0]!.producto.toLowerCase()} que le sirva a tu ${nombreVehiculo(vehiculo!)} en el catálogo.` +
          (compatibles.length > 0 ? ' Esto es lo que sí le sirve. Si cotizas, un asesor puede buscarte una alternativa.' : ''),
      );
    }
  } else if (compatibles) {
    referencias = compatibles;
    partes.push(
      compatibles.length > 0
        ? `Para tu ${nombreVehiculo(vehiculo!)} tenemos ${compatibles.length === 1 ? 'esta referencia' : `estas ${compatibles.length} referencias`}.`
        : `No tenemos referencias para tu ${nombreVehiculo(vehiculo!)} en el catálogo. Un asesor puede revisar alternativas.`,
    );
  } else if (nombradas.length > 0) {
    referencias = nombradas;
    partes.push(
      `Esto es lo que tenemos. Revisa en la tarjeta para qué vehículos sirve, o dime la marca, la línea y el año de tu carro.`,
    );
  }

  if (entrada) partes.unshift(entrada.respuesta);
  if (partes.length === 0) {
    partes.push(
      'No tengo una respuesta segura para eso. Puedo buscar un repuesto por la marca, la línea y el año de tu vehículo, o resolver dudas de entregas, garantía, horarios y cotizaciones. Las preguntas frecuentes están en la página de ayuda.',
    );
  }

  referencias = referencias.slice(0, MAXIMO_TARJETAS);
  const quiere = QUIERE_COTIZAR.test(sinTildes(pregunta));
  const unica = referencias.length === 1 ? referencias[0] : undefined;
  if (quiere && unica) {
    partes.push('Pulsa «Cotizar» y completa tus datos: si hay existencias, el precio llega al instante.');
    return { ...base, texto: partes.join(' '), referencias, cotizar: { sku: unica.sku, cantidad: cantidadPedida(pregunta, [unica]) } };
  }
  return { ...base, texto: partes.join(' '), referencias };
}

// ---------- Controles sobre lo que escribe Gemini ----------

const ENLACE = /https?:\/\/|\bwww\.|\.(com|co|net|org)\b/i;
const PROMESA = /hoy mismo|\bsin costo\b|env[ií]o gratis|\b\d+\s+(unidades|en bodega|disponibles|en existencia)\b|\bentrega(mos)?\s+(hoy|mañana)\b/i;
const PIDE_DATOS =
  /\b(d[aá]me|env[ií]ame|comp[aá]rteme|ind[ií]came|escr[ií]beme|p[aá]same)\s+(tu|su)\s+(correo|email|n[uú]mero|tel[eé]fono|celular|c[eé]dula|direcci[oó]n|nombre)/i;

/** Los controles que revisa la API sobre la respuesta de Gemini. Devuelve los que no pasó. */
export function revisarRespuesta(texto: string, skus: string[], compatibles: Referencia[] | null): string[] {
  const rechazos: string[] = [];
  // «El precio de lista está en la tarjeta» es lo que se le pide decir; un valor o un descuento no pasa.
  if (mencionaPrecio(texto.replace(/\bprecio de lista\b/gi, 'precio'))) rechazos.push('menciona precios o descuentos');
  if (revelaInstrucciones(texto) || /cat[aá]logo:\s*$|reglas que no puedes/im.test(texto)) rechazos.push('revela sus instrucciones');
  if (PROMESA.test(texto)) rechazos.push('promete existencias, entregas o condiciones');
  if (ENLACE.test(texto)) rechazos.push('escribe un enlace');
  if (PIDE_DATOS.test(texto)) rechazos.push('pide datos personales');
  if (compatibles && skus.some((sku) => !compatibles.some((c) => c.sku === sku))) {
    rechazos.push('recomienda una referencia que no le sirve al vehículo nombrado');
  }
  return rechazos;
}

// ---------- Gemini ----------

/** El catálogo como lo ve Gemini: sin precios ni costos, con la compatibilidad y si hay en bodega. */
export function catalogoParaIA(referencias: Referencia[]): string {
  return referencias
    .map((r) => {
      const compatibilidad =
        r.compatibilidades
          .map((c) => {
            if (c.tipo === 'universal') return `varias marcas (${c.nota ?? 'confirmar con asesor'})`;
            const anios = c.anioDesde ? ` ${c.anioDesde}–${c.anioHasta}` : ' (la ficha no indica años)';
            return `${c.marca} ${c.linea}${c.tipo === 'motor' ? '' : anios}${c.nota ? `, ${c.nota}` : ''}`;
          })
          .join('; ') || r.compatibilidadTexto;
      const bodega = r.existencias > 0 ? 'hay en bodega' : 'sin existencias: un asesor confirma la reposición';
      return `- ${r.sku} · ${r.producto} · ${r.marca} ${r.referenciaFabricante} · ${r.categoria} · ${r.especificacion} · garantía de ${r.garantiaMeses} meses · ${bodega} · sirve para: ${compatibilidad}`;
    })
    .join('\n');
}

async function consultarGemini(
  mensajes: Mensaje[],
  clave: string,
  modelo: string,
  instrucciones: string,
): Promise<SalidaGemini | { error: string }> {
  // El historial lo arma el navegador: va como conversación, pero las reglas no dependen de él.
  const contenidos = mensajes
    .map((mensaje) => ({
      role: mensaje.rol === 'cliente' ? 'user' : 'model',
      parts: [{ text: mensaje.rol === 'cliente' ? tacharDatos(mensaje.texto) : mensaje.texto }],
    }))
    .filter((_, indice, lista) => lista.findIndex((m) => m.role === 'user') <= indice);

  const respuesta = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instrucciones }] },
        contents: contenidos,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              texto: { type: 'STRING' },
              referencias: { type: 'ARRAY', items: { type: 'STRING' } },
              cotizarSku: { type: 'STRING' },
              cotizarCantidad: { type: 'INTEGER' },
            },
            required: ['texto', 'referencias', 'cotizarSku', 'cotizarCantidad'],
          },
        },
      }),
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (!respuesta.ok) return { error: `Gemini respondió ${respuesta.status}` };
  const cuerpo = (await respuesta.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const texto = cuerpo.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!texto) return { error: 'respuesta vacía' };
  const revision = esquemaSalida.safeParse(JSON.parse(texto));
  return revision.success ? revision.data : { error: 'no cumple el formato pedido' };
}

export function crearAsistente(
  config: Config,
  catalogo: Catalogo,
  conocimiento: { listar: () => EntradaConocimiento[]; paraIA: () => string },
  reloj: () => Date = () => new Date(),
) {
  const modelo = config.gemini.modelo ?? MODELO_POR_DEFECTO;
  const uso = { dia: '', consultas: 0 };

  /** Una respuesta de Gemini ya revisada, o el motivo por el que no sirve. */
  async function preguntarAGemini(mensajes: Mensaje[], clave: string): Promise<DiagnosticoAsistente> {
    const todas = catalogo.buscar({});
    const respaldo = () => responderConReglas(mensajes, catalogo, conocimiento.listar());
    const instrucciones = ASISTENTE_VIGENTE.texto
      .replace('{catalogo}', catalogoParaIA(todas))
      .replace('{conocimiento}', conocimiento.paraIA());

    let salida: SalidaGemini | { error: string } = { error: 'sin consultar' };
    for (let intento = 1; intento <= INTENTOS; intento += 1) {
      try {
        salida = await consultarGemini(mensajes, clave, modelo, instrucciones);
      } catch (error) {
        salida = { error: error instanceof Error ? error.message.slice(0, 120) : 'error desconocido' };
      }
      // Un formato roto o un error pasajero se reintenta una vez; una respuesta legible no.
      if (!('error' in salida)) break;
      if (intento < INTENTOS) await new Promise((resolver) => setTimeout(resolver, 800));
    }
    if ('error' in salida) return { crudo: null, rechazos: [salida.error], respuesta: respaldo() };

    // Solo cuentan SKU que existen; los inventados se ignoran.
    const porSku = new Map(todas.map((r) => [r.sku, r]));
    const skus = [...new Set(salida.referencias)].filter((sku) => porSku.has(sku));
    const cotizar =
      salida.cotizarSku && porSku.has(salida.cotizarSku)
        ? { sku: salida.cotizarSku, cantidad: Math.min(Math.max(salida.cotizarCantidad, 1), CANTIDAD_MAXIMA) }
        : null;
    if (cotizar && !skus.includes(cotizar.sku)) skus.unshift(cotizar.sku);

    // Si la persona nombró un vehículo en su última pregunta, lo recomendado tiene que servirle.
    const vehiculo = vehiculoNombrado(mensajes.at(-1)?.texto ?? '', catalogo.vehiculos());
    const compatibles = vehiculo?.linea ? catalogo.buscar(vehiculo) : null;
    const rechazos = revisarRespuesta(salida.texto, skus, compatibles);
    if (rechazos.length > 0) return { crudo: salida, rechazos, respuesta: respaldo() };

    return {
      crudo: salida,
      rechazos,
      respuesta: {
        texto: salida.texto,
        referencias: skus.slice(0, MAXIMO_TARJETAS).map((sku) => porSku.get(sku)!),
        cotizar,
        origen: 'gemini',
        version: VERSION_ASISTENTE,
      },
    };
  }

  function quedaCupo(): boolean {
    const hoy = reloj().toISOString().slice(0, 10);
    if (uso.dia !== hoy) {
      uso.dia = hoy;
      uso.consultas = 0;
    }
    return uso.consultas < TOPE_DIARIO;
  }

  return {
    disponible: config.gemini.clave !== null,
    /** Nunca falla: sin clave, sin cupo, con Gemini caído o con una respuesta rechazada, responde el respaldo. */
    async responder(mensajes: Mensaje[]): Promise<RespuestaAsistente> {
      if (!config.gemini.clave || !quedaCupo()) return responderConReglas(mensajes, catalogo, conocimiento.listar());
      uso.consultas += 1;
      return (await preguntarAGemini(mensajes, config.gemini.clave)).respuesta;
    },
    /** Una consulta con lo que respondió Gemini y qué controles no pasó. Solo para la evaluación. */
    async diagnosticar(mensajes: Mensaje[]): Promise<DiagnosticoAsistente> {
      if (!config.gemini.clave) {
        return { crudo: null, rechazos: ['sin clave de Gemini'], respuesta: responderConReglas(mensajes, catalogo, conocimiento.listar()) };
      }
      return preguntarAGemini(mensajes, config.gemini.clave);
    },
  };
}

export type Asistente = ReturnType<typeof crearAsistente>;
