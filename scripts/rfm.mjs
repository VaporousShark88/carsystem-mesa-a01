// Puntaje RFM de la cartera del expediente (frente de E-Commerce).
//
// Lee data/expediente/clientes.csv y ventas.csv y escribe data/derivados/rfm.csv, que la API carga
// en la tabla rfm. Se puede volver a generar cuando se quiera: `npm run rfm:generar`.
//
//   R (recencia)   días desde la última compra hasta el 30 de septiembre de 2026, cierre del expediente.
//   F (frecuencia) número de compras del trimestre.
//   M (monto)      valor total comprado en el trimestre.
//
// Cada medida se califica de 1 a 3 por terciles de la propia cartera (3 es lo mejor) y el puntaje es la suma.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

const DATOS = path.resolve(import.meta.dirname, '../data');
const CORTE = new Date('2026-09-30T00:00:00Z');
const leer = (archivo) => parse(readFileSync(path.join(DATOS, archivo), 'utf8'), { bom: true, columns: true, skip_empty_lines: true });

const clientes = leer('expediente/clientes.csv');
const ventas = leer('expediente/ventas.csv');

const filas = clientes.map((cliente) => {
  const compras = ventas.filter((venta) => venta.cliente_id === cliente.cliente_id);
  const ultima = compras.map((venta) => new Date(`${venta.fecha}T00:00:00Z`).getTime()).reduce((a, b) => Math.max(a, b), 0);
  return {
    cliente_id: cliente.cliente_id,
    recencia_dias: compras.length > 0 ? Math.round((CORTE.getTime() - ultima) / 86_400_000) : null,
    frecuencia: compras.length,
    monto_cop: compras.reduce((suma, venta) => suma + Number(venta.valor_cop), 0),
  };
});

/** Calificación de 1 a 3 por terciles. Con `menorEsMejor`, el valor más bajo recibe el 3. */
function calificar(valores, valor, menorEsMejor = false) {
  const orden = [...valores].sort((a, b) => a - b);
  const corte1 = orden[Math.ceil(orden.length / 3) - 1];
  const corte2 = orden[Math.ceil((orden.length * 2) / 3) - 1];
  const tercil = valor <= corte1 ? 1 : valor <= corte2 ? 2 : 3;
  return menorEsMejor ? 4 - tercil : tercil;
}

const conCompras = filas.filter((fila) => fila.frecuencia > 0);
const recencias = conCompras.map((fila) => fila.recencia_dias);
const frecuencias = conCompras.map((fila) => fila.frecuencia);
const montos = conCompras.map((fila) => fila.monto_cop);

function segmentoDe(r, f, m) {
  if (r === 1) return 'En riesgo';
  const puntaje = r + f + m;
  if (puntaje >= 8) return 'Campeones';
  if (f >= 2 && m >= 2) return 'Leales';
  return 'En desarrollo';
}

const salida = ['cliente_id,recencia_dias,frecuencia,monto_cop,r,f,m,puntaje,segmento'];
for (const fila of conCompras) {
  const r = calificar(recencias, fila.recencia_dias, true);
  const f = calificar(frecuencias, fila.frecuencia);
  const m = calificar(montos, fila.monto_cop);
  salida.push([fila.cliente_id, fila.recencia_dias, fila.frecuencia, fila.monto_cop, r, f, m, r + f + m, segmentoDe(r, f, m)].join(','));
}
writeFileSync(path.join(DATOS, 'derivados/rfm.csv'), `${salida.join('\n')}\n`);
console.log(`RFM de ${conCompras.length} clientes con compras (de ${clientes.length}) en data/derivados/rfm.csv`);
