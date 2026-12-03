import type { Cierre, Conversacion, RespuestaEncuesta, SolicitudEntrada } from '@shared/esquemas';
import type {
  Cartera,
  CotizacionPublica,
  DetalleBandeja,
  EntradaConocimiento,
  ErrorApi,
  EstadoBaja,
  EventoAuditoria,
  Llegadas,
  MarcaVehiculo,
  PanelCampanas,
  Referencia,
  ReferenciaInterna,
  Reorden,
  RespuestaAsistente,
  Resultados,
  SolicitudBandeja,
  Tablero,
  UsuarioSesion,
} from '@shared/tipos';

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
  return (respuesta.status === 204 ? undefined : await respuesta.json()) as T;
}

const conJson = (metodo: string, cuerpo: unknown): RequestInit => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
});

/** El mensaje para mostrar, venga de la API o de un fallo inesperado. */
export const mensajeDe = (error: unknown): string =>
  error instanceof Error ? error.message : 'Ocurrió un error inesperado. Intenta de nuevo.';

// ---------- Asistente del catálogo (público) ----------

/** La API no guarda la conversación: el navegador manda los últimos mensajes en cada pregunta. */
export async function preguntarAsistente(mensajes: Conversacion['mensajes'], signal?: AbortSignal): Promise<RespuestaAsistente> {
  const { respuesta } = await pedir<{ respuesta: RespuestaAsistente }>('/asistente', { ...conJson('POST', { mensajes }), signal });
  return respuesta;
}

// ---------- Catálogo y cotización (público) ----------

export interface FiltroBusqueda {
  marca?: string;
  linea?: string;
  anio?: number;
  q?: string;
}

export async function buscarReferencias(filtro: FiltroBusqueda = {}, signal?: AbortSignal): Promise<Referencia[]> {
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
  return (await pedir<{ marcas: MarcaVehiculo[] }>('/referencias/vehiculos')).marcas;
}

export async function crearCotizacion(solicitud: SolicitudEntrada): Promise<CotizacionPublica> {
  return (await pedir<{ cotizacion: CotizacionPublica }>('/cotizaciones', conJson('POST', solicitud))).cotizacion;
}

/** Avisa que alguien llegó con un enlace de campaña o desde otra página. Si falla, no pasa nada. */
export function registrarLlegada(llegada: { codigo?: string; referente?: string }): void {
  void pedir<void>('/llegadas', { ...conJson('POST', llegada), keepalive: true }).catch(() => undefined);
}

// ---------- Lo que llega por correo: consultar la cotización, la oferta, la encuesta y la baja ----------

export async function obtenerCotizacion(codigo: string, signal?: AbortSignal): Promise<CotizacionPublica> {
  return (await pedir<{ cotizacion: CotizacionPublica }>(`/cotizaciones/${encodeURIComponent(codigo)}`, { signal })).cotizacion;
}

/** Devuelve la cotización nueva, con el precio de la oferta. */
export async function aceptarOferta(codigo: string): Promise<CotizacionPublica> {
  return (await pedir<{ cotizacion: CotizacionPublica }>(`/cotizaciones/${codigo}/oferta`, { method: 'POST' })).cotizacion;
}

export async function responderEncuesta(codigo: string, respuesta: RespuestaEncuesta): Promise<CotizacionPublica> {
  return (await pedir<{ cotizacion: CotizacionPublica }>(`/cotizaciones/${codigo}/encuesta`, conJson('POST', respuesta))).cotizacion;
}

export async function consultarBaja(token: string): Promise<EstadoBaja> {
  return (await pedir<{ baja: EstadoBaja }>(`/bajas/${encodeURIComponent(token)}`)).baja;
}

export async function confirmarBaja(token: string): Promise<EstadoBaja> {
  return (await pedir<{ baja: EstadoBaja }>(`/bajas/${encodeURIComponent(token)}`, { method: 'POST' })).baja;
}

// ---------- Sesión ----------

/** null cuando no hay sesión: no es un error, es que nadie ha ingresado. */
export async function obtenerSesion(): Promise<UsuarioSesion | null> {
  try {
    return (await pedir<{ usuario: UsuarioSesion }>('/sesion')).usuario;
  } catch (error) {
    if (error instanceof ErrorDeApi && error.estado === 401) return null;
    throw error;
  }
}

