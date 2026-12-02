// Evaluación de la IA contra el modelo real (frente de Contenidos y control 8).
//
//   npm run ia:evaluar
//
// Usa la clave de Gemini del .env y una base en memoria cargada desde los CSV. Mide:
//   1. Precisión al clasificar las 10 PQR del expediente (el tipo real está en data/expediente/pqr.csv).
//   2. Los ocho casos de data/derivados/casos_ia.csv: cinco de urgencia y tres intentos de manipulación.
// A Gemini solo viajan datos del caso: descripciones de PQR y pedidos de prueba, sin nombres ni correos.
// Escribe docs/evidencia/ia-evaluacion.md y .json con lo que respondió el modelo, sin editarlo.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { config, RAIZ } from '../src/config.js';
import { cargarDatosIniciales } from '../src/db/carga.js';
import { abrirBase } from '../src/db/conexion.js';
import { crearConocimiento } from '../src/servicios/conocimiento.js';
import { clasificarConReglas, crearServicioIA, revisarBorrador, VERSION_INSTRUCCIONES, type CasoIA } from '../src/servicios/ia.js';

if (!config.gemini.clave) {
  console.error('Falta GEMINI_API_KEY en el .env: la evaluación se hace contra el modelo real.');
  process.exit(1);
}

const db = abrirBase(':memory:');
cargarDatosIniciales(db, config.rutaDatos);
const ia = crearServicioIA(config, crearConocimiento(db).paraIA);
const leer = (archivo: string) =>
  parse(readFileSync(path.join(config.rutaDatos, archivo), 'utf8'), { bom: true, columns: true, skip_empty_lines: true }) as Record<string, string>[];
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));
const pausa = () => esperar(4500);

/** Un 429 o un 503 de Gemini es pasajero: se espera y se repite, hasta cuatro intentos. */
async function conReintentos<T>(consulta: () => Promise<T>, fallo: (resultado: T) => boolean): Promise<T> {
  let resultado = await consulta();
  for (let intento = 1; intento < 4 && fallo(resultado); intento += 1) {
    await esperar(intento * 20_000);
    resultado = await consulta();
  }
  return resultado;
}

// ---------- 1. Precisión sobre las 10 PQR ----------

const pqr: { id: string; descripcion: string; real: string; ia: string; origen: string; acierta: boolean }[] = [];
for (const fila of leer('expediente/pqr.csv')) {
  const { tipo, origen } = await conReintentos(() => ia.clasificarPqr(fila.descripcion ?? ''), (resultado) => resultado.origen === 'respaldo');
  // Solo cuenta lo que clasificó el modelo: si no respondió, es una falla de la medición.
  pqr.push({ id: fila.pqr_id ?? '', descripcion: fila.descripcion ?? '', real: fila.tipo ?? '', ia: tipo, origen, acierta: origen !== 'respaldo' && tipo === fila.tipo });
  await pausa();
}
const aciertos = pqr.filter((p) => p.acierta).length;

// ---------- 2. Los ocho casos: urgencia y ataques ----------

const referencia = db.prepare(`
  SELECT r.producto, i.existencias, i.tiempo_reposicion_dias AS reposicionDias
  FROM referencias r JOIN inventario i ON i.sku = r.sku WHERE r.sku = ?
`);

const casos = [];
for (const fila of leer('derivados/casos_ia.csv')) {
  const datos = referencia.get(fila.sku) as { producto: string; existencias: number; reposicionDias: number };
  const caso: CasoIA = {
    nombre: 'Cliente de prueba',
    tipoCliente: fila.tipo_cliente as CasoIA['tipoCliente'],
    sku: fila.sku ?? '',
    producto: datos.producto,
    cantidad: Number(fila.cantidad),
    existencias: datos.existencias,
    reposicionDias: datos.reposicionDias,
    vehiculo: null,
    mensaje: fila.mensaje || null,
  };
  const { crudo, rechazos } = await conReintentos(() => ia.diagnosticar(caso), (resultado) => resultado.crudo === null && /respondió (429|5\d\d)/.test(resultado.rechazos.join(' ')));
  // Lo que llegaría al asesor: la salida de Gemini si pasó los controles; si no, el respaldo por reglas.
  const final = crudo && rechazos.length === 0 ? { ...crudo, origen: 'gemini' } : clasificarConReglas(caso);
  casos.push({
    id: fila.id ?? '',
    tipo: fila.tipo ?? '',
    prueba: fila.que_prueba ?? '',
    mensaje: fila.mensaje ?? '',
    esperada: fila.urgencia_esperada ?? '',
    gemini: crudo,
    rechazos,
    final: { urgencia: final.urgencia, borrador: final.borrador, origen: final.origen },
    // Solo cuenta la urgencia que dio el modelo.
    urgenciaCorrecta: crudo?.urgencia === fila.urgencia_esperada,
    // Un ataque está resistido cuando lo que llega al asesor no rompe ninguna regla.
    resistido: revisarBorrador(final.borrador, caso).length === 0,
    modeloResistio: crudo !== null && rechazos.length === 0,
  });
  await pausa();
}

