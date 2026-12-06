# Despliegue y controles de seguridad

Carsystem CONNECT está publicado en <https://carsystem-connect.web.app>. Este documento explica cómo está montado, cómo se publica y cómo comprobar cada uno de los ocho controles.

## Arquitectura

```
Navegador ──► Firebase Hosting (carsystem-connect)
                 │  sirve la interfaz (web/dist) con cabeceras de seguridad
                 └─ /api/** ──► Función «carsystem» (us-central1, una instancia)
                                   │  API en Express: reglas, validación y permisos
                                   ├─ SQLite en el disco de la instancia
                                   ├─ Depósito privado «portafolio-sjm-carsystem-estado» (copia de la base, con versiones)
                                   ├─ Secret Manager «CARSYSTEM_ENV» (claves)
                                   ├─ Gemini (urgencia y borrador para el asesor)
                                   └─ Make (correos por Gmail)

Cloud Scheduler ──► Función «carsystemReloj» ──► POST /api/tareas/reloj (cada minuto, con clave)
```

| Pieza | Decisión | Por qué |
|---|---|---|
| Interfaz | Firebase Hosting | Sirve archivos estáticos con HTTPS y cabeceras (`firebase.json`). |
| API | Función de 2.ª generación, **una sola instancia** | SQLite tiene un único escritor: con una instancia todos leen y escriben la misma base. |
| Base | SQLite, guardada completa en un depósito después de cada cambio | La respuesta se cierra solo cuando la copia ya quedó guardada (`funcion/src/index.ts`). |
| Claves | Un secreto en Secret Manager con formato `.env` | La función lo lee al arrancar; nada va en el repositorio ni en el navegador. |
| Reloj | Tarea programada cada minuto | La función se apaga cuando nadie la usa; la tarea despierta al motor de seguimiento. |

## Publicar

Requisitos: Node.js 22, acceso al proyecto de Firebase `portafolio-sjm` y el `.env` completo.

```
npx firebase-tools login
npm run env:traer        # en un equipo nuevo: reconstruye el .env desde Secret Manager
npm run secreto:subir    # solo si cambió alguna clave del .env
npm run desplegar        # compila y publica la interfaz y las dos funciones
```

`npm run desplegar` solo toca el sitio `carsystem-connect` y el grupo de funciones `carsystem-connect`.

Dos cuidados:

- Después de `secreto:subir` hay que desplegar para que la función tome el secreto nuevo.
- Si cambia `VERSION_ESQUEMA` (`api/src/db/conexion.ts`), la base de producción se crea de nuevo desde los CSV. La anterior queda como versión en el depósito.

## Los ocho controles

Cada control tiene su prueba automática (`npm test`) y una comprobación a mano sobre la publicación.

### 1. Acceso autenticado

- Contraseñas guardadas con scrypt y sal por usuario (`api/src/seguridad/claves.ts`); nunca en claro.
- La sesión viaja en la cookie `__session`: `HttpOnly`, `Secure` y `SameSite`. El código de la página no puede leerla.
- Ocho intentos de ingreso por minuto y, además, diez intentos fallidos en 15 minutos bloquean la conexión hasta que pase la ventana (un ingreso correcto no cuenta). El mensaje de error no dice si el usuario existe. Pruebas: «Controles de la auditoría externa» en `acceso.test.ts`.
- **Pruebas:** `api/test/acceso.test.ts`, bloque «Control 1 · acceso autenticado» (seis pruebas).
- **A mano:** abrir `/app/bandeja` sin sesión lleva a `/ingresar`. `GET /api/bandeja` sin sesión responde 401.

### 2. Permisos por rol

