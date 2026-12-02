# Diagramas del recorrido y del embudo

Los dos diagramas se dibujaron con asistencia de IA a partir de las reglas del MVP y de las cifras del expediente, no en Canva (lo declaramos en [uso-de-ia.md](uso-de-ia.md)). GitHub los muestra como gráficos.

## Recorrido de una cotización

```mermaid
flowchart TD
    A["Llega por un enlace<br/>(?c=IG-CMP06 guarda la campaña)"] --> B["Busca la referencia<br/>por vehículo o por texto"]
    B --> C["Solicita la cotización<br/>con autorización de datos"]
    C --> D{"¿Alcanzan las<br/>existencias?"}
    D -- Sí --> E["Respuesta automática:<br/>precio y vigencia de 48 horas,<br/>en pantalla y por correo"]
    D -- No --> F["Pasa al asesor:<br/>la IA clasifica la urgencia<br/>y redacta un borrador"]
    F --> G["El asesor revisa,<br/>confirma y envía"]
    E --> H{"¿Compra?"}
    G --> H
    H -- Sí --> I["Cierre como ganada:<br/>descuenta existencias"]
    H -- No --> J["Cierre como perdida,<br/>con motivo"]
    H -- "No responde" --> K["Recordatorio A o B<br/>(solo con autorización separada)"]
    K --> H
    J -- "Motivo: precio" --> L["Oferta de recuperación,<br/>nunca bajo el margen mínimo"]
    L --> H
    I --> M["Encuesta con fecha de recompra<br/>y referencias sugeridas"]
    I --> N["Tablero: tiempo de respuesta,<br/>cierre, ROAS y recuperadas"]
    J --> N
```

Lo que cambia por segmento:

| | Taller (B2B) | Particular (B2C) |
|---|---|---|
| Cómo llega | Lista de difusión de WhatsApp | Instagram o Google |
| Cómo busca | Por referencia o nombre | Por marca, línea y año |
| Precio | 5 % de segmento, más la oferta de inauguración mientras esté vigente | Precio de lista u oferta de inauguración (8 %) |
| Después | Encuesta con fecha de recompra | Oferta de recuperación si se perdió por precio |

Máximo dos mensajes de seguimiento por cotización, cada uno con enlace de baja.

## Embudo de la pauta del trimestre

Suma de las dos campañas pagas del expediente (CMP-01 y CMP-02, julio a septiembre de 2026, $1.500.000 invertidos). El panel `/app/campanas` muestra el mismo embudo por campaña.

```mermaid
flowchart TD
    A["Alcance<br/>42.590 personas"] --> B["Clics<br/>508 · 1,2 % del alcance"]
    B --> C["Mensajes recibidos<br/>176 · 34,6 % de los clics"]
    C --> D["Contactos registrados<br/>19 · 10,8 % de los mensajes"]
    D --> E["Cotizaciones con origen<br/>8 · 42,1 % de los contactos"]
    E --> F["Ventas con origen<br/>3 · 37,5 % de las cotizaciones"]
```

**Dónde se pierde.** De 176 mensajes solo 19 quedaron registrados como contacto: nueve de cada diez conversaciones no dejaron rastro. Es el paso que el MVP cierra: el enlace de cada campaña lleva su código y la cotización lo guarda sola.

**El embudo de todas las cotizaciones.** De las 96 del trimestre, 73 tenían origen registrado, 44 se ganaron (45,8 %) y 52 se perdieron. Por segmento cerraron el 48,1 % de las de talleres y el 42,9 % de las de particulares.
