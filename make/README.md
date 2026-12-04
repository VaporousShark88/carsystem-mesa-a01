# Escenarios de Make

La API decide a quién escribir, cuándo y con qué datos. Make elige la plantilla y entrega el correo por Gmail.

| Escenario | Qué recibe | Qué hace |
| --- | --- | --- |
| **Carsystem CONNECT · Mensajes** | Un aviso de la API por cada mensaje, con el campo `plantilla` | Un enrutador elige entre seis plantillas (`cotizacion`, `en_revision`, `aviso_asesor`, `recordatorio`, `oferta`, `encuesta`) y envía el correo |
| **Carsystem CONNECT · Alerta de ROAS** | Un aviso cuando el ROAS de una campaña cae bajo el umbral | Envía la alerta a gerencia |

Los dos corren en modo instantáneo: el correo sale apenas la API avisa. Cada ejecución gasta 2 créditos (webhook y Gmail), así que el plan gratuito de Make alcanza para unas 500 al mes.

## Archivos

- `generar.mjs`: arma los dos escenarios. Aquí viven las plantillas de correo, con los mismos colores y tipografía de la interfaz.
- `blueprints/`: los escenarios listos para importar, sin identificadores de ninguna cuenta.
- `../scripts/iconos.mjs` dibuja el símbolo de la marca en `web/public/correo/simbolo.png`. Gmail y Outlook no muestran SVG, así que el encabezado del correo enlaza ese PNG en el sitio publicado: un cambio en él se ve en los correos solo después de desplegar.
- `muestras.mjs`: envía un mensaje de ejemplo de cada plantilla al correo de `CORREO_PRUEBAS`.

## Montarlos en otra cuenta de Make

1. En Make, crear un escenario nuevo y elegir **⋯ → Import blueprint** con `blueprints/mensajes.blueprint.json`.
2. Abrir el módulo **Aviso de la API**, pulsar **Add** para crear el webhook y copiar su URL en `MAKE_WEBHOOK_COTIZACION` y `MAKE_WEBHOOK_SEGUIMIENTO` del `.env`.
3. Abrir cada módulo de Gmail y elegir la conexión de la cuenta que envía.
4. En la programación del escenario elegir **Immediately**, guardar y activar. Al importar sobre un escenario que ya existe, Make la cambia a «Every 15 minutes»: hay que volver a ponerla en **Immediately**.
5. Repetir con `blueprints/alerta-roas.blueprint.json` y `MAKE_WEBHOOK_ALERTAS`.
6. Comprobar con `npm run make:muestras`: deben llegar seis correos.

Para no elegir la conexión módulo por módulo, se pueden poner `MAKE_CONEXION_GMAIL`, `MAKE_HOOK_MENSAJES` y `MAKE_HOOK_ALERTAS` en el `.env` y generar los archivos con `npm run make:generar -- --local`; quedan en `make/local/`, que no se sube al repositorio.

## Seguridad

- La URL de cada webhook es un secreto: solo vive en el `.env`.
- Los webhooks de Make aceptan una clave (**API Key authentication**). Si se activa, se copia en `MAKE_WEBHOOK_CLAVE` y la API la envía en la cabecera `x-make-apikey`.
- La API escapa todo lo que escribe una persona antes de enviarlo, porque las plantillas son HTML.
- Cada escenario limita cuántas ejecuciones arranca por minuto.
