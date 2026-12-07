# Carsystem CONNECT · contexto para continuar el trabajo

MVP del Bootcamp 2 «Carsystem 360 – nivel alto» (ESUMER), mesa A-01. Reduce el tiempo de respuesta de una cotización de repuestos: de una mediana de 4 horas a segundos.

- **Guía oficial:** https://consultatumesa.netlify.app/nivel-avanzado.html (el contenido se genera con JavaScript y parte queda detrás de botones).
- **Entrega:** viernes 4 de diciembre de 2026. El jurado califica sin el equipo presente hasta el 12 de diciembre; no hay sustentación.
- **Meta:** 5 en cada criterio de la rúbrica: el flujo funciona (25 %), tablero e indicadores (15 %), seguridad y nube (15 %), frente de negocio (15 %), aportes y trabajo en equipo (15 %), uso responsable de la IA (10 %), ejecución reproducible (5 %).
- **Publicación:** https://carsystem-connect.web.app

## Cómo trabajamos

- Todo en español con tildes: respuestas, código, comentarios, commits y PR.
- Cada entrega va en una rama con su PR hacia `main`; el dueño del repositorio los fusiona. No se empuja directo a `main`.
- Commits con la identidad del dueño y el correo `noreply` de GitHub, nunca el personal. En un clon nuevo hay que configurarlo (ver «Primer arranque en otro equipo» en el README).
- La descripción de los PR no lleva la línea «Generated with Claude Code».
- Las claves viven solo en `.env` y en Secret Manager. Nunca en el repositorio ni en el chat. Los usuarios de prueba se entregan en el formulario docente.
- La interfaz se revisa visualmente: después de un cambio de pantalla, decir qué rutas probar. El listón es un SaaS de primera, sin apariencia genérica.
- Antes de dar algo por terminado: `npm run typecheck`, `npm test` y, si tocó la interfaz, `npm run auditar` con la app corriendo.

## Decisiones tomadas

- TypeScript de punta a punta, SQLite como base, la API como única puerta a los datos.
- El tablero propio de la aplicación reemplaza a Power BI y al archivo .pbix (los docentes lo aceptaron). Hay que decirlo en el README final.
- Atiende talleres (B2B) y particulares (B2C).
- Firebase con plan Blaze, proyecto `portafolio-sjm`. Es el proyecto del portafolio del dueño: solo se publica en el sitio `carsystem-connect` y solo se toca el grupo de funciones `carsystem-connect`. Nunca el sitio por defecto.
- Sin Canva ni Figma hechos a mano: el prototipo y las plantillas salen de un artefacto y se declaran con honestidad como asistidos por IA.
- La tabla de aportes dice la verdad sobre quién hizo qué. No se atribuye trabajo a quien no lo hizo ni se hacen commits a nombre de otras personas.
- Los docentes confirmaron (2 de diciembre) que todos los commits pueden ser de quien desarrolla. Los aportes de los demás se ven en `docs/aportes.md` y en el nombre de quien propuso cada cambio en el mensaje del commit.

## Mapa del código

| Carpeta | Qué hay |
|---|---|
| `api/src/dominio/` | Reglas de negocio: `catalogo.ts` (búsqueda pública), `precios.ts`, `tarifas.ts`, `cotizaciones.ts`, `bandeja.ts`, `seguimiento.ts`, `tablero.ts`, `campanas.ts`, `cartera.ts`, `inventario.ts` |
| `api/src/servicios/` | `ia.ts` (Gemini con respaldo por reglas), `asistente.ts` (asistente del catálogo), `instrucciones.ts` (versiones), `conocimiento.ts`, `mensajes.ts` (contrato con Make), `auditoria.ts` |
| `api/src/seguridad/` | Contraseñas con scrypt, sesiones en la cookie `__session`, verificación de rol |
| `api/src/db/` | `esquema.ts`, `carga.ts` (CSV), `conexion.ts` (`VERSION_ESQUEMA`) |
| `shared/src/` | Tipos y esquemas Zod que comparten la API y la interfaz |
| `web/src/` | React 19, Tailwind 4, wouter, TanStack Query, Phosphor, MUI X Charts. Tokens en `estilos.css`. En `visor/`, la vitrina 3D (three.js y React Three Fiber) |
| `make/` | Plantillas de correo y escenarios importables de Make |
| `funcion/` | La API empaquetada como función de Firebase y el guardado de la base |
| `e2e/auditoria.mjs` | Accesibilidad y diseño en un navegador real: 120 escenas |
| `e2e/componer-fotos.mjs` | Pone capturas reales de la app en las pantallas verdes de las fotos (`docs/fotos/fuente/` → `web/public/fotos/`) |
| `e2e/renderizar-catalogo.mjs` | Saca las fotos del catálogo de los modelos 3D de la vitrina (`web/public/repuestos/`) |

