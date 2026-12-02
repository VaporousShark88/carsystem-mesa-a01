import { Router, type RequestHandler } from 'express';
import { esquemaCodigoCotizacion, esquemaSolicitud } from '@shared/esquemas';
import type { ServicioCotizaciones } from '../dominio/cotizaciones.js';
import { ErrorHttp } from '../errores.js';

export function rutasCotizaciones(servicio: ServicioCotizaciones, limite: RequestHandler): Router {
  const router = Router();

  // Solicitud de cotización. La validación (incluida la Ley 1581) ocurre aquí, no solo en el formulario.
  router.post('/', limite, (req, res) => {
    const inicio = performance.now();
    const solicitud = esquemaSolicitud.parse(req.body);
    const cotizacion = servicio.crear(solicitud, inicio);
    res.status(201).json({ cotizacion });
  });

  // El cliente consulta su cotización con el código que recibió.
  router.get('/:codigo', (req, res) => {
    const codigo = esquemaCodigoCotizacion.safeParse(req.params.codigo.toUpperCase());
    const cotizacion = codigo.success ? servicio.obtener(codigo.data) : null;
    if (!cotizacion) {
      throw new ErrorHttp(404, 'cotizacion_no_encontrada', 'No encontramos una cotización con ese código.');
    }
    res.json({ cotizacion });
  });

  return router;
}