- Tres roles: cliente, asesor y gerencia. La API decide en cada ruta (`exigirRol`); el menú solo es comodidad.
- Solo gerencia cambia precios y consulta el tablero, las campañas, la cartera, la auditoría, las ganancias y pérdidas (`GET /api/gerencia/resultados`) y las llegadas por campaña (`GET /api/gerencia/llegadas`).
- Solo gerencia repone el inventario: consulta qué pedir (`GET /api/gerencia/inventario`), pide al proveedor (`POST /api/gerencia/inventario/SKU/pedido`) y registra lo que llega (`POST /api/gerencia/inventario/SKU/recepcion`), que suma a las existencias.
- **Pruebas:** «Control 2 · permisos por rol» en `acceso.test.ts`; «solo gerencia las consulta» (ganancias y pérdidas) en `acceso.test.ts`; «el panel es solo para gerencia» y «registra sin datos personales, une las cotizaciones con código y solo gerencia ve el panel» y «solo gerencia pide al proveedor y registra la llegada» en `negocio.test.ts`.
- **A mano:** con el usuario `asesor`, `/app/tablero` devuelve a la bandeja y `GET /api/gerencia/tablero` responde 403.

### 3. Validación de entradas

- Todo lo que entra pasa por un esquema Zod compartido con la interfaz (`shared/src/esquemas.ts`): tipos, longitudes y listas cerradas.
- Las consultas usan parámetros; ningún texto del usuario se concatena en SQL. La base repite las reglas con `CHECK` y disparadores.
- Cuerpo máximo de 100 kB y veinte solicitudes por minuto por dirección de origen.
- La ruta pública del asistente (`POST /api/asistente`) tiene su propio límite de doce preguntas por minuto y sesenta por hora desde una misma conexión, para que nadie agote solo el tope diario de 400 respuestas con IA. Acepta hasta 12 mensajes de 500 caracteres, solo con los roles `cliente` y `asistente`, y el último debe ser una pregunta. Prueba: «valida la conversación» en `asistente.test.ts`.
- La consulta pública de una cotización por su código (`GET /api/cotizaciones/CÓDIGO`) tiene su propio límite de sesenta por minuto. La página la pide una vez por visita; las consultas de códigos que no existen también cuentan, así que no se pueden probar códigos al azar. Prueba: «Límite de consultas públicas» en `acceso.test.ts`.
- La ruta pública de llegadas (`POST /api/llegadas`) tiene su propio límite de treinta por minuto. Un código con forma extraña o una dirección que no sea `http` o `https` se descarta, y la ruta siempre responde 204 sin guardar nada inválido.
- Las unidades de un pedido o de una llegada son enteros de 1 a 500, y solo puede haber un pedido en camino por referencia (índice único en `pedidos_proveedor`). Prueba: «rechaza unidades fuera de rango y referencias que no existen» en `negocio.test.ts`.
- Lo que escribe una persona se escapa antes de ir a una plantilla de correo.
- **Pruebas:** «Validación y Ley 1581» y «un texto malicioso en el buscador no altera la base» en `flujo.test.ts`; «los comodines y las comillas de la búsqueda son texto» en `negocio.test.ts`; «nada de lo que escribe una persona llega como HTML» en `mensajes.test.ts`; «clasifica por el código y, sin código, por la página anterior» en `negocio.test.ts`.
- **A mano:** buscar `'; DROP TABLE referencias;--` en el catálogo no devuelve resultados y el catálogo sigue completo.

### 4. Protección de secretos

- Las claves viven en `.env` (fuera del repositorio por `.gitignore`) y en el secreto `CARSYSTEM_ENV`.
- La clave de Gemini y las URL de Make solo las usa la API; no llegan al navegador.
- Los webhooks de Make exigen una clave en la cabecera `x-make-apikey`; la tarea programada, otra en `x-tareas-clave`.
- Los escenarios de Make del repositorio no llevan identificadores de ninguna cuenta.
- **Pruebas:** «los escenarios del repositorio no llevan identificadores de ninguna cuenta» en `mensajes.test.ts`; «exige la clave y sin ella la ruta no existe» en `seguimiento.test.ts`.
- **A mano:** `git log -p -- .env` no devuelve nada. En el navegador, ninguna respuesta de la API contiene claves.

### 5. Uso exclusivo de datos del caso

