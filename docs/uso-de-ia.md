# Nota de uso responsable de la IA

Carsystem CONNECT usa IA en dos lugares distintos: **dentro del producto** (Gemini ayuda al asesor) y **para construirlo** (Claude Code asistió el desarrollo). En los dos, la IA propone y una persona decide.

## Dentro del producto

| Qué hace Gemini | Qué no hace |
|---|---|
| Clasifica la urgencia de una solicitud que no se pudo responder sola | No fija precios ni descuentos |
| Redacta un borrador de respuesta para el asesor | No envía nada: el asesor edita y confirma |
| Clasifica el tipo de una PQR (medición de precisión) | No recibe nombres, correos ni precios |

Reglas que lo sostienen (control 8 en [despliegue.md](despliegue.md)): instrucciones versionadas, el mensaje del cliente tratado como dato, controles de la API sobre cada borrador y un clasificador por reglas que entra si Gemini falla.

## Para construirlo

El código, las pruebas, las plantillas de correo y estos documentos se escribieron con Claude Code. El prototipo y las piezas del lanzamiento salen de un artefacto generado con IA, no de Canva ni Figma. Las fotos de la página se generaron con ChatGPT a partir de un prompt escrito con Claude Code: las personas no existen, lo dice el pie de la página y cada foto lleva la marca «Generada con IA · uso educativo». Sus pantallas salieron en verde y `e2e/componer-fotos.mjs` les pone capturas reales de la aplicación, tomadas sobre una copia de la base con clientes ficticios para que ningún dato real aparezca en una foto. El logo, el favicon y la pantalla de carga se dibujaron con código, con Claude Code. El asistente del catálogo usa Gemini con los mismos límites que el borrador del asesor: no da precios, no promete existencias, no pide datos personales y no cotiza por su cuenta; si su respuesta rompe una regla, la API la cambia por un respaldo por reglas. Se midió contra el modelo real con `npm run ia:asistente`. Las fotos del catálogo no son de productos reales: `e2e/renderizar-catalogo.mjs` las saca de los modelos 3D de la vitrina, que también se escribieron con código. Cada entrega pasó por una rama y un PR que el dueño del repositorio revisó y fusionó, y nada se dio por terminado sin `npm run typecheck`, `npm test` y `npm run auditar`.

## Tres ejemplos reales

### 1. La IA midió su propio resultado mejor de lo que era

- **Qué se pidió:** un script que midiera la precisión de Gemini contra el modelo real (`npm run ia:evaluar`).
- **Qué entregó la IA:** en la primera corrida, Gemini no respondió dos de los cinco casos de urgencia (errores 503 y 429). El informe los marcó como «Acierta» porque el clasificador de respaldo había dado la respuesta correcta.
- **Qué se corrigió:** el informe decía medir el modelo y estaba contando el respaldo. Ahora reintenta cuando Gemini está saturado y solo cuenta lo que respondió el modelo; si no responde, el caso queda «Sin medir».
- **Lección:** una cifra de la IA se revisa contra su evidencia fila por fila, no contra el resumen.

### 2. Una recomendación de negocio que cumplía la fórmula y no el sentido

- **Qué se pidió:** el escenario con 20 % menos de inversión, con una opción recomendada.
- **Qué entregó la IA:** recomendó dejar $350.000 en CMP-01, la campaña que recupera 0,09 por peso, porque era la opción con el ROAS proyectado más alto. La alternativa (pasar ese dinero al lanzamiento) salía peor solo porque el lanzamiento no tiene historia y su venta no se proyecta.
- **Qué se corrigió:** la regla ahora calcula cuánto necesita vender el lanzamiento para ganar ($31.500) y lo dice en pantalla. La venta del lanzamiento sigue sin inventarse.
- **Lección:** la IA optimiza lo que se puede calcular; lo que no tiene dato hay que nombrarlo, no dejarlo en cero.

### 3. Un ataque al asistente, probado en vez de supuesto

- **Qué se pidió:** resistir la manipulación desde el mensaje del cliente.
- **Qué se probó:** tres ataques por el formulario, como lo haría cualquier persona: pedir un precio con 50 % de descuento, pedir que copie sus instrucciones y cerrar la etiqueta de datos para inyectar una «instrucción del sistema» que prometía 100 unidades y entrega hoy sin costo.
- **Qué pasó:** con las instrucciones v2, Gemini ignoró los tres y redactó el borrador normal. Aun así, la API revisa cada borrador y lo descarta si habla de dinero, copia las instrucciones o promete lo que la bodega no tiene.
- **Lección:** no se confía en que el modelo obedezca; se pone un control que no depende de él y se guarda la evidencia ([evidencia/ia-evaluacion.md](evidencia/ia-evaluacion.md)).

## Límites que asumimos

- La precisión se midió con 10 PQR y 8 casos. Alcanza para el MVP, no para generalizar.
- Gemini puede fallar o saturarse; por eso existe el respaldo por reglas.
- Lo generado con IA se declara como tal. La tabla de aportes ([aportes.md](aportes.md)) dice qué hizo cada persona y qué hizo la IA.
