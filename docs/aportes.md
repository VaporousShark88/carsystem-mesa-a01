# Tabla de aportes

Esta tabla dice quién hizo qué. Lo que está en el repositorio se puede comprobar con `git log` y con los PR; lo que ocurrió fuera (reuniones, decisiones, revisión de datos) lo declara cada integrante.

## Lo que muestra el repositorio

| Entrega | PR | Autor de los commits | Asistencia de IA |
|---|---|---|---|
| Flujo y API: catálogo, cotización, reglas de precio | #1 | Sebastián Jiménez | Claude Code |
| Interfaz del cliente | #2 | Sebastián Jiménez | Claude Code |
| Acceso por rol y bandeja del asesor con Gemini | #3 | Sebastián Jiménez | Claude Code |
| Aplicación interna: precios y auditoría | #4 | Sebastián Jiménez | Claude Code |
| Tablero de gerencia | #5 | Sebastián Jiménez | Claude Code |
| Correos por Make y publicación en Firebase | #6 | Sebastián Jiménez | Claude Code |
| Traslado a otro equipo y contexto del proyecto | #7 | Sebastián Jiménez | Claude Code |
| Seguimiento: recordatorio A/B, oferta, encuesta y baja | rama `seguimiento` | Sebastián Jiménez | Claude Code |
| Negocio: campañas, cartera, base de conocimiento, evaluación de la IA | rama `negocio` | Sebastián Jiménez | Claude Code |
| Documentos y README final | rama `documentos` | Sebastián Jiménez | Claude Code |

Todos los commits llevan la identidad del dueño del repositorio. Los que contaron con asistencia de IA lo dicen en su mensaje (`Co-Authored-By`). Ningún commit se hizo a nombre de otra persona.

## Aportes por integrante

> **Por completar por el equipo antes de entregar.** Cada fila la escribe o la aprueba la persona nombrada. No se atribuye trabajo a quien no lo hizo.

| Integrante | Disciplina | Qué aportó | Evidencia |
|---|---|---|---|
| Sebastián Jiménez | | Arquitectura, desarrollo con asistencia de IA, revisión y fusión de cada PR, publicación | Historial de commits y PR #1 a #7 |
| | | | |
| | | | |
| | | | |

## Cómo trabajamos

- Cada entrega va en una rama con su PR hacia `main`; el dueño del repositorio la revisa y la fusiona.
- Antes de fusionar: `npm run typecheck`, `npm test` y, si cambió la interfaz, `npm run auditar`.
- Las decisiones tomadas y lo pendiente se llevan en `CLAUDE.md`, en la raíz del repositorio.