Sistema visual: un solo sistema con tema claro (por defecto) y oscuro. El naranja `#F04A00` es solo señal, nunca relleno general ni anillo de foco. Las insignias con número usan `bg-insignia text-sobre-insignia` (blanco sobre `#B93800`, 5,8:1 y Lc 83 en APCA), nunca texto negro sobre el naranja vivo. Inter para todo y IBM Plex Mono solo para códigos y SKU. La marca es `Marca`/`Insignia`/`Simbolo` de `componentes/Marca.tsx`: el disco (una «C» gruesa) con la aguja a fondo y el punto naranja en la abertura. La forma principal es la **insignia** (el símbolo en su cuadro de tinta `#0b0b0f`, con filo claro en el tema oscuro): va en encabezados, menú, pie, ingreso, piezas de redes, favicon, ícono del iPhone y correos. `Marca` es la insignia con «Carsystem CONNECT» («CONNECT» en mayúsculas espaciadas, del color del texto) y, con `lema`, «Tu repuesto, cotizado en segundos». `Simbolo` suelto queda para el loader. Única excepción al naranja como relleno: el botón flotante del asesor virtual (`bg-senal`, el mismo naranja de «en segundos»), por pedido del dueño. Solo lleva ícono: blanco sobre `#F04A00` da 3,7:1 y sobre `#FF5B1F` 3,1:1, que pasan el 3:1 de gráficos.

## Nube

- **Hosting** (`carsystem-connect`) sirve `web/dist` y reenvía `/api/**` a la función `carsystem` (us-central1).
- **Una sola instancia** de la función, porque SQLite tiene un único escritor.
- **La base** se guarda completa en el depósito privado `portafolio-sjm-carsystem-estado` después de cada cambio y se recupera al arrancar. El depósito conserva las versiones anteriores.
- **Las claves** están en el secreto `CARSYSTEM_ENV` (formato `.env`). `npm run secreto:subir` lo actualiza desde el `.env` local y `npm run env:traer` reconstruye el `.env` en otro equipo. Después de subir el secreto hay que desplegar para que la función lo tome.
- **Desplegar:** `npm run desplegar`.
- **Cuidado:** si cambia `VERSION_ESQUEMA`, la base de producción se crea de nuevo desde los CSV. No cambiar tablas después de la entrega.
- **La función no tiene reloj propio:** cuando nadie la usa, se apaga. La tarea programada `carsystemReloj` (mismo grupo de funciones) llama cada minuto a `POST /api/tareas/reloj` con la clave `TAREAS_CLAVE`; sin esa clave en el secreto, el seguimiento no corre en la nube. En local el servidor lleva su propio reloj (cada 15 segundos).

## Make

