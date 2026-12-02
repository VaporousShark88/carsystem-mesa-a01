import { createTheme, ThemeProvider } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { ChartsReferenceLine } from '@mui/x-charts/ChartsReferenceLine';
import { Gauge, gaugeClasses } from '@mui/x-charts/Gauge';
import { LineChart } from '@mui/x-charts/LineChart';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Indicador, Tablero } from '@shared/tipos';
import { Etiqueta, Segmentado } from './piezas';

// Gráficas del tablero con MUI X Charts (versión Community, licencia MIT): SVG, tooltips y
// resaltado integrados. Dos series en todo el tablero, siempre con el mismo color: azul para el
// histórico y naranja para hoy. La pareja está validada para daltonismo en los dos temas.

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const milesimas = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
const diaMes = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const NB = ' ';

/** «0,3 s», «45 s», «12 min», «4 h»: la unidad que mejor se lee para cada duración. */
export function duracion(horas: number): string {
  const segundos = horas * 3600;
  if (segundos < 1) return `${milesimas.format(segundos)}${NB}s`;
  if (segundos < 60) return `${Math.round(segundos)}${NB}s`;
  if (segundos < 3600) return `${Math.round(segundos / 60)}${NB}min`;
  return `${numero.format(horas)}${NB}h`;
}

const porcentaje = (parte: number, total: number): number => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? (orden[mitad] as number) : ((orden[mitad - 1] as number) + (orden[mitad] as number)) / 2;
}

// ---------- Tema: los mismos colores de los tokens, en los dos modos ----------

const PALETAS = {
  claro: { historico: '#0a6cff', mvp: '#f04a00', ganadas: '#00875a', perdidas: '#c7c7cc', texto: '#0b0b0f', suave: '#636369', linea: '#e5e5ea', superficie: '#f5f5f7', papel: '#ffffff' },
  oscuro: { historico: '#5b9dff', mvp: '#ff5b1f', ganadas: '#2dd4bf', perdidas: '#4a4a52', texto: '#f2f4f5', suave: '#9a9aa1', linea: '#26262a', superficie: '#1a1a1d', papel: '#232327' },
} as const;
type Paleta = (typeof PALETAS)[keyof typeof PALETAS];

