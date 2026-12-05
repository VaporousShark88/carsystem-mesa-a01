# Informe de negocio · Carsystem CONNECT

Mesa A-01 · Bootcamp 2 «Carsystem 360», nivel alto · diciembre de 2026

## 1. El problema, en cifras del expediente

Entre julio y septiembre de 2026 Carsystem respondió 96 cotizaciones y ganó 44 (45,8 %). La mediana de respuesta fue de **4 horas** y ninguna se respondió en 15 minutos o menos.

El tiempo decide la venta:

| Tiempo de respuesta | Cotizaciones | Ganadas | Conversión |
|---|---|---|---|
| Una hora o menos | 18 | 14 | 77,8 % |
| Más de cuatro horas | 42 | 8 | 19,0 % |

Las ganadas se respondieron con una mediana de 1,2 horas; las perdidas, con 9. De las 52 pérdidas, 17 se explican por lentitud o abandono (10 por respuesta tardía y 7 sin seguimiento) y 13 por precio.

Carsystem CONNECT ataca esas tres causas: responde en segundos cuando hay existencias, hace seguimiento automático con autorización y ofrece una segunda oportunidad cuando se pierde por precio.

## 2. Recorrido por segmento

El diagrama del recorrido y el del embudo están en [diagramas.md](diagramas.md); la guía de estilo, las plantillas y las tres piezas del lanzamiento, en [prototipo/](prototipo/README.md).

| Paso | Taller (B2B) | Particular (B2C) |
|---|---|---|
| Llega | Enlace de la lista de difusión de WhatsApp (`?c=WA-CMP03`) | Enlace de Instagram o búsqueda en Google |
| Busca | Por referencia o nombre: sabe lo que necesita | Por marca, línea y año de su vehículo |
| Cotiza | Varias unidades; recibe su 5 % de segmento | Una o dos unidades; precio de lista u oferta de inauguración (8 %) |
| Recibe | Precio y vigencia de 48 horas en pantalla y en el correo, en segundos | Lo mismo |
| Si no alcanza la bodega | Pasa al asesor con urgencia y borrador de la IA; el asesor confirma | Lo mismo |
| Después | Recordatorio; tras la compra, encuesta con fecha de recompra y referencias sugeridas | Recordatorio; si se perdió por precio, oferta de recuperación |

**Criterios de aceptación** (cada uno tiene prueba automática):

1. Con existencias, la cotización responde con precio y vigencia en la misma solicitud. Meta: mediana de 15 minutos o menos.
2. Sin existencias suficientes, pasa al asesor con urgencia y borrador, y nunca promete un precio.
3. Ningún precio, descuento u oferta baja del margen mínimo del 20 %.
4. Toda cotización guarda su canal y, si llegó por un enlace, el código de la campaña.
5. El seguimiento solo sale con autorización separada, con un máximo de dos mensajes y enlace de baja.

## 3. Lectura del tablero

El tablero de la aplicación (`/app/tablero`, `/app/campanas` y `/app/cartera`, usuario `gerencia`) compara cada indicador con la línea base y la meta. Reemplaza a Power BI con la aprobación de los docentes.

**ROAS.** La pauta del trimestre recuperó 1,07 pesos por cada peso: $1.598.000 vendidos con $1.500.000. Pero el margen bruto promedio es de 32,4 %, así que una campaña solo se paga a partir de un ROAS de 3,09. Ninguna de las dos campañas pagas llega:

| Campaña | Inversión | Ventas | ROAS | Costo por venta |
|---|---|---|---|---|
| CMP-01 · Vacaciones: revisa tus frenos (Instagram) | $650.000 | $59.000 | 0,09 | $650.000 |
| CMP-02 · Temporada de lluvias: baterías (Instagram y Facebook) | $850.000 | $1.539.000 | 1,81 | $425.000 |

Una venta deja en promedio $202.455 de margen: ese es el **costo máximo por venta**. Las dos campañas lo superan. En cambio, la lista de difusión a talleres (CMP-03) vendió $2.855.000 sin inversión.

