import { z } from 'zod';
import { CANALES, SEGMENTOS } from './tipos';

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
});
export type Solicitud = z.infer<typeof esquemaSolicitud>;
export type SolicitudEntrada = z.input<typeof esquemaSolicitud>;

export const esquemaCodigoCotizacion = z.string().regex(/^CS-[A-Z2-9]{6}$/);
