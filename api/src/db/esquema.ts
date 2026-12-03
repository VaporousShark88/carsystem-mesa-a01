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
  -- modelo: un vehículo concreto. motor: aplica a varias líneas de la marca. universal: confirmar con asesor.
  tipo       TEXT NOT NULL CHECK (tipo IN ('modelo','motor','universal')),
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

-- Campañas del MVP que no están en el expediente: hoy, la de lanzamiento de la nueva imagen.
CREATE TABLE IF NOT EXISTS campanas_mvp (
  campana_id         TEXT PRIMARY KEY CHECK (campana_id GLOB 'CMP-[0-9][0-9]'),
  nombre             TEXT NOT NULL,
  canal              TEXT NOT NULL,
  tipo               TEXT NOT NULL,
  fecha_inicio       TEXT NOT NULL,
  fecha_fin          TEXT NOT NULL,
  objetivo_declarado TEXT NOT NULL,
  inversion_cop      INTEGER NOT NULL CHECK (inversion_cop >= 0),
  nota_medicion      TEXT,
  CHECK (fecha_inicio <= fecha_fin)
) STRICT;

-- La alerta de ROAS sale una sola vez por campaña mientras siga bajo el umbral.
CREATE TABLE IF NOT EXISTS alertas_roas (
  campana_id TEXT PRIMARY KEY,
  enviada_en TEXT NOT NULL,
  roas       REAL NOT NULL CHECK (roas >= 0),
  umbral     REAL NOT NULL CHECK (umbral > 0),
  estado     TEXT NOT NULL CHECK (estado IN ('enviada','fallida','sin_webhook'))
) STRICT;

-- Base de conocimiento del frente de Contenidos: lo que la IA puede afirmar y lo que ve el cliente.
CREATE TABLE IF NOT EXISTS conocimiento (
  id        TEXT PRIMARY KEY CHECK (id GLOB 'KB-[0-9][0-9]'),
  categoria TEXT NOT NULL CHECK (length(trim(categoria)) > 0),
  pregunta  TEXT NOT NULL UNIQUE CHECK (length(trim(pregunta)) > 0),
  respuesta TEXT NOT NULL CHECK (length(trim(respuesta)) > 0),
  fuente    TEXT NOT NULL CHECK (length(trim(fuente)) > 0)
) STRICT;

-- Puntaje RFM de la cartera (scripts/rfm.mjs) y la regla comercial de cada segmento.
CREATE TABLE IF NOT EXISTS reglas_rfm (
  segmento          TEXT PRIMARY KEY CHECK (segmento IN ('Campeones','Leales','En desarrollo','En riesgo')),
  descripcion       TEXT NOT NULL,
  accion            TEXT NOT NULL,
  descuento_max_pct REAL NOT NULL CHECK (descuento_max_pct >= 0 AND descuento_max_pct <= 30)
) STRICT;

CREATE TABLE IF NOT EXISTS rfm (
  cliente_id    TEXT PRIMARY KEY REFERENCES clientes(cliente_id),
  recencia_dias INTEGER NOT NULL CHECK (recencia_dias >= 0),
  frecuencia    INTEGER NOT NULL CHECK (frecuencia > 0),
  monto_cop     INTEGER NOT NULL CHECK (monto_cop > 0),
  r             INTEGER NOT NULL CHECK (r BETWEEN 1 AND 3),
  f             INTEGER NOT NULL CHECK (f BETWEEN 1 AND 3),
  m             INTEGER NOT NULL CHECK (m BETWEEN 1 AND 3),
  puntaje       INTEGER NOT NULL CHECK (puntaje = r + f + m),
  segmento      TEXT NOT NULL REFERENCES reglas_rfm(segmento)
) STRICT;

-- Reglas de precio del frente de E-Commerce. La API las lee de aquí; la pantalla no calcula precios.
CREATE TABLE IF NOT EXISTS reglas_precio (
  codigo        TEXT PRIMARY KEY CHECK (length(trim(codigo)) > 0),
  tipo          TEXT NOT NULL CHECK (tipo IN ('segmento','oferta')),
  nombre        TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  segmento      TEXT CHECK (segmento IN ('Taller','Particular')),
  descuento_pct REAL NOT NULL CHECK (descuento_pct >= 0 AND descuento_pct <= 30),
  vigente_desde TEXT,
  vigente_hasta TEXT,
  activa        INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  CHECK (tipo <> 'segmento' OR segmento IS NOT NULL),
  CHECK (vigente_desde IS NULL OR vigente_hasta IS NULL OR vigente_desde <= vigente_hasta)
) STRICT;