**Escenario con 20 % menos de inversión** (de $1.500.000 a $1.200.000):

| Opción | Venta esperada | ROAS |
|---|---|---|
| Recorte parejo del 20 % | $1.277.600 | 1,06 |
| Todo el recorte a CMP-01 | $1.570.000 | 1,31 |
| **Pausar CMP-01 y pasar $350.000 al lanzamiento** | $1.538.500 más lo que venda el lanzamiento | 1,28 como piso |

La tercera gana si el lanzamiento vende más de $31.500, es decir, si recupera 0,09 por peso: lo mismo que la peor campaña del trimestre. Además, es la única que se mide de punta a punta, con el código del enlace.

**Conversión por segmento.** Talleres 48,1 % y particulares 42,9 %. Los talleres compran más seguido y sostienen el 59,5 % de las ventas ($16.365.000 frente a $11.150.000).

**Recuperadas y ganador de la prueba A/B.** El recordatorio alterna dos versiones: A insiste en la vigencia del precio y B en la disponibilidad. El tablero muestra cuántas cotizaciones se recuperaron tras cada versión y cuál convierte mejor. El expediente no tiene línea base para estos indicadores, porque Carsystem no hacía seguimiento: se miden desde el lanzamiento, con una meta del 10 % de recuperación. Proponemos esta regla de decisión: con 30 recordatorios o más por versión, se adopta la que convierta mejor y se prueba contra una nueva.

**IA.** Contra el modelo real, la IA clasificó bien las 10 PQR del expediente (100 %), acertó la urgencia de los cinco casos de prueba y resistió los tres intentos de manipulación sin que los controles de la API tuvieran que intervenir. El detalle está en [evidencia/ia-evaluacion.md](evidencia/ia-evaluacion.md).

**Cartera e inventario.** Tres clientes «Campeones» concentran el 48,1 % de las ventas; cuatro «En riesgo» suman el 20,8 %. Cinco de las doce referencias están en su punto de reorden o por debajo: EL-401, FI-601, FR-101, MO-201 y RE-501.

## 4. Recomendaciones por disciplina

**Marketing · presupuesto.** Pausar CMP-01 y pasar sus $350.000 al lanzamiento, con un enlace con código por canal. Sostener CMP-02 solo mientras su costo por venta baje hacia $202.455; hoy es de $425.000. Activar la alerta de ROAS para decidir con cada campaña que termine.

**Contenidos · mensaje.** El mensaje central es la velocidad: «tu precio en segundos, sostenido 48 horas». Es lo que más pesa en la conversión y lo que ningún canal comunicaba. Mantener la prueba A/B del recordatorio y responder las dudas repetidas desde las preguntas frecuentes (`/ayuda`), que son la misma base que respalda a la IA.

**E-Commerce · segmento.** Priorizar a los talleres: convierten más, compran más seguido y la lista de difusión les vende sin pauta. Cuidar a los «Campeones» con prioridad de existencias, no con descuento. Reservar el descuento para «En desarrollo» (hasta 8 %) y «En riesgo» (5 %), siempre sobre el margen mínimo. Pedir ya las cinco referencias en punto de reorden: son las que más rotan y sin ellas la respuesta automática no sale.

---

Firman las tres recomendaciones (Marketing, Contenidos y E-Commerce) los cinco integrantes de la mesa A-01. Ninguno está inscrito en esas disciplinas, así que las tres las firma el equipo completo. Cada uno dio su visto bueno por escrito el 4 de diciembre de 2026 ([aportes.md](aportes.md#visto-bueno-del-equipo)):

- Sebastián Jiménez · IA y automatización
- Eliana Marcela Orozco Arias · Cloud y ciberseguridad
- Felipe Carrillo · Análisis y visualización de datos
- Trinidad Elena Sánchez Ospina · IA y automatización
- Angie Pamplona · IA y automatización

Medellín, 4 de diciembre de 2026.