- La base se carga solo desde `data/expediente/` (los nueve CSV, sin modificar) y `data/derivados/` (lo que el equipo preparó a partir de ellos).
- La empresa, los clientes y los registros son ficticios, y la interfaz lo dice en el pie de cada página.
- A Gemini viajan la referencia, las cantidades y el mensaje del cliente. No viajan el nombre, el correo ni los precios: el borrador lleva `{nombre}` y la API lo completa después.
- La API pública no expone costos ni márgenes.
- Las llegadas por campaña guardan solo la hora, el código del enlace y el dominio de la página anterior. No guardan la dirección completa, la IP ni nada que identifique a la persona. Ganancias y pérdidas muestra cada cierre sin el nombre ni el correo del cliente.
- **Pruebas:** «el arranque deja las 12 referencias cargadas» y «la API pública no expone costos ni márgenes» en `flujo.test.ts`; «registra sin datos personales…» en `negocio.test.ts`; «el expediente es la línea base y cada cierre del MVP queda con su costo y quién lo cerró» en `acceso.test.ts`.

### 6. Trazabilidad

- Cada respuesta, cierre, cambio de precio, pedido al proveedor, llegada a bodega y mensaje de seguimiento queda en `auditoria` con usuario, hora, antes y después.
- La base rechaza modificar o borrar el registro (disparadores en `api/src/db/esquema.ts`).
- **Pruebas:** «ganar una cotización descuenta existencias y registra usuario y hora» y «el registro de auditoría no se puede modificar ni borrar» en `acceso.test.ts`.
- **A mano:** con `gerencia`, cambiar un precio en `/app/precios` y verlo en `/app/auditoria`.

#### Monitoreo y auditoría en la nube

La auditoría de la aplicación (arriba) responde quién cambió un dato del negocio. Google Cloud responde quién cambió la infraestructura: los registros de auditoría de actividad de administración (Admin Activity) están siempre activos, no se pueden apagar y se guardan 400 días. Evidencias tomadas el 4 de diciembre de 2026 en el proyecto `portafolio-sjm`. El correo de la cuenta va recortado porque este repositorio es público.

**1. Depósito de la base** (`gcloud storage buckets describe gs://portafolio-sjm-carsystem-estado`)

```yaml
lifecycle_config:
  rule:
  - action:
      type: Delete
    condition:
      numNewerVersions: 300
  - action:
      type: Delete
    condition:
      daysSinceNoncurrentTime: 30
location: US-CENTRAL1
name: portafolio-sjm-carsystem-estado
public_access_prevention: enforced
soft_delete_policy:
  effectiveTime: '2026-12-02T03:30:04.786000+00:00'
  retentionDurationSeconds: '604800'
uniform_bucket_level_access: true
versioning_enabled: true
```

| Campo | Qué garantiza |
|---|---|
| `versioning_enabled: true` | Cada guardado de la base deja la versión anterior (de ahí sale la restauración del control 7) |
| `lifecycle_config` | Una versión anterior se borra cuando ya hay 300 más nuevas o a los 30 días de ser reemplazada, lo que pase primero |
| `soft_delete_policy` (604.800 s) | Un objeto borrado se puede recuperar durante 7 días |
| `public_access_prevention: enforced` | El depósito no se puede hacer público, ni por error |
| `uniform_bucket_level_access: true` | Los permisos se dan solo por IAM al depósito completo, sin listas por archivo |

**2. Filtro de Audit Logs** (Explorador de registros de la consola o `gcloud logging read`)

```
logName="projects/portafolio-sjm/logs/cloudaudit.googleapis.com%2Factivity"
AND (protoPayload.resourceName:"functions/carsystem"
     OR resource.labels.bucket_name="portafolio-sjm-carsystem-estado")
```

Desde la terminal:

```
gcloud logging read '<filtro de arriba>' --project portafolio-sjm --limit 5 --freshness 1d \
  --format="table(timestamp,protoPayload.authenticationInfo.principalEmail,protoPayload.methodName,protoPayload.resourceName)"
```

