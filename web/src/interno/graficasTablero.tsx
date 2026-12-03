import { createTheme, ThemeProvider } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { ChartsReferenceLine } from '@mui/x-charts/ChartsReferenceLine';
import { Gauge, gaugeClasses } from '@mui/x-charts/Gauge';
import { LineChart } from '@mui/x-charts/LineChart';
import { RadarChart } from '@mui/x-charts/RadarChart';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Indicador, ResumenResultados, Resultados, Tablero } from '@shared/tipos';
import { useEsEscritorio } from '../preferencias';
import { Etiqueta, Segmentado } from './piezas';
import { millones } from './resultados';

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

function Tarjeta({
  titulo,
  lectura,
  acciones,
  className = '',
  children,
}: {
  titulo: string;
  lectura: ReactNode;
  /** Selector de vista de la tarjeta, arriba a la derecha. */
  acciones?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={`m-0 flex min-w-0 flex-col gap-3 rounded-2xl border border-linea p-5 ${className}`}>
      <figcaption className="flex flex-col gap-2">
        <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <span className="pt-1.5 text-[15px] font-semibold">{titulo}</span>
          {acciones}
        </span>
        <span className="text-[13px] leading-snug text-texto-suave">{lectura}</span>
      </figcaption>
      {children}
    </figure>
  );
}

/** Leyenda de dos series para las gráficas que no traen la suya. */
function LeyendaSeries({ p }: { p: Paleta }) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-5 gap-y-1 p-0 text-[13px] text-texto-suave">
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: p.historico }} />
        Histórico
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: p.mvp }} />
        Hoy
      </li>
    </ul>
  );
}

function estadoDe(indicador: Indicador): boolean | null {
  if (indicador.actual === null || indicador.meta === null) return null;
  return indicador.mejorSiBaja ? indicador.actual <= indicador.meta : indicador.actual >= indicador.meta;
}

function valorDe(indicador: Indicador, v: number | null): string {
  if (v === null) return '—';
  if (indicador.unidad === 'horas') return duracion(v);
  if (indicador.unidad === 'veces') return `${numero.format(v)}×`;
  return `${numero.format(v)}${NB}%`;
}

// ---------- Indicadores en una escala común ----------

/** Nombre corto para el eje de la red y de las barras. */
const NOMBRE_CORTO: Record<string, string> = {
  tiempo: 'Tiempo',
  automaticas: 'Automáticas',
  cierre: 'Cierre',
  canal: 'Con canal',
  segmento_taller: 'Talleres',
  segmento_particular: 'Particulares',
  roas: 'ROAS',
  recuperadas: 'Recuperadas',
  venta_cruzada: 'Venta cruzada',
};

/**
 * Qué parte de la meta se alcanzó, de 0 a 100: así se comparan horas, porcentajes y veces en un solo eje.
 * El tiempo cuenta al revés (menos horas es mejor). Pasar la meta cuenta como 100.
 */
export function avanceMeta(indicador: Indicador, v: number | null): number | null {
  const { meta } = indicador;
  if (v === null || meta === null) return null;
  if (indicador.mejorSiBaja) return v <= meta ? 100 : Math.round((meta / v) * 1000) / 10;
  if (meta <= 0) return 100;
  return Math.min(100, Math.round((v / meta) * 1000) / 10);
}

/** Orden de los ejes: los nombres cortos (Cierre, ROAS) caen abajo, donde dos ejes quedan juntos en la red. */
const ORDEN_EJES = ['tiempo', 'automaticas', 'canal', 'segmento_taller', 'cierre', 'roas', 'segmento_particular', 'recuperadas', 'venta_cruzada'];
const posicionEje = (clave: string): number => (ORDEN_EJES.includes(clave) ? ORDEN_EJES.indexOf(clave) : ORDEN_EJES.length);

