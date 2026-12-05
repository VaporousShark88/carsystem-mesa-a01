# Prototipo, plantillas y piezas del lanzamiento

Guía de estilo, plantillas de pantalla y piezas de la nueva imagen. Se generaron con asistencia de IA en un lienzo de diseño, no a mano en Canva ni Figma; lo declaramos en [uso-de-ia.md](../uso-de-ia.md). Todo junto, en un solo archivo: [Carsystem-CONNECT-prototipo.pdf](Carsystem-CONNECT-prototipo.pdf).

## Dónde se ve aplicada cada plantilla en el MVP

| Plantilla | Dónde verla funcionando | Con qué usuario |
|---|---|---|
| [Guía de estilo](GuiaEstilo.png) | Toda la aplicación; los colores y la tipografía están en `web/src/estilos.css` | Cualquiera |
| [Tarjeta de producto](PlantillaTarjeta.png) | <https://carsystem-connect.web.app>, al buscar un vehículo (`web/src/componentes/TarjetaProducto.tsx`) | Ninguno |
| [Pantalla 1 · Cotización del cliente](PantallaCotizacion.png) | Al enviar una cotización con existencias y en `/cotizacion/CÓDIGO` | Ninguno |
| [Pantalla 2 · Bandeja del asesor](PantallaBandeja.png) | `/app/bandeja` | `asesor` |
| [Pantalla 3 · Campañas de gerencia](PantallaCampanas.png) | `/app/campanas` | `gerencia` |

Las plantillas marcan la composición y el sistema visual. La aplicación publicada es la referencia cuando un detalle difiera.

## Guía de estilo

![Guía de estilo: un sistema con tema claro y oscuro](GuiaEstilo.png)

## Plantilla de la tarjeta de producto

![Plantilla de la tarjeta de producto](PlantillaTarjeta.png)

## Tres pantallas

![Pantalla de la cotización del cliente](PantallaCotizacion.png)

![Pantalla de la bandeja del asesor](PantallaBandeja.png)

![Pantalla de campañas de gerencia](PantallaCampanas.png)

## Tres piezas del lanzamiento

Cada pieza lleva su enlace con código, para que la cotización quede atribuida a la campaña CMP-06.

| Pieza | Formato | Enlace |
|---|---|---|
| [Publicación de Instagram](PiezaInstagram.png) | 1080 × 1350 | `carsystem-connect.web.app/?c=IG-CMP06` |
| [Historia y estado de WhatsApp](PiezaHistoria.png) | 1080 × 1920 | `carsystem-connect.web.app/?c=WA-CMP06` |
| [Cabecera de correo y difusión](PiezaCorreo.png) | 1200 × 628 | `carsystem-connect.web.app/?c=CO-CMP06` |

La parrilla completa del lanzamiento (doce piezas del 1 al 12 de diciembre, con el porqué de cada una y la vista del perfil de Instagram) está en `/app/campanas`, con el usuario `gerencia`, en «Parrilla de publicaciones del lanzamiento».

<img src="PiezaInstagram.png" alt="Publicación de Instagram" width="360"> <img src="PiezaHistoria.png" alt="Historia y estado de WhatsApp" width="253">

![Cabecera de correo y difusión](PiezaCorreo.png)

## Volver a generarlas

`node e2e/exportar-piezas.mjs CARPETA_DEL_LIENZO` exporta los tableros del lienzo como PNG y arma el PDF.
