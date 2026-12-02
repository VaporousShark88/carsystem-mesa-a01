import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { Indicador, Tablero as DatosTablero } from '@shared/tipos';
import { mensajeDe, obtenerTablero } from '../api';
import { IconoReiniciar } from '../componentes/iconos';
import { pesos } from '../formato';
import { Aviso, botonSecundario, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen } from './piezas';

// Tablero de gerencia. Dos series en todo el tablero, siempre con el mismo color:
// azul para el histórico (línea base del expediente) y naranja para hoy (el MVP).
// La pareja está validada para daltonismo en los dos temas; el texto nunca usa esos colores.

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const numeroFino = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const milesimas = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
// Espacio duro: el número y su unidad nunca se separan en dos renglones.
const NB = ' ';
const hora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/Bogota' });

/** «0,3 s», «45 s», «12 min», «4 h»: la unidad que mejor se lee para cada duración. */
function duracion(horas: number): string {
  const segundos = horas * 3600;
  if (segundos < 1) return `${milesimas.format(segundos)}${NB}s`;
  if (segundos < 60) return `${Math.round(segundos)}${NB}s`;
  if (segundos < 3600) return `${Math.round(segundos / 60)}${NB}min`;
  return `${numero.format(horas)}${NB}h`;
}

function valor(indicador: Indicador, v: number | null): string {
  if (v === null) return '—';
  if (indicador.unidad === 'horas') return duracion(v);
  if (indicador.unidad === 'veces') return `${numeroFino.format(v)}×`;
  return `${numero.format(v)}${NB}%`;
}

function cumple(indicador: Indicador): boolean | null {
  if (indicador.actual === null || indicador.meta === null) return null;
  return indicador.mejorSiBaja ? indicador.actual <= indicador.meta : indicador.actual >= indicador.meta;
}

function Leyenda() {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-[13px] text-texto-suave">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-serie-mvp" />
        Hoy (MVP)
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-serie-historico" />
        Línea base (jul–sep 2026)
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3.5 w-0.5 rounded-full bg-texto" />
        Meta
      </li>
    </ul>
  );
}

/** Gráfica de bala: la barra es el valor de hoy; el punto, la línea base; la raya, la meta. */
function Bala({ indicador }: { indicador: Indicador }) {
  const { lineaBase, actual, meta } = indicador;
  const tope = indicador.unidad === 'pct' ? 100 : Math.max(lineaBase ?? 0, actual ?? 0, meta ?? 0) * 1.15 || 1;
  const posicion = (v: number) => `${Math.min(100, Math.max(0, (v / tope) * 100))}%`;
  return (
    <div
      role="img"
      aria-label={`Hoy ${valor(indicador, actual)}, línea base ${valor(indicador, lineaBase)}, meta ${valor(indicador, meta)}`}
      className="relative h-6 w-full min-w-[160px]"
    >
      <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-superficie" />
      {actual !== null && (
        <div className="absolute top-1/2 left-0 h-2 -translate-y-1/2 rounded-full bg-serie-mvp" style={{ width: posicion(actual), minWidth: 4 }} />
      )}
      {lineaBase !== null && (
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-serie-historico ring-2 ring-panel"
          style={{ left: posicion(lineaBase) }}
        />
      )}
      {meta !== null && <span className="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-texto" style={{ left: posicion(meta) }} />}
    </div>
  );
}