/** Los indicadores que tienen meta, con su avance en la línea base y hoy. */
function avances(indicadores: Indicador[]) {
  return indicadores
    .filter((i) => i.meta !== null)
    .sort((a, b) => posicionEje(a.clave) - posicionEje(b.clave))
    .map((i) => ({ indicador: i, nombre: NOMBRE_CORTO[i.clave] ?? i.nombre, base: avanceMeta(i, i.lineaBase), hoy: avanceMeta(i, i.actual) }));
}

/** Texto del tooltip: el valor real con su unidad y qué parte de la meta representa. */
function formatoAvance(filas: ReturnType<typeof avances>, serie: 'base' | 'hoy') {
  return (_v: number | null, { dataIndex }: { dataIndex: number }): string => {
    const fila = filas[dataIndex];
    if (!fila) return '';
    const real = serie === 'base' ? fila.indicador.lineaBase : fila.indicador.actual;
    const avance = serie === 'base' ? fila.base : fila.hoy;
    if (real === null || avance === null) return 'Sin datos todavía';
    return `${valorDe(fila.indicador, real)} · ${numero.format(avance)}${NB}% de la meta`;
  };
}

/** Al lado de la red y de las barras: cuántos cumplen, cuáles están más lejos y cuáles faltan por medir. */
function LecturaAvance({ filas }: { filas: ReturnType<typeof avances> }) {
  const medidos = filas.filter((f) => f.hoy !== null);
  const cumplen = medidos.filter((f) => f.hoy === 100);
  const lejos = medidos.filter((f) => (f.hoy ?? 100) < 100).sort((a, b) => (a.hoy ?? 0) - (b.hoy ?? 0));
  const sinDatos = filas.filter((f) => f.hoy === null);
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-superficie p-5 text-sm">
      <dl className="m-0 flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-texto-suave">Cumplen la meta hoy</dt>
          <dd className="m-0 text-[28px] leading-none font-bold tracking-[-0.03em] tabular-nums">
            {cumplen.length}
            <span className="text-base font-semibold text-texto-suave"> de {filas.length}</span>
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs font-semibold text-texto-suave">Más lejos de la meta</dt>
          <dd className="m-0 flex flex-col gap-1">
            {lejos.length === 0 ? (
              <span className="text-texto-suave">Ninguno de los medidos.</span>
            ) : (
              lejos.slice(0, 3).map((f) => (
                <span key={f.indicador.clave} className="flex items-baseline justify-between gap-3">
                  <span>{f.indicador.nombre}</span>
                  <span className="font-semibold tabular-nums">
                    {numero.format(f.hoy ?? 0)}
                    {NB}%
                  </span>
                </span>
              ))
            )}
          </dd>
        </div>
        {sinDatos.length > 0 && (
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-semibold text-texto-suave">Sin datos todavía</dt>
            <dd className="m-0 leading-snug text-texto-suave">{sinDatos.map((f) => f.indicador.nombre).join(', ')}.</dd>
          </div>
        )}
      </dl>
      <p className="border-t border-linea pt-3 text-[13px] leading-snug text-texto-suave">
        Escala común: qué parte de la meta se alcanzó (100{NB}% = cumple). En el tiempo, menos es mejor. La prueba A/B no tiene meta y solo está en la tabla.
      </p>
    </div>
  );
}

