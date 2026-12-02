# Carsystem CONNECT

MVP de cotización de repuestos para Carsystem (Bootcamp 2 Carsystem 360, nivel alto, mesa A-01). Reduce el tiempo de respuesta en la venta: el cliente busca por marca, línea y año, y si hay existencias recibe precio y vigencia en segundos.

**Publicación:** <https://carsystem-connect.web.app>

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
| `make/` | Plantillas de correo y escenarios de Make listos para importar. Ver [make/README.md](make/README.md). |
| `funcion/` | La API empaquetada como función de Firebase, con la base guardada en un depósito privado. |
| `docs/` | Despliegue, informe de negocio, aportes, nota de uso de IA y evidencia de los controles. |

## Desarrollo

```
npm install
npm run dev        # API en :3000 e interfaz con recarga en :5173
npm run typecheck
npm test           # pruebas de la API: reglas de precio, búsqueda, cotización y validación
npm run auditar    # con la app corriendo: accesibilidad (WCAG 2.2 AA), desbordes y tamaño táctil en un navegador real
```

## Primer arranque en otro equipo

Requisitos: Node.js 22 o superior y Git.

```
git clone https://github.com/VaporousShark88/carsystem-mesa-a01.git
cd carsystem-mesa-a01
npm install
npx firebase-tools login      # con la cuenta dueña del proyecto de Firebase
npm run env:traer             # reconstruye el .env desde Secret Manager, sin mostrar las claves
npm run dev
```

Sin acceso al proyecto de Firebase también funciona: se copia `.env.example` como `.env` y se dejan las claves vacías.

Los commits de este repositorio usan el correo `noreply` de GitHub. En un clon nuevo:

```
git config user.name "Nombre que aparece en GitHub"
git config user.email "ID+usuario@users.noreply.github.com"
```

## Publicación

```
npm run secreto:subir         # solo si cambió alguna clave del .env
npm run desplegar             # compila y publica la interfaz y la función
```

Firebase Hosting sirve la interfaz y reenvía `/api/**` a la función. La función corre en una sola instancia y guarda la base SQLite en un depósito privado después de cada cambio; al arrancar recupera la última. El depósito conserva las versiones anteriores del archivo.

## Reglas de precio

Las reglas viven en la API y en la base, no en la pantalla. Se cargan desde `data/derivados/`:

| Archivo | Qué define |
|---|---|
| `reglas_precio.csv` | Descuento por segmento (taller 5 %, particular 0 %) y oferta de inauguración (8 %, del 1 al 12 de diciembre de 2026). |
| `parametros.csv` | Margen mínimo (20 %) y vigencia de la cotización (48 horas). |

Ninguna regla ni oferta baja del margen mínimo: si la suma de descuentos lo rompería, la API recorta el descuento. Los cinco casos de precio están en `api/test/precios.test.ts`.

## Variables de entorno

`.env.example` lista todas las variables. El archivo `.env` real no se sube al repositorio. En la nube las claves viven en Secret Manager.

## Base de datos

`carsystem.db` es un archivo SQLite que se crea en el primer arranque y no se versiona. Para empezar de cero basta con borrarlo: se vuelve a cargar desde `data/`.