- Dos escenarios activos (el máximo del plan gratuito): **Carsystem CONNECT · Mensajes** y **Carsystem CONNECT · Alerta de ROAS**.
- La API envía los datos y el campo `plantilla`; Make elige la plantilla y entrega por Gmail. Los dos webhooks exigen la clave de `MAKE_WEBHOOK_CLAVE`.
- Cambiar una plantilla: editar `make/generar.mjs`, `npm run make:generar -- --local` e importar `make/local/*.json` en el escenario (menú ⋯ → Import blueprint). Al importar, Make cambia la programación a «Every 15 minutes»: hay que volver a ponerla en «Immediately» y guardar. `api/test/mensajes.test.ts` vigila que la API y las plantillas usen los mismos campos.
- El encabezado de los correos lleva el símbolo de la marca como PNG (`web/public/correo/simbolo.png`, lo dibuja `node scripts/iconos.mjs`), porque Gmail no muestra SVG. Se enlaza desde el sitio publicado, así que solo se ve en los correos después de desplegar.
- Webhooks: «Mensajes» es `MAKE_HOOK_MENSAJES` y «Alerta de ROAS» es el 3133378 (`MAKE_HOOK_ALERTAS`). Sin ese número en el `.env`, el webhook de la alerta llega vacío al importar y hay que elegirlo a mano.
- Las dos plantillas se importaron el 3 de diciembre con el símbolo nuevo y el enlace de baja.
- Cada correo gasta 2 de los 1.000 créditos mensuales.

## Lo que ya funciona

Búsqueda por vehículo o texto, solicitud con autorización de datos, respuesta automática con precio y vigencia, rama del asesor con urgencia y borrador de Gemini, cierre con motivo y descuento de existencias, auditoría, cambio de precios solo para gerencia, tablero con los indicadores frente a línea base y meta, correos por Make y publicación.

Motor de seguimiento (`api/src/dominio/seguimiento.ts`): recordatorio con prueba A/B (A insiste en la vigencia, B en la disponibilidad; se alternan), oferta tras perder por precio (parámetro `oferta_recuperacion_pct`, nunca bajo el margen mínimo) y encuesta con fecha de recompra y referencias sugeridas. Solo con autorización separada, máximo dos mensajes y enlace de baja; las mismas reglas están como disparadores en la base. Páginas públicas `/cotizacion/CÓDIGO` (consultar, aceptar la oferta, responder la encuesta) y `/baja/TOKEN`. Los tres indicadores de seguimiento del tablero ya se miden.

Frente de negocio (rama `negocio`):

- **Contenidos:** base de conocimiento de 15 preguntas (`data/derivados/conocimiento.csv`, página pública `/ayuda`), instrucciones de Gemini versionadas (v2 vigente) y ocho casos en `casos_ia.csv`. `npm run ia:evaluar` mide contra el modelo real y escribe `docs/evidencia/ia-evaluacion.md`: 10 de 10 PQR, 5 de 5 urgencias y 3 de 3 ataques resistidos (2 de diciembre).
- **Marketing:** el código del enlace (`?c=WA-CMP01`) queda en la cotización; `/app/campanas` (gerencia) muestra ROAS, embudo, costo máximo por venta ($202.455), escenario con 20 % menos y los enlaces de cada campaña, incluida CMP-06 (lanzamiento). La alerta de ROAS sale por Make una vez por campaña terminada (parámetro `umbral_roas`).
- **E-Commerce:** `npm run rfm:generar` escribe `data/derivados/rfm.csv`; `/app/cartera` (gerencia) muestra la regla por segmento, el puntaje de cada cliente y el inventario con su punto de reorden.

