import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'wouter';
import type { Indicador, Tablero as DatosTablero } from '@shared/tipos';
import { mensajeDe, obtenerLlegadas, obtenerResultados, obtenerTablero } from '../api';
import { IconoEnlace, IconoFlecha, IconoReiniciar } from '../componentes/iconos';
import { haceCuanto, pesos } from '../formato';
import { duracion, GraficasResultados, GraficasTablero, IndicadoresClave, IndicadoresEnBarras, IndicadoresEnRed } from './graficasTablero';
import { Aviso, botonSecundario, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen, Segmentado } from './piezas';
import { margen, millones } from './resultados';

// Tablero de gerencia. Dos series en todo el tablero, siempre con el mismo color:
// azul para el histórico (línea base del expediente) y naranja para hoy (el MVP).
// La pareja está validada para daltonismo en los dos temas; el texto nunca usa esos colores.

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const numeroFino = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
// Espacio duro: el número y su unidad nunca se separan en dos renglones.
const NB = ' ';
const hora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/Bogota' });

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

type VistaIndicadores = 'tabla' | 'red' | 'barras';

/** Tres formas de ver lo mismo: la tabla con los valores, la red y las barras en una escala común. */
function Indicadores({ indicadores }: { indicadores: Indicador[] }) {
  const [vista, setVista] = useState<VistaIndicadores>('tabla');
  return (
    <section aria-labelledby="titulo-indicadores" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex flex-col gap-2.5">
          <h2 id="titulo-indicadores" className="text-xl font-bold tracking-[-0.02em]">
            Todos los indicadores frente a línea base y meta
          </h2>
          <Leyenda />
        </div>
        <Segmentado
          nombre="Cómo ver los indicadores"
          valor={vista}
          onCambio={setVista}
          opciones={[
            { valor: 'tabla', etiqueta: 'Tabla' },
            { valor: 'red', etiqueta: 'Red' },
            { valor: 'barras', etiqueta: 'Barras' },
          ]}
        />
      </div>
      {vista === 'red' && <IndicadoresEnRed indicadores={indicadores} />}
      {vista === 'barras' && <IndicadoresEnBarras indicadores={indicadores} />}
      {vista === 'tabla' && (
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
                        <Etiqueta>{indicador.actual === null ? 'Sin datos todavía' : 'En medición'}</Etiqueta>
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
      )}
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

const TITULO_VERSION: Record<'A' | 'B', string> = {
  A: 'Insiste en que el precio vence',
  B: 'Insiste en que hay unidades en bodega',
};

/** Lo que el motor de seguimiento envió y qué pasó después, con la prueba A/B del recordatorio. */
function Seguimiento({ datos }: { datos: DatosTablero['seguimiento'] }) {
  const mejor = Math.max(...datos.ab.map((v) => v.pct ?? 0));
  const hayGanadora = datos.ab.every((v) => v.enviados > 0) && datos.ab[0]?.pct !== datos.ab[1]?.pct;
  return (
    <section aria-labelledby="titulo-seguimiento" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-seguimiento" className="text-xl font-bold tracking-[-0.02em]">
          Seguimiento
        </h2>
        <p className="max-w-3xl text-sm text-texto-suave">
          Solo se escribe a quien dio la autorización separada, máximo dos veces por cotización y siempre con enlace de baja.
        </p>
      </div>
      <Resumen
        datos={[
          { etiqueta: 'Autorizaron seguimiento', valor: datos.autorizadas, nota: datos.bajas === 1 ? '1 baja' : `${datos.bajas} bajas` },
          { etiqueta: 'Recordatorios', valor: datos.recordatorios, nota: `${datos.ganadasTrasRecordatorio} ganadas después` },
          { etiqueta: 'Ofertas por precio', valor: datos.ofertas, nota: `${datos.ofertasAceptadas} aceptadas` },
          { etiqueta: 'Encuestas', valor: datos.encuestas, nota: `${datos.encuestasRespondidas} respondidas` },
          { etiqueta: 'Satisfacción', valor: datos.satisfaccion === null ? '—' : numero.format(datos.satisfaccion), nota: 'de 5' },
        ]}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {datos.ab.map((version) => (
          <div key={version.version} className="flex flex-col gap-3 rounded-2xl border border-linea p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-semibold">Recordatorio, versión {version.version}</h3>
                <p className="text-xs text-texto-suave">{TITULO_VERSION[version.version]}</p>
              </div>
              {hayGanadora && version.pct === mejor && (
                <Etiqueta tono="disponible" punto>
                  Convierte mejor
                </Etiqueta>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-[32px] leading-none font-bold tracking-[-0.04em] tabular-nums">
                {version.pct === null ? '—' : `${numero.format(version.pct)}${NB}%`}
              </span>
              <span className="text-xs text-texto-suave">
                {version.enviados === 0
                  ? 'Sin envíos todavía'
                  : `${version.ganadas} ganadas de ${version.enviados === 1 ? '1 envío' : `${version.enviados} envíos`}`}
              </span>
            </div>
            <div
              role="img"
              aria-label={version.pct === null ? `Versión ${version.version} sin envíos` : `Versión ${version.version}: ${numero.format(version.pct)} % de conversión`}
              className="h-2 overflow-hidden rounded-full bg-superficie"
            >
              <div className="h-full rounded-full bg-serie-mvp" style={{ width: `${version.pct ?? 0}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Ganancias y pérdidas: lo que dejaron los cierres frente al expediente. El detalle de cada cierre está en Auditoría. */
function GananciasYPerdidas() {
  const consulta = useQuery({ queryKey: ['resultados'], queryFn: obtenerResultados, refetchInterval: 10_000 });
  const datos = consulta.data;
  return (
    <section aria-labelledby="titulo-resultados" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-resultados" className="text-xl font-bold tracking-[-0.02em]">
            Ganancias y pérdidas
          </h2>
          <p className="max-w-3xl text-sm text-texto-suave">
            Ganancia bruta de lo vendido con el costo promedio del inventario, y lo que se dejó de vender en cada perdida.
          </p>
        </div>
        <Link href="/app/auditoria?vista=resultados" className={botonSecundario}>
          Ver cada cierre
          <IconoFlecha size={15} />
        </Link>
      </div>
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}
      {consulta.isPending && <Esqueleto filas={2} />}
      {datos && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'Vendido hoy', valor: millones(datos.mvp.vendidoCop), nota: datos.mvp.ganadas === 1 ? '1 ganada' : `${datos.mvp.ganadas} ganadas` },
              { etiqueta: 'Ganancia bruta', valor: millones(datos.mvp.gananciaCop), nota: datos.mvp.margenPct === null ? 'sin ventas' : `margen ${margen(datos.mvp.margenPct)}` },
              { etiqueta: 'Dejado de vender', valor: millones(datos.mvp.perdidoCop), nota: datos.mvp.perdidas === 1 ? '1 perdida' : `${datos.mvp.perdidas} perdidas` },
              { etiqueta: 'En juego', valor: millones(datos.mvp.enJuegoCop), nota: datos.mvp.abiertas === 1 ? '1 abierta' : `${datos.mvp.abiertas} abiertas` },
              { etiqueta: 'Margen del expediente', valor: margen(datos.historico.margenPct), nota: `sobre ${millones(datos.historico.vendidoCop)}` },
            ]}
          />
          <GraficasResultados datos={datos} />
        </>
      )}
    </section>
  );
}

/** Llegadas a la tienda por enlace de campaña o desde otra página, en vivo. */
function Llegadas() {
  const consulta = useQuery({ queryKey: ['llegadas'], queryFn: obtenerLlegadas, refetchInterval: 10_000 });
  const datos = consulta.data;
  const mayor = Math.max(1, ...(datos?.porOrigen.map((o) => o.llegadas) ?? []));
  return (
    <section aria-labelledby="titulo-llegadas" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-llegadas" className="text-xl font-bold tracking-[-0.02em]">
            Llegadas por campaña
          </h2>
          <p className="max-w-3xl text-sm text-texto-suave">
            Quién entra a la tienda con un enlace con código (<span className="font-mono text-[13px]">?c=IG-CMP06</span>) o desde una red social, una landing page
            o un buscador. Solo se guarda la hora, el código y el dominio de la página anterior.
          </p>
        </div>
        <Etiqueta tono="disponible" punto>
          En vivo
        </Etiqueta>
      </div>
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}
      {consulta.isPending && <Esqueleto filas={2} />}
      {datos && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'Llegadas', valor: datos.total, nota: `${datos.hoy} hoy` },
              { etiqueta: 'Con código de campaña', valor: datos.conCodigo },
              {
                etiqueta: 'Cotizaron con código',
                valor: datos.cotizacionesConCodigo,
                nota: datos.conCodigo > 0 ? `${numero.format((datos.cotizacionesConCodigo / datos.conCodigo) * 100)}${NB}% de las llegadas con código` : undefined,
              },
            ]}
          />
          {datos.porOrigen.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-5">
              <div tabIndex={0} role="region" aria-label="Llegadas por canal" className="overflow-x-auto rounded-2xl border border-linea xl:col-span-3">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
                      <th scope="col" className="px-5 py-3 font-semibold">Canal</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Llegadas</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Cotizaciones</th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">Ganadas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.porOrigen.map((o) => (
                      <tr key={o.origen} className="border-b border-linea last:border-b-0">
                        <th scope="row" className="px-5 py-3 text-left font-normal">
                          <span className="block font-semibold">{o.origen}</span>
                          {o.tipo !== o.origen && <span className="block text-xs text-texto-suave">{o.tipo}</span>}
                        </th>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 shrink-0 rounded-full bg-superficie">
                              <div className="h-full rounded-full bg-serie-mvp" style={{ width: `${(o.llegadas / mayor) * 100}%`, minWidth: o.llegadas > 0 ? 4 : 0 }} />
                            </div>
                            <span className="font-semibold tabular-nums">{o.llegadas}</span>
                            {o.conCodigo > 0 && o.conCodigo < o.llegadas && <span className="text-xs text-texto-suave">{o.conCodigo} con código</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{o.cotizaciones}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{o.ganadas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border border-linea p-5 xl:col-span-2">
                <h3 className="text-[15px] font-semibold">Últimas llegadas</h3>
                {datos.recientes.length === 0 ? (
                  <p className="text-sm text-texto-suave">Las cotizaciones con código aparecen arriba; las visitas, aquí.</p>
                ) : (
                  <ol className="m-0 flex list-none flex-col p-0">
                    {datos.recientes.map((l) => (
                      <li key={l.id} className="flex items-start justify-between gap-3 border-b border-linea py-2.5 last:border-b-0">
                        <span className="flex min-w-0 flex-col">
                          <span className="text-sm font-semibold">
                            {l.origen}
                            {l.codigo && <span className="ml-2 font-mono text-[12px] font-normal text-texto-suave">{l.codigo}</span>}
                          </span>
                          <span className="truncate text-xs text-texto-suave">{l.campana ?? (l.referente ? `Desde ${l.referente}` : l.tipo)}</span>
                        </span>
                        <time dateTime={l.llegadaEn} className="shrink-0 text-xs whitespace-nowrap text-texto-suave">
                          {haceCuanto(l.llegadaEn)}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
          {datos.enlaces.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-2xl bg-superficie px-5 py-4">
              <p className="text-sm text-texto-suave">
                {datos.total === 0 ? 'Todavía no llega nadie con código. ' : ''}Pruébalo: abre un enlace del lanzamiento en otra pestaña y la llegada aparece aquí.
              </p>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {datos.enlaces.map((e) => (
                  <li key={e.codigo}>
                    <a
                      href={e.url}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-linea-fuerte bg-panel px-3 text-sm font-semibold transition-colors duration-150 hover:bg-superficie pointer-coarse:min-h-11"
                    >
                      <span className="font-mono text-[13px]">{e.codigo}</span>
                      <span className="font-normal text-texto-suave">{e.canal}</span>
                      <IconoEnlace size={14} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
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
          <IndicadoresClave datos={datos} />
          <GraficasTablero datos={datos} />
          <Indicadores indicadores={datos.indicadores} />
          <GananciasYPerdidas />
          <Seguimiento datos={datos.seguimiento} />
          <Llegadas />
          <Campanas campanas={datos.campanas} />
        </>
      )}
    </Pagina>
  );
}