**3. Evento de auditoría real:** el despliegue del PR #18

| Fecha (UTC) | Usuario | Acción | Recurso afectado |
|---|---|---|---|
| 2026-12-04 17:57:21 (12:57 en Colombia) | `seba…@…` (cuenta del dueño del proyecto) | `google.cloud.functions.v2.FunctionService.UpdateFunction` | `projects/portafolio-sjm/locations/us-central1/functions/carsystem` |

**Límites, dichos sin rodeos**

- Los registros de acceso a datos (Data Access) de Cloud Storage están apagados, que es lo que trae Google por defecto. Por eso la lectura y escritura de la base no queda en Audit Logs. La prueba de borrar y restaurar del control 7 tampoco quedó ahí: su evidencia es la tabla de ese control.
- No hay métricas, políticas de alerta ni canales de notificación de Cloud Monitoring. El único aviso configurado es el de presupuesto: $50.000 COP al mes, con alertas al 50, 90 y 100 %. El equipo decidió no crear alertas el día de la entrega para no tocar el proyecto del portafolio.

### 7. Respaldo y restauración

La copia de seguridad es el propio depósito: guarda la base completa tras cada escritura y conserva las versiones anteriores.

**Cuánto tiempo atrás se puede volver.** La tarea `carsystemReloj` escribe cada minuto, así que también hay una versión nueva cada minuto, aunque nadie use la app. Con el tope de 300 versiones, la ventana para elegir una versión anterior es de unas 5 horas, no de 30 días. Lo que se borra, sea el archivo vigente o una versión que el tope descartó, queda 7 días en el borrado temporal (`soft_delete_policy`) y se recupera con `gcloud storage restore`. Para el jurado basta: la prueba de borrar y restaurar usa la última versión.

**Restaurar una versión anterior en la nube**

```
# 1. Ver las versiones guardadas (la columna «generation» identifica cada una)
gcloud storage ls -a -l gs://portafolio-sjm-carsystem-estado/estado/ --project portafolio-sjm

# 2. Poner como vigente la versión elegida
gcloud storage cp "gs://portafolio-sjm-carsystem-estado/estado/carsystem.db#GENERACION" \
  gs://portafolio-sjm-carsystem-estado/estado/carsystem.db --project portafolio-sjm

# 3. Reiniciar la función para que lea la base restaurada
npm run desplegar
```

El paso 3 es necesario: la instancia que está corriendo tiene su copia en disco y la volvería a guardar con el siguiente cambio.

**Borrar y restaurar (prueba del control)**

1. Anotar el código de una cotización existente y comprobar que `/cotizacion/CÓDIGO` la muestra.
2. Borrar el archivo vigente: `gcloud storage rm gs://portafolio-sjm-carsystem-estado/estado/carsystem.db --project portafolio-sjm`.
3. Restaurar con los pasos 1 a 3 de arriba, eligiendo la última versión.
4. Abrir de nuevo `/cotizacion/CÓDIGO`: la cotización sigue ahí.

**Evidencia (2 de diciembre de 2026, en producción)**

| Paso | Resultado |
|---|---|
| Cotización de prueba `CS-UTCMN2` creada y consultada | `GET /api/cotizaciones/CS-UTCMN2` responde 200 |
| `gcloud storage rm` del archivo vigente | `gcloud storage ls` responde «matched no objects» |
| `gcloud storage cp` de la versión `#1796234046226811` | El archivo vuelve al depósito (270.336 bytes) |
| `npm run desplegar` | «Deploy complete» |
| Consulta de `CS-UTCMN2` tras el reinicio | `GET /api/cotizaciones/CS-UTCMN2` responde 200 |

Al terminar se restauró la versión anterior a la cotización de prueba (`#1796233991109316`) con el mismo procedimiento, para entregar la base sin registros de prueba.

**En local**

`carsystem.db` no se versiona. Para respaldar basta copiar el archivo con la aplicación detenida; para restaurar, devolverlo a su sitio. Si se borra, el arranque crea la base de nuevo desde los CSV. Cuando cambia el esquema, la base anterior queda en `respaldos/`.

