import type { ErrorApi, Referencia } from '@shared/tipos';

/** Error con el mensaje que la API preparó para mostrar al usuario. */
export class ErrorDeApi extends Error {
  constructor(
    mensaje: string,
    readonly codigo: string,
    readonly estado: number,
  ) {
    super(mensaje);
    this.name = 'ErrorDeApi';
  }
}

async function pedir<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...opciones?.headers },
      ...opciones,
    });
  } catch {
    throw new ErrorDeApi('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.', 'sin_conexion', 0);
  }

  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json().catch(() => null)) as ErrorApi | null;
    throw new ErrorDeApi(
      cuerpo?.error.mensaje ?? 'El servidor no pudo responder. Intenta de nuevo.',
      cuerpo?.error.codigo ?? 'error_desconocido',
      respuesta.status,
    );
  }
  return (await respuesta.json()) as T;
}

export async function obtenerReferencias(): Promise<Referencia[]> {
  const { referencias } = await pedir<{ referencias: Referencia[] }>('/referencias');
  return referencias;
}
