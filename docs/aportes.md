# Tabla de aportes

Esta tabla dice quién hizo qué. Lo que está en el repositorio se comprueba con `git log` y con los PR. Lo que se ve en el MVP tiene su ruta. Lo que ocurrió fuera (reuniones, pruebas, decisiones) lo declara cada integrante.

## Aportes por integrante

| Integrante | Disciplina | Qué aportó | Dónde se ve |
|---|---|---|---|
| Sebastián Jiménez | IA y automatización | Arquitectura y desarrollo con asistencia de IA (Claude Code). Integró las propuestas del equipo, revisó y fusionó cada PR y publicó en Firebase. Implementa los modelos 3D de los repuestos que propuso Eliana Orozco y las imágenes que propuso Trinidad Sánchez. Es el dueño del repositorio. | Commits y PR #1 a #15; la vitrina 3D, el inventario con avisos, la identidad, las imágenes y el asistente del catálogo en el PR #15; la parrilla de publicaciones en el PR #20 |
| Eliana Marcela Orozco Arias | Cloud y ciberseguridad | Propuso con Trinidad Sánchez el módulo de **ganancias y pérdidas**: lo vendido frente al costo y lo que se dejó de vender, por motivo y por cierre. En las pruebas del equipo en producción comprobó la **oferta por precio** del seguimiento. Tuvo la idea de mostrar los **repuestos como modelos 3D** que el cliente gira y ve por dentro; Sebastián Jiménez los implementa. Hizo la **revisión de seguridad y nube**: pidió documentar el monitoreo y la auditoría de Google Cloud dentro del control 6 (configuración del depósito, filtro de Audit Logs y un evento real) y revisar el endurecimiento del código y la configuración (validación, SQL, XSS, cookies, cabeceras y límites de uso). | Commit `503285b` (PR #14), el PR #15 y el PR #19. En el MVP: `/app/auditoria?vista=resultados`, el bloque «Ganancias y pérdidas» de `/app/tablero` y el botón «Ver en 3D» de cada repuesto del catálogo. En `docs/despliegue.md`: «Monitoreo y auditoría en la nube» (control 6) y «Endurecimiento» |
| Felipe Carrillo | Análisis y visualización de datos | En la prueba 2 detectó que la solicitud sin existencias no tenía dónde escribir para el asesor. De ahí salió el campo «Mensaje para el asesor». Propuso con Angie Pamplona el **enlace de baja en todos los correos** y el **mensaje siempre disponible**. En producción comprobó la **encuesta** tras una venta. | Commits `490389f` (PR #12), `82d1a39` y `5be6b36` (PR #14). En el MVP: el campo de mensaje al cotizar y el pie de cada correo |
| Trinidad Elena Sánchez Ospina | IA y automatización | Propuso la **copia de la cotización por WhatsApp**: al enviar, se abre WhatsApp con la cotización escrita. Con Eliana Orozco propuso **ganancias y pérdidas**. En producción comprobó la **encuesta** tras una venta. Tuvo la idea de **poner imágenes en la página y en la aplicación** para que fuera más amigable: las fotos del inicio y de las demás páginas, y la foto de cada repuesto del catálogo; Sebastián Jiménez las implementa. Propuso mostrar **la garantía de cada repuesto** al cotizar y, después de la compra, hasta cuándo cubre y cómo hacerla efectiva; Sebastián Jiménez la implementa. | Commits `bcf9cdb` y `503285b` (PR #14), el PR #15 y el PR #18. En el MVP: la casilla de WhatsApp al cotizar, el botón «Enviármela por WhatsApp» en `/cotizacion/CÓDIGO`, `/app/auditoria?vista=resultados`, las fotos de `/`, `/ingresar`, `/ayuda` y `/cotizacion/CÓDIGO`, las fotos del catálogo en las tarjetas, Precios y Cartera, y la garantía en las tarjetas, la hoja de cotización y el bloque «Tu garantía» de `/cotizacion/CÓDIGO` |
| Angie Pamplona | IA y automatización | En las pruebas en producción notó que los correos salen desde la cuenta de Make. El equipo lo tomó como el remitente de Carsystem. Propuso con Felipe Carrillo el **enlace de baja en todos los correos** y el **mensaje siempre disponible**, que la prueba 7 necesita para intentar manipular la IA. | Commits `82d1a39` y `5be6b36` (PR #14). En el MVP: el pie de cada correo y el campo «Mensaje para el asesor» |

Cada integrante revisa su fila antes de la entrega. Si algo no es exacto, se corrige aquí en un commit propio.

## Pruebas del equipo

Los cinco integrantes hicieron las 7 pruebas de la «Guía de prueba Carsystem CONNECT» sobre la aplicación publicada. Lo que encontraron mejoró toda la solución: el campo «Mensaje para el asesor» (prueba 2), la traza de la IA en la bandeja (prueba 3), el enlace de baja en todos los correos y el mensaje siempre disponible para la prueba de manipulación de la IA (prueba 7), la decisión sobre el remitente de los correos y la comprobación en producción de la oferta por precio y de la encuesta. Cada hallazgo entró en un PR con el nombre de quien lo encontró, o del equipo cuando fue de todos.

## Visto bueno del equipo

El 4 de diciembre de 2026 cada integrante dio su visto bueno al MVP por escrito, en el chat del equipo. Se copian tal como los escribieron.

**Sebastián Jiménez** (IA y automatización): «Doy mi visto bueno y apruebo el MVP que construimos en conjunto. La arquitectura lo hace seguro: TypeScript de punta a punta, una API como única puerta a los datos y publicación en Firebase con HTTPS. Las contraseñas están cifradas, cada operación verifica el rol, las claves viven fuera del código y la revisión final no encontró nada expuesto. Está optimizado: en Lighthouse saca 98 en rendimiento, 100 en accesibilidad y 100 en buenas prácticas en el celular, y nuestra auditoría revisa más de cien pantallas en un navegador real. Tiene un diseño sobrio y minimalista, con tema claro y oscuro, y va más allá del reto: vitrina 3D, asesor virtual, inventario con avisos, garantía visible y parrilla de publicaciones. Además está preparado para crecer: como todo pasa por la API, la base de datos o los canales pueden cambiar sin rehacer la interfaz, y está listo para que buscadores y asistentes de IA lo encuentren y lo entiendan.»

**Eliana Marcela Orozco Arias** (Cloud y ciberseguridad):

- «La implementación protege las credenciales mediante autenticación con hash y verificación de roles.
- Las claves y variables sensibles se mantienen exclusivamente en el servidor.
- La API centraliza las validaciones, consultas parametrizadas y auditorías de cambios.
- Se implementan respaldos y mecanismos de restauración de la base de datos SQLite.
- La publicación exige conexión HTTPS, autorización y verificación de los controles de seguridad.»

**Felipe Carrillo** (Análisis y visualización de datos): «Doy el visto bueno al proyecto que se realizó y cumple con los parámetros suficientes para brindar una solución.»

**Trinidad Elena Sánchez Ospina** (IA y automatización): «Doy mi visto bueno al proyecto realizado, ya que considero que integra de manera acertada la inteligencia artificial y la automatización de procesos para dar respuesta a las necesidades de la empresa. Desde lo aprendido en nuestra formación, considero que esta solución permite optimizar tareas, agilizar la atención al cliente, mejorar el manejo de la información y facilitar la toma de decisiones. Es una propuesta que demuestra cómo podemos aprovechar la tecnología para mejorar los procesos de una empresa y generar resultados de mayor eficiencia.»

**Angie Pamplona** (IA y automatización): «Participé en la definición y validación de las estrategias y soy el visto bueno de relacionamiento con el cliente dentro del MVP, proponiendo junto al equipo la incorporación del enlace de baja y la disponibilidad permanente de mensajes informativos en las comunicaciones enviadas. Este aporte contribuyó a fortalecer la experiencia del usuario, la transparencia en el tratamiento de la información y el cumplimiento de buenas prácticas de comunicación digital implementadas en la solución.»

## Lo que muestra el repositorio

| Entrega | PR | Propuesta o hallazgo de | Autor de los commits | Asistencia de IA |
|---|---|---|---|---|
| Flujo y API: catálogo, cotización, reglas de precio | #1 | | Sebastián Jiménez | Claude Code |
| Interfaz del cliente | #2 | | Sebastián Jiménez | Claude Code |
| Acceso por rol y bandeja del asesor con Gemini | #3 | | Sebastián Jiménez | Claude Code |
| Aplicación interna: precios y auditoría | #4 | | Sebastián Jiménez | Claude Code |
| Tablero de gerencia | #5 | | Sebastián Jiménez | Claude Code |
| Correos por Make y publicación en Firebase | #6 | | Sebastián Jiménez | Claude Code |
| Traslado a otro equipo y contexto del proyecto | #7 | | Sebastián Jiménez | Claude Code |
| Seguimiento: recordatorio A/B, oferta, encuesta y baja | #8 | | Sebastián Jiménez | Claude Code |
| Negocio: campañas, cartera, base de conocimiento, evaluación de la IA | #9 | | Sebastián Jiménez | Claude Code |
| Documentos, README final, prototipo y diagramas | #10 | | Sebastián Jiménez | Claude Code |
| Cierre: preguntas del jurado, diagramas, plantilla de tarjeta y prototipo en PDF | #11 | | Sebastián Jiménez | Claude Code |
| Pruebas del equipo: mensaje para el asesor y traza de la IA en la bandeja | #12 | Felipe Carrillo (prueba 2) y el equipo (prueba 3) | Sebastián Jiménez | Claude Code |
| Tablero: tres vistas de los indicadores y variaciones de las tarjetas | #13 | | Sebastián Jiménez | Claude Code |
| Mensaje siempre disponible y baja en todos los correos | #14 | Angie Pamplona y Felipe Carrillo | Sebastián Jiménez | Claude Code |
| Copia de la cotización por WhatsApp | #14 | Trinidad Sánchez | Sebastián Jiménez | Claude Code |
| Ganancias y pérdidas en la auditoría y el tablero | #14 | Trinidad Sánchez y Eliana Orozco | Sebastián Jiménez | Claude Code |
| Llegadas por campaña en el tablero | #14 | | Sebastián Jiménez | Claude Code |
| Vitrina 3D: los doce repuestos del catálogo se giran y se ven por dentro | #15 | Eliana Orozco (la idea) | Sebastián Jiménez | Claude Code |
| Fotos del catálogo sacadas de los modelos 3D, en las tarjetas, la cotización y las tablas internas | #15 | Trinidad Sánchez (la idea) | Sebastián Jiménez | Claude Code |
| Inventario: solo gerencia pide y recibe, con un aviso de lo que toca pedir | #15 | Sebastián Jiménez | Sebastián Jiménez | Claude Code |
| Asistente del catálogo con Gemini: recomienda por vehículo, resuelve dudas y abre la cotización | #15 | Sebastián Jiménez | Sebastián Jiménez | Claude Code; en el producto, Gemini |
| Identidad: logo, favicon y pantalla de carga | #15 | Sebastián Jiménez | Sebastián Jiménez | Claude Code |
| Fotos en el inicio, el ingreso, la ayuda y la cotización, con la app real en sus pantallas | #15 | Trinidad Sánchez (la idea) | Sebastián Jiménez | Claude Code; las fotos, ChatGPT |
| Garantía visible: meses de cada repuesto al cotizar y, tras la compra, hasta cuándo cubre y cómo hacerla efectiva | #18 | Trinidad Sánchez | Sebastián Jiménez | Claude Code |
| Seguridad y nube: monitoreo y auditoría de Google Cloud en el control 6 y revisión de endurecimiento | #19 | Eliana Orozco | Sebastián Jiménez | Claude Code |
| Parrilla de publicaciones del lanzamiento en `/app/campanas` y ventana real del respaldo (control 7) | #20 | Sebastián Jiménez | Sebastián Jiménez | Claude Code |
| Revisión de exposición, límite de consultas a la cotización pública, archivos para buscadores y asistentes de IA, visto bueno y firma del equipo | #21 | Sebastián Jiménez; los vistos buenos, cada integrante | Sebastián Jiménez | Claude Code |
| Marca más visible: la insignia en encabezados, menú, pie, ingreso, piezas de redes y favicon, con el lema en el pie | #22 | Observación de los profesores de mercadeo; pedido de Sebastián Jiménez | Sebastián Jiménez | Claude Code |

Todos los commits de código llevan la identidad del dueño del repositorio. Cuando el cambio nació de la propuesta o del hallazgo de otra persona, el mensaje del commit la nombra («Propuesta de…», «Lo detectó…»). Los commits con asistencia de IA lo dicen en su mensaje (`Co-Authored-By`). Ningún commit se hizo a nombre de otra persona.

## Cómo trabajamos

- Cada entrega va en una rama con su PR hacia `main`; el dueño del repositorio la revisa y la fusiona.
- Antes de fusionar: `npm run typecheck`, `npm test` y, si cambió la interfaz, `npm run auditar`.
- El equipo prueba cada entrega en la publicación siguiendo la guía del jurado. Lo que encuentra vuelve como propuesta y entra en el siguiente PR con su nombre.
- Las decisiones tomadas y lo pendiente se llevan en `CLAUDE.md`, en la raíz del repositorio.
