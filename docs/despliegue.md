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
- Ocho intentos de ingreso por minuto; el mensaje de error no dice si el usuario existe.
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
- La ruta pública del asistente (`POST /api/asistente`) tiene su propio límite de doce preguntas por minuto. Acepta hasta 12 mensajes de 500 caracteres, solo con los roles `cliente` y `asistente`, y el último debe ser una pregunta. Prueba: «valida la conversación» en `asistente.test.ts`.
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

### 7. Respaldo y restauración

La copia de seguridad es el propio depósito: guarda la base completa tras cada cambio y conserva las versiones anteriores (hasta 300, durante 30 días).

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

## Costos y límites

- Firebase con plan Blaze. Con una instancia de 512 MB que se apaga sin uso, el consumo del MVP cabe en la capa gratuita.
- Make, plan gratuito: dos escenarios y 1.000 créditos al mes. Cada correo gasta 2.
- Gemini: una consulta por cada solicitud que pasa al asesor y una por cada pregunta al asistente del catálogo, con un tope de 400 al día; pasado el tope responde el respaldo por reglas.

## Retiro

Después de la calificación se retira la publicación (`npx firebase-tools hosting:disable --site carsystem-connect` y borrado de las dos funciones), se revocan la clave de Gemini y las de los webhooks, y se desactivan los escenarios de Make.
