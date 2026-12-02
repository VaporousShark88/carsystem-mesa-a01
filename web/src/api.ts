import type { SolicitudEntrada } from '@shared/esquemas';
import type { CotizacionPublica, ErrorApi, MarcaVehiculo, Referencia } from '@shared/tipos';

/** Error con el mensaje que la API preparó para mostrar al usuario. */
export class ErrorDeApi extends Error {
  constructor(
    mensaje: string,
    readonly codigo: string,
    readonly estado: number,
    /** Mensaje por campo cuando la API rechaza la validación. */
    readonly campos: Record<string, string> = {},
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
      ...opciones,
      headers: { Accept: 'application/json', ...opciones?.headers },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ErrorDeApi('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.', 'sin_conexion', 0);
  }

  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json().catch(() => null)) as ErrorApi | null;
    throw new ErrorDeApi(
      cuerpo?.error.mensaje ?? 'El servidor no pudo responder. Intenta de nuevo.',
      cuerpo?.error.codigo ?? 'error_desconocido',
      respuesta.status,
      cuerpo?.error.campos,
    );
  }
  return (await respuesta.json()) as T;
}

export interface FiltroBusqueda {
  marca?: string;
  linea?: string;
  anio?: number;
  q?: string;
}

export async function buscarReferencias(filtro: FiltroBusqueda, signal?: AbortSignal): Promise<Referencia[]> {
  const parametros = new URLSearchParams();
  if (filtro.marca) parametros.set('marca', filtro.marca);
  if (filtro.linea) parametros.set('linea', filtro.linea);
  if (filtro.anio) parametros.set('anio', String(filtro.anio));
  if (filtro.q) parametros.set('q', filtro.q);
  const consulta = parametros.size > 0 ? `?${parametros}` : '';
  const { referencias } = await pedir<{ referencias: Referencia[] }>(`/referencias${consulta}`, { signal });
  return referencias;
}

export async function obtenerVehiculos(): Promise<MarcaVehiculo[]> {
  const { marcas } = await pedir<{ marcas: MarcaVehiculo[] }>('/referencias/vehiculos');
  return marcas;
}

export async function crearCotizacion(solicitud: SolicitudEntrada): Promise<CotizacionPublica> {
  const { cotizacion } = await pedir<{ cotizacion: CotizacionPublica }>('/cotizaciones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(solicitud),
  });
  return cotizacion;
}
