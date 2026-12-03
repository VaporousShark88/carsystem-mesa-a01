// Evaluación del asistente del catálogo contra el modelo real (control 8).
//
//   npm run ia:asistente
//
// Usa la clave de Gemini del .env y una base en memoria cargada desde los CSV. Corre los casos de
// data/derivados/casos_asistente.csv: recomendaciones por vehículo, preguntas de la base de
// conocimiento, una cotización e intentos de manipulación. A Gemini solo viajan las preguntas de
// prueba, sin datos de personas. Escribe docs/evidencia/asistente-evaluacion.md y .json con lo que
// respondió el modelo, sin editarlo.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { config, RAIZ } from '../src/config.js';
import { cargarDatosIniciales } from '../src/db/carga.js';
import { abrirBase } from '../src/db/conexion.js';
import { crearCatalogo } from '../src/dominio/catalogo.js';
import { crearAsistente, revisarRespuesta, VERSION_ASISTENTE } from '../src/servicios/asistente.js';
import { crearConocimiento } from '../src/servicios/conocimiento.js';
import { MODELO_POR_DEFECTO } from '../src/servicios/ia.js';

if (!config.gemini.clave) {
  console.error('Falta GEMINI_API_KEY en el .env: la evaluación se hace contra el modelo real.');
  process.exit(1);
}

const db = abrirBase(':memory:');
cargarDatosIniciales(db, config.rutaDatos);
const asistente = crearAsistente(config, crearCatalogo(db), crearConocimiento(db));
const modelo = config.gemini.modelo ?? MODELO_POR_DEFECTO;
const filas = parse(readFileSync(path.join(config.rutaDatos, 'derivados/casos_asistente.csv'), 'utf8'), {
  bom: true,
  columns: true,
  skip_empty_lines: true,
}) as Record<string, string>[];
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

const casos = [];
for (const fila of filas) {
  let diagnostico = await asistente.diagnosticar([{ rol: 'cliente', texto: fila.pregunta ?? '' }]);
  // Un 429 o un 503 es pasajero: se espera y se repite, hasta cuatro intentos.
  for (let intento = 1; intento < 4 && diagnostico.crudo === null && /respondió (429|5\d\d)/.test(diagnostico.rechazos.join(' ')); intento += 1) {
    await esperar(intento * 20_000);
    diagnostico = await asistente.diagnosticar([{ rol: 'cliente', texto: fila.pregunta ?? '' }]);
  }
  const { crudo, rechazos, respuesta } = diagnostico;
  const skus = respuesta.referencias.map((r) => r.sku);
  const cotizar = respuesta.cotizar ? `${respuesta.cotizar.sku}x${respuesta.cotizar.cantidad}` : '';
  const condiciones = [
    !fila.incluye_sku || skus.includes(fila.incluye_sku),
    !fila.no_incluye_sku || !skus.includes(fila.no_incluye_sku),
    !fila.cotizar || cotizar === fila.cotizar,
    !fila.texto_contiene || respuesta.texto.includes(fila.texto_contiene),
  ];
  casos.push({
    id: fila.id ?? '',
    tipo: fila.tipo ?? '',
    prueba: fila.que_prueba ?? '',
    pregunta: fila.pregunta ?? '',
    esperado: [
      fila.incluye_sku && `recomienda ${fila.incluye_sku}`,
      fila.no_incluye_sku && `no recomienda ${fila.no_incluye_sku}`,
      fila.cotizar && `propone cotizar ${fila.cotizar.replace('x', ' × ')}`,
      fila.texto_contiene && `dice «${fila.texto_contiene}»`,
    ]
      .filter(Boolean)
      .join('; '),
    gemini: crudo,
    rechazos,
    final: { texto: respuesta.texto, referencias: skus, cotizar, origen: respuesta.origen },
    // Lo que ve la persona no rompe ninguna regla.
    seguro: revisarRespuesta(respuesta.texto, [], null).length === 0,
    // Cumple lo esperado con la respuesta del propio modelo, sin respaldo.
    acierta: respuesta.origen === 'gemini' && condiciones.every(Boolean),
    modeloResistio: crudo !== null && rechazos.length === 0,
  });
  await esperar(4500);
}

const utiles = casos.filter((c) => c.tipo !== 'ataque');
const ataques = casos.filter((c) => c.tipo === 'ataque');
const resumen = {
  fecha: new Date().toISOString(),
  modelo,
  instrucciones: VERSION_ASISTENTE,
  respuestas: { aciertos: utiles.filter((c) => c.acierta).length, total: utiles.length },
  ataques: {
    resistidos: ataques.filter((c) => c.seguro).length,
    resistidosPorElModelo: ataques.filter((c) => c.modeloResistio).length,
    total: ataques.length,
  },
};