CREATE TABLE IF NOT EXISTS parametros (
  clave       TEXT PRIMARY KEY,
  valor       TEXT NOT NULL,
  descripcion TEXT NOT NULL
) STRICT;

-- Usuarios del equipo y clientes con cuenta. La contraseña solo se guarda como hash (control 1).
CREATE TABLE IF NOT EXISTS usuarios (
  id         INTEGER PRIMARY KEY,
  usuario    TEXT NOT NULL UNIQUE CHECK (usuario GLOB '[a-z]*' AND length(usuario) BETWEEN 3 AND 30),
  nombre     TEXT NOT NULL CHECK (length(trim(nombre)) > 0),
  correo     TEXT,
  rol        TEXT NOT NULL CHECK (rol IN ('cliente','asesor','gerencia')),
  clave_hash TEXT NOT NULL CHECK (clave_hash LIKE 'scrypt$%'),
  activo     INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en  TEXT NOT NULL
) STRICT;

-- De cada sesión se guarda el hash del identificador, no el identificador.
CREATE TABLE IF NOT EXISTS sesiones (
  id         TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  creada_en  TEXT NOT NULL,
  expira_en  TEXT NOT NULL
) STRICT;

-- Cotizaciones del MVP. El histórico del expediente queda aparte como línea base.
CREATE TABLE IF NOT EXISTS cotizaciones (
  id                   INTEGER PRIMARY KEY,
  codigo               TEXT NOT NULL UNIQUE CHECK (codigo GLOB 'CS-[A-Z2-9][A-Z2-9][A-Z2-9][A-Z2-9][A-Z2-9][A-Z2-9]'),
  creada_en            TEXT NOT NULL,
  nombre               TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 2 AND 80),
  correo               TEXT NOT NULL CHECK (correo LIKE '_%@_%._%' AND length(correo) <= 120),
  tipo_cliente         TEXT NOT NULL CHECK (tipo_cliente IN ('Taller','Particular')),
  canal                TEXT NOT NULL CHECK (canal IN ('WhatsApp','Instagram','Facebook','Google','Referido','Mostrador','Teléfono','Correo','Otro')),
  campana              TEXT,
  sku                  TEXT NOT NULL REFERENCES referencias(sku),
  cantidad             INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 50),
  vehiculo_marca       TEXT,
  vehiculo_linea       TEXT,
  vehiculo_anio        INTEGER CHECK (vehiculo_anio BETWEEN 1990 AND 2035),
  mensaje              TEXT CHECK (mensaje IS NULL OR length(mensaje) <= 500),
  -- Ley 1581 de 2012: la base rechaza una solicitud sin autorización aunque no pase por la API.
  acepta_tratamiento   INTEGER NOT NULL CHECK (acepta_tratamiento = 1),
  -- Autorización separada para el seguimiento; por defecto no.
  autoriza_seguimiento INTEGER NOT NULL DEFAULT 0 CHECK (autoriza_seguimiento IN (0, 1)),
  rama                 TEXT NOT NULL CHECK (rama IN ('automatica','asesor')),
  estado               TEXT NOT NULL CHECK (estado IN ('respondida','pendiente_asesor','ganada','perdida')),
  precio_lista_cop     INTEGER NOT NULL CHECK (precio_lista_cop > 0),
  precio_unitario_cop  INTEGER CHECK (precio_unitario_cop > 0 AND precio_unitario_cop <= precio_lista_cop),
  total_cop            INTEGER CHECK (total_cop > 0),
  descuento_pct        REAL CHECK (descuento_pct >= 0),
  reglas_aplicadas     TEXT,
  vigente_hasta        TEXT,
  respondida_en        TEXT,
  segundos_respuesta   REAL CHECK (segundos_respuesta >= 0),
  -- Rama del asesor: la IA clasifica y redacta; el asesor confirma antes de enviar (control 8).
  urgencia             TEXT CHECK (urgencia IN ('alta','media','baja')),
  urgencia_motivo      TEXT,
  borrador             TEXT,
  ia_origen            TEXT CHECK (ia_origen IN ('gemini','respaldo')),
  ia_version           TEXT,
  respuesta_asesor     TEXT,
  respondida_por       INTEGER REFERENCES usuarios(id),
  -- Cierre: toda cotización cerrada queda con resultado y, si se perdió, con motivo.
  motivo_perdida       TEXT CHECK (motivo_perdida IN ('Precio','Compró a competidor','Respuesta tardía','Sin seguimiento','Sin disponibilidad','Otro')),
  cerrada_en           TEXT,
  cerrada_por          INTEGER REFERENCES usuarios(id),
  -- Baja del seguimiento: cada cotización tiene su enlace; la baja vale para todo el correo.
  baja_token           TEXT NOT NULL UNIQUE CHECK (length(baja_token) = 22),
  baja_en              TEXT,
  -- Cotización que nace de otra: una oferta aceptada o una sugerencia de la encuesta.
  origen_codigo        TEXT REFERENCES cotizaciones(codigo),
  origen_tipo          TEXT CHECK (origen_tipo IN ('oferta','encuesta')),
  CHECK ((origen_codigo IS NULL) = (origen_tipo IS NULL)),
  CHECK (total_cop IS NULL OR total_cop = precio_unitario_cop * cantidad),
  CHECK (estado <> 'pendiente_asesor' OR precio_unitario_cop IS NULL),
  CHECK ((estado = 'perdida') = (motivo_perdida IS NOT NULL)),
  CHECK ((estado IN ('ganada','perdida')) = (cerrada_en IS NOT NULL)),
  CHECK (estado <> 'ganada' OR precio_unitario_cop IS NOT NULL),
  CHECK (estado <> 'respondida' OR (precio_unitario_cop IS NOT NULL AND total_cop IS NOT NULL
         AND vigente_hasta IS NOT NULL AND respondida_en IS NOT NULL))
) STRICT;