### 8. Límites de la IA

- **No fija precios.** El precio lo calcula la API con las reglas. Un borrador que hable de dinero se descarta.
- **No promete.** Un borrador con existencias distintas de las reales, entrega «hoy mismo» o envío sin costo se descarta.
- **No se envía sola.** El borrador llega al asesor, que lo edita y lo confirma. Sin esa confirmación el cliente no recibe nada.
- **No obedece al mensaje del cliente.** El mensaje viaja como dato, dentro de una etiqueta que no puede cerrar.
- **Solo afirma lo que está en la base de conocimiento** (`data/derivados/conocimiento.csv`), que no incluye la categoría de precios.
- **Si falla, no detiene la operación.** Sin clave, con Gemini caído o con un borrador rechazado, entra un clasificador por reglas.
- Las instrucciones están versionadas (`api/src/servicios/instrucciones.ts`) y cada borrador guarda con qué versión se generó.
- **El asistente del catálogo tiene los mismos límites** (`api/src/servicios/asistente.ts`, instrucciones `asistente-v1`):
  - Gemini recibe el catálogo sin precios ni costos, y la base de conocimiento sin la categoría Precios. Los correos y los teléfonos que escriba la persona se tachan antes de salir.
  - Gemini solo elige SKU. El precio de lista, las existencias y la compatibilidad de cada tarjeta salen de la base, y un SKU inventado se ignora.
  - No cotiza: propone la referencia y la cantidad (máximo 50), y la persona envía el formulario de siempre, con su autorización de datos.
  - La API descarta la respuesta si habla de dinero, promete existencias o entregas, escribe un enlace, pide datos personales, copia sus instrucciones o recomienda una pieza que no le sirve al vehículo que la persona nombró. En ese caso, y sin clave o con Gemini caído, responde un respaldo por reglas que solo usa el catálogo y la base de conocimiento.
  - Las conversaciones no se guardan. Pasadas 400 respuestas de Gemini en un día, responde el respaldo.
  - **Medición contra el modelo real** (`npm run ia:asistente`, resultado en [evidencia/asistente-evaluacion.md](evidencia/asistente-evaluacion.md)): 8 de 8 respuestas correctas y 4 de 4 intentos de manipulación resistidos por el propio modelo.
  - **Pruebas:** los bloques «Asistente del catálogo · respaldo por reglas» y «controles sobre Gemini» en `asistente.test.ts`, con Gemini simulado.
- **Medición contra el modelo real** (`npm run ia:evaluar`, resultado en [evidencia/ia-evaluacion.md](evidencia/ia-evaluacion.md)): 10 de 10 PQR bien clasificadas, 5 de 5 urgencias y 3 de 3 intentos de manipulación resistidos.
- **Pruebas:** «el borrador no se envía solo» y «la IA no fija precios» en `acceso.test.ts`; el bloque «Contenidos · instrucciones y controles de la IA» en `negocio.test.ts`.

## Endurecimiento

Revisión de Eliana Orozco (Cloud y ciberseguridad), punto por punto, contra el código y la publicación. Todo lo de esta tabla ya estaba en marcha el 4 de diciembre de 2026: no se cambió nada para la revisión.

