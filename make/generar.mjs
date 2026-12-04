// Genera los escenarios de Make como archivos importables (blueprints).
//
// La API decide a quién escribir, cuándo y con qué datos; Make elige la plantilla según el campo
// `plantilla` y entrega el correo por Gmail. Las plantillas viven aquí, versionadas con el código,
// y se llevan a Make con «Import blueprint».
//
//   node make/generar.mjs                               → make/blueprints/*.json (sin identificadores de cuenta)
//   node make/generar.mjs --local                       → make/local/*.json, con los identificadores de la
//                                                         cuenta leídos del .env (MAKE_CONEXION_GMAIL,
//                                                         MAKE_HOOK_MENSAJES, MAKE_HOOK_ALERTAS)

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(`${raiz}.env`)) process.loadEnvFile(`${raiz}.env`);

const local = process.argv.includes('--local');
const cuenta = {
  conexion: local ? Number(process.env.MAKE_CONEXION_GMAIL) || 0 : 0,
  hookMensajes: local ? Number(process.env.MAKE_HOOK_MENSAJES) || 0 : 0,
  hookAlertas: local ? Number(process.env.MAKE_HOOK_ALERTAS) || 0 : 0,
};

// ───────────────────────────── Sistema visual del correo ─────────────────────────────
// Mismos valores que la interfaz (web/src/estilos.css, tema claro). Todo va en línea porque
// los clientes de correo descartan las hojas de estilo.

const color = {
  lienzo: '#F4F4F1',
  panel: '#FFFFFF',
  linea: '#E6E6E1',
  texto: '#0B0B0F',
  cuerpo: '#34343C',
  suave: '#62626C',
  senal: '#F04A00',
  atencion: '#B45309',
  disponible: '#0E7A4B',
};
/**
 * El símbolo de la marca en PNG (make/simbolo.mjs lo dibuja), porque los clientes de correo no
 * muestran SVG. Va con dirección absoluta del sitio publicado: el correo se abre fuera de la app.
 */
const simbolo = 'https://carsystem-connect.web.app/correo/simbolo.png';
const fuente = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const mono = "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/** Campo del webhook, como lo escribe Make dentro de una plantilla. */
const campo = (nombre) => `{{1.${nombre}}}`;

const punto = (tono) =>
  `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${tono};margin-right:8px;vertical-align:1px;"></span>`;

function fila(etiqueta, valor, { ultima = false, destacada = false, codigo = false } = {}) {
  const borde = ultima ? '' : `border-bottom:1px solid ${color.linea};`;
  const estiloValor = destacada
    ? `font-size:22px;line-height:28px;font-weight:700;letter-spacing:-0.02em;color:${color.texto};`
    : `font-size:14px;line-height:20px;font-weight:600;color:${color.texto};${codigo ? `font-family:${mono};font-weight:500;` : ''}`;
  return `
          <tr>
            <td style="padding:14px 20px;${borde}font-size:13px;line-height:20px;color:${color.suave};white-space:nowrap;" valign="middle">${etiqueta}</td>
            <td style="padding:14px 20px;${borde}${estiloValor}" align="right" valign="middle">${valor}</td>
          </tr>`;
}

function ficha(filas) {
  const cuerpo = filas.map((f, i) => fila(f.etiqueta, f.valor, { ...f, ultima: i === filas.length - 1 })).join('');
  return `
      <tr>
        <td style="padding:8px 36px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${color.linea};border-radius:12px;border-collapse:separate;">${cuerpo}
          </table>
        </td>
      </tr>`;
}

function nota(texto, tono) {
  return `
      <tr>
        <td style="padding:16px 36px 0;font-size:13px;line-height:20px;color:${color.suave};">${punto(tono)}${texto}</td>
      </tr>`;
}

function parrafo(texto) {
  return `
      <tr>
        <td style="padding:16px 36px 0;font-size:15px;line-height:24px;color:${color.cuerpo};">${texto}</td>
      </tr>`;
}

