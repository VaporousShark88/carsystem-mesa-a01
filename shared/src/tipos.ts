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
  /** Meses de garantía de la referencia (productos.csv, garantia_meses). */
  garantiaMeses: number;
  /** Último día cubierto (AAAA-MM-DD), contado desde la venta. null si la cotización no está ganada. */
  garantiaHasta: string | null;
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

export const TIPOS_LLEGADA = ['Red social', 'Mensajería', 'Buscador', 'Correo', 'Landing page', 'Otra página'] as const;
export type TipoLlegada = (typeof TIPOS_LLEGADA)[number];

/** Llegadas a la tienda por enlace de campaña o desde otra página. Sin datos personales. */
export interface Llegadas {
  actualizadoEn: string;
  total: number;
  /** Llegadas de hoy, en hora de Colombia. */
  hoy: number;
  conCodigo: number;
  /** Cotizaciones del MVP que traen código de enlace. */
  cotizacionesConCodigo: number;
  /** Por canal (Instagram, Facebook, WhatsApp…). Las cotizaciones solo se pueden atribuir cuando hay código. */
  porOrigen: { origen: string; tipo: TipoLlegada; llegadas: number; conCodigo: number; cotizaciones: number; ganadas: number }[];
  /** Las más recientes primero. */
  recientes: {
    id: number;
    llegadaEn: string;
    origen: string;
    tipo: TipoLlegada;
    codigo: string | null;
    /** Nombre de la campaña del código, si existe. */
    campana: string | null;
    /** Dominio de la página anterior. */
    referente: string | null;
  }[];
  /** Enlaces del lanzamiento para probar el panel. */
  enlaces: { codigo: string; canal: string; url: string }[];
}

/**
 * Ganancias y pérdidas de un periodo. El costo sale del costo promedio del inventario (INV-01),
 * así que la ganancia es bruta: no descuenta gastos de operación ni la pauta.
 */
export interface ResumenResultados {
  ganadas: number;
  /** Lo que pagaron las cotizaciones ganadas. */
  vendidoCop: number;
  costoCop: number;
  gananciaCop: number;
  /** Ganancia sobre lo vendido; null sin ventas. */
  margenPct: number | null;
  perdidas: number;
  /** Lo que se cotizó en las perdidas y no se vendió. */
  perdidoCop: number;
  /** La ganancia que se habría hecho con esas ventas. */
  gananciaPerdidaCop: number;
}

/** Un cierre del MVP con su resultado en pesos. Sin datos personales del cliente. */
export interface CierreResultado {
  codigo: string;
  cerradaEn: string;
  /** Quien la cerró en la bandeja. */
  cerradaPor: string | null;
  segmento: Segmento;
  sku: string;
  producto: string;
  cantidad: number;
  estado: 'ganada' | 'perdida';
  motivo: string | null;
  /** Ganada: lo vendido. Perdida: lo que se dejó de vender. */
  valorCop: number;
  costoCop: number;
  /** Ganada: la ganancia. Perdida: la ganancia que no se hizo. */
  gananciaCop: number;
  /** Lo que se rebajó del precio de lista. */
  descuentoCop: number;
}