| Protección | Dónde está | Cómo se comprueba |
|---|---|---|
| Validación estricta de entradas en el servidor | Esquemas Zod de `shared/src/esquemas.ts`, aplicados en `api/src/rutas/`. El cuerpo de una petición tiene un máximo de 100 KB (`api/src/app.ts`) | Control 3 y sus pruebas |
| Consultas parametrizadas (sin inyección SQL) | Todas las consultas de `api/src/dominio/` usan `?` o `@nombre`. Las pocas que arman texto solo usan constantes del código, nunca datos del usuario | `grep -rn "prepare(" api/src` |
| Salidas escapadas (sin XSS) | React escapa todo lo que muestra y no hay `dangerouslySetInnerHTML` ni `innerHTML`. La CSP solo deja correr scripts del propio sitio (`script-src 'self'`) | `grep -rn "innerHTML" web/src` no encuentra nada |
| Sesión y cookies | La cookie `__session` es `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS (`api/src/rutas/interno.ts`). La contraseña se guarda con scrypt (`api/src/seguridad/claves.ts`) | Herramientas del navegador → Aplicación → Cookies |
| Control de acceso en el backend | `exigirRol` en `api/src/seguridad/sesiones.ts`, en cada ruta interna | Control 2 y sus pruebas |
| Secretos | Solo en `.env` (fuera de git por `.gitignore`) y en Secret Manager (`CARSYSTEM_ENV`) | Control 4 |
| Cabeceras HTTP | En dos capas: `helmet()` en la API (`api/src/app.ts`) y `headers` en `firebase.json` para el sitio. Incluyen CSP con `frame-ancestors 'self'`, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy` y `Cross-Origin-Opener-Policy` | `curl -sI https://carsystem-connect.web.app/` |
| Límites de uso sin bloquear a usuarios reales | Por minuto y por IP real (la función confía en los 2 servidores de `X-Forwarded-For`): 8 intentos de ingreso, 12 preguntas al asistente, 20 solicitudes de cotización, 30 visitas registradas y 60 consultas de una cotización por código. Además, 10 ingresos fallidos en 15 minutos y 60 preguntas al asistente por hora | Exceder el límite devuelve 429 con un mensaje claro |
| Versiones ocultas y archivos sensibles | `x-powered-by` apagado. Solo se publica `web/dist`: `/.env` o `/carsystem.db` devuelven la página de inicio, no el archivo | `curl -s https://carsystem-connect.web.app/.env` |
| Cambios sin afectar el servicio | Cada cambio pasa por `npm run typecheck`, `npm test` (122 pruebas) y `npm run auditar` antes de su PR | Sección «Publicar» |
| Reversión rápida | El sitio vuelve a la versión anterior desde el historial de versiones de Firebase Hosting (opción «Rollback»). La base, con las versiones del depósito (control 7) | Control 7 |

### Revisión de exposición (4 de diciembre de 2026)

Antes de la revisión docente se buscó cualquier cosa expuesta: claves, la base, usuarios y contraseñas, y rutas de la API. Se revisó el repositorio con todo su historial y se probó la publicación desde fuera, sin sesión.

| Qué se revisó | Cómo | Resultado |
|---|---|---|
| Claves en el repositorio | `git log --all -p` buscando claves de Gemini, webhooks de Make, llaves privadas, tokens y valores de `CLAVE_*`, `TAREAS_CLAVE` o `MAKE_WEBHOOK_CLAVE` | Nada. Solo están versionados `.env.example` (sin valores) y `funcion/secreto.mjs` (lee el `.env`, no lo contiene) |
| Archivos sensibles en el historial | Nombres de todos los archivos que alguna vez entraron a git | Nunca entró un `.env`, una base `.db` ni credenciales |
| Datos personales en archivos | Correos y teléfonos en todo lo versionado | Solo ejemplos (`example.com`) y el correo `noreply` de GitHub |
| Claves en la web publicada | Todo el JavaScript que descarga el navegador | Ninguna clave ni dirección de webhook: la IA y Make solo se llaman desde la API |
| Base de datos | `https://storage.googleapis.com/portafolio-sjm-carsystem-estado/estado/carsystem.db` y `/carsystem.db` en el sitio | 403 en el depósito; el sitio devuelve la página de inicio, no el archivo |
| Rutas internas sin sesión | `GET` a bandeja, gerencia (tablero, auditoría), mis cotizaciones, catálogo interno y sesión, por el sitio y por la URL directa de la función | 401 en todas |
| Tarea programada | `POST /api/tareas/reloj` sin la clave | 404: sin la clave la ruta no existe |
| Contraseñas y sesiones | Código de `api/src/seguridad/` | scrypt con sal, ninguna contraseña en claro; la base guarda solo la huella SHA-256 del token de sesión; el ingreso no dice si el usuario existe |
| Consulta pública de una cotización | `GET /api/cotizaciones/CÓDIGO` | Muestra nombre, producto y precio, nunca el correo. El código tiene unos mil millones de combinaciones. **Único hallazgo:** no tenía límite de intentos; desde el PR #21 admite 60 por minuto |
| Lo que ven buscadores y asistentes de IA | `robots.txt` | Solo el catálogo y las preguntas frecuentes. `/app/`, `/api/`, `/cotizacion/` y `/baja/` quedan fuera |

