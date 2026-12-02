// Envía mensajes de muestra a los webhooks de Make para revisar cada plantilla sin pasar por la API.
// Uso: node make/muestras.mjs <plantilla|todas|estructura|alerta>
// Lee las URL del .env (MAKE_WEBHOOK_COTIZACION, MAKE_WEBHOOK_ALERTAS) y el destinatario de CORREO_PRUEBAS.

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(`${raiz}.env`)) process.loadEnvFile(`${raiz}.env`);

const destinatario = process.env.CORREO_PRUEBAS;
const app = process.env.APP_URL ?? 'http://localhost:3000';
if (!destinatario) {
  console.error('Falta CORREO_PRUEBAS en el .env: a esa dirección llegan las muestras.');
  process.exit(1);
}

const comunes = {
  destinatario,
  nombre: 'Laura Restrepo',
  codigo: 'CS-MUESTR',
  enlace: `${app}/cotizacion/CS-MUESTR`,
  enlace_baja: `${app}/baja/muestra`,
  enlace_bandeja: `${app}/app/bandeja`,
  producto: 'Batería 12V 60Ah libre de mantenimiento',
  sku: 'EL-401',
  cantidad: 2,
  precio_unitario: '$346.300',
  total: '$692.600',
  vigencia: 'jueves, 3 de diciembre, 4:30 p. m.',
  segmento: 'Taller',
  existencias: 1,
  version: 'A',
  fecha_recompra: 'junio de 2028',
};

export const muestras = {
  cotizacion: {
    ...comunes,
    plantilla: 'cotizacion',
    tipo: 'cotizacion',
    asunto: 'Tu cotización CS-MUESTR de Carsystem',
    titular: 'Laura, tu precio está listo',
    mensaje: 'Tenemos en bodega lo que pediste. Este es tu precio de taller, ya con el descuento aplicado.',
  },
  en_revision: {
    ...comunes,
    plantilla: 'en_revision',
    tipo: 'cotizacion',
    asunto: 'Recibimos tu solicitud CS-MUESTR',
    titular: 'Recibimos tu solicitud, Laura',
    mensaje: 'En este momento no tenemos esa cantidad en bodega. Un asesor revisa alternativas y te responde por este medio.',
  },
  aviso_asesor: {
    ...comunes,
    plantilla: 'aviso_asesor',
    tipo: 'aviso_asesor',
    asunto: 'Solicitud CS-MUESTR sin existencias suficientes',
    titular: 'Una solicitud espera tu respuesta',
    mensaje: 'Urgencia alta: el vehículo está detenido en el taller. El borrador de respuesta ya está en la bandeja.',
  },
  recordatorio: {
    ...comunes,
    plantilla: 'recordatorio',
    tipo: 'recordatorio',
    asunto: 'Tu precio de CS-MUESTR sigue reservado',
    titular: 'Tu precio sigue reservado',
    mensaje: 'Guardamos tu cotización para que la retomes cuando quieras. El precio se sostiene hasta la fecha indicada.',
  },
  oferta: {
    ...comunes,
    plantilla: 'oferta',
    tipo: 'oferta',
    asunto: 'Un mejor precio para tu cotización CS-MUESTR',
    titular: 'Revisamos tu precio',
    mensaje: 'Sabemos que el precio pesó en tu decisión. Por la inauguración podemos mejorarlo: esta es la nueva cifra.',
  },
  encuesta: {
    ...comunes,
    plantilla: 'encuesta',
    tipo: 'encuesta',
    asunto: '¿Cómo te fue con tu compra en Carsystem?',
    titular: 'Gracias por tu compra, Laura',
    mensaje: 'Cuéntanos en un minuto cómo te fue. Tu respuesta nos ayuda a responder más rápido.',
  },
};

const alerta = {
  plantilla: 'alerta_roas',
  destinatario,
  asunto: 'ROAS bajo el umbral: CMP-01 Instagram repuestos',
  campana: 'CMP-01',
  nombre_campana: 'Instagram repuestos',
  canal: 'Instagram',
  roas: '0,09',
  umbral: '1,00',
  inversion: '$1.800.000',
  ventas: '$162.000',
  costo_por_venta: '$1.800.000',
  costo_maximo: '$118.000',
  recomendacion: 'Pausar la campaña o reducir la inversión hasta que cada peso invertido se recupere.',
  enlace: `${app}/app/tablero`,
};

async function enviar(url, cuerpo, nombre) {
  if (!url) {
    console.error(`  ${nombre}: falta la URL del webhook en el .env`);
    return false;
  }
  const respuesta = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.MAKE_WEBHOOK_CLAVE ? { 'x-make-apikey': process.env.MAKE_WEBHOOK_CLAVE } : {}),
    },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(15000),
  });
  console.log(`  ${nombre}: Make respondió ${respuesta.status} ${await respuesta.text()}`);
  return respuesta.ok;
}

const cual = process.argv[2] ?? 'todas';
const mensajes = process.env.MAKE_WEBHOOK_COTIZACION;

if (cual === 'alerta') {
  await enviar(process.env.MAKE_WEBHOOK_ALERTAS, alerta, 'alerta_roas');
} else if (cual === 'estructura') {
  // Un solo mensaje con todos los campos, para que Make aprenda la estructura del webhook.
  await enviar(mensajes, { ...muestras.cotizacion, plantilla: 'estructura' }, 'estructura');
} else if (cual === 'todas') {
  for (const [nombre, cuerpo] of Object.entries(muestras)) await enviar(mensajes, cuerpo, nombre);
} else if (muestras[cual]) {
  await enviar(mensajes, muestras[cual], cual);
} else {
  console.error(`No existe la muestra «${cual}». Opciones: ${Object.keys(muestras).join(', ')}, todas, estructura, alerta.`);
  process.exit(1);
}
