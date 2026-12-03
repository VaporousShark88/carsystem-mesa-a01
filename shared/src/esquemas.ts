import { z } from 'zod';
import { CANALES, MOTIVOS_PERDIDA, SEGMENTOS } from './tipos';

// Validación de entradas. La API la aplica siempre; la interfaz la reutiliza para avisar antes
// de enviar. Validar en la interfaz es una cortesía: la regla vive en la API (control 3).

const ANIO_MIN = 1990;
const ANIO_MAX = 2035;

export const esquemaBusqueda = z.object({
  marca: z.string().trim().min(1).max(40).optional(),
  linea: z.string().trim().min(1).max(60).optional(),
  anio: z.coerce.number().int().min(ANIO_MIN).max(ANIO_MAX).optional(),
  q: z.string().trim().max(60).optional(),
});
export type Busqueda = z.infer<typeof esquemaBusqueda>;

export const esquemaSolicitud = z.object({
  nombre: z
    .string('Escribe tu nombre o el de tu taller.')
    .trim()
    .min(2, 'Escribe tu nombre o el de tu taller.')
    .max(80, 'El nombre es demasiado largo.'),
  correo: z
    .string('Escribe tu correo.')
    .trim()
    .max(120, 'El correo es demasiado largo.')
    .pipe(z.email('Escribe un correo válido para enviarte la cotización.')),
  tipoCliente: z.enum(SEGMENTOS, 'Indica si eres taller o particular.'),
  canal: z.enum(CANALES, 'Cuéntanos por dónde nos conociste.'),
  sku: z.string('Elige una referencia.').regex(/^[A-Z]{2}-\d{3}$/, 'La referencia no es válida.'),
  cantidad: z
    .number('Indica cuántas unidades necesitas.')
    .int('La cantidad debe ser un número entero.')
    .min(1, 'La cantidad mínima es 1.')
    .max(50, 'Para más de 50 unidades, escríbenos y te atiende un asesor.'),
  vehiculo: z
    .object({
      marca: z.string().trim().min(1).max(40),
      linea: z.string().trim().min(1).max(60),
      anio: z.number().int().min(ANIO_MIN).max(ANIO_MAX).nullable(),
    })
    .optional(),
  mensaje: z.string().trim().max(500, 'El mensaje no puede pasar de 500 caracteres.').optional(),
  // Ley 1581 de 2012: sin autorización expresa no se registra la solicitud.
  aceptaTratamiento: z.literal(
    true,
    'Para cotizar necesitamos tu autorización de tratamiento de datos (Ley 1581 de 2012).',
  ),
  // Autorización separada y opcional: nunca viene marcada.
  autorizaSeguimiento: z.boolean().default(false),
  // Código de campaña capturado del enlace (?c=WA-CMP01). Si llega con otro formato se descarta.
  campana: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}-[A-Z0-9]{3,12}$/)
    .optional()
    .catch(undefined),
  // Cotización de la que viene la persona cuando llega desde su encuesta (?desde=CS-…).
  origen: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^CS-[A-Z2-9]{6}$/)
    .optional()
    .catch(undefined),
});
export type Solicitud = z.infer<typeof esquemaSolicitud>;
export type SolicitudEntrada = z.input<typeof esquemaSolicitud>;

/**
 * Llegada a la tienda: el código del enlace (?c=IG-CMP06) y la página de la que viene la persona.
 * Lo que no tenga forma válida se descarta sin rechazar la llegada.
 */
export const esquemaLlegada = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}-[A-Z0-9]{3,12}$/)
    .optional()
    .catch(undefined),
  referente: z.url({ protocol: /^https?$/ }).max(2000).optional().catch(undefined),
});
export type Llegada = z.infer<typeof esquemaLlegada>;

export const esquemaCodigoCotizacion = z.string().regex(/^CS-[A-Z2-9]{6}$/);

export const esquemaTokenBaja = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

export const esquemaEncuesta = z.object({
  calificacion: z
    .number('Elige una calificación de 1 a 5.')
    .int('Elige una calificación de 1 a 5.')
    .min(1, 'Elige una calificación de 1 a 5.')
    .max(5, 'Elige una calificación de 1 a 5.'),
  comentario: z.string().trim().max(500, 'El comentario no puede pasar de 500 caracteres.').optional(),
});
export type RespuestaEncuesta = z.infer<typeof esquemaEncuesta>;

export const esquemaIngreso = z.object({
  usuario: z.string('Escribe tu usuario.').trim().toLowerCase().min(1, 'Escribe tu usuario.').max(30),
  clave: z.string('Escribe tu contraseña.').min(1, 'Escribe tu contraseña.').max(200),
});
export type Ingreso = z.infer<typeof esquemaIngreso>;

export const esquemaRespuestaAsesor = z.object({
  mensaje: z
    .string('Escribe la respuesta para el cliente.')
    .trim()
    .min(20, 'La respuesta es muy corta: explica disponibilidad y siguiente paso.')
    .max(1200, 'La respuesta no puede pasar de 1.200 caracteres.'),
});

export const esquemaCierre = z.discriminatedUnion(
  'resultado',
  [
    z.object({ resultado: z.literal('ganada') }),
    z.object({
      resultado: z.literal('perdida'),
      motivo: z.enum(MOTIVOS_PERDIDA, 'Elige el motivo de la pérdida.'),
    }),
  ],
  'Indica si la cotización se ganó o se perdió.',
);
export type Cierre = z.infer<typeof esquemaCierre>;

export const esquemaPrecio = z.object({
  precioCop: z
    .number('Escribe el precio.')
    .int('El precio debe ser un número entero.')
    .min(1000, 'El precio mínimo es $1.000.')
    .max(5_000_000, 'El precio máximo es $5.000.000.'),
});

/** Unidades de un pedido al proveedor o de su llegada a bodega. */
export const esquemaUnidades = z.object({
  unidades: z
    .number('Escribe cuántas unidades.')
    .int('Las unidades deben ser un número entero.')
    .min(1, 'Debe ser al menos una unidad.')
    .max(500, 'El máximo es 500 unidades por movimiento.'),
});

/** Límites de una conversación con el asistente del catálogo. */
export const LIMITES_ASISTENTE = { mensajes: 12, caracteres: 500 } as const;

/**
 * Conversación con el asistente. La interfaz manda los últimos mensajes; la API no guarda nada. El
 * historial lo arma el navegador, así que la API lo trata entero como dato no confiable.
 */
export const esquemaConversacion = z.object({
  mensajes: z
    .array(
      z.object({
        rol: z.enum(['cliente', 'asistente']),
        texto: z
          .string('Escribe tu pregunta.')
          .trim()
          .min(1, 'Escribe tu pregunta.')
          .max(LIMITES_ASISTENTE.caracteres, `Escribe hasta ${LIMITES_ASISTENTE.caracteres} caracteres.`),
      }),
    )
    .min(1)
    .max(LIMITES_ASISTENTE.mensajes)
    .refine((mensajes) => mensajes.at(-1)?.rol === 'cliente', 'El último mensaje debe ser una pregunta.'),
});
export type Conversacion = z.infer<typeof esquemaConversacion>;