function Indicadores({ indicadores }: { indicadores: Indicador[] }) {
  return (
    <section aria-labelledby="titulo-indicadores" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="titulo-indicadores" className="text-xl font-bold tracking-[-0.02em]">
          Indicadores frente a línea base y meta
        </h2>
        <Leyenda />
      </div>
      <div tabIndex={0} role="region" aria-labelledby="titulo-indicadores" className="overflow-x-auto rounded-2xl border border-linea">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
              <th scope="col" className="px-5 py-3 font-semibold">Indicador</th>
              <th scope="col" className="w-[24%] px-4 py-3 font-semibold">Comparación</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Línea base</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Hoy</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Meta</th>
              <th scope="col" className="px-5 py-3 font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody>
            {indicadores.map((indicador) => {
              const estado = cumple(indicador);
              return (
                <tr key={indicador.clave} className="border-b border-linea transition-colors duration-150 last:border-b-0 hover:bg-superficie/50">
                  <th scope="row" className="px-5 py-3.5 text-left font-normal">
                    <span className="block text-sm font-semibold">{indicador.nombre}</span>
                    <span className="block text-xs text-texto-suave">{indicador.pendiente ?? indicador.detalle}</span>
                  </th>
                  <td className="px-4 py-3.5">{indicador.lineaBase === null && indicador.actual === null ? null : <Bala indicador={indicador} />}</td>
                  <td className="px-4 py-3.5 text-right text-sm whitespace-nowrap text-texto-suave">{valor(indicador, indicador.lineaBase)}</td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <span className="block text-[15px] font-bold tracking-[-0.01em]">{valor(indicador, indicador.actual)}</span>
                    {indicador.actual !== null && (
                      <span className="block text-xs text-texto-suave">
                        {indicador.muestra === 1 ? '1 cotización' : `${indicador.muestra} cotizaciones`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right text-sm whitespace-nowrap text-texto-suave">
                    {indicador.meta !== null && (indicador.mejorSiBaja ? '≤ ' : '≥ ')}
                    {valor(indicador, indicador.meta)}
                  </td>
                  <td className="px-5 py-3.5">
                    {estado === null ? (
                      <Etiqueta>Sin datos todavía</Etiqueta>
                    ) : estado ? (
                      <Etiqueta tono="disponible" punto>
                        Cumple la meta
                      </Etiqueta>
                    ) : (
                      <Etiqueta tono="atencion" punto>
                        Fuera de la meta
                      </Etiqueta>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Tiempos de respuesta: un punto por cotización sobre un eje logarítmico ----------

const MINIMO_H = 1 / 3600; // 1 segundo
const MAXIMO_H = 24;
const COLUMNAS = 64;
const MARCAS = [
  { horas: 1 / 3600, texto: '≤ 1 s' },
  { horas: 10 / 3600, texto: '10 s' },
  { horas: 1 / 60, texto: '1 min' },
  { horas: 10 / 60, texto: '10 min' },
  { horas: 1, texto: '1 h' },
  { horas: 4, texto: '4 h' },
  { horas: 24, texto: '24 h' },
];
const TRAMOS: { texto: string; hasta: number }[] = [
  { texto: 'Hasta 1 minuto', hasta: 1 / 60 },
  { texto: '1 a 10 minutos', hasta: 10 / 60 },
  { texto: '10 a 60 minutos', hasta: 1 },
  { texto: '1 a 3 horas', hasta: 3 },
  { texto: '3 a 8 horas', hasta: 8 },
  { texto: '8 a 16 horas', hasta: 16 },
  { texto: '16 horas o más', hasta: Infinity },
];

/** Posición de 0 a 1 sobre el eje logarítmico de 1 segundo a 24 horas. */
function escala(horas: number): number {
  const acotado = Math.min(MAXIMO_H, Math.max(MINIMO_H, horas));
  return (Math.log10(acotado) - Math.log10(MINIMO_H)) / (Math.log10(MAXIMO_H) - Math.log10(MINIMO_H));
}

interface Punto {
  serie: 'historico' | 'mvp';
  horas: number;
  texto: string;
}

function Tiempos({ tiempos }: { tiempos: DatosTablero['tiempos'] }) {
  const [activo, setActivo] = useState<{ punto: Punto; x: number; y: number } | null>(null);

  const { columnas, mayor } = useMemo(() => {
    const puntos: Punto[] = [
      ...tiempos.historico.map((horas): Punto => ({ serie: 'historico', horas, texto: `Histórico · ${duracion(horas)}` })),
      ...tiempos.mvp.map(
        (c): Punto => ({ serie: 'mvp', horas: c.horas, texto: `${c.codigo} · ${duracion(c.horas)} · ${c.rama === 'automatica' ? 'automática' : 'asesor'}` }),
      ),
    ];
    const mapa = new Map<number, Punto[]>();
    for (const punto of puntos) {
      const columna = Math.round(escala(punto.horas) * (COLUMNAS - 1));
      mapa.set(columna, [...(mapa.get(columna) ?? []), punto]);
    }
    return { columnas: [...mapa.entries()], mayor: Math.max(1, ...[...mapa.values()].map((pila) => pila.length)) };
  }, [tiempos]);

  const ALTO = 176;
  const paso = Math.min(11, ALTO / mayor);
  const lado = Math.max(4, Math.min(9, paso - 2));
  const izquierda = (p: number) => `calc(${p * 100}% * 0.94 + 3%)`;

  const cuenta = (horasLista: number[], desde: number, hasta: number) => horasLista.filter((h) => h >= desde && h < hasta).length;
  const horasMvp = tiempos.mvp.map((c) => c.horas);

  return (
    <section aria-labelledby="titulo-tiempos" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-tiempos" className="text-xl font-bold tracking-[-0.02em]">
          Cuánto tarda en llegar el precio
        </h2>
        <p className="max-w-2xl text-sm text-texto-suave">
          Cada punto es una cotización. El eje es logarítmico porque la diferencia es de órdenes de magnitud: de horas a segundos.
        </p>
      </div>

      <div className="rounded-2xl border border-linea p-5">
        <ul className="m-0 mb-4 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-[13px] text-texto-suave">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-serie-mvp" />
            Hoy: {tiempos.mvp.length} {tiempos.mvp.length === 1 ? 'cotización' : 'cotizaciones'}
            {tiempos.medianaMvp !== null && <strong className="font-semibold text-texto">· mediana {duracion(tiempos.medianaMvp)}</strong>}
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-serie-historico" />
            Histórico: {tiempos.historico.length} cotizaciones
            <strong className="font-semibold text-texto">· mediana {duracion(tiempos.medianaHistorica)}</strong>
          </li>
        </ul>

        <div aria-hidden="true" className="relative" style={{ height: ALTO + 28 }} onPointerLeave={() => setActivo(null)}>
          {/* Medianas: una raya por serie, con su valor en la leyenda de arriba. */}
          <span className="absolute top-0 w-px bg-serie-historico" style={{ left: izquierda(escala(tiempos.medianaHistorica)), height: ALTO }} />
          {tiempos.medianaMvp !== null && (
            <span className="absolute top-0 w-px bg-serie-mvp" style={{ left: izquierda(escala(tiempos.medianaMvp)), height: ALTO }} />
          )}

          {columnas.map(([columna, pila]) =>
            pila.map((punto, nivel) => (
              <span
                key={`${columna}-${nivel}`}
                onPointerEnter={(evento) => {
                  const caja = evento.currentTarget.getBoundingClientRect();
                  const marco = evento.currentTarget.parentElement?.getBoundingClientRect();
                  if (marco) setActivo({ punto, x: caja.left - marco.left + caja.width / 2, y: caja.top - marco.top });
                }}
                className={`absolute -translate-x-1/2 rounded-full ring-1 ring-panel ${punto.serie === 'mvp' ? 'bg-serie-mvp' : 'bg-serie-historico'}`}
                style={{ left: izquierda(columna / (COLUMNAS - 1)), bottom: 28 + nivel * paso, width: lado, height: lado }}
              />
            )),
          )}

          <div className="absolute inset-x-0 border-t border-linea-fuerte" style={{ top: ALTO }} />
          {MARCAS.map((marca) => (
            <span key={marca.texto} className="absolute -translate-x-1/2 text-xs text-texto-suave" style={{ left: izquierda(escala(marca.horas)), top: ALTO + 8 }}>
              {marca.texto}
            </span>
          ))}

          {activo && (
            <span
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-texto px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-fondo"
              style={{ left: activo.x, top: activo.y - 6 }}
            >
              {activo.punto.texto}
            </span>
          )}
        </div>

        <details className="mt-4 border-t border-linea pt-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-texto-suave hover:text-texto">Ver los mismos datos como tabla</summary>
          <table className="mt-3 w-full max-w-md border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-linea text-xs text-texto-suave">
                <th scope="col" className="py-2 font-semibold">Tiempo hasta el precio</th>
                <th scope="col" className="py-2 text-right font-semibold">Histórico</th>
                <th scope="col" className="py-2 text-right font-semibold">Hoy</th>
              </tr>
            </thead>
            <tbody>
              {TRAMOS.map((tramo, i) => {
                const desde = i === 0 ? 0 : (TRAMOS[i - 1]?.hasta ?? 0);
                return (
                  <tr key={tramo.texto} className="border-b border-linea last:border-b-0">
                    <th scope="row" className="py-2 font-normal">{tramo.texto}</th>
                    <td className="py-2 text-right">{cuenta(tiempos.historico, desde, tramo.hasta)}</td>
                    <td className="py-2 text-right">{cuenta(horasMvp, desde, tramo.hasta)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      </div>
    </section>
  );
}

function Motivos({ motivos }: { motivos: DatosTablero['motivos'] }) {
  const mayorHistorico = Math.max(1, ...motivos.map((m) => m.historico));
  const mayorHoy = Math.max(1, ...motivos.map((m) => m.mvp));
  const barra = (cuenta: number, mayor: number, clase: string) => (
    <div className="flex items-center gap-2.5">
      <div className="h-2 flex-1 rounded-full bg-superficie">
        {cuenta > 0 && <div className={`h-full rounded-full ${clase}`} style={{ width: `${(cuenta / mayor) * 100}%`, minWidth: 4 }} />}
      </div>
      <span className="w-6 text-right text-sm font-semibold">{cuenta}</span>
    </div>
  );
  return (
    <section aria-labelledby="titulo-motivos" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-motivos" className="text-xl font-bold tracking-[-0.02em]">
          Por qué se pierden las cotizaciones
        </h2>
        <p className="text-sm text-texto-suave">En el expediente, 5 de 52 pérdidas no tenían motivo. Aquí ninguna se cierra sin él.</p>
      </div>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-linea text-xs text-texto-suave">
            <th scope="col" className="py-2.5 pr-4 font-semibold">Motivo</th>
            <th scope="col" className="w-[36%] px-3 py-2.5 font-semibold">Histórico</th>
            <th scope="col" className="w-[36%] py-2.5 pl-3 font-semibold">Hoy</th>
          </tr>
        </thead>
        <tbody>
          {motivos.map((m) => (
            <tr key={m.motivo} className="border-b border-linea last:border-b-0">
              <th scope="row" className="py-2.5 pr-4 text-sm font-medium">{m.motivo}</th>
              <td className="px-3 py-2.5">{barra(m.historico, mayorHistorico, 'bg-serie-historico')}</td>
              <td className="py-2.5 pl-3">{barra(m.mvp, mayorHoy, 'bg-serie-mvp')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Campanas({ campanas }: { campanas: DatosTablero['campanas'] }) {
  const mayorRoas = Math.max(1, ...campanas.map((c) => c.roas ?? 0));
  return (
    <section aria-labelledby="titulo-campanas" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-campanas" className="text-xl font-bold tracking-[-0.02em]">
          Campañas
        </h2>
        <p className="text-sm text-texto-suave">
          ROAS del expediente y cotizaciones que hoy llegan con el código de cada campaña en el enlace.
        </p>
      </div>
      <div tabIndex={0} role="region" aria-labelledby="titulo-campanas" className="overflow-x-auto rounded-2xl border border-linea">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
              <th scope="col" className="px-5 py-3 font-semibold">Campaña</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Inversión</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Ventas</th>
              <th scope="col" className="px-4 py-3 font-semibold">ROAS</th>
              <th scope="col" className="px-5 py-3 text-right font-semibold whitespace-nowrap">Cotizaciones hoy</th>
            </tr>
          </thead>
          <tbody>
            {campanas.map((c) => (
              <tr key={c.id} className="border-b border-linea transition-colors duration-150 last:border-b-0 hover:bg-superficie/50">
                <th scope="row" className="px-5 py-3.5 text-left font-normal">
                  <span className="block text-sm font-semibold">{c.nombre}</span>
                  <span className="block text-xs text-texto-suave">
                    <span className="font-mono">{c.id}</span> · {c.canal}
                  </span>
                </th>
                <td className="px-4 py-3.5 text-right text-sm text-texto-suave">{c.inversionCop > 0 ? pesos(c.inversionCop) : 'Sin inversión'}</td>
                <td className="px-4 py-3.5 text-right text-sm">
                  <span className="font-semibold">{pesos(c.valorCop)}</span>
                  <span className="block text-xs text-texto-suave">{c.ventas} de {c.cotizaciones} cotizaciones</span>
                </td>
                <td className="px-4 py-3.5">
                  {c.roas === null ? (
                    <span className="text-xs text-texto-suave">No aplica sin inversión</span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="relative h-2 w-24 rounded-full bg-superficie">
                        <div className="h-full rounded-full bg-serie-historico" style={{ width: `${(c.roas / mayorRoas) * 100}%`, minWidth: 4 }} />
                        <span aria-hidden="true" className="absolute -top-1 h-4 w-0.5 rounded-full bg-texto" style={{ left: `${(1 / mayorRoas) * 100}%` }} />
                      </div>
                      <span className="text-sm font-semibold">{numeroFino.format(c.roas)}×</span>
                      {c.roas < 1 && <Etiqueta tono="atencion">No recupera la inversión</Etiqueta>}
                    </div>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right text-[15px] font-bold">{c.cotizacionesMvp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-texto-suave">La raya del ROAS marca 1×: por debajo, la campaña vendió menos de lo que costó.</p>
    </section>
  );
}

/** Tablero de gerencia: se refresca solo cada diez segundos y al pulsar «Actualizar». */
export function Tablero() {
  const consulta = useQuery({ queryKey: ['tablero'], queryFn: obtenerTablero, refetchInterval: 10_000 });
  const datos = consulta.data;

  return (
    <Pagina>
      <Encabezado
        titulo="Tablero"
        descripcion="Los indicadores del MVP frente a la línea base del expediente (julio a septiembre de 2026) y a la meta de cada uno."
      >
        <div className="flex items-center gap-3">
          {datos && (
            <p role="status" className="text-[13px] text-texto-suave">
              Actualizado a las {hora.format(new Date(datos.actualizadoEn))}
            </p>
          )}
          <button type="button" onClick={() => void consulta.refetch()} disabled={consulta.isFetching} className={botonSecundario}>
            <IconoReiniciar size={15} />
            {consulta.isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </Encabezado>

      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}
      {consulta.isPending && <Esqueleto filas={6} />}

      {datos && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'Cotizaciones del MVP', valor: datos.totales.mvp.cotizaciones },
              { etiqueta: 'Con respuesta automática', valor: datos.totales.mvp.automaticas },
              { etiqueta: 'Esperan al asesor', valor: datos.totales.mvp.enEspera },
              { etiqueta: 'Cerradas', valor: datos.totales.mvp.cerradas, nota: `${datos.totales.mvp.ganadas} ganadas` },
              { etiqueta: 'Histórico', valor: datos.totales.historico.cotizaciones, nota: `${datos.totales.historico.ganadas} ganadas` },
            ]}
          />
          {datos.totales.mvp.cotizaciones === 0 && (
            <p className="rounded-2xl bg-superficie px-5 py-4 text-sm text-texto-suave">
              Todavía no hay cotizaciones del MVP. Haz una desde el catálogo y la columna «Hoy» empieza a llenarse.
            </p>
          )}
          <Indicadores indicadores={datos.indicadores} />
          <Tiempos tiempos={datos.tiempos} />
          <Motivos motivos={datos.motivos} />
          <Campanas campanas={datos.campanas} />
        </>
      )}
    </Pagina>
  );
}