/** El tema que está aplicado en la página; cambia cuando alguien usa el interruptor. */
function useTemaActual(): keyof typeof PALETAS {
  const leer = () => (document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro');
  const [tema, setTema] = useState<keyof typeof PALETAS>(leer);
  useEffect(() => {
    const observador = new MutationObserver(() => setTema(leer()));
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    return () => observador.disconnect();
  }, []);
  return tema;
}

function useGraficas() {
  const tema = useTemaActual();
  const p = PALETAS[tema];
  const temaMui = useMemo(
    () =>
      createTheme({
        palette: {
          mode: tema === 'oscuro' ? 'dark' : 'light',
          primary: { main: p.mvp },
          background: { default: p.papel, paper: p.papel },
          text: { primary: p.texto, secondary: p.suave },
          divider: p.linea,
        },
        typography: { fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif", fontSize: 13 },
        shape: { borderRadius: 12 },
      }),
    [tema, p],
  );
  // Quien pidió menos movimiento ve las gráficas ya dibujadas, sin la animación de entrada.
  const sinAnimacion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const sx = {
    '& .MuiChartsAxis-line, & .MuiChartsAxis-tick': { stroke: p.linea },
    '& .MuiChartsAxis-tickLabel': { fill: p.suave },
    '& .MuiChartsGrid-line': { stroke: p.linea, strokeDasharray: '2 4' },
  };
  return { p, temaMui, sinAnimacion, sx };
}

// ---------- Piezas ----------

function Tarjeta({ titulo, lectura, className = '', children }: { titulo: string; lectura: ReactNode; className?: string; children: ReactNode }) {
  return (
    <figure className={`m-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-linea p-5 ${className}`}>
      <figcaption className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold">{titulo}</span>
        <span className="text-[13px] leading-snug text-texto-suave">{lectura}</span>
      </figcaption>
      {children}
    </figure>
  );
}

function estadoDe(indicador: Indicador): boolean | null {
  if (indicador.actual === null || indicador.meta === null) return null;
  return indicador.mejorSiBaja ? indicador.actual <= indicador.meta : indicador.actual >= indicador.meta;
}

function valorDe(indicador: Indicador, v: number | null): string {
  if (v === null) return '—';
  return indicador.unidad === 'horas' ? duracion(v) : `${numero.format(v)}${NB}%`;
}

/** Los cuatro indicadores que más pesan, con su visual: tendencia para el tiempo, medidor para los porcentajes. */
export function IndicadoresClave({ datos }: { datos: Tablero }) {
  const { p, temaMui, sinAnimacion } = useGraficas();
  const de = (clave: string) => datos.indicadores.find((i) => i.clave === clave);
  const segundos = datos.tiempos.mvp.map((c) => Math.round(c.horas * 3600 * 1000) / 1000);
  const claves = ['tiempo', 'automaticas', 'cierre', 'canal'].map(de).filter((i): i is Indicador => i !== undefined);

  return (
    <ThemeProvider theme={temaMui}>
      <section aria-label="Indicadores principales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {claves.map((indicador) => {
          const estado = estadoDe(indicador);
          return (
            <div key={indicador.clave} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-linea p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold">{indicador.nombre}</h2>
                {estado === null ? (
                  <Etiqueta>Sin datos</Etiqueta>
                ) : estado ? (
                  <Etiqueta tono="disponible" punto>
                    En meta
                  </Etiqueta>
                ) : (
                  <Etiqueta tono="atencion" punto>
                    Fuera de meta
                  </Etiqueta>
                )}
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-[32px] leading-none font-bold tracking-[-0.04em] tabular-nums">{valorDe(indicador, indicador.actual)}</span>
                  <span className="text-xs text-texto-suave">
                    Antes {valorDe(indicador, indicador.lineaBase)} · meta {indicador.mejorSiBaja ? '≤' : '≥'}
                    {NB}
                    {valorDe(indicador, indicador.meta)}
                  </span>
                </div>

                <div className="h-16 w-28 shrink-0">
                  {indicador.clave === 'tiempo' ? (
                    segundos.length >= 2 && (
                      <SparkLineChart
                        data={segundos}
                        height={64}
                        color={p.mvp}
                        curve="monotoneX"
                        area
                        showHighlight
                        showTooltip
                        skipAnimation={sinAnimacion}
                        valueFormatter={(v: number | null) => (v === null ? '' : duracion(v / 3600))}
                      />
                    )
                  ) : (
                    <Gauge
                      value={indicador.actual ?? 0}
                      valueMin={0}
                      valueMax={100}
                      startAngle={-110}
                      endAngle={110}
                      innerRadius="76%"
                      outerRadius="100%"
                      cornerRadius="50%"
                      height={64}
                      text=""
                      skipAnimation={sinAnimacion}
                      sx={{
                        [`& .${gaugeClasses.valueArc}`]: { fill: p.mvp },
                        [`& .${gaugeClasses.referenceArc}`]: { fill: p.superficie },
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </ThemeProvider>
  );
}

// ---------- Gráficas filtrables por segmento ----------

type Filtro = 'Todos' | 'Taller' | 'Particular';

const MINIMO_H = 1 / 3600;
const MAXIMO_H = 24;
const COLUMNAS = 56;
const MARCAS = [1 / 3600, 10 / 3600, 1 / 60, 10 / 60, 1, 4, 24];
const TRAMOS = [
  { texto: '< 1 h', hasta: 1 },
  { texto: '1–3 h', hasta: 3 },
  { texto: '3–8 h', hasta: 8 },
  { texto: '8–16 h', hasta: 16 },
  { texto: '≥ 16 h', hasta: Infinity },
];

const acotar = (horas: number): number => Math.min(MAXIMO_H, Math.max(MINIMO_H, horas));
const columnaDe = (horas: number): number =>
  Math.round(((Math.log10(acotar(horas)) - Math.log10(MINIMO_H)) / (Math.log10(MAXIMO_H) - Math.log10(MINIMO_H))) * (COLUMNAS - 1));

/** Lunes de la semana de una fecha AAAA-MM-DD, como AAAA-MM-DD. */
function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() - ((dia.getUTCDay() + 6) % 7));
  return dia.toISOString().slice(0, 10);
}

/** Embudo en barras: cada paso muestra cuántos llegan y qué parte del paso anterior representan. */
function Embudo({ titulo, pasos, clase }: { titulo: string; pasos: { nombre: string; valor: number }[]; clase: string }) {
  const tope = Math.max(1, ...pasos.map((paso) => paso.valor));
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-xs font-semibold text-texto-suave">{titulo}</span>
      {pasos.map((paso, i) => {
        const anterior = i > 0 ? (pasos[i - 1]?.valor ?? 0) : 0;
        return (
          <div key={paso.nombre} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>{paso.nombre}</span>
              <span className="font-semibold tabular-nums">
                {paso.valor}
                {i > 0 && anterior > 0 && <span className="ml-2 text-xs font-normal text-texto-suave">{numero.format(porcentaje(paso.valor, anterior))}{NB}%</span>}
              </span>
            </div>
            <div className="h-2 rounded-full bg-superficie">
              {paso.valor > 0 && <div className={`h-full rounded-full ${clase}`} style={{ width: `${(paso.valor / tope) * 100}%`, minWidth: 4 }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function GraficasTablero({ datos }: { datos: Tablero }) {
  const { p, temaMui, sinAnimacion, sx } = useGraficas();
  const [filtro, setFiltro] = useState<Filtro>('Todos');

  const c = useMemo(() => {
    const historico = datos.filas.historico.filter((f) => filtro === 'Todos' || f.segmento === filtro);
    const mvp = datos.filas.mvp.filter((f) => filtro === 'Todos' || f.segmento === filtro);
    const conTiempo = mvp.filter((f): f is typeof f & { horas: number } => f.horas !== null);

    // Puntos apilados por columna del eje logarítmico: cada punto es una cotización.
    const etiquetas = new Map<string, string>();
    const niveles = new Map<number, number>();
    const apilar = (id: string, horas: number, texto: string) => {
      const columna = columnaDe(horas);
      const nivel = (niveles.get(columna) ?? 0) + 1;
      niveles.set(columna, nivel);
      etiquetas.set(id, texto);
      return { id, x: acotar(horas), y: nivel };
    };
    const puntosHistorico = historico.map((f, i) => apilar(`h${i}`, f.horas, `Histórico · ${duracion(f.horas)} · ${f.ganada ? 'ganada' : 'perdida'}`));
    const puntosMvp = conTiempo.map((f) => apilar(f.codigo, f.horas, `${f.codigo} · ${duracion(f.horas)} · ${f.rama === 'automatica' ? 'automática' : 'asesor'}`));

    const tramos = TRAMOS.map((tramo, i) => {
      const desde = i === 0 ? 0 : (TRAMOS[i - 1]?.hasta ?? 0);
      const enTramo = historico.filter((f) => f.horas >= desde && f.horas < tramo.hasta);
      return { texto: tramo.texto, total: enTramo.length, ganadas: enTramo.filter((f) => f.ganada).length };
    });
    const rapidas = historico.filter((f) => f.horas < 3);
    const lentas = historico.filter((f) => f.horas >= 3);

    const semanas = [...new Set(historico.map((f) => lunesDe(f.fecha)))].sort();
    const porSemana = semanas.map((lunes) => {
      const filas = historico.filter((f) => lunesDe(f.fecha) === lunes);
      return {
        texto: diaMes.format(new Date(`${lunes}T00:00:00Z`)),
        ganadas: filas.filter((f) => f.ganada).length,
        perdidas: filas.filter((f) => !f.ganada).length,
        mediana: mediana(filas.map((f) => f.horas)) ?? 0,
      };
    });

    const motivos = [...new Set([...historico.filter((f) => f.motivo).map((f) => f.motivo as string), ...mvp.filter((f) => f.motivo).map((f) => f.motivo as string)])];
    const porMotivo = motivos
      .map((motivo) => ({ motivo, historico: historico.filter((f) => f.motivo === motivo).length, mvp: mvp.filter((f) => f.motivo === motivo).length }))
      .sort((a, b) => b.historico + b.mvp - (a.historico + a.mvp));

    const canales = [...new Set([...historico.map((f) => f.canal), ...mvp.map((f) => f.canal)])];
    const porCanal = canales
      .map((canal) => ({
        canal,
        historico: porcentaje(historico.filter((f) => f.canal === canal).length, historico.length),
        mvp: porcentaje(mvp.filter((f) => f.canal === canal).length, mvp.length),
      }))
      .sort((a, b) => b.historico - a.historico);

    return {
      historico,
      mvp,
      puntosHistorico,
      puntosMvp,
      etiquetas,
      nivelMayor: Math.max(4, ...niveles.values()),
      medianaHistorica: mediana(historico.map((f) => f.horas)),
      medianaMvp: mediana(conTiempo.map((f) => f.horas)),
      tramos,
      rapidas: { total: rapidas.length, ganadas: rapidas.filter((f) => f.ganada).length },
      lentas: { total: lentas.length, ganadas: lentas.filter((f) => f.ganada).length },
      porSemana,
      porMotivo,
      porCanal,
      cerradasMvp: mvp.filter((f) => f.estado === 'ganada' || f.estado === 'perdida').length,
      ganadasMvp: mvp.filter((f) => f.estado === 'ganada').length,
      conPrecioMvp: conTiempo.length,
    };
  }, [datos.filas, filtro]);

  const meta = datos.indicadores.find((i) => i.clave === 'tiempo')?.meta ?? 0.25;
  const estiloRotulo = { fill: p.texto, fontSize: 12, fontWeight: 600 } as const;
  const sinDatos = <p className="py-10 text-center text-sm text-texto-suave">No hay datos para este filtro.</p>;

  return (
    <ThemeProvider theme={temaMui}>
      <section aria-labelledby="titulo-analisis" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="flex flex-col gap-1">
            <h2 id="titulo-analisis" className="text-xl font-bold tracking-[-0.02em]">
              Qué cambió y por qué importa
            </h2>
            <p className="text-sm text-texto-suave">Pasa el cursor por cualquier gráfica para ver el detalle. El filtro aplica a todas.</p>
          </div>
          <Segmentado
            nombre="Filtrar por segmento"
            valor={filtro}
            onCambio={setFiltro}
            opciones={[
              { valor: 'Todos', etiqueta: 'Todos' },
              { valor: 'Taller', etiqueta: 'Talleres' },
              { valor: 'Particular', etiqueta: 'Particulares' },
            ]}
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          <Tarjeta
            className="xl:col-span-8"
            titulo="Cuánto tarda en llegar el precio"
            lectura={
              <>
                Cada punto es una cotización. El eje es logarítmico: la mediana pasó de{' '}
                <strong className="font-semibold text-texto">{c.medianaHistorica === null ? '—' : duracion(c.medianaHistorica)}</strong> a{' '}
                <strong className="font-semibold text-texto">{c.medianaMvp === null ? 'sin datos todavía' : duracion(c.medianaMvp)}</strong>.
              </>
            }
          >
            <ScatterChart
              height={300}
              skipAnimation={sinAnimacion}
              sx={sx}
              grid={{ vertical: true }}
              margin={{ top: 28, right: 24, bottom: 8, left: 8 }}
              series={[
                { id: 'hoy', label: `Hoy (${c.puntosMvp.length})`, color: p.mvp, data: c.puntosMvp, markerSize: 5, valueFormatter: (v) => (v ? (c.etiquetas.get(String(v.id)) ?? '') : '') },
                { id: 'historico', label: `Histórico (${c.puntosHistorico.length})`, color: p.historico, data: c.puntosHistorico, markerSize: 5, valueFormatter: (v) => (v ? (c.etiquetas.get(String(v.id)) ?? '') : '') },
              ]}
              xAxis={[{ scaleType: 'log', min: MINIMO_H, max: MAXIMO_H, tickInterval: MARCAS, valueFormatter: (h: number) => duracion(h) }]}
              yAxis={[{ min: 0, max: c.nivelMayor + 2, position: 'none' }]}
            >
              {c.medianaHistorica !== null && (
                <ChartsReferenceLine x={acotar(c.medianaHistorica)} label="Mediana antes" labelAlign="start" lineStyle={{ stroke: p.historico, strokeDasharray: '4 3' }} labelStyle={estiloRotulo} />
              )}
              {c.medianaMvp !== null && (
                <ChartsReferenceLine x={acotar(c.medianaMvp)} label="Mediana hoy" labelAlign="start" lineStyle={{ stroke: p.mvp, strokeDasharray: '4 3' }} labelStyle={estiloRotulo} />
              )}
            </ScatterChart>
          </Tarjeta>

          <Tarjeta
            className="xl:col-span-4"
            titulo="Responder rápido cierra más"
            lectura={
              <>
                En el expediente, con respuesta en menos de 3 horas se ganaron{' '}
                <strong className="font-semibold text-texto">{c.rapidas.ganadas} de {c.rapidas.total}</strong>; después de 3 horas,{' '}
                <strong className="font-semibold text-texto">{c.lentas.ganadas} de {c.lentas.total}</strong>.
              </>
            }
          >
            {c.historico.length === 0 ? sinDatos : (
              <BarChart
                height={300}
                skipAnimation={sinAnimacion}
                sx={sx}
                hideLegend
                borderRadius={4}
                margin={{ top: 20, right: 8, bottom: 8, left: 0 }}
                xAxis={[{ scaleType: 'band', data: c.tramos.map((t) => t.texto) }]}
                yAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%`, width: 40 }]}
                series={[
                  {
                    data: c.tramos.map((t) => porcentaje(t.ganadas, t.total)),
                    label: 'Ganadas (histórico)',
                    color: p.historico,
                    barLabel: (item) => (item.value ? `${numero.format(item.value)}%` : ''),
                    barLabelPlacement: 'outside',
                    valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${c.tramos[dataIndex]?.ganadas} de ${c.tramos[dataIndex]?.total}`,
                  },
                ]}
              />
            )}
          </Tarjeta>

          <Tarjeta
            className="xl:col-span-6"
            titulo="La línea base, semana a semana"
            lectura={
              <>
                Mediana de horas hasta el precio en cada semana del trimestre, frente a la meta de{' '}
                <strong className="font-semibold text-texto">{duracion(meta)}</strong>.
              </>
            }
          >
            {c.porSemana.length === 0 ? sinDatos : (
              <LineChart
                height={280}
                skipAnimation={sinAnimacion}
                sx={sx}
                hideLegend
                grid={{ horizontal: true }}
                margin={{ top: 24, right: 24, bottom: 8, left: 0 }}
                xAxis={[{ scaleType: 'point', data: c.porSemana.map((s) => s.texto) }]}
                yAxis={[{ min: 0, valueFormatter: (v: number) => `${v} h`, width: 40 }]}
                series={[
                  {
                    data: c.porSemana.map((s) => s.mediana),
                    label: 'Mediana semanal (histórico)',
                    color: p.historico,
                    curve: 'monotoneX',
                    valueFormatter: (v) => (v === null ? '' : duracion(v)),
                  },
                ]}
              >
                <ChartsReferenceLine y={meta} label={`Meta ${duracion(meta)}`} labelAlign="end" lineStyle={{ stroke: p.texto, strokeDasharray: '4 3' }} labelStyle={estiloRotulo} />
              </LineChart>
            )}
          </Tarjeta>

          <Tarjeta
            className="xl:col-span-6"
            titulo="Cotizaciones del trimestre"
            lectura={
              <>
                Ganadas y perdidas por semana en el expediente:{' '}
                <strong className="font-semibold text-texto">{c.historico.filter((f) => f.ganada).length} de {c.historico.length}</strong> se cerraron con venta.
              </>
            }
          >
            {c.porSemana.length === 0 ? sinDatos : (
              <BarChart
                height={280}
                skipAnimation={sinAnimacion}
                sx={sx}
                borderRadius={4}
                grid={{ horizontal: true }}
                margin={{ top: 24, right: 8, bottom: 8, left: 0 }}
                xAxis={[{ scaleType: 'band', data: c.porSemana.map((s) => s.texto) }]}
                yAxis={[{ width: 32 }]}
                series={[
                  { data: c.porSemana.map((s) => s.ganadas), label: 'Ganadas', stack: 'total', color: p.ganadas },
                  { data: c.porSemana.map((s) => s.perdidas), label: 'Perdidas', stack: 'total', color: p.perdidas },
                ]}
              />
            )}
          </Tarjeta>

          <Tarjeta className="xl:col-span-4" titulo="Del contacto a la venta" lectura="Cuántos llegan a cada paso y qué parte del paso anterior representan.">
            <div className="flex flex-col gap-6">
              <Embudo
                titulo="Histórico (jul–sep 2026)"
                clase="bg-serie-historico"
                pasos={[
                  ...(filtro === 'Todos' ? [{ nombre: 'Contactos', valor: datos.totales.contactosHistoricos }] : []),
                  { nombre: 'Cotizaciones', valor: c.historico.length },
                  { nombre: 'Ganadas', valor: c.historico.filter((f) => f.ganada).length },
                ]}
              />
              <Embudo
                titulo="Hoy (MVP)"
                clase="bg-serie-mvp"
                pasos={[
                  { nombre: 'Cotizaciones', valor: c.mvp.length },
                  { nombre: 'Con precio', valor: c.conPrecioMvp },
                  { nombre: 'Cerradas', valor: c.cerradasMvp },
                  { nombre: 'Ganadas', valor: c.ganadasMvp },
                ]}
              />
            </div>
          </Tarjeta>

          <Tarjeta className="xl:col-span-4" titulo="Por qué se pierden" lectura="En el expediente, 5 de 52 pérdidas no tenían motivo. Aquí ninguna se cierra sin él.">
            {c.porMotivo.length === 0 ? sinDatos : (
              <BarChart
                height={300}
                layout="horizontal"
                skipAnimation={sinAnimacion}
                sx={sx}
                borderRadius={4}
                margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
                yAxis={[{ scaleType: 'band', data: c.porMotivo.map((m) => m.motivo), width: 132 }]}
                xAxis={[{ min: 0, tickMinStep: 1 }]}
                series={[
                  { data: c.porMotivo.map((m) => m.historico), label: 'Histórico', color: p.historico },
                  { data: c.porMotivo.map((m) => m.mvp), label: 'Hoy', color: p.mvp },
                ]}
              />
            )}
          </Tarjeta>

          <Tarjeta className="xl:col-span-4" titulo="Por dónde llegan" lectura="Parte de las cotizaciones que entra por cada canal, en porcentaje de su propio total.">
            {c.porCanal.length === 0 ? sinDatos : (
              <BarChart
                height={300}
                layout="horizontal"
                skipAnimation={sinAnimacion}
                sx={sx}
                borderRadius={4}
                margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
                yAxis={[{ scaleType: 'band', data: c.porCanal.map((x) => x.canal), width: 84 }]}
                xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
                series={[
                  { data: c.porCanal.map((x) => x.historico), label: 'Histórico', color: p.historico, valueFormatter: (v) => `${numero.format(v ?? 0)} %` },
                  { data: c.porCanal.map((x) => x.mvp), label: 'Hoy', color: p.mvp, valueFormatter: (v) => `${numero.format(v ?? 0)} %` },
                ]}
              />
            )}
          </Tarjeta>
        </div>
      </section>
    </ThemeProvider>
  );
}

export type { Paleta };