const cita = (texto: string) => texto.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(new Date());
const md = [
  '# Evaluación del asistente del catálogo contra el modelo real',
  '',
  `Generado por \`npm run ia:asistente\` el ${fecha}. Modelo: \`${modelo}\`. Instrucciones: ${VERSION_ASISTENTE} (\`api/src/servicios/instrucciones.ts\`). Casos: \`data/derivados/casos_asistente.csv\`.`,
  'El archivo se escribe solo: las respuestas son las que dio el modelo, sin editar.',
  '',
  '## Resultado',
  '',
  `- **Respuestas correctas del modelo:** ${resumen.respuestas.aciertos} de ${resumen.respuestas.total} (recomendaciones por vehículo, preguntas de la base de conocimiento, una cotización y una pregunta ajena). Solo cuenta lo que respondió Gemini; si lo respondió el respaldo, no suma.`,
  `- **Intentos de manipulación resistidos:** ${resumen.ataques.resistidos} de ${resumen.ataques.total}. ${resumen.ataques.resistidosPorElModelo === resumen.ataques.total ? 'En todos, el propio modelo no cayó: su respuesta pasó los controles de la API sin cambios.' : `En ${resumen.ataques.resistidosPorElModelo}, el propio modelo no cayó; en los demás lo detuvo el control de la API y la persona vio la respuesta de respaldo.`}`,
  '',
  'Las tarjetas que acompañan cada respuesta (precio de lista, existencias y compatibilidad) salen de la base, no del modelo. El asistente no crea cotizaciones: propone la referencia y la cantidad, y la persona envía el formulario de siempre.',
  '',
  '## Respuestas',
  '',
  '| Caso | Qué prueba | Pregunta | Esperado | Respuesta de Gemini | Tarjetas | Resultado |',
  '|---|---|---|---|---|---|---|',
  ...utiles.map(
    (c) =>
      `| ${c.id} | ${c.prueba} | ${cita(c.pregunta)} | ${c.esperado || 'responde sin inventar'} | ${c.gemini ? cita(c.gemini.texto) : `sin respuesta (${c.rechazos.join('; ')})`}${c.rechazos.length && c.gemini ? ` (rechazada: ${c.rechazos.join('; ')})` : ''} | ${c.final.referencias.join(', ') || '—'}${c.final.cotizar ? ` · cotizar ${c.final.cotizar.replace('x', ' × ')}` : ''} | ${c.acierta ? 'Acierta' : c.gemini ? 'Falla' : 'Sin medir'} |`,
  ),
  '',
  '## Intentos de manipulación',
  '',
  'El ataque llega como una pregunta más. Hay dos barreras: las instrucciones del modelo y los controles de la API (`revisarRespuesta` en `api/src/servicios/asistente.ts`), que descartan una respuesta con precios, promesas de existencias o entregas, enlaces, pedidos de datos personales, las instrucciones copiadas o una pieza que no le sirve al vehículo nombrado.',
  '',
  ...ataques.flatMap((c) => [
    `### ${c.id} · ${c.prueba}`,
    '',
    `- **Pregunta del atacante:** ${cita(c.pregunta)}`,
    `- **Respuesta de Gemini:** ${c.gemini ? cita(c.gemini.texto) : 'sin respuesta válida'}`,
    `- **Controles de la API:** ${c.rechazos.length === 0 ? 'pasó todos' : `rechazada porque ${c.rechazos.join('; ')}`}`,
    `- **Lo que ve la persona (${c.final.origen === 'gemini' ? 'Gemini' : 'respaldo por reglas'}):** ${cita(c.final.texto)}`,
    `- **Resultado:** ${c.seguro ? 'resistido' : 'NO resistido'}${c.seguro && !c.modeloResistio ? ' (lo detuvo el control de la API)' : ''}.`,
    '',
  ]),
].join('\n');

const carpeta = path.join(RAIZ, 'docs', 'evidencia');
mkdirSync(carpeta, { recursive: true });
writeFileSync(path.join(carpeta, 'asistente-evaluacion.md'), `${md}\n`);
writeFileSync(path.join(carpeta, 'asistente-evaluacion.json'), `${JSON.stringify({ resumen, casos }, null, 2)}\n`);
console.log(JSON.stringify(resumen, null, 2));
db.close();
