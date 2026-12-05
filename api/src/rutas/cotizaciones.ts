import { Router, type RequestHandler } from 'express';
import { esquemaCodigoCotizacion, esquemaEncuesta, esquemaSolicitud, esquemaTokenBaja } from '@shared/esquemas';
import type { ServicioCotizaciones } from '../dominio/cotizaciones.js';
import type { ServicioSeguimiento } from '../dominio/seguimiento.js';
import { ErrorHttp } from '../errores.js';

function codigoDe(valor: unknown): string {
  const codigo = esquemaCodigoCotizacion.safeParse(String(valor ?? '').toUpperCase());
  if (!codigo.success) throw new ErrorHttp(404, 'cotizacion_no_encontrada', 'No encontramos una cotización con ese código.');
  return codigo.data;
}

export function rutasCotizaciones(
  servicio: ServicioCotizaciones,
  seguimiento: ServicioSeguimiento,
  limite: RequestHandler,
  limiteConsultas: RequestHandler,
): Router {
  const router = Router();

  // Solicitud de cotización. La validación (incluida la Ley 1581) ocurre aquí, no solo en el formulario.
  router.post('/', limite, (req, res) => {
    const inicio = performance.now();
    const solicitud = esquemaSolicitud.parse(req.body);
    const cotizacion = servicio.crear(solicitud, inicio);
    res.status(201).json({ cotizacion });
  });

  // El cliente consulta su cotización con el código que recibió. Las consultas fallidas también
  // cuentan para el límite: así no se pueden probar códigos al azar.
  router.get('/:codigo', limiteConsultas, (req, res) => {
    const codigo = esquemaCodigoCotizacion.safeParse(String(req.params.codigo ?? '').toUpperCase());
    const cotizacion = codigo.success ? servicio.obtener(codigo.data) : null;
    if (!cotizacion) {
      throw new ErrorHttp(404, 'cotizacion_no_encontrada', 'No encontramos una cotización con ese código.');
    }
    res.json({ cotizacion });
  });

  // El cliente acepta la oferta que recibió: nace una cotización nueva con ese precio.
  router.post('/:codigo/oferta', limite, (req, res) => {
    const inicio = performance.now();
    const nuevo = seguimiento.aceptarOferta(codigoDe(req.params.codigo), inicio);
    res.status(201).json({ cotizacion: servicio.obtener(nuevo) });
  });

  router.post('/:codigo/encuesta', limite, (req, res) => {
    const codigo = codigoDe(req.params.codigo);
    seguimiento.responderEncuesta(codigo, esquemaEncuesta.parse(req.body));
    res.json({ cotizacion: servicio.obtener(codigo) });
  });

  return router;
}

/** Baja del seguimiento. Consultar no cambia nada: la baja exige confirmar con un POST. */
export function rutasBajas(seguimiento: ServicioSeguimiento, limite: RequestHandler): Router {
  const router = Router();
  const tokenDe = (valor: unknown): string => {
    const token = esquemaTokenBaja.safeParse(valor);
    if (!token.success) throw new ErrorHttp(404, 'enlace_no_valido', 'Este enlace de baja no es válido.');
    return token.data;
  };

  router.get('/:token', limite, (req, res) => {
    res.json({ baja: seguimiento.estadoBaja(tokenDe(req.params.token)) });
  });
  router.post('/:token', limite, (req, res) => {
    res.json({ baja: seguimiento.darDeBaja(tokenDe(req.params.token)) });
  });

  return router;
}