export async function ingresar(usuario: string, clave: string): Promise<UsuarioSesion> {
  return (await pedir<{ usuario: UsuarioSesion }>('/sesion', conJson('POST', { usuario, clave }))).usuario;
}

export const salir = (): Promise<void> => pedir<void>('/sesion', { method: 'DELETE' });

// ---------- Bandeja (asesor y gerencia) ----------

export async function listarBandeja(vista: 'abiertas' | 'cerradas'): Promise<SolicitudBandeja[]> {
  return (await pedir<{ solicitudes: SolicitudBandeja[] }>(`/bandeja?vista=${vista}`)).solicitudes;
}

export async function detalleBandeja(codigo: string): Promise<DetalleBandeja> {
  return (await pedir<{ solicitud: DetalleBandeja }>(`/bandeja/${codigo}`)).solicitud;
}

export async function responderSolicitud(codigo: string, mensaje: string): Promise<DetalleBandeja> {
  return (await pedir<{ solicitud: DetalleBandeja }>(`/bandeja/${codigo}/responder`, conJson('POST', { mensaje }))).solicitud;
}

export async function cerrarSolicitud(codigo: string, cierre: Cierre): Promise<DetalleBandeja> {
  return (await pedir<{ solicitud: DetalleBandeja }>(`/bandeja/${codigo}/cerrar`, conJson('POST', cierre))).solicitud;
}

export interface CatalogoInterno {
  referencias: ReferenciaInterna[];
  /** Solo llega para gerencia. */
  margenMinimoPct?: number;
}

export const catalogoInterno = (): Promise<CatalogoInterno> => pedir('/interno/catalogo');

// ---------- Gerencia ----------

export const cambiarPrecio = (sku: string, precioCop: number): Promise<{ sku: string; precioCop: number }> =>
  pedir(`/gerencia/precios/${sku}`, conJson('PUT', { precioCop }));

export async function obtenerTablero(): Promise<Tablero> {
  return (await pedir<{ tablero: Tablero }>('/gerencia/tablero')).tablero;
}

export async function obtenerResultados(): Promise<Resultados> {
  return (await pedir<{ resultados: Resultados }>('/gerencia/resultados')).resultados;
}

export async function obtenerLlegadas(): Promise<Llegadas> {
  return (await pedir<{ llegadas: Llegadas }>('/gerencia/llegadas')).llegadas;
}

export async function obtenerAuditoria(): Promise<EventoAuditoria[]> {
  return (await pedir<{ eventos: EventoAuditoria[] }>('/gerencia/auditoria')).eventos;
}

export async function obtenerCampanas(): Promise<PanelCampanas> {
  return (await pedir<{ panel: PanelCampanas }>('/gerencia/campanas')).panel;
}

export const obtenerCartera = (): Promise<{ cartera: Cartera; reorden: Reorden[] }> => pedir('/gerencia/cartera');

// ---------- Inventario y pedidos al proveedor (solo gerencia) ----------

export async function obtenerInventario(): Promise<Reorden[]> {
  return (await pedir<{ inventario: Reorden[] }>('/gerencia/inventario')).inventario;
}

export async function pedirAlProveedor(sku: string, unidades: number): Promise<Reorden> {
  return (await pedir<{ referencia: Reorden }>(`/gerencia/inventario/${sku}/pedido`, conJson('POST', { unidades }))).referencia;
}

export async function recibirPedido(sku: string, unidades: number): Promise<Reorden> {
  return (await pedir<{ referencia: Reorden }>(`/gerencia/inventario/${sku}/recepcion`, conJson('POST', { unidades }))).referencia;
}

// ---------- Preguntas frecuentes (público) ----------

export async function buscarConocimiento(texto: string, signal?: AbortSignal): Promise<EntradaConocimiento[]> {
  const consulta = texto.trim() ? `?q=${encodeURIComponent(texto.trim())}` : '';
  return (await pedir<{ entradas: EntradaConocimiento[] }>(`/conocimiento${consulta}`, { signal })).entradas;
}

// ---------- Cliente con cuenta ----------

export async function misCotizaciones(): Promise<CotizacionPublica[]> {
  return (await pedir<{ cotizaciones: CotizacionPublica[] }>('/mis-cotizaciones')).cotizaciones;
}
