import type { CierreResultado, ResumenResultados, Resultados } from '@shared/tipos';
import { fechaHora, pesos } from '../formato';
import { EtiquetaEstado } from './piezas';

// Ganancias y pérdidas en tablas: las usa la auditoría. Las gráficas del tablero están en
// graficasTablero.tsx para no cargar la librería de gráficas en esta página.

const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const NB = ' ';

/** «$27,5 M» desde un millón; debajo, el valor completo. */
export function millones(valor: number): string {
  return Math.abs(valor) >= 1_000_000 ? `$${decimal.format(valor / 1_000_000)}${NB}M` : pesos(valor);
}

export const margen = (pct: number | null): string => (pct === null ? '—' : `${decimal.format(pct)}${NB}%`);

const celda = 'px-4 py-3.5 text-right tabular-nums whitespace-nowrap';
const encabezado = 'px-4 py-3 text-right font-semibold whitespace-nowrap';

/** El MVP frente al expediente en una sola tabla: lo vendido, lo que costó, lo que quedó y lo que se fue. */
export function ComparacionResultados({ datos }: { datos: Resultados }) {
  const filas: { nombre: string; detalle: string; r: ResumenResultados }[] = [
    { nombre: 'Hoy', detalle: 'Cierres del MVP', r: datos.mvp },
    { nombre: 'Expediente', detalle: 'Julio a septiembre de 2026', r: datos.historico },
  ];
  return (
    <div tabIndex={0} role="region" aria-label="Ganancias y pérdidas, hoy y en el expediente" className="overflow-x-auto rounded-2xl border border-linea">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
            <th scope="col" className="px-5 py-3 font-semibold">Periodo</th>
            <th scope="col" className={encabezado}>Vendido</th>
            <th scope="col" className={encabezado}>Costo</th>
            <th scope="col" className={encabezado}>Ganancia bruta</th>
            <th scope="col" className={encabezado}>Margen</th>
            <th scope="col" className={`${encabezado} pr-5`}>Dejado de vender</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(({ nombre, detalle, r }) => (
            <tr key={nombre} className="border-b border-linea last:border-b-0">
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                <span className="block font-semibold">{nombre}</span>
                <span className="block text-xs text-texto-suave">{detalle}</span>
              </th>
              <td className={celda}>
                <span className="block font-semibold">{pesos(r.vendidoCop)}</span>
                <span className="block text-xs text-texto-suave">{r.ganadas === 1 ? '1 ganada' : `${r.ganadas} ganadas`}</span>
              </td>
              <td className={`${celda} text-texto-suave`}>{pesos(r.costoCop)}</td>
              <td className={`${celda} font-semibold`}>{pesos(r.gananciaCop)}</td>
              <td className={celda}>{margen(r.margenPct)}</td>
              <td className={`${celda} pr-5`}>
                <span className="block font-semibold">{pesos(r.perdidoCop)}</span>
                <span className="block text-xs text-texto-suave">
                  {r.perdidas === 1 ? '1 perdida' : `${r.perdidas} perdidas`} · {pesos(r.gananciaPerdidaCop)} de ganancia perdida
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cada cierre del MVP: quién lo cerró, qué se vendió o se dejó de vender, y cuánto dejó. */
export function CierresResultados({ cierres }: { cierres: CierreResultado[] }) {
  return (
    <div tabIndex={0} role="region" aria-label="Cierres del MVP con su resultado en pesos" className="overflow-x-auto rounded-2xl border border-linea">
      <table className="w-full min-w-[900px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
            <th scope="col" className="px-5 py-3 font-semibold">Cierre</th>
            <th scope="col" className="px-4 py-3 font-semibold">Cotización</th>
            <th scope="col" className="px-4 py-3 font-semibold">Cerró</th>
            <th scope="col" className="px-4 py-3 font-semibold">Resultado</th>
            <th scope="col" className={encabezado}>Valor</th>
            <th scope="col" className={encabezado}>Costo</th>
            <th scope="col" className={`${encabezado} pr-5`}>Ganancia</th>
          </tr>
        </thead>
        <tbody>
          {cierres.map((c) => {
            const ganada = c.estado === 'ganada';
            return (
              <tr key={c.codigo} className="border-b border-linea align-top transition-colors duration-150 last:border-b-0 hover:bg-superficie/50">
                <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-texto-suave">{fechaHora(c.cerradaEn)}</td>
                <td className="px-4 py-3.5">
                  <span className="block font-mono text-[13px]">{c.codigo}</span>
                  <span className="block text-xs text-texto-suave">
                    {c.cantidad} × {c.producto} · {c.segmento}
                  </span>
                </td>
                <td className="px-4 py-3.5 font-semibold whitespace-nowrap">{c.cerradaPor ?? '—'}</td>
                <td className="px-4 py-3.5">
                  <span className="flex flex-col items-start gap-1">
                    <EtiquetaEstado estado={c.estado} />
                    {c.motivo && <span className="text-xs text-texto-suave">{c.motivo}</span>}
                  </span>
                </td>
                <td className={celda}>
                  <span className="block font-semibold">{pesos(c.valorCop)}</span>
                  <span className="block text-xs text-texto-suave">
                    {ganada ? (c.descuentoCop > 0 ? `${pesos(c.descuentoCop)} de descuento` : 'Precio de lista') : 'No se vendió'}
                  </span>
                </td>
                <td className={`${celda} text-texto-suave`}>{pesos(c.costoCop)}</td>
                <td className={`${celda} pr-5`}>
                  {ganada ? (
                    <span className="font-semibold">{pesos(c.gananciaCop)}</span>
                  ) : (
                    <>
                      <span className="block font-semibold">−{pesos(c.gananciaCop)}</span>
                      <span className="block text-xs text-texto-suave">Ganancia que no se hizo</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
