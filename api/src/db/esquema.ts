// Esquema relacional de Carsystem CONNECT.
// Las restricciones (CHECK, llaves foráneas, tablas STRICT) rechazan un dato inválido aunque
// no pase por la interfaz ni por la validación de la API (control 3).

export const ESQUEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS referencias (
  sku                   TEXT PRIMARY KEY CHECK (sku GLOB '[A-Z][A-Z]-[0-9][0-9][0-9]'),
  producto              TEXT NOT NULL CHECK (length(trim(producto)) > 0),
  categoria             TEXT NOT NULL CHECK (categoria IN ('Frenos','Motor','Suspensión','Eléctrico','Refrigeración','Filtros')),
  precio_cop            INTEGER NOT NULL CHECK (precio_cop > 0),
  marca                 TEXT NOT NULL,
  referencia_fabricante TEXT NOT NULL,
  compatibilidad        TEXT NOT NULL,
  especificacion        TEXT NOT NULL,
  garantia_meses        INTEGER NOT NULL CHECK (garantia_meses >= 0),
  proveedor             TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS inventario (
  sku                       TEXT PRIMARY KEY REFERENCES referencias(sku),
  ubicacion                 TEXT NOT NULL,
  stock_registrado          INTEGER NOT NULL CHECK (stock_registrado >= 0),
  -- Existencias reales: conteo físico del 30 de septiembre (INV-01). Es el dato que usa la API.
  existencias               INTEGER NOT NULL CHECK (existencias >= 0),
  stock_minimo              INTEGER NOT NULL CHECK (stock_minimo >= 0),
  tiempo_reposicion_dias    INTEGER NOT NULL CHECK (tiempo_reposicion_dias > 0),
  costo_promedio_cop        INTEGER NOT NULL CHECK (costo_promedio_cop > 0),
  ultima_actualizacion_hoja TEXT NOT NULL,
  fecha_conteo_fisico       TEXT NOT NULL,
  unidades_vendidas_jul_sep INTEGER NOT NULL CHECK (unidades_vendidas_jul_sep >= 0)
) STRICT;

CREATE TABLE IF NOT EXISTS compatibilidades (
  id         INTEGER PRIMARY KEY,
  sku        TEXT NOT NULL REFERENCES referencias(sku),
  marca      TEXT NOT NULL CHECK (length(trim(marca)) > 0),
  linea      TEXT NOT NULL CHECK (length(trim(linea)) > 0),
  anio_desde INTEGER CHECK (anio_desde BETWEEN 1990 AND 2035),
  anio_hasta INTEGER CHECK (anio_hasta BETWEEN 1990 AND 2035),
  nota       TEXT,
  CHECK (anio_desde IS NULL OR anio_hasta IS NULL OR anio_desde <= anio_hasta),
  UNIQUE (sku, marca, linea)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_compatibilidades_vehiculo ON compatibilidades (marca, linea);

CREATE TABLE IF NOT EXISTS clientes (
  cliente_id              TEXT PRIMARY KEY CHECK (cliente_id GLOB 'C[0-9][0-9][0-9]'),
  nombre                  TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  segmento                TEXT NOT NULL CHECK (segmento IN ('Taller','Particular')),
  canal_preferido         TEXT NOT NULL,
  ciudad                  TEXT,
  zona                    TEXT,
  fecha_registro          TEXT,
  contacto                TEXT NOT NULL,
  telefono                TEXT NOT NULL,
  vehiculo_o_especialidad TEXT NOT NULL,
  condicion_pago          TEXT NOT NULL,
  autoriza_tratamiento    TEXT NOT NULL CHECK (autoriza_tratamiento IN ('Sí','No','No registrado'))
) STRICT;

CREATE TABLE IF NOT EXISTS campanas (
  campana_id                    TEXT PRIMARY KEY,
  nombre                        TEXT NOT NULL,
  canal                         TEXT NOT NULL,
  tipo                          TEXT NOT NULL,
  fecha_inicio                  TEXT NOT NULL,
  fecha_fin                     TEXT NOT NULL,
  objetivo_declarado            TEXT NOT NULL,
  inversion_cop                 INTEGER NOT NULL CHECK (inversion_cop >= 0),
  publicaciones                 INTEGER NOT NULL CHECK (publicaciones >= 0),
  alcance                       INTEGER NOT NULL CHECK (alcance >= 0),
  interacciones                 INTEGER NOT NULL CHECK (interacciones >= 0),
  clics                         INTEGER CHECK (clics >= 0),
  mensajes_recibidos_plataforma INTEGER NOT NULL CHECK (mensajes_recibidos_plataforma >= 0),
  contactos_registrados         INTEGER NOT NULL CHECK (contactos_registrados >= 0),
  cotizaciones_con_origen       INTEGER NOT NULL CHECK (cotizaciones_con_origen >= 0),
  ventas_con_origen             INTEGER NOT NULL CHECK (ventas_con_origen >= 0),
  valor_ventas_con_origen_cop   INTEGER NOT NULL CHECK (valor_ventas_con_origen_cop >= 0),
  nota_medicion                 TEXT,
  CHECK (fecha_inicio <= fecha_fin)
) STRICT;

-- Histórico del expediente (julio a septiembre de 2026): es la línea base y no se modifica.
CREATE TABLE IF NOT EXISTS historico_cotizaciones (
  cotizacion_id   TEXT PRIMARY KEY CHECK (cotizacion_id GLOB 'Q[0-9][0-9][0-9]'),
  fecha           TEXT NOT NULL,
  cliente_id      TEXT NOT NULL REFERENCES clientes(cliente_id),
  sku             TEXT NOT NULL REFERENCES referencias(sku),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  canal           TEXT NOT NULL CHECK (canal IN ('WhatsApp','Teléfono','Mostrador','Instagram','Correo')),
  horas_respuesta REAL NOT NULL CHECK (horas_respuesta >= 0),
  estado          TEXT NOT NULL CHECK (estado IN ('Ganada','Perdida')),
  motivo_perdida  TEXT,
  CHECK ((estado = 'Ganada' AND motivo_perdida IS NULL) OR (estado = 'Perdida' AND motivo_perdida IS NOT NULL))
) STRICT;

CREATE TABLE IF NOT EXISTS historico_ventas (
  venta_id      TEXT PRIMARY KEY CHECK (venta_id GLOB 'V[0-9][0-9][0-9]'),
  cotizacion_id TEXT NOT NULL UNIQUE REFERENCES historico_cotizaciones(cotizacion_id),
  fecha         TEXT NOT NULL,
  cliente_id    TEXT NOT NULL REFERENCES clientes(cliente_id),
  sku           TEXT NOT NULL REFERENCES referencias(sku),
  cantidad      INTEGER NOT NULL CHECK (cantidad > 0),
  valor_cop     INTEGER NOT NULL CHECK (valor_cop > 0)
) STRICT;

CREATE TABLE IF NOT EXISTS historico_interacciones (
  interaccion_id            TEXT PRIMARY KEY,
  fecha                     TEXT NOT NULL,
  hora_entrada              TEXT NOT NULL,
  canal                     TEXT NOT NULL,
  cliente_id                TEXT REFERENCES clientes(cliente_id),
  origen_contacto           TEXT NOT NULL,
  campana_id                TEXT REFERENCES campanas(campana_id),
  asesor_id                 TEXT,
  motivo                    TEXT NOT NULL,
  cotizacion_id             TEXT REFERENCES historico_cotizaciones(cotizacion_id),
  sku_consultado            TEXT REFERENCES referencias(sku),
  minutos_primera_respuesta INTEGER CHECK (minutos_primera_respuesta >= 0),
  minutos_envio_precio      INTEGER CHECK (minutos_envio_precio >= 0),
  resultado                 TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS publicaciones (
  post_id           TEXT PRIMARY KEY,
  fecha             TEXT NOT NULL,
  red               TEXT NOT NULL,
  formato           TEXT NOT NULL,
  tema              TEXT NOT NULL,
  texto             TEXT NOT NULL,
  campana_id        TEXT NOT NULL REFERENCES campanas(campana_id),
  pagada            TEXT NOT NULL CHECK (pagada IN ('Sí','No')),
  alcance           INTEGER NOT NULL CHECK (alcance >= 0),
  me_gusta          INTEGER NOT NULL CHECK (me_gusta >= 0),
  comentarios       INTEGER NOT NULL CHECK (comentarios >= 0),
  compartidos       INTEGER NOT NULL CHECK (compartidos >= 0),
  guardados         INTEGER NOT NULL CHECK (guardados >= 0),
  interacciones     INTEGER NOT NULL CHECK (interacciones >= 0),
  clics_enlace      INTEGER CHECK (clics_enlace >= 0),
  mensajes_directos INTEGER NOT NULL CHECK (mensajes_directos >= 0)
) STRICT;

CREATE TABLE IF NOT EXISTS pqr (
  pqr_id          TEXT PRIMARY KEY,
  fecha           TEXT NOT NULL,
  cliente_id      TEXT NOT NULL REFERENCES clientes(cliente_id),
  venta_id        TEXT REFERENCES historico_ventas(venta_id),
  cotizacion_id   TEXT REFERENCES historico_cotizaciones(cotizacion_id),
  sku             TEXT NOT NULL REFERENCES referencias(sku),
  tipo            TEXT NOT NULL CHECK (tipo IN ('Garantía','Reclamo','Queja','Petición')),
  canal           TEXT NOT NULL,
  descripcion     TEXT NOT NULL,
  estado          TEXT NOT NULL CHECK (estado IN ('Abierta','Cerrada')),
  dias_resolucion INTEGER CHECK (dias_resolucion >= 0),
  responsable     TEXT
) STRICT;
`;