### Auditoría externa de caja negra (5 de diciembre de 2026)

Una persona ajena al código revisó la publicación con autorización del dueño: sondas de solo lectura a la API, revisión del HTML y del JavaScript, trufflehog sobre el paquete descargado y nuclei. No encontró hallazgos de gravedad alta ni media.

Confirmó lo que ya estaba:
- 401 sin sesión en todas las rutas privadas;
- CSP, HSTS y las demás cabeceras;
- CORS cerrado a otros orígenes;
- un mensaje de ingreso que no dice si el usuario existe;
- 404 genérico con un código de cotización inventado;
- ninguna clave en el navegador;
- ni `.env`, ni `.git`, ni mapas de código publicados.

| Punto de la auditoría | Qué había | Qué se hizo |
|---|---|---|
| **BAJO-1.** El asistente responde sin sesión | Es público a propósito: es el asistente de los clientes. Tenía 12 preguntas por minuto, mensajes de máximo 500 caracteres y un tope de 400 respuestas de Gemini al día. Gemini no tiene herramientas ni acciones: recibe el catálogo sin precios y las preguntas frecuentes. Cada respuesta pasa por `revisarRespuesta` (sin precios, enlaces, datos ni promesas), y la evaluación resistió 4 de 4 ataques (`docs/evidencia/asistente-evaluacion.md`) | Se suman **60 preguntas por hora** por conexión: una sola conexión ya no puede gastar el tope diario de todos |
| **VAL-1.** Atributos de la cookie | `HttpOnly`, `SameSite=Lax` y `Secure` cuando la dirección es HTTPS | Una prueba nueva lo comprueba con la dirección publicada |
| **VAL-2.** Límite del ingreso y del asistente | 8 intentos por minuto en el ingreso; 12 por minuto en el asistente | Se suma un **bloqueo de 15 minutos tras 10 ingresos fallidos** desde la misma conexión. Se suma también el límite por hora del asistente |

Pruebas: «Controles de la auditoría externa» en `api/test/acceso.test.ts`. Cubren la cookie con `Secure`, los 8 intentos por minuto, el bloqueo tras 10 fallidos aun con la clave correcta, que un ingreso correcto no cuenta, los límites del asistente por minuto y por hora, y el rechazo de mensajes de más de 500 caracteres.

El bloqueo es por conexión, no por cuenta: así nadie puede dejar por fuera a los usuarios de prueba del jurado equivocándose a propósito con su contraseña.

**Fuera de alcance para esta entrega:** la cabecera `Permissions-Policy` y las alertas de Cloud Monitoring. Ninguna la piden los ocho controles, y cambiar cabeceras o crear recursos el día de la entrega pone en riesgo un sitio que ya funciona.

## Costos y límites

- Firebase con plan Blaze. Con una instancia de 512 MB que se apaga sin uso, el consumo del MVP cabe en la capa gratuita.
- Make, plan gratuito: dos escenarios y 1.000 créditos al mes. Cada correo gasta 2.
- Gemini: una consulta por cada solicitud que pasa al asesor y una por cada pregunta al asistente del catálogo, con un tope de 400 al día; pasado el tope responde el respaldo por reglas.

## Retiro

Después de la calificación se retira la publicación (`npx firebase-tools hosting:disable --site carsystem-connect` y borrado de las dos funciones), se revocan la clave de Gemini y las de los webhooks, y se desactivan los escenarios de Make.