/** Vista en red: un eje por indicador; el borde exterior es la meta. */
export function IndicadoresEnRed({ indicadores }: { indicadores: Indicador[] }) {
  const { p, temaMui, sinAnimacion } = useGraficas();
  const filas = avances(indicadores);
  // En el teléfono la red se encoge para que los nombres de los ejes quepan sin cortarse.
  const escritorio = useEsEscritorio();
  return (
    <ThemeProvider theme={temaMui}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div role="figure" aria-label="Red de indicadores: qué parte de la meta alcanza cada uno, hoy y en la línea base" className="rounded-2xl border border-linea p-4">
          <RadarChart
            height={escritorio ? 420 : 300}
            skipAnimation={sinAnimacion}
            hideLegend
            highlight="axis"
            divisions={4}
            shape="sharp"
            stripeColor={null}
            margin={escritorio ? { top: 32, right: 72, bottom: 32, left: 72 } : { top: 24, right: 84, bottom: 24, left: 84 }}
            radar={{ max: 100, metrics: filas.map((f) => f.nombre) }}
            series={[
              { id: 'base', label: 'Línea base', data: filas.map((f) => f.base ?? 0), color: p.historico, fillArea: true, valueFormatter: formatoAvance(filas, 'base') },
              { id: 'hoy', label: 'Hoy (MVP)', data: filas.map((f) => f.hoy ?? 0), color: p.mvp, fillArea: true, valueFormatter: formatoAvance(filas, 'hoy') },
            ]}
            sx={{ '& text': { fill: p.suave } }}
          />
          <p className="text-center text-[13px] text-texto-suave">El borde exterior es la meta. Pasa el cursor por un eje para ver los valores reales.</p>
        </div>
        <LecturaAvance filas={filas} />
      </div>
    </ThemeProvider>
  );
}