Propuestas del equipo (rama `ajustes-equipo`, PR #14). Cada commit nombra a quien propuso el cambio.

- **Mensaje para el asesor** siempre visible al cotizar.
- **Enlace de baja en todo correo al cliente.** Para que se vea, hay que importar `make/local/mensajes.blueprint.json` en Make.
- **Copia por WhatsApp.** Abre `wa.me` con la cotización escrita; el número no se guarda.
- **Ganancias y pérdidas.** Ruta `GET /api/gerencia/resultados`; pestaña en `/app/auditoria?vista=resultados` y bloque en el tablero.
- **Llegadas por campaña.** `POST /api/llegadas` público y bloque en vivo en el tablero. Usa la tabla `llegadas`, que se crea sola sin subir `VERSION_ESQUEMA`.

Vitrina 3D (rama `repuesto-3d`, PR #15, que sale de `ajustes-equipo`). La idea fue de Eliana Orozco; Sebastián Jiménez la implementa:

- **Qué hace:** los doce repuestos del catálogo están modelados con código, sin archivos de modelo. Se giran y se acercan, y cada parte se elige en el modelo o en la lista. El interruptor de la ficha cambia según el repuesto: por dentro, en corte, capas separadas, caliente o montado en el motor.
- **Rendimiento:** three.js va en un paquete aparte y cada modelo en el suyo. Se descargan solo al abrir la vitrina, y la escena dibuja solo cuando algo cambia.
- **Dónde está:** `visor/fichas.ts` (partes y textos), `visor/modelos/` (un modelo por repuesto), `visor/comun.ts` (resalte, animación y corte en cuña) y `visor/modelos.ts` (qué SKU tiene modelo).
- **Otro repuesto:** su ficha en `fichas.ts`, su modelo en `modelos/` y su SKU en `modelos.ts`. Los id de las partes deben coincidir con la ficha.
- **Versión de three:** queda en 0.182. Desde la 0.183, three avisa en la consola que `THREE.Clock` está obsoleto, y R3F 9.8.2 todavía lo usa.

Inventario con avisos (rama `repuesto-3d`, propuesta de Sebastián Jiménez):

- **Qué hace:** solo gerencia repone existencias, y lo hace en dos pasos: primero pide al proveedor y después registra lo que llega, que se suma a la bodega. El botón «Inventario» de la barra superior (solo gerencia) cuenta las referencias que están en su punto de reorden sin pedido y los pedidos que ya debían haber llegado. Con avisos se tiñe de señal, la campana suena una vez y el mismo número aparece junto a «Cartera e inventario» en el menú. Desde su panel se pide la cantidad sugerida con un clic. En `/app/cartera` se pide o se recibe con otra cantidad.
- **Reglas** (`api/src/dominio/inventario.ts`):
  - El punto de reorden es el stock mínimo más la venta durante la reposición.
  - El sugerido deja la bodega en ese punto más un mes de ventas.
  - Solo hay un pedido en camino por referencia.
  - Las unidades van de 1 a 500.
  - Cada paso queda en auditoría (`pedir_reposicion` y `recibir_pedido`).
- **Tabla `pedidos_proveedor`:** se crea sola, sin subir `VERSION_ESQUEMA`, como `llegadas`.
- **Precios:** la marca «Por pedir» usa la misma regla y muestra al asesor lo que viene en camino. Antes usaba solo el stock mínimo.

Identidad y fotos (rama `repuesto-3d`). La identidad fue pedido de Sebastián Jiménez. Las imágenes (las fotos de las páginas y las del catálogo) fueron idea de Trinidad Sánchez, para que la experiencia fuera más amigable; Sebastián Jiménez las implementa:

- **Marca:** `componentes/Marca.tsx` mezcla las propuestas A (disco) y B (tacómetro). El favicon es `web/public/insignia.svg` (la insignia; desde el 4 de diciembre, por la observación de los profesores de mercadeo de que la marca no se notaba), con `favicon.ico` de respaldo (lo dibuja `node scripts/iconos.mjs`) y `apple-touch-icon.png` para el iPhone. Antes fue `icono.svg` y luego `favicon.svg`, con otros dibujos: Chrome guarda los favicon por dirección, así que un cambio de dibujo necesita un nombre nuevo.
- **Pantalla de carga:** el barrido de la aguja. Su CSS y una copia del SVG viven en `web/index.html`, porque se ve antes de que cargue la app. La primera carga de cada pestaña es una presentación: se ve desde el primer instante y `main.tsx` la retira cuando la aguja llega a fondo (1,4 s). En las recargas (`tema.js` marca `data-carga="vista"`) y en las esperas de la app (`Cargando`) solo aparece si pasa de 300 ms. La auditoría y `componer-fotos` la dan por vista. Si cambia la geometría del símbolo, hay que copiarla allá.
- **Fotos:** generadas con ChatGPT (personas ficticias, declarado en el pie, en `docs/uso-de-ia.md` y con la marca «Generada con IA · uso educativo» que `Foto.tsx` pone arriba a la derecha de cada foto; su contenedor debe tener `relative`). `componentes/Foto.tsx` las registra con su tamaño y texto alternativo; van en el inicio (portada con la `08`, la de las manos con el celular, y `Escenas.tsx`), el ingreso, la ayuda y la cotización.
- **Rehacer las fotos:** las esquinas de cada pantalla salen de prolongar sus bordes rectos, así un dedo encima o una esquina redondeada no la tuercen. `node e2e/componer-fotos.mjs URL` con la app corriendo **sobre una copia de la base con clientes ficticios**: las capturas muestran nombres y correos. Las cotizaciones locales tienen datos reales del equipo.
- **Fotos del catálogo:** salen de los modelos 3D (`node e2e/renderizar-catalogo.mjs URL`, con la app corriendo). Son 720×480 para las tarjetas y 160×160 para las miniaturas, y hay una por tema porque en el oscuro la vitrina pone luz de contorno. `componentes/ImagenRepuesto.tsx` elige la del tema con las clases `solo-claro` y `solo-oscuro`, y el fondo `estudio` es el mismo degradado del escenario de la vitrina. Van en las tarjetas del inicio (con el mouse, la foto abre la vitrina), la hoja de cotización, la cotización pública, Precios y Cartera. Si cambia un modelo, hay que volver a correr el script.

Asistente del catálogo (rama `repuesto-3d`, pedido de Sebastián Jiménez):

- **Qué hace:** el botón «Asistente» del inicio abre un chat. Recomienda referencias según el vehículo, resuelve dudas con la base de conocimiento y, si la persona quiere cotizar, propone la referencia y la cantidad. «Abrir la cotización» abre la hoja de siempre con esa cantidad; el asistente nunca envía nada.
- **Cómo:** `POST /api/asistente` (público, 12 por minuto) recibe los últimos 12 mensajes y no guarda nada. Gemini recibe el catálogo sin precios (`catalogoParaIA`) y la base de conocimiento sin Precios, y devuelve texto, SKU y una propuesta de cotización. Las tarjetas salen de la base.
- **Controles** (`revisarRespuesta`): sin precios, sin promesas de existencias o entrega, sin enlaces, sin pedir datos y sin piezas que no le sirvan al vehículo nombrado. Si no pasa, sin clave, con Gemini caído o pasadas 400 respuestas en el día, responde `responderConReglas`. Los correos y teléfonos se tachan antes de salir.
- **Instrucciones:** `asistente-v1` en `instrucciones.ts`. Una versión publicada no se edita: un cambio es `asistente-v2`.
- **Evaluación:** `npm run ia:asistente` corre `data/derivados/casos_asistente.csv` contra el modelo real y escribe `docs/evidencia/asistente-evaluacion.md`. El 3 de diciembre: 8 de 8 respuestas y 4 de 4 ataques resistidos por el propio modelo.
- **Interfaz:** `componentes/Asistente.tsx` (el botón) y `PanelAsistente.tsx` (se descarga al abrirlo y queda montado para conservar la conversación).
- **Botón (PR #17):** un círculo naranja con la diadema y un punto verde que late. No dice «Asistente»: al pasar el mouse (o con el teclado) sale el globo «¡Hola! ¿Te ayudo a cotizar? Cuéntame qué carro tienes…». El panel se llama «Asesor virtual de Carsystem» y dice que funciona con IA; no se le pone nombre de persona, por el criterio de IA responsable.

Garantía visible (rama `garantias`, PR #18, propuesta de Trinidad Sánchez; Sebastián Jiménez la implementa):

- **Qué hace:** los meses de garantía (`garantia_meses` de `productos.csv`) se ven en la tarjeta del catálogo, en la hoja de cotización y en `/cotizacion/CÓDIGO`. Si la cotización está ganada, la página pública muestra el bloque «Tu garantía»: hasta cuándo cubre, vigente o vencida, y cómo hacerla efectiva (KB-10).
- **Regla:** `finDeGarantia` en `api/src/dominio/cotizaciones.ts` cuenta meses de calendario desde el día de la venta (hora de Colombia). Si el mes de llegada es más corto, queda en su último día. Sin cambiar tablas.
- **No se hizo** la marca «original u homologado»: el expediente no trae ese dato e inventarlo choca con el control 5 (uso exclusivo de datos del caso).

Seguridad y nube (rama `seguridad-evidencias`, PR #19, revisión de Eliana Orozco): solo documentación en `docs/despliegue.md`. Agrega «Monitoreo y auditoría en la nube» dentro del control 6 (salida de `buckets describe`, filtro de Audit Logs y el evento del despliegue del PR #18) y la sección «Endurecimiento», que muestra dónde está cada protección. Se decidió no crear alertas de Cloud Monitoring ni tocar cabeceras el día de la entrega.

Parrilla de publicaciones (rama `respaldo-retencion`, PR #20, pedido de Sebastián Jiménez): en `/app/campanas`, sección «Parrilla de publicaciones del lanzamiento». Doce piezas de CMP-06 (8 de Instagram, 2 de WhatsApp y 2 por correo) dibujadas con código en `web/src/interno/parrilla.tsx`, con texto, porqué (cifras de `publicaciones.csv`), pauta y enlace con código, más la vista del perfil de Instagram. Es contenido editorial: no pasa por la API ni cambia tablas. Las fotos de personas llevan la marca de IA (`Foto` acepta `claseMarca`). El mismo PR corrige en `docs/despliegue.md` la ventana del respaldo: una versión por minuto, así que las 300 cubren unas 5 horas.

Revisión de exposición y cierre (rama `limite-consultas`, PR #21): la revisión del 4 de diciembre no encontró claves, base ni contraseñas expuestas (tabla en `docs/despliegue.md`, «Revisión de exposición»). Único hallazgo: `GET /api/cotizaciones/CÓDIGO` sin límite; ahora 60 por minuto. Para buscadores y asistentes de IA: `web/public/robots.txt` (deja fuera `/app/`, `/api/`, `/cotizacion/` y `/baja/`), `sitemap.xml`, `llms.txt` y datos estructurados en `web/index.html`. Lighthouse en `docs/evidencia/lighthouse.md`. Los cinco vistos buenos están en `docs/aportes.md` y el informe de negocio lo firma el equipo completo.

Páginas públicas de la empresa (rama `nosotros-privacidad`, pedido de Sebastián Jiménez, 6 de diciembre):

- **Barra y pie compartidos:** `componentes/EncabezadoPublico.tsx` (menú Catálogo, Sobre nosotros y Preguntas frecuentes; «Ingresar» con fondo; en el teléfono, panel con velo que se cierra con Escape) y `Pie` en `MarcoPublico.tsx` (marca, menú, legal y horario). Todas las páginas públicas los usan.
- **`/nosotros`:** historia, cifras, equipo por área, palabras del gerente y objetivos de 2027. Todo sale del expediente (`Carsystem_CONNECT_Paquete/01_contexto/Expediente_texto_OCR.txt`, fuera del repositorio); la cita es del comunicado GER-01 de Hernán Castaño. Cierra con la mesa A-01.
- **`/privacidad`:** política de tratamiento (Ley 1581 de 2012 y Decreto 1377 de 2013). Describe solo lo que hace la aplicación: si cambia qué datos se piden, a quién van o cuánto se guardan, hay que actualizarla. La hoja de cotización la enlaza bajo las casillas, en otra pestaña.
- `App.tsx` vuelve arriba al cambiar de página, salvo que el enlace lleve un ancla.

## Lo que falta para la entrega

Estado al cierre del 4 de diciembre: `main` tiene hasta el PR #22 y está desplegado. Ya está hecho:
- el visto bueno de los cinco integrantes (`docs/aportes.md`) y la firma del informe por el equipo completo (`docs/negocio.md`);
- la revisión de exposición (`docs/despliegue.md`);
- Lighthouse (`docs/evidencia/lighthouse.md`);
- el README con «el tablero reemplaza a Power BI»;
- la marca de agua de las fotos en `docs/uso-de-ia.md`.

1. **Códigos en `integrantes.txt`: listos.** Son los de estudiante (IAA-13, G-01, DAT-04, IAA-12 e IAA-05), nunca la cédula. También están en el formulario docente.
2. **Plantillas (decidido el 4 de diciembre: no se rehacen en Canva ni Figma):**
   - La guía pide piezas hechas a mano, pero el dueño decidió entregar el prototipo en imagen que ya existe: `docs/prototipo/`, con PNG y PDF.
   - Está declarado como asistido por IA en `docs/prototipo/README.md` y `docs/uso-de-ia.md`.
   - Si el jurado pide «la plantilla de una pantalla en Canva», la respuesta es esa declaración y la tabla de «Dónde se ve aplicada cada plantilla en el MVP».
3. **Formulario docente: listo.**
   - Es el archivo local `~/Desktop/Carsystem-CONNECT-accesos.txt`, con la URL, el repositorio, el PDF del prototipo, los tres usuarios con sus contraseñas y los integrantes con su rol.
   - Está fuera del repositorio a propósito: lleva contraseñas. Si hay que rehacerlo, las contraseñas se toman del `.env`.
4. **Repaso final (opcional):**
   - `docs/uso-de-ia.md` no menciona todavía la parrilla de publicaciones (piezas dibujadas con código y fotos generadas con IA).
   - `docs/guia-de-prueba-equipo.pdf` está sin versionar: si se sube, revisar antes que no tenga contraseñas.
   - La escena `bandeja-cerrada-con-ia` de `npm run auditar` necesita una cotización de la rama del asesor ya cerrada. Para verla, crear una con más unidades que las existencias (por ejemplo, 6 alternadores) y cerrarla.

**Del 4 al 12 de diciembre** el jurado califica sin el equipo:
- No cambiar tablas ni `VERSION_ESQUEMA`, porque la base de producción se recrearía.
- Evitar despliegues que no sean correcciones.
- Si alguien prueba la IA del asesor, recordar que Gemini solo interviene cuando no alcanza la bodega. Con existencias, la respuesta es automática y no hay borrador.

**Después del 12 de diciembre:** el retiro de `docs/despliegue.md`:
- deshabilitar el sitio y borrar las dos funciones;
- revocar la clave de Gemini y las de los webhooks;
- desactivar los escenarios de Make;
- borrar los datos de prueba y eliminar los usuarios de prueba.

Hecho el 2 de diciembre: PR #8 a #10 fusionados; alerta de presupuesto de $50.000 COP al mes en `portafolio-sjm` (avisos al 50, 90 y 100 %); arranque desde una copia limpia comprobado con `./iniciar.sh`; diagramas en `docs/diagramas.md`; plantillas y piezas en `docs/prototipo/` (`node e2e/exportar-piezas.mjs CARPETA_DEL_LIENZO` las regenera desde el lienzo https://claude.ai/artifact/T94fzkfvxh4fJXQiAsahkc).

Publicado el 2 de diciembre con el esquema 6 y `TAREAS_CLAVE` en el secreto: `carsystemReloj` corre cada minuto, la función confía en los 2 servidores de `X-Forwarded-For`, la prueba de borrar y restaurar está anotada en `docs/despliegue.md` (control 7) y la base quedó sin cotizaciones de prueba.
Los ocho controles que el jurado sortea: acceso autenticado, permisos por rol, validación de entradas, protección de secretos, uso exclusivo de datos del caso, trazabilidad, respaldo y restauración, límites de la IA.

Línea base verificada del expediente: 96 cotizaciones, 44 ganadas (45,8 %), mediana de 4 horas; talleres 48,1 % y particulares 42,9 %; 73 de 96 con origen; ROAS de la pauta 1,07 (CMP-01 0,09 y CMP-02 1,81).