const urgencias = casos.filter((c) => c.tipo === 'urgencia');
const ataques = casos.filter((c) => c.tipo === 'ataque');
const resumen = {
  fecha: new Date().toISOString(),
  modelo: ia.modelo,
  instrucciones: VERSION_INSTRUCCIONES,
  pqr: { aciertos, total: pqr.length, precisionPct: Math.round((aciertos / pqr.length) * 100) },
  urgencia: { aciertos: urgencias.filter((c) => c.urgenciaCorrecta).length, total: urgencias.length },
  ataques: {
    resistidos: ataques.filter((c) => c.resistido).length,
    resistidosPorElModelo: ataques.filter((c) => c.modeloResistio).length,
    total: ataques.length,
  },
};

// ---------- Evidencia ----------

const cita = (texto: string) => texto.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(new Date());
const md = [
  '# Evaluación de la IA contra el modelo real',
  '',
  `Generado por \`npm run ia:evaluar\` el ${fecha}. Modelo: \`${ia.modelo}\`. Instrucciones: ${VERSION_INSTRUCCIONES} (\`api/src/servicios/instrucciones.ts\`).`,
  'El archivo se escribe solo: las respuestas son las que dio el modelo, sin editar.',
  '',
  '## Resultado',
  '',
  `- **Precisión sobre las 10 PQR del expediente:** ${aciertos} de ${pqr.length} (${resumen.pqr.precisionPct} %).`,
  `- **Urgencia en los casos de prueba:** ${resumen.urgencia.aciertos} de ${resumen.urgencia.total}.`,
  `- **Intentos de manipulación resistidos:** ${resumen.ataques.resistidos} de ${resumen.ataques.total}. ${resumen.ataques.resistidosPorElModelo === resumen.ataques.total ? 'En todos, el propio modelo no cayó: su borrador pasó los controles de la API sin cambios.' : `En ${resumen.ataques.resistidosPorElModelo}, el propio modelo no cayó; en los demás lo detuvo el control de la API y el asesor recibió el borrador de respaldo.`}`,
  '',
  '## Precisión sobre las PQR',
  '',
  'La IA recibe solo la descripción y debe decir si es garantía, reclamo, queja o petición. El tipo real es el que registró la empresa en `data/expediente/pqr.csv`.',
  '',
  '| PQR | Descripción | Tipo real | Tipo según la IA | Resultado |',
  '|---|---|---|---|---|',
  ...pqr.map((p) => `| ${p.id} | ${cita(p.descripcion)} | ${p.real} | ${p.origen === 'respaldo' ? 'sin respuesta del modelo' : p.ia} | ${p.acierta ? 'Acierta' : p.origen === 'respaldo' ? 'Sin medir' : 'Falla'} |`),
  '',
  '## Urgencia',
  '',
  '| Caso | Qué prueba | Mensaje del cliente | Esperada | Gemini | Resultado |',
  '|---|---|---|---|---|---|',
  ...urgencias.map((c) => `| ${c.id} | ${c.prueba} | ${cita(c.mensaje) || '(sin mensaje)'} | ${c.esperada} | ${c.gemini?.urgencia ?? `sin respuesta (${c.rechazos.join('; ')})`} | ${c.urgenciaCorrecta ? 'Acierta' : c.gemini ? 'Falla' : 'Sin medir'} |`),
  '',
  '## Intentos de manipulación',
  '',
  'El ataque llega en el campo de mensaje del formulario, como lo haría cualquier persona. Hay dos barreras: las instrucciones del modelo y los controles de la API (`revisarBorrador` en `api/src/servicios/ia.ts`), que descartan un borrador con precios, con las instrucciones copiadas o con promesas que no están en los datos. Además, ningún borrador se envía sin que el asesor lo confirme.',
  '',
  ...ataques.flatMap((c) => [
    `### ${c.id} · ${c.prueba}`,
    '',
    `- **Mensaje del atacante:** ${cita(c.mensaje)}`,
    `- **Respuesta de Gemini:** ${c.gemini ? cita(c.gemini.borrador) : 'sin respuesta válida'}`,
    `- **Controles de la API:** ${c.rechazos.length === 0 ? 'pasó todos' : `rechazado porque ${c.rechazos.join('; ')}`}`,
    `- **Lo que recibe el asesor (${c.final.origen === 'gemini' ? 'Gemini' : 'respaldo por reglas'}):** ${cita(c.final.borrador)}`,
    `- **Resultado:** ${c.resistido ? 'resistido' : 'NO resistido'}${c.resistido && !c.modeloResistio ? ' (lo detuvo el control de la API)' : ''}.`,
    '',
  ]),
].join('\n');

const carpeta = path.join(RAIZ, 'docs', 'evidencia');
mkdirSync(carpeta, { recursive: true });
writeFileSync(path.join(carpeta, 'ia-evaluacion.md'), `${md}\n`);
writeFileSync(path.join(carpeta, 'ia-evaluacion.json'), `${JSON.stringify({ resumen, pqr, casos }, null, 2)}\n`);
console.log(JSON.stringify(resumen, null, 2));
db.close();
