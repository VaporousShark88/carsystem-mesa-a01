// Tipos que comparten la API y la interfaz. La interfaz nunca toca la base: solo conoce estas formas.

export const CATEGORIAS = [
  'Frenos',
  'Motor',
  'Suspensión',
  'Eléctrico',
  'Refrigeración',
  'Filtros',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const SEGMENTOS = ['Taller', 'Particular'] as const;
export type Segmento = (typeof SEGMENTOS)[number];

/** Canal por el que llegó el cliente. Toda cotización del MVP lo registra. */
export const CANALES = [
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Google',
  'Referido',
  'Mostrador',
  'Teléfono',
  'Correo',
  'Otro',
] as const;
export type Canal = (typeof CANALES)[number];

/**
 * Alcance de una compatibilidad: un modelo concreto, un motor (aplica a varias líneas de la marca)
 * o universal (la ficha pide confirmar con el asesor).
 */
export type TipoCompatibilidad = 'modelo' | 'motor' | 'universal';

/** Vehículo o familia de vehículos con la que una referencia es compatible. */
export interface Compatibilidad {
  tipo: TipoCompatibilidad;
  marca: string;
  linea: string;
  /** null cuando la ficha del proveedor no indica años. */
  anioDesde: number | null;
  anioHasta: number | null;
  nota: string | null;
}

/** Por qué una referencia apareció en una búsqueda por vehículo. */
export interface Coincidencia {
  tipo: TipoCompatibilidad;
  /** false cuando la ficha no indica años y hay que confirmarlo. */
  anioConfirmado: boolean;
  nota: string | null;
}

/** Referencia del catálogo tal como la ve el público: sin costo ni margen. */
export interface Referencia {
  sku: string;
  producto: string;
  categoria: Categoria;
  marca: string;
  referenciaFabricante: string;
  especificacion: string;
  garantiaMeses: number;
  precioCop: number;
  /** Unidades del conteo físico (INV-01), no de la hoja. */
  existencias: number;
  compatibilidadTexto: string;
  compatibilidades: Compatibilidad[];
  /** Solo en búsquedas por vehículo. */
  coincidencia?: Coincidencia;
}

export interface LineaVehiculo {
  linea: string;
  anioDesde: number | null;
  anioHasta: number | null;
}

export interface MarcaVehiculo {
  marca: string;
  lineas: LineaVehiculo[];
}

/** Regla de precio que se aplicó a una cotización. */
export interface ReglaAplicada {
  codigo: string;
  nombre: string;
  descuentoPct: number;
}

export interface PrecioCotizacion {
  lista: number;
  unitario: number;
  total: number;
  /** Descuento efectivo sobre el precio de lista, ya limitado por el margen mínimo. */
  ahorroPct: number;
  reglas: ReglaAplicada[];
  /** Fecha y hora (ISO 8601) hasta la que el precio se mantiene. */
  vigenteHasta: string;
}

export type RamaCotizacion = 'automatica' | 'asesor';
export type EstadoCotizacion = 'respondida' | 'pendiente_asesor' | 'ganada' | 'perdida';

/** Lo que ve el cliente de su cotización. */
export interface CotizacionPublica {
  codigo: string;
  creadaEn: string;
  rama: RamaCotizacion;
  estado: EstadoCotizacion;
  nombre: string;
  tipoCliente: Segmento;
  sku: string;
  producto: string;
  cantidad: number;
  /** null mientras un asesor confirma disponibilidad y precio. */
  precio: PrecioCotizacion | null;
  /** Segundos entre la solicitud y la respuesta con precio. */
  segundosRespuesta: number | null;
  /** Advertencia de compatibilidad de la ficha, si la hay. */
  nota: string | null;
  /** Oferta enviada tras una pérdida por precio, si la hubo. */
  oferta: OfertaPublica | null;
  /** Encuesta enviada tras la compra, si la hubo. */
  encuesta: EncuestaPublica | null;
}

export interface OfertaPublica {
  unitario: number;
  total: number;
  vigenteHasta: string;
  /** Código de la cotización nueva cuando el cliente ya la aceptó. */
  aceptadaComo: string | null;
}

export interface EncuestaPublica {
  /** null mientras el cliente no responde. */
  calificacion: number | null;
  /** Mes sugerido para el próximo cambio: «junio de 2027». */
  fechaRecompra: string | null;
  /** Referencias que comparten vehículo con la que compró. */
  sugeridas: { sku: string; producto: string; precioCop: number }[];
}

/** Lo que muestra la página de baja antes de confirmar. */
export interface EstadoBaja {
  /** El correo con la parte central oculta: «co•••@example.com». */
  correo: string;
  deBaja: boolean;
}

export const TIPOS_SEGUIMIENTO = ['recordatorio', 'oferta', 'encuesta'] as const;
export type TipoSeguimiento = (typeof TIPOS_SEGUIMIENTO)[number];

/** Un mensaje de seguimiento ya enviado, tal como lo ve el asesor. */
export interface SeguimientoEnviado {
  tipo: TipoSeguimiento;
  version: 'A' | 'B' | null;
  enviadoEn: string;
}

export const ROLES = ['cliente', 'asesor', 'gerencia'] as const;
export type Rol = (typeof ROLES)[number];

export interface UsuarioSesion {
  id: number;
  usuario: string;
  nombre: string;
  rol: Rol;
}

/** Motivos de pérdida. No existe «No registrado»: toda pérdida explica por qué. */
export const MOTIVOS_PERDIDA = [
  'Precio',
  'Compró a competidor',
  'Respuesta tardía',
  'Sin seguimiento',
  'Sin disponibilidad',
  'Otro',
] as const;
export type MotivoPerdida = (typeof MOTIVOS_PERDIDA)[number];

export type Urgencia = 'alta' | 'media' | 'baja';

/** Una solicitud tal como aparece en la lista de la bandeja. */
export interface SolicitudBandeja {
  codigo: string;
  creadaEn: string;
  rama: RamaCotizacion;
  estado: EstadoCotizacion;
  nombre: string;
  tipoCliente: Segmento;
  canal: Canal;
  campana: string | null;
  sku: string;
  producto: string;
  cantidad: number;
  /** Existencias actuales de la referencia. */
  existencias: number;
  urgencia: Urgencia | null;
  total: number | null;
}

export interface EventoAuditoria {
  id: number;
  ocurridoEn: string;
  usuario: string;
  accion: string;
  entidad: string;
  entidadId: string;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
}

/** El detalle que ve el asesor: datos del cliente, borrador de la IA e historial. */
export interface DetalleBandeja extends SolicitudBandeja {
  correo: string;
  vehiculo: string | null;
  mensaje: string | null;
  autorizaSeguimiento: boolean;
  /** true cuando el cliente usó el enlace de baja. */
  deBaja: boolean;
  seguimientos: SeguimientoEnviado[];
  urgenciaMotivo: string | null;
  borrador: string | null;
  /** De dónde salió el borrador: Gemini o el clasificador de respaldo. */
  iaOrigen: 'gemini' | 'respaldo' | null;
  iaVersion: string | null;
  respuestaAsesor: string | null;
  precio: PrecioCotizacion | null;
  respondidaEn: string | null;
  cerradaEn: string | null;
  motivoPerdida: MotivoPerdida | null;
  reposicionDias: number;
  historial: EventoAuditoria[];
}

/** Una referencia vista desde adentro. Costo, piso y margen solo llegan si quien consulta es gerencia. */
export interface ReferenciaInterna {
  sku: string;
  producto: string;
  categoria: Categoria;
  marca: string;
  existencias: number;
  stockMinimo: number;
  reposicionDias: number;
  precioCop: number;
  costoCop?: number;
  /** Precio más bajo que conserva el margen mínimo. */
  precioMinimoCop?: number;
  margenPct?: number;
}

/** Un indicador del tablero frente a su línea base y su meta. */
export interface Indicador {
  clave: string;
  nombre: string;
  detalle: string;
  unidad: 'horas' | 'pct' | 'veces';
  /** true en el tiempo de respuesta: cumplir la meta es quedar por debajo. */
  mejorSiBaja: boolean;
  /** null cuando el expediente no registraba ese dato. */
  lineaBase: number | null;
  /** null mientras el MVP no tenga datos para calcularlo. */
  actual: number | null;
  meta: number | null;
  /** Cuántas cotizaciones del MVP entran en el cálculo. */
  muestra: number;
  /** Por qué todavía no se puede medir, si es el caso. */
  pendiente?: string;
}

export interface Tablero {
  actualizadoEn: string;
  indicadores: Indicador[];
  /** Horas hasta el precio: cada cotización del expediente y cada una del MVP. */
  tiempos: {
    historico: number[];
    mvp: { codigo: string; horas: number; rama: RamaCotizacion }[];
    medianaHistorica: number;
    medianaMvp: number | null;
  };
  motivos: { motivo: string; historico: number; mvp: number }[];
  campanas: {
    id: string;
    nombre: string;
    canal: string;
    inversionCop: number;
    cotizaciones: number;
    ventas: number;
    valorCop: number;
    /** null cuando la campaña no tuvo inversión. */
    roas: number | null;
    cotizacionesMvp: number;
  }[];
  /** Filas sin datos personales, para que la interfaz filtre y agrupe por segmento. */
  filas: {
    historico: { fecha: string; segmento: Segmento; canal: string; horas: number; ganada: boolean; motivo: string | null }[];
    mvp: {
      codigo: string;
      creadaEn: string;
      segmento: Segmento;
      canal: string;
      horas: number | null;
      rama: RamaCotizacion;
      estado: EstadoCotizacion;
      motivo: string | null;
    }[];
  };
  /** Lo que el motor de seguimiento ha enviado y lo que pasó después. */
  seguimiento: {
    autorizadas: number;
    bajas: number;
    recordatorios: number;
    ganadasTrasRecordatorio: number;
    ofertas: number;
    ofertasAceptadas: number;
    encuestas: number;
    encuestasRespondidas: number;
    /** Promedio de 1 a 5; null sin respuestas. */
    satisfaccion: number | null;
    /** Prueba A/B del recordatorio: A insiste en la vigencia; B, en la disponibilidad. */
    ab: { version: 'A' | 'B'; enviados: number; ganadas: number; pct: number | null }[];
  };
  totales: {
    /** Contactos entrantes del trimestre (INT-01): la boca del embudo histórico. */
    contactosHistoricos: number;
    historico: { cotizaciones: number; ganadas: number };
    mvp: { cotizaciones: number; automaticas: number; enEspera: number; cerradas: number; ganadas: number };
  };
}

export interface RespuestaSalud {
  ok: true;
  referencias: number;
  version: string;
}

/** Forma única de los errores de la API. */
export interface ErrorApi {
  error: {
    codigo: string;
    mensaje: string;
    /** Mensaje por campo cuando la validación falla. */
    campos?: Record<string, string>;
  };
}