export interface Resultados {
  actualizadoEn: string;
  /** El expediente de julio a septiembre de 2026. */
  historico: ResumenResultados;
  mvp: ResumenResultados & {
    descuentosCop: number;
    /** Cotizaciones sin cerrar y lo que valen. */
    abiertas: number;
    enJuegoCop: number;
  };
  /** Lo que se dejó de vender por cada motivo, en las dos series. */
  motivos: { motivo: string; historico: { perdidas: number; valorCop: number }; mvp: { perdidas: number; valorCop: number } }[];
  /** Cierres del MVP, del más reciente al más antiguo. */
  cierres: CierreResultado[];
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
  /** La misma regla del inventario de gerencia: está en su punto de reorden y nadie la ha pedido. */
  pedir: boolean;
  pedido: PedidoProveedor | null;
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

// ---------- Marketing: atribución por campaña ----------

/** Una campaña en el panel de gerencia: del expediente o del MVP (el lanzamiento). */
export interface CampanaPanel {
  id: string;
  nombre: string;
  canal: string;
  tipo: string;
  /** true en las campañas que nacen con el MVP y se miden solo con enlaces con código. */
  delMvp: boolean;
  fechaInicio: string;
  fechaFin: string;
  inversionCop: number;
  /** Embudo del expediente. null donde la exportación no traía el dato. */
  embudo: { alcance: number | null; clics: number | null; mensajes: number | null; contactos: number | null; cotizaciones: number; ventas: number };
  /** Lo que el MVP ha medido con el código del enlace. */
  mvp: { cotizaciones: number; respondidas: number; ganadas: number; valorCop: number };
  /** Ventas atribuidas: expediente más MVP. */
  ventas: number;
  valorCop: number;
  /** Margen bruto de esas ventas (valor menos costo promedio). */
  margenCop: number;
  /** null sin inversión. */
  roas: number | null;
  costoPorVentaCop: number | null;
  /** ¿El margen de lo vendido cubre lo invertido? null sin inversión. */
  rentable: boolean | null;
  enlaces: { codigo: string; canal: string; url: string }[];
  alerta: { enviadaEn: string; roas: number; estado: 'enviada' | 'fallida' | 'sin_webhook' } | null;
}

export interface OpcionEscenario {
  clave: 'proporcional' | 'priorizado' | 'reasignado';
  nombre: string;
  descripcion: string;
  filas: { id: string; nombre: string; inversionCop: number; ventasEsperadasCop: number | null }[];
  inversionCop: number;
  /** Suma de lo que se puede proyectar con el ROAS del expediente. */
  ventasEsperadasCop: number;
  roas: number;
}

export interface PanelCampanas {
  campanas: CampanaPanel[];
  /** Lo más que puede costar conseguir una venta sin perder dinero: el margen bruto promedio por venta. */
  costoMaximoPorVentaCop: number;
  ticketPromedioCop: number;
  margenPromedioPct: number;
  /** ROAS a partir del cual el margen cubre la inversión (1 ÷ margen). */
  roasEquilibrio: number;
  umbralRoas: number;
  pauta: { inversionCop: number; valorCop: number; margenCop: number; roas: number | null };
  escenario: { recortePct: number; inversionActualCop: number; inversionNuevaCop: number; opciones: OpcionEscenario[]; recomendada: OpcionEscenario['clave'] };
}

// ---------- E-Commerce: cartera e inventario ----------

export const SEGMENTOS_RFM = ['Campeones', 'Leales', 'En desarrollo', 'En riesgo'] as const;
export type SegmentoRfm = (typeof SEGMENTOS_RFM)[number];

export interface Cartera {
  /** Fecha de corte del puntaje: el cierre del expediente. */
  corte: string;
  clientes: {
    id: string;
    nombre: string;
    tipo: Segmento;
    recenciaDias: number;
    frecuencia: number;
    montoCop: number;
    r: number;
    f: number;
    m: number;
    puntaje: number;
    segmento: SegmentoRfm;
  }[];
  segmentos: {
    segmento: SegmentoRfm;
    clientes: number;
    montoCop: number;
    participacionPct: number;
    descripcion: string;
    accion: string;
    descuentoMaxPct: number;
  }[];
  /** Valor del trimestre por tipo de cliente. */
  porTipo: { tipo: Segmento; clientes: number; compras: number; montoCop: number; ticketCop: number; participacionPct: number }[];
  margenMinimoPct: number;
}

export interface Reorden {
  sku: string;
  producto: string;
  existencias: number;
  stockMinimo: number;
  reposicionDias: number;
  /** Unidades vendidas de julio a septiembre de 2026 (INV-01). */
  vendidasTrimestre: number;
  /** Stock mínimo más lo que se vende mientras llega el pedido. */
  puntoReorden: number;
  /** Días que duran las existencias al ritmo del trimestre; null si no se vendió ninguna. */
  diasCobertura: number | null;
  /** Está en su punto de reorden o por debajo y no tiene un pedido en camino. */
  pedir: boolean;
  /** Unidades que dejan la bodega en el punto de reorden más un mes de ventas (al menos 1). */
  sugerido: number;
  /** El pedido al proveedor que está en camino, si lo hay. */
  pedido: PedidoProveedor | null;
}

/** Un pedido al proveedor que todavía no llega. */
export interface PedidoProveedor {
  unidades: number;
  pedidoEn: string;
  /** Fecha estimada de llegada (AAAA-MM-DD): el día del pedido más el tiempo de reposición. */
  llegaEn: string;
  /** Ya es la fecha estimada o pasó: toca registrar la llegada o llamar al proveedor. */
  porRecibir: boolean;
}

// ---------- Contenidos: base de conocimiento ----------

export interface EntradaConocimiento {
  id: string;
  categoria: string;
  pregunta: string;
  respuesta: string;
}

/** Lo que responde el asistente del catálogo. */
export interface RespuestaAsistente {
  texto: string;
  /** Tarjetas con los datos de la base: el precio y las existencias no los escribe la IA. */
  referencias: Referencia[];
  /** Si la persona quiere cotizar: la referencia y la cantidad para abrir el formulario de siempre. */
  cotizar: { sku: string; cantidad: number } | null;
  origen: 'gemini' | 'respaldo';
  /** Versión de las instrucciones con que respondió. */
  version: string;
}