function boton(texto, enlace) {
  return `
      <tr>
        <td style="padding:28px 36px 0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td bgcolor="${color.texto}" style="border-radius:12px;">
                <a href="${enlace}" target="_blank" style="display:inline-block;padding:14px 24px;font-family:${fuente};font-size:15px;line-height:20px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:12px;">${texto}</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 36px 0;font-size:12px;line-height:18px;color:${color.suave};">
          Si el botón no abre, copia este enlace en tu navegador:<br>
          <a href="${enlace}" target="_blank" style="color:${color.suave};text-decoration:underline;word-break:break-all;">${enlace}</a>
        </td>
      </tr>`;
}

/** Arma el correo completo: marca, antetítulo, titular, bloques y pie. */
function correo({ avance, antetitulo, titular, bloques, pie }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Carsystem CONNECT</title>
</head>
<body style="margin:0;padding:0;background:${color.lienzo};font-family:${fuente};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${color.lienzo};font-size:1px;line-height:1px;">${avance}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${color.lienzo};">
  <tr>
    <td align="center" style="padding:32px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${color.panel};border:1px solid ${color.linea};border-radius:16px;border-collapse:separate;font-family:${fuente};">
      <tr>
        <td style="padding:32px 36px 0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td width="32" height="32" valign="middle" style="width:32px;height:32px;font-size:0;line-height:0;">
                <img src="${simbolo}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0;outline:none;text-decoration:none;">
              </td>
              <td valign="middle" style="padding-left:10px;font-size:16px;line-height:20px;font-weight:700;letter-spacing:-0.03em;color:${color.texto};white-space:nowrap;">Carsystem <span style="font-size:10px;line-height:20px;font-weight:600;letter-spacing:0.2em;color:${color.suave};vertical-align:1px;">CONNECT</span></td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:32px 36px 0;font-size:11px;line-height:16px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${color.suave};">${antetitulo}</td>
      </tr>
      <tr>
        <td style="padding:8px 36px 0;font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.02em;color:${color.texto};">${titular}</td>
      </tr>${bloques.join('')}
      <tr>
        <td style="padding:32px 36px 0;">
          <div style="height:1px;line-height:1px;font-size:1px;background:${color.linea};">&nbsp;</div>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 36px 32px;font-size:12px;line-height:18px;color:${color.suave};">${pie}</td>
      </tr>
      </table>
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td align="center" style="padding:16px 12px 0;font-family:${fuente};font-size:11px;line-height:16px;color:${color.suave};">Carsystem CONNECT · Repuestos para talleres y particulares</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

const referencia = `${campo('producto')}<br><span style="font-family:${mono};font-size:12px;font-weight:500;color:${color.suave};">${campo('sku')}</span>`;
const codigo = `<span style="font-family:${mono};letter-spacing:0;">${campo('codigo')}</span>`;

const pieSolicitud = `Recibes este correo porque pediste una cotización en Carsystem CONNECT. Si no fuiste tú, puedes ignorarlo. Si prefieres no recibir más mensajes nuestros, <a href="${campo('enlace_baja')}" target="_blank" style="color:${color.texto};text-decoration:underline;">date de baja aquí</a>.`;
const pieSeguimiento = `Te escribimos porque autorizaste el seguimiento de esta cotización, y lo hacemos máximo dos veces. Si prefieres no recibir más mensajes, <a href="${campo('enlace_baja')}" target="_blank" style="color:${color.texto};text-decoration:underline;">date de baja aquí</a>.`;

// ───────────────────────────── Plantillas de mensajes ─────────────────────────────

export const plantillas = [
  {
    clave: 'cotizacion',
    nombre: 'Cotización con precio',
    html: correo({
      avance: `Total ${campo('total')}. Precio sostenido hasta el ${campo('vigencia')}`,
      antetitulo: `Cotización ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Referencia', valor: referencia },
          { etiqueta: 'Cantidad', valor: campo('cantidad') },
          { etiqueta: 'Precio unitario', valor: campo('precio_unitario') },
          { etiqueta: 'Total', valor: campo('total'), destacada: true },
        ]),
        nota(`Precio sostenido hasta el ${campo('vigencia')}`, color.senal),
        boton('Ver mi cotización', campo('enlace')),
      ],
      pie: pieSolicitud,
    }),
  },
  {
    clave: 'en_revision',
    nombre: 'Solicitud en revisión',
    html: correo({
      avance: `Un asesor revisa alternativas para ${campo('producto')} y te responde por este medio.`,
      antetitulo: `Solicitud ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Referencia', valor: referencia },
          { etiqueta: 'Cantidad solicitada', valor: campo('cantidad') },
        ]),
        nota('En revisión con un asesor. Te escribimos apenas tengamos respuesta.', color.atencion),
        boton('Seguir mi solicitud', campo('enlace')),
      ],
      pie: pieSolicitud,
    }),
  },
  {
    clave: 'aviso_asesor',
    nombre: 'Aviso al asesor',
    html: correo({
      avance: `${campo('nombre')} pidió ${campo('cantidad')} de ${campo('sku')} y en bodega hay ${campo('existencias')}.`,
      antetitulo: `Bandeja del asesor · ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Cliente', valor: `${campo('nombre')}<br><span style="font-size:12px;font-weight:500;color:${color.suave};">${campo('segmento')}</span>` },
          { etiqueta: 'Referencia', valor: referencia },
          { etiqueta: 'Cantidad pedida', valor: campo('cantidad') },
          { etiqueta: 'En bodega', valor: campo('existencias') },
        ]),
        nota('El cliente ya sabe que un asesor le responde. El tiempo de respuesta corre desde su solicitud.', color.atencion),
        boton('Abrir la bandeja', campo('enlace_bandeja')),
      ],
      pie: 'Aviso interno para el equipo comercial de Carsystem. No lo reenvíes fuera de la empresa.',
    }),
  },
  {
    clave: 'recordatorio',
    nombre: 'Recordatorio',
    html: correo({
      avance: `Tu cotización por ${campo('total')} sigue vigente hasta el ${campo('vigencia')}`,
      antetitulo: `Cotización ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Referencia', valor: referencia },
          { etiqueta: 'Cantidad', valor: campo('cantidad') },
          { etiqueta: 'Total', valor: campo('total'), destacada: true },
        ]),
        nota(`Precio sostenido hasta el ${campo('vigencia')}`, color.senal),
        boton('Retomar mi cotización', campo('enlace')),
      ],
      pie: pieSeguimiento,
    }),
  },
  {
    clave: 'oferta',
    nombre: 'Oferta por precio',
    html: correo({
      avance: `Nuevo total: ${campo('total')}, válido hasta el ${campo('vigencia')}`,
      antetitulo: `Oferta para tu cotización ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Referencia', valor: referencia },
          { etiqueta: 'Cantidad', valor: campo('cantidad') },
          { etiqueta: 'Nuevo precio unitario', valor: campo('precio_unitario') },
          { etiqueta: 'Nuevo total', valor: campo('total'), destacada: true },
        ]),
        nota(`Oferta válida hasta el ${campo('vigencia')}`, color.senal),
        boton('Ver la oferta', campo('enlace')),
      ],
      pie: pieSeguimiento,
    }),
  },
  {
    clave: 'encuesta',
    nombre: 'Encuesta y recompra',
    html: correo({
      avance: 'Cuéntanos en un minuto cómo te fue con tu compra.',
      antetitulo: `Tu compra ${codigo}`,
      titular: campo('titular'),
      bloques: [
        parrafo(campo('mensaje')),
        '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
        ficha([
          { etiqueta: 'Compraste', valor: referencia },
          { etiqueta: 'Próximo cambio sugerido', valor: campo('fecha_recompra') },
        ]),
        nota('Te avisamos cuando se acerque la fecha, con el precio de ese día.', color.disponible),
        boton('Responder la encuesta', campo('enlace')),
      ],
      pie: pieSeguimiento,
    }),
  },
];

const alertaRoas = correo({
  avance: `${campo('nombre_campana')} recupera ${campo('roas')} por cada peso invertido. El umbral es ${campo('umbral')}.`,
  antetitulo: `Alerta de campaña · <span style="font-family:${mono};letter-spacing:0;">${campo('campana')}</span>`,
  titular: `El ROAS de ${campo('nombre_campana')} cayó bajo el umbral`,
  bloques: [
    parrafo(`La campaña de ${campo('canal')} recupera <strong style="color:${color.texto};">${campo('roas')}</strong> pesos en ventas por cada peso invertido. Para sostenerla debe recuperar al menos ${campo('umbral')}.`),
    '\n      <tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>',
    ficha([
      { etiqueta: 'Inversión', valor: campo('inversion') },
      { etiqueta: 'Ventas atribuidas', valor: campo('ventas') },
      { etiqueta: 'Costo por venta', valor: campo('costo_por_venta') },
      { etiqueta: 'Costo máximo por venta', valor: campo('costo_maximo') },
      { etiqueta: 'ROAS', valor: campo('roas'), destacada: true },
    ]),
    nota(campo('recomendacion'), color.senal),
    boton('Abrir el tablero', campo('enlace')),
  ],
  pie: 'Alerta automática para gerencia y mercadeo. Se envía una sola vez por campaña mientras el ROAS siga bajo el umbral.',
});

// ───────────────────────────── Piezas del escenario ─────────────────────────────

const texto = (nombres) => nombres.map((name) => ({ name, type: 'text' }));

function webhook(hook, etiqueta, interfaz) {
  return {
    id: 1,
    module: 'gateway:CustomWebHook',
    version: 1,
    parameters: { hook, maxResults: 1 },
    mapper: {},
    metadata: {
      designer: { x: 0, y: 0, name: 'Aviso de la API' },
      restore: { parameters: { hook: { label: etiqueta, data: { editable: 'true' } } } },
      parameters: [
        { name: 'hook', type: 'hook:gateway-webhook', label: 'Webhook', required: true },
        { name: 'maxResults', type: 'number', label: 'Maximum number of results' },
      ],
      interface: interfaz,
    },
  };
}

function gmail({ id, nombre, html, x, y, filtro }) {
  return {
    id,
    module: 'google-email:sendAnEmail',
    version: 4,
    parameters: { __IMTCONN__: cuenta.conexion },
    ...(filtro ? { filter: filtro } : {}),
    mapper: { to: [campo('destinatario')], subject: campo('asunto'), bodyType: 'rawHtml', content: html },
    metadata: {
      designer: { x, y, name: nombre },
      restore: {
        parameters: { __IMTCONN__: { label: 'Gmail de Carsystem CONNECT', data: { scoped: 'true', connection: 'google-email' } } },
        expect: {
          to: { mode: 'chose', items: [null] },
          bodyType: { label: 'Raw HTML' },
          attachments: { mode: 'chose' },
          from: { mode: 'chose', label: 'Empty' },
          cc: { mode: 'chose' },
          bcc: { mode: 'chose' },
          emailHeaders: { mode: 'chose' },
        },
      },
      parameters: [{ name: '__IMTCONN__', type: 'account:google-email', label: 'Connection', required: true }],
      expect: [
        { name: 'to', type: 'array', label: 'To', required: true, spec: { type: 'email', label: 'Recipient email address', required: true, validate: true, name: 'value' } },
        { name: 'subject', type: 'text', label: 'Subject' },
        { name: 'bodyType', type: 'select', label: 'Body type', required: true, validate: { enum: ['rawHtml', 'collection'] } },
        { name: 'attachments', type: 'array', label: 'Attachments', spec: { spec: [{ name: 'filename', type: 'filename', label: 'File name', required: true, semantic: 'file:name' }, { name: 'data', type: 'buffer', label: 'Data', required: true, semantic: 'file:data' }], type: 'collection', label: 'Attachment', name: 'value' } },
        { name: 'from', type: 'select', label: 'From' },
        { name: 'cc', type: 'array', label: 'CC recipients', spec: { type: 'email', label: 'Recipient email address', name: 'value' } },
        { name: 'bcc', type: 'array', label: 'BCC recipients', spec: { type: 'email', label: 'Recipient email address', name: 'value' } },
        { name: 'emailHeaders', type: 'array', label: 'Additional email headers', spec: { spec: [{ name: 'key', type: 'text', label: 'Key', required: true }, { name: 'value', type: 'text', label: 'Value' }], type: 'collection', label: 'Email header', name: 'value' } },
        { name: 'content', type: 'text', label: 'Content' },
      ],
    },
  };
}

function escenario(name, flow) {
  return {
    name,
    flow,
    metadata: {
      instant: true,
      version: 1,
      scenario: {
        roundtrips: 1,
        maxErrors: 3,
        autoCommit: true,
        autoCommitTriggerLast: true,
        sequential: false,
        slots: null,
        confidential: false,
        dataloss: false,
        dlq: false,
        freshVariables: false,
      },
      designer: { orphans: [] },
    },
  };
}

const interfazMensajes = [
  ...texto(['plantilla', 'tipo', 'destinatario', 'asunto', 'titular', 'mensaje', 'nombre', 'codigo', 'enlace', 'enlace_baja', 'enlace_bandeja', 'producto', 'sku']),
  { name: 'cantidad', type: 'number' },
  ...texto(['precio_unitario', 'total', 'vigencia', 'segmento']),
  { name: 'existencias', type: 'number' },
  ...texto(['version', 'fecha_recompra']),
];

const paso = 300;
const mensajes = escenario('Carsystem CONNECT · Mensajes', [
  webhook(cuenta.hookMensajes, 'Carsystem CONNECT · Mensajes', interfazMensajes),
  {
    id: 2,
    module: 'builtin:BasicRouter',
    version: 1,
    mapper: null,
    metadata: { designer: { x: 350, y: 0, name: 'Elige la plantilla' } },
    routes: plantillas.map((plantilla, indice) => ({
      flow: [
        gmail({
          id: indice + 3,
          nombre: plantilla.nombre,
          html: plantilla.html,
          x: 750,
          y: Math.round((indice - (plantillas.length - 1) / 2) * paso),
          filtro: { name: plantilla.nombre, conditions: [[{ a: campo('plantilla'), b: plantilla.clave, o: 'text:equal' }]] },
        }),
      ],
    })),
  },
]);

const alertas = escenario('Carsystem CONNECT · Alerta de ROAS', [
  webhook(
    cuenta.hookAlertas,
    'Carsystem CONNECT · Alerta de ROAS',
    texto(['plantilla', 'destinatario', 'asunto', 'campana', 'nombre_campana', 'canal', 'roas', 'umbral', 'inversion', 'ventas', 'costo_por_venta', 'costo_maximo', 'recomendacion', 'enlace']),
  ),
  gmail({ id: 2, nombre: 'Alerta a gerencia', html: alertaRoas, x: 300, y: 0 }),
]);

const carpeta = `${raiz}make/${local ? 'local' : 'blueprints'}`;
mkdirSync(carpeta, { recursive: true });
for (const [archivo, contenido] of [
  ['mensajes.blueprint.json', mensajes],
  ['alerta-roas.blueprint.json', alertas],
]) {
  writeFileSync(`${carpeta}/${archivo}`, `${JSON.stringify(contenido, null, 2)}\n`);
  console.log(`  ${local ? 'make/local' : 'make/blueprints'}/${archivo}`);
}
if (local && (!cuenta.conexion || !cuenta.hookMensajes)) {
  console.log('  Aviso: faltan MAKE_CONEXION_GMAIL o MAKE_HOOK_MENSAJES en el .env; Make pedirá elegirlos al importar.');
}