/** Vista en barras: la misma escala común, para leer cada indicador con precisión. */
export function IndicadoresEnBarras({ indicadores }: { indicadores: Indicador[] }) {
  const { p, temaMui, sinAnimacion, sx } = useGraficas();
  const filas = avances(indicadores);
  return (
    <ThemeProvider theme={temaMui}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div role="figure" aria-label="Barras de indicadores: qué parte de la meta alcanza cada uno, hoy y en la línea base" className="rounded-2xl border border-linea p-4">
          <BarChart
            height={Math.max(320, filas.length * 46)}
            layout="horizontal"
            skipAnimation={sinAnimacion}
            sx={sx}
            hideLegend
            borderRadius={4}
            grid={{ vertical: true }}
            margin={{ top: 28, right: 48, bottom: 8, left: 0 }}
            yAxis={[{ scaleType: 'band', data: filas.map((f) => f.nombre), width: 104 }]}
            xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
            series={[
              { id: 'base', label: 'Línea base', data: filas.map((f) => f.base ?? 0), color: p.historico, valueFormatter: formatoAvance(filas, 'base') },
              { id: 'hoy', label: 'Hoy (MVP)', data: filas.map((f) => f.hoy ?? 0), color: p.mvp, valueFormatter: formatoAvance(filas, 'hoy') },
            ]}
          >
            <ChartsReferenceLine x={100} label="Meta" labelAlign="start" lineStyle={{ stroke: p.texto, strokeDasharray: '4 3' }} labelStyle={{ fill: p.texto, fontSize: 12, fontWeight: 600 }} />
          </BarChart>
        </div>
        <LecturaAvance filas={filas} />
      </div>
    </ThemeProvider>
  );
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
  const [vistaEmbudo, setVistaEmbudo] = useState<'pasos' | 'conversion'>('pasos');
  const [vistaMotivos, setVistaMotivos] = useState<'cantidad' | 'proporcion'>('cantidad');
  const [vistaCanales, setVistaCanales] = useState<'barras' | 'red'>('barras');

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

    // Proporción de cada motivo dentro de las pérdidas de su propia serie: así hoy y el histórico se comparan.
    const perdidasHistorico = porMotivo.reduce((suma, m) => suma + m.historico, 0);
    const perdidasMvp = porMotivo.reduce((suma, m) => suma + m.mvp, 0);
    const motivosProporcion = porMotivo.map((m) => ({
      ...m,
      historicoPct: porcentaje(m.historico, perdidasHistorico),
      mvpPct: porcentaje(m.mvp, perdidasMvp),
    }));
    const dosPrimeros = [...motivosProporcion].sort((a, b) => b.historico - a.historico).slice(0, 2);

    // De todas las cotizaciones de cada serie, qué parte llega a cada paso: [cuántas, de cuántas].
    const cerradas = mvp.filter((f) => f.estado === 'ganada' || f.estado === 'perdida').length;
    const ganadas = mvp.filter((f) => f.estado === 'ganada').length;
    const ganadasHistorico = historico.filter((f) => f.ganada).length;
    const conversion = [
      { paso: 'Cotizaciones', historico: [historico.length, historico.length], mvp: [mvp.length, mvp.length] },
      { paso: 'Con precio', historico: [historico.length, historico.length], mvp: [conTiempo.length, mvp.length] },
      { paso: 'Cerradas', historico: [historico.length, historico.length], mvp: [cerradas, mvp.length] },
      { paso: 'Ganadas', historico: [ganadasHistorico, historico.length], mvp: [ganadas, mvp.length] },
    ];

    return {
      historico,
      mvp,
      motivosProporcion,
      dosPrimeros: { nombres: dosPrimeros.map((m) => m.motivo), pct: dosPrimeros.reduce((suma, m) => suma + m.historicoPct, 0) },
      conversion,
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

          <Tarjeta
            className="xl:col-span-4"
            titulo="Del contacto a la venta"
            lectura={
              vistaEmbudo === 'pasos'
                ? 'Cuántos llegan a cada paso y qué parte del paso anterior representan.'
                : 'De cada 100 cotizaciones de cada serie, cuántas llegan a cada paso. Así se comparan aunque el tamaño sea distinto.'
            }
            acciones={
              <Segmentado
                nombre="Vista del embudo"
                valor={vistaEmbudo}
                onCambio={setVistaEmbudo}
                opciones={[
                  { valor: 'pasos', etiqueta: 'Pasos' },
                  { valor: 'conversion', etiqueta: 'Conversión' },
                ]}
              />
            }
          >
            {vistaEmbudo === 'conversion' ? (
              <BarChart
                height={300}
                layout="horizontal"
                skipAnimation={sinAnimacion}
                sx={sx}
                borderRadius={4}
                grid={{ vertical: true }}
                margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
                yAxis={[{ scaleType: 'band', data: c.conversion.map((x) => x.paso), width: 92 }]}
                xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
                series={[
                  {
                    label: 'Histórico',
                    color: p.historico,
                    data: c.conversion.map((x) => porcentaje(x.historico[0] ?? 0, x.historico[1] ?? 0)),
                    valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${c.conversion[dataIndex]?.historico[0]} de ${c.conversion[dataIndex]?.historico[1]}`,
                  },
                  {
                    label: 'Hoy',
                    color: p.mvp,
                    data: c.conversion.map((x) => porcentaje(x.mvp[0] ?? 0, x.mvp[1] ?? 0)),
                    valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${c.conversion[dataIndex]?.mvp[0]} de ${c.conversion[dataIndex]?.mvp[1]}`,
                  },
                ]}
              />
            ) : (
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
            )}
          </Tarjeta>

          <Tarjeta
            className="xl:col-span-4"
            titulo="Por qué se pierden"
            lectura={
              vistaMotivos === 'cantidad' ? (
                'En el expediente, 5 de 52 pérdidas no tenían motivo. Aquí ninguna se cierra sin él.'
              ) : (
                <>
                  Parte de las pérdidas de cada serie que va a cada motivo. En el expediente, {c.dosPrimeros.nombres.map((n) => `«${n}»`).join(' y ')} explican el{' '}
                  <strong className="font-semibold text-texto">
                    {numero.format(c.dosPrimeros.pct)}
                    {NB}%
                  </strong>
                  .
                </>
              )
            }
            acciones={
              <Segmentado
                nombre="Vista de los motivos"
                valor={vistaMotivos}
                onCambio={setVistaMotivos}
                opciones={[
                  { valor: 'cantidad', etiqueta: 'Cantidad' },
                  { valor: 'proporcion', etiqueta: 'Proporción' },
                ]}
              />
            }
          >
            {c.porMotivo.length === 0 ? sinDatos : vistaMotivos === 'proporcion' ? (
              <BarChart
                height={300}
                layout="horizontal"
                skipAnimation={sinAnimacion}
                sx={sx}
                borderRadius={4}
                grid={{ vertical: true }}
                margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
                yAxis={[{ scaleType: 'band', data: c.motivosProporcion.map((m) => m.motivo), width: 132 }]}
                xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
                series={[
                  {
                    data: c.motivosProporcion.map((m) => m.historicoPct),
                    label: 'Histórico',
                    color: p.historico,
                    valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${c.motivosProporcion[dataIndex]?.historico} pérdidas`,
                  },
                  {
                    data: c.motivosProporcion.map((m) => m.mvpPct),
                    label: 'Hoy',
                    color: p.mvp,
                    valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${c.motivosProporcion[dataIndex]?.mvp} pérdidas`,
                  },
                ]}
              />
            ) : (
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

          <Tarjeta
            className="xl:col-span-4"
            titulo="Por dónde llegan"
            lectura={
              vistaCanales === 'barras'
                ? 'Parte de las cotizaciones que entra por cada canal, en porcentaje de su propio total.'
                : 'La forma de cada serie muestra de qué canales depende. Pasa el cursor por un eje para ver los porcentajes.'
            }
            acciones={
              <Segmentado
                nombre="Vista de los canales"
                valor={vistaCanales}
                onCambio={setVistaCanales}
                opciones={[
                  { valor: 'barras', etiqueta: 'Barras' },
                  { valor: 'red', etiqueta: 'Red' },
                ]}
              />
            }
          >
            {c.porCanal.length === 0 ? sinDatos : vistaCanales === 'red' ? (
              <div className="flex flex-col gap-1">
                <RadarChart
                  height={290}
                  skipAnimation={sinAnimacion}
                  hideLegend
                  highlight="axis"
                  divisions={4}
                  shape="sharp"
                  stripeColor={null}
                  margin={{ top: 24, right: 56, bottom: 24, left: 56 }}
                  radar={{ max: Math.max(10, Math.ceil(Math.max(...c.porCanal.flatMap((x) => [x.historico, x.mvp])) / 10) * 10), metrics: c.porCanal.map((x) => x.canal) }}
                  series={[
                    { id: 'historico', label: 'Histórico', data: c.porCanal.map((x) => x.historico), color: p.historico, fillArea: true, valueFormatter: (v) => `${numero.format(v ?? 0)} %` },
                    { id: 'hoy', label: 'Hoy', data: c.porCanal.map((x) => x.mvp), color: p.mvp, fillArea: true, valueFormatter: (v) => `${numero.format(v ?? 0)} %` },
                  ]}
                  sx={{ '& text': { fill: p.suave } }}
                />
                <LeyendaSeries p={p} />
              </div>
            ) : (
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

// ---------- Ganancias y pérdidas ----------

/** De lo que se cotizó y se cerró: qué parte quedó de ganancia, cuál fue costo y cuál no se vendió. */
function partesDe(r: ResumenResultados) {
  const cotizado = r.vendidoCop + r.perdidoCop;
  if (cotizado === 0) return null;
  return {
    ganancia: porcentaje(r.gananciaCop, cotizado),
    costo: porcentaje(r.costoCop, cotizado),
    perdido: porcentaje(r.perdidoCop, cotizado),
  };
}

/** Las dos gráficas del bloque de ganancias y pérdidas: cada $100 cotizados y la plata que se fue por motivo. */
export function GraficasResultados({ datos }: { datos: Resultados }) {
  const { p, temaMui, sinAnimacion, sx } = useGraficas();
  const base = partesDe(datos.historico);
  const hoy = partesDe(datos.mvp);
  const filas = [...(base ? [{ serie: 'Histórico', ...base }] : []), ...(hoy ? [{ serie: 'Hoy', ...hoy }] : [])];
  const motivos = datos.motivos.map((m) => ({
    ...m,
    historicoPct: porcentaje(m.historico.valorCop, datos.historico.perdidoCop),
    mvpPct: porcentaje(m.mvp.valorCop, datos.mvp.perdidoCop),
  }));
  const primero = [...motivos].sort((a, b) => b.historico.valorCop - a.historico.valorCop)[0];
  // El borde del color del papel separa los tramos de cada barra.
  const sxTramos = { ...sx, '& .MuiBarElement-root': { stroke: p.papel, strokeWidth: 2 } };
  const deCada100 = (v: number | null) => `$${numero.format(v ?? 0)} de cada $100`;
  const sinDatos = (texto: string) => <p className="py-10 text-center text-sm text-texto-suave">{texto}</p>;

  return (
    <ThemeProvider theme={temaMui}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta
          titulo="Cada $100 cotizados"
          lectura={
            base ? (
              <>
                En el expediente, de cada $100 cotizados quedaron{' '}
                <strong className="font-semibold text-texto">${numero.format(base.ganancia)} de ganancia</strong> y{' '}
                <strong className="font-semibold text-texto">${numero.format(base.perdido)} no se vendieron</strong>.
                {hoy ? ` Hoy: $${numero.format(hoy.ganancia)} y $${numero.format(hoy.perdido)}.` : ' Hoy se mide desde el primer cierre.'}
              </>
            ) : (
              'Sin cierres todavía.'
            )
          }
        >
          {filas.length === 0 ? (
            sinDatos('Sin cierres todavía.')
          ) : (
            <BarChart
              height={filas.length === 1 ? 170 : 230}
              layout="horizontal"
              skipAnimation={sinAnimacion}
              sx={sxTramos}
              borderRadius={4}
              grid={{ vertical: true }}
              margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
              yAxis={[{ scaleType: 'band', data: filas.map((f) => f.serie), width: 84 }]}
              xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `$${v}` }]}
              series={[
                { data: filas.map((f) => f.ganancia), label: 'Ganancia', stack: 'total', color: p.ganadas, valueFormatter: deCada100 },
                { data: filas.map((f) => f.costo), label: 'Costo de lo vendido', stack: 'total', color: p.suave, valueFormatter: deCada100 },
                { data: filas.map((f) => f.perdido), label: 'No se vendió', stack: 'total', color: p.perdidas, valueFormatter: deCada100 },
              ]}
            />
          )}
        </Tarjeta>

        <Tarjeta
          titulo="La plata que se fue, por motivo"
          lectura={
            primero ? (
              <>
                Parte de lo que se dejó de vender que se llevó cada motivo. En el expediente, «{primero.motivo}» se llevó{' '}
                <strong className="font-semibold text-texto">{millones(primero.historico.valorCop)}</strong>, el {numero.format(primero.historicoPct)}
                {NB}%.
              </>
            ) : (
              'Sin pérdidas registradas.'
            )
          }
        >
          {motivos.length === 0 ? (
            sinDatos('Sin pérdidas registradas.')
          ) : (
            <BarChart
              height={300}
              layout="horizontal"
              skipAnimation={sinAnimacion}
              sx={sx}
              borderRadius={4}
              grid={{ vertical: true }}
              margin={{ top: 24, right: 16, bottom: 8, left: 0 }}
              yAxis={[{ scaleType: 'band', data: motivos.map((m) => m.motivo), width: 132 }]}
              xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
              series={[
                {
                  data: motivos.map((m) => m.historicoPct),
                  label: 'Histórico',
                  color: p.historico,
                  valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${millones(motivos[dataIndex]?.historico.valorCop ?? 0)}`,
                },
                {
                  data: motivos.map((m) => m.mvpPct),
                  label: 'Hoy',
                  color: p.mvp,
                  valueFormatter: (v, { dataIndex }) => `${numero.format(v ?? 0)} % · ${millones(motivos[dataIndex]?.mvp.valorCop ?? 0)}`,
                },
              ]}
            />
          )}
        </Tarjeta>
      </div>
    </ThemeProvider>
  );
}

export type { Paleta };
