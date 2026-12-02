# Carsystem CONNECT

MVP de cotización de repuestos para Carsystem (Bootcamp 2 Carsystem 360, nivel alto, mesa A-01). Reduce el tiempo de respuesta en la venta: el cliente busca por marca, línea y año, y si hay existencias recibe precio y vigencia en segundos.

> En construcción. Este README crece con cada entrega; al final tendrá las instrucciones de prueba para el jurado.

## Arranque con un solo comando

Requisito: [Node.js 22 o superior](https://nodejs.org).

```
iniciar.bat        (Windows)
./iniciar.sh       (macOS y Linux)
```

El script instala las dependencias, compila, crea la base SQLite, carga los CSV del expediente y levanta la API con la interfaz en <http://localhost:3000>. No necesita claves: sin ellas la IA usa un clasificador de respaldo y los correos quedan registrados sin enviarse.

## Estructura

| Carpeta | Contenido |
|---|---|
| `api/` | API en Express y TypeScript. Es la única puerta a la base: reglas de negocio, validación y seguridad. |
| `web/` | Interfaz en React. La sirve la propia API; nunca toca la base. |
| `shared/` | Tipos que comparten la API y la interfaz. |
| `data/expediente/` | Los nueve CSV del expediente, sin modificar. |
| `data/derivados/` | Datos preparados por el equipo a partir del expediente (compatibilidad por marca, línea y año). |
| `docs/` | Despliegue, informe de negocio, aportes, nota de uso de IA y evidencia de los controles. |

## Desarrollo

```
npm install
npm run dev        # API en :3000 e interfaz con recarga en :5173
npm run typecheck
npm test           # pruebas de la API: reglas de precio, búsqueda, cotización y validación
npm run auditar    # con la app corriendo: accesibilidad (WCAG 2.2 AA), desbordes y tamaño táctil en un navegador real
```

## Reglas de precio

Las reglas viven en la API y en la base, no en la pantalla. Se cargan desde `data/derivados/`:

| Archivo | Qué define |
|---|---|
| `reglas_precio.csv` | Descuento por segmento (taller 5 %, particular 0 %) y oferta de inauguración (8 %, del 1 al 12 de diciembre de 2026). |
| `parametros.csv` | Margen mínimo (20 %) y vigencia de la cotización (48 horas). |

Ninguna regla ni oferta baja del margen mínimo: si la suma de descuentos lo rompería, la API recorta el descuento. Los cinco casos de precio están en `api/test/precios.test.ts`.

## Variables de entorno

`.env.example` lista todas las variables. El archivo `.env` real no se sube al repositorio.

## Base de datos

`carsystem.db` es un archivo SQLite que se crea en el primer arranque y no se versiona. Para empezar de cero basta con borrarlo: se vuelve a cargar desde `data/`.