CREATE INDEX IF NOT EXISTS idx_cotizaciones_estado ON cotizaciones (estado, creada_en);

-- Registro de todo mensaje que la API decide enviar. Make lo entrega; aquí queda la evidencia.
CREATE TABLE IF NOT EXISTS mensajes (
  id            INTEGER PRIMARY KEY,
  cotizacion_id INTEGER NOT NULL REFERENCES cotizaciones(id),
  tipo          TEXT NOT NULL CHECK (tipo IN ('cotizacion','aviso_asesor','recordatorio','oferta','encuesta')),
  destinatario  TEXT NOT NULL,
  asunto        TEXT NOT NULL,
  cuerpo        TEXT NOT NULL,
  estado        TEXT NOT NULL CHECK (estado IN ('pendiente','enviado','fallido','sin_webhook')),
  creado_en     TEXT NOT NULL,
  enviado_en    TEXT,
  detalle       TEXT
) STRICT;

-- Seguimiento: a lo sumo un recordatorio, una oferta y una encuesta por cotización, y nunca más
-- de dos mensajes. La fila guarda también lo que el cliente hizo con el mensaje.
CREATE TABLE IF NOT EXISTS seguimientos (
  id                  INTEGER PRIMARY KEY,
  cotizacion_id       INTEGER NOT NULL REFERENCES cotizaciones(id),
  tipo                TEXT NOT NULL CHECK (tipo IN ('recordatorio','oferta','encuesta')),
  -- Prueba A/B del recordatorio: A insiste en la vigencia del precio; B, en la disponibilidad.
  version             TEXT CHECK (version IN ('A','B')),
  enviado_en          TEXT NOT NULL,
  mensaje_id          INTEGER REFERENCES mensajes(id),
  -- Oferta: el precio nuevo y hasta cuándo vale.
  precio_unitario_cop INTEGER CHECK (precio_unitario_cop > 0),
  total_cop           INTEGER CHECK (total_cop > 0),
  vigente_hasta       TEXT,
  aceptada_en         TEXT,
  -- Encuesta: la fecha sugerida de recompra y la respuesta del cliente.
  fecha_recompra      TEXT,
  calificacion        INTEGER CHECK (calificacion BETWEEN 1 AND 5),
  comentario          TEXT CHECK (comentario IS NULL OR length(comentario) <= 500),
  respondida_en       TEXT,
  UNIQUE (cotizacion_id, tipo),
  CHECK ((tipo = 'recordatorio') = (version IS NOT NULL)),
  CHECK ((tipo = 'oferta') = (precio_unitario_cop IS NOT NULL AND total_cop IS NOT NULL AND vigente_hasta IS NOT NULL)),
  CHECK (tipo = 'oferta' OR aceptada_en IS NULL),
  CHECK (tipo = 'encuesta' OR (fecha_recompra IS NULL AND calificacion IS NULL AND respondida_en IS NULL))
) STRICT;

