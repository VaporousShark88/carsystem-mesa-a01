import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ErrorApi } from '@shared/tipos';

/** Error previsto: la API lo convierte en una respuesta con mensaje para el usuario. */
export class ErrorHttp extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly campos?: Record<string, string>,
  ) {
    super(mensaje);
    this.name = 'ErrorHttp';
  }
}

function camposDeZod(error: ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const problema of error.issues) {
    const campo = problema.path.join('.') || 'solicitud';
    campos[campo] ??= problema.message;
  }
  return campos;
}

/** Toda falla sale con la misma forma: código estable y mensaje que se puede mostrar tal cual. */
export const manejarErrores: ErrorRequestHandler = (error, _req, res, _next) => {
  let estado = 500;
  let cuerpo: ErrorApi = {
    error: { codigo: 'error_interno', mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.' },
  };

  if (error instanceof ErrorHttp) {
    estado = error.estado;
    cuerpo = { error: { codigo: error.codigo, mensaje: error.message, campos: error.campos } };
  } else if (error instanceof ZodError) {
    estado = 400;
    cuerpo = {
      error: {
        codigo: 'datos_invalidos',
        mensaje: 'Revisa los datos marcados e intenta de nuevo.',
        campos: camposDeZod(error),
      },
    };
  } else if (error instanceof SyntaxError) {
    estado = 400;
    cuerpo = { error: { codigo: 'solicitud_invalida', mensaje: 'El cuerpo de la solicitud no es JSON válido.' } };
  } else {
    console.error(error);
  }

  res.status(estado).json(cuerpo);
};