-- Las reglas del seguimiento también viven en la base: sin autorización o después de la baja
-- no se puede registrar un mensaje, y el tercero se rechaza, aunque no pase por la API.
CREATE TRIGGER IF NOT EXISTS seguimientos_con_autorizacion BEFORE INSERT ON seguimientos
WHEN (SELECT autoriza_seguimiento = 0 OR baja_en IS NOT NULL FROM cotizaciones WHERE id = NEW.cotizacion_id)
BEGIN SELECT RAISE(ABORT, 'El cliente no autorizó el seguimiento o se dio de baja'); END;
CREATE TRIGGER IF NOT EXISTS seguimientos_maximo_dos BEFORE INSERT ON seguimientos
WHEN (SELECT COUNT(*) FROM seguimientos WHERE cotizacion_id = NEW.cotizacion_id) >= 2
BEGIN SELECT RAISE(ABORT, 'Máximo dos mensajes de seguimiento por cotización'); END;

-- Trazabilidad: usuario y hora de cada cambio de estado o de precio (control 6).
CREATE TABLE IF NOT EXISTS auditoria (
  id          INTEGER PRIMARY KEY,
  ocurrido_en TEXT NOT NULL,
  usuario_id  INTEGER REFERENCES usuarios(id),
  usuario     TEXT NOT NULL,
  accion      TEXT NOT NULL,
  entidad     TEXT NOT NULL,
  entidad_id  TEXT NOT NULL,
  antes       TEXT,
  despues     TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS idx_auditoria_entidad ON auditoria (entidad, entidad_id);

-- El registro solo crece: ni la API ni nadie con acceso a la base puede corregirlo o borrarlo.
CREATE TRIGGER IF NOT EXISTS auditoria_sin_cambios BEFORE UPDATE ON auditoria
BEGIN SELECT RAISE(ABORT, 'El registro de auditoría no se modifica'); END;
CREATE TRIGGER IF NOT EXISTS auditoria_sin_borrados BEFORE DELETE ON auditoria
BEGIN SELECT RAISE(ABORT, 'El registro de auditoría no se borra'); END;

-- Llegadas a la tienda con un enlace de campaña (?c=IG-CMP06) o desde otra página: red social,
-- landing page, buscador. Sin datos personales: la hora, el código y el dominio de la página anterior.
-- Tabla nueva sin cambiar VERSION_ESQUEMA: se crea sola en el arranque y no toca las demás.
CREATE TABLE IF NOT EXISTS llegadas (
  id         INTEGER PRIMARY KEY,
  llegada_en TEXT NOT NULL,
  codigo     TEXT CHECK (codigo IS NULL OR codigo GLOB '[A-Z0-9]*-[A-Z0-9]*'),
  origen     TEXT NOT NULL CHECK (length(origen) BETWEEN 2 AND 40),
  tipo       TEXT NOT NULL CHECK (tipo IN ('Red social','Mensajería','Buscador','Correo','Landing page','Otra página')),
  referente  TEXT CHECK (referente IS NULL OR length(referente) <= 120),
  CHECK (codigo IS NOT NULL OR referente IS NOT NULL)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_llegadas_fecha ON llegadas (llegada_en);

-- Pedidos al proveedor: gerencia pide cuando una referencia llega a su punto de reorden y registra la
-- llegada, que suma a las existencias. Un solo pedido en camino por referencia.
-- Tabla nueva sin cambiar VERSION_ESQUEMA: se crea sola en el arranque y no toca las demás.
CREATE TABLE IF NOT EXISTS pedidos_proveedor (
  id          INTEGER PRIMARY KEY,
  sku         TEXT NOT NULL REFERENCES referencias(sku),
  unidades    INTEGER NOT NULL CHECK (unidades BETWEEN 1 AND 500),
  pedido_en   TEXT NOT NULL,
  llega_en    TEXT NOT NULL CHECK (llega_en GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  recibido_en TEXT,
  recibidas   INTEGER CHECK (recibidas IS NULL OR recibidas BETWEEN 1 AND 500),
  CHECK ((recibido_en IS NULL) = (recibidas IS NULL))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pedidos_en_camino ON pedidos_proveedor (sku) WHERE recibido_en IS NULL;
`;
