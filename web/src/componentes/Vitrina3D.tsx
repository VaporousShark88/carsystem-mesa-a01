import { Component, lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Referencia } from '@shared/tipos';
import { pesos } from '../formato';
import type { ControlVisor } from '../visor/Escena';
import { fichaDe } from '../visor/fichas';
import { cargarEscena } from '../visor/modelos';
import type { IconoAlternar } from '../visor/tipos';
import {
  IconoAcercar,
  IconoAlejar,
  IconoCalor,
  IconoCerrar,
  IconoCubo,
  IconoFlecha,
  IconoGirar,
  IconoMotor,
  IconoPorDentro,
  IconoReiniciar,
  type ComponenteIcono,
} from './iconos';
import { botonPrincipal, Etiqueta } from './ui';

// three.js y el modelo llegan en un paquete aparte: el diálogo abre al instante y el lienzo aparece al cargar.
const Escena = lazy(cargarEscena);

interface Props {
  referencia: Referencia;
  /** Se cierra la vitrina; si la persona pulsó «Cotizar», sigue la hoja de cotización. */
  onCerrar: (cotizar: boolean) => void;
}

/** three.js necesita WebGL 2. Sin él, la vitrina muestra la ficha y la cotización igual. */
function hayWebGL(): boolean {
  try {
    const contexto = document.createElement('canvas').getContext('webgl2');
    contexto?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(contexto);
  } catch {
    return false;
  }
}

class Contencion extends Component<{ alternativa: ReactNode; children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    return this.state.fallo ? this.props.alternativa : this.props.children;
  }
}

function SinVisor() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      <IconoCubo size={28} className="text-texto-suave" />
      <p className="max-w-xs text-[15px] font-semibold">Este navegador no puede mostrar el modelo 3D.</p>
      <p className="max-w-xs text-sm text-texto-suave">La ficha y la cotización siguen disponibles.</p>
    </div>
  );
}

/** Botón redondo de los controles flotantes del escenario. */
const botonVisor =
  'inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-texto-suave transition-[background-color,color,scale] duration-150 pointer-coarse:size-11 hover:bg-superficie hover:text-texto active:scale-95';

const ICONOS: Record<IconoAlternar, ComponenteIcono> = { corte: IconoPorDentro, calor: IconoCalor, motor: IconoMotor };

const PASO_GIRO = Math.PI / 12;
const PASO_ALTURA = Math.PI / 18;

/** Vitrina de un repuesto con modelo 3D: se gira, se acerca, se ve por dentro y se cotiza. */
export function Vitrina3D({ referencia, onCerrar }: Props) {
  const id = useId();
  const ficha = fichaDe(referencia.sku);
  const dialogo = useRef<HTMLDialogElement>(null);
  const control = useRef<ControlVisor>(null);
  const cotizarAlCerrar = useRef(false);

  const [reducido] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [oscuro] = useState(() => document.documentElement.dataset.tema === 'oscuro');
  const [webgl] = useState(hayWebGL);
  const [listo, setListo] = useState(false);
  const [tocado, setTocado] = useState(false);
  const [girando, setGirando] = useState(!reducido);
  const [alterno, setAlterno] = useState(false);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [resaltada, setResaltada] = useState<string | null>(null);
  const infoParte = (parte: string) => ficha?.partes.find((info) => info.id === parte);

  useEffect(() => {
    const elemento = dialogo.current;
    if (elemento && !elemento.open) elemento.showModal();
  }, []);

  function cerrar(cotizar = false) {
    cotizarAlCerrar.current = cotizar;
    dialogo.current?.close();
  }

  const interactuar = useCallback(() => {
    setGirando(false);
    setTocado(true);
  }, []);

  const seleccionar = useCallback(
    (parte: string) => {
      setGirando(false);
      setTocado(true);
      setSeleccionada((actual) => (actual === parte ? null : parte));
      if (ficha?.partes.find((info) => info.id === parte)?.interna) setAlterno(true);
    },
    [ficha],
  );

  const listoEscena = useCallback(() => setListo(true), []);

  function alternar() {
    setAlterno(!alterno);
    if (alterno && seleccionada && infoParte(seleccionada)?.interna) setSeleccionada(null);
  }

  function teclas(evento: KeyboardEvent<HTMLDivElement>) {
    const visor = control.current;
    if (!visor) return;
    const acciones: Record<string, () => void> = {
      ArrowLeft: () => visor.girar(-PASO_GIRO, 0),
      ArrowRight: () => visor.girar(PASO_GIRO, 0),
      ArrowUp: () => visor.girar(0, PASO_ALTURA),
      ArrowDown: () => visor.girar(0, -PASO_ALTURA),
      '+': () => visor.acercar(0.8),
      '=': () => visor.acercar(0.8),
      '-': () => visor.acercar(1.25),
      '0': () => visor.vistaInicial(),
      Home: () => visor.vistaInicial(),
    };
    const accion = acciones[evento.key];
    if (!accion) return;
    evento.preventDefault();
    interactuar();
    accion();
  }

  const senalada = resaltada ?? seleccionada;
  // El rótulo conserva el último nombre mientras se desvanece: así no se encoge antes de irse.
  const [rotulo, setRotulo] = useState<string | null>(null);
  useEffect(() => {
    if (senalada) setRotulo(senalada);
  }, [senalada]);
  const especificaciones = referencia.especificacion.split(' · ');
  const nombreRotulo = infoParte(senalada ?? rotulo ?? '')?.nombre ?? '';
  const IconoInterruptor = ICONOS[ficha?.alternar.icono ?? 'corte'];

  return (
    <dialog
      ref={dialogo}
      className="vitrina"
      aria-labelledby={`${id}-titulo`}
      onClose={() => onCerrar(cotizarAlCerrar.current)}
      onClick={(evento) => evento.target === dialogo.current && cerrar()}
    >
      <div className="flex h-full flex-col md:grid md:grid-cols-[minmax(0,1fr)_380px]">
        {/* Escenario */}
        <div className="escenario-3d relative h-[50dvh] min-h-[320px] shrink-0 overflow-hidden md:h-auto">
          <div
            tabIndex={0}
            role="application"
            aria-roledescription="visor 3D"
            aria-label={`Modelo 3D de ${referencia.producto}`}
            aria-describedby={`${id}-teclas`}
            onKeyDown={teclas}
            className="absolute inset-0 outline-offset-[-4px] md:rounded-l-tarjeta"
          >
            {webgl && ficha ? (
              <Contencion alternativa={<SinVisor />}>
                <Suspense fallback={null}>
                  <div className={`h-full transition-opacity duration-500 ${listo ? 'opacity-100' : 'opacity-0'}`}>
                    <Escena
                      ref={control}
                      sku={referencia.sku}
                      oscuro={oscuro}
                      reducido={reducido}
                      girando={girando}
                      alterno={alterno}
                      seleccionada={seleccionada}
                      resaltada={resaltada}
                      onResaltar={setResaltada}
                      onSeleccionar={seleccionar}
                      onInteraccion={interactuar}
                      onListo={listoEscena}
                    />
                  </div>
                </Suspense>
              </Contencion>
            ) : (
              <SinVisor />
            )}
          </div>
          <p id={`${id}-teclas`} className="sr-only">
            Con el foco aquí, las flechas giran el repuesto, más y menos lo acercan y cero vuelve a la vista inicial.
          </p>

          {webgl && !listo && (
            <div role="status" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-texto-suave">
              <IconoCubo size={28} className="motion-safe:animate-pulse" />
              <span className="text-sm font-semibold">Preparando el modelo 3D…</span>
            </div>
          )}

          {webgl && (
            <p
              aria-hidden="true"
              className={`pointer-events-none absolute top-4 left-4 rounded-full bg-panel px-3.5 py-2 text-[13px] font-semibold text-texto-suave shadow-ficha transition-opacity duration-300 ${tocado || !listo ? 'opacity-0' : 'opacity-100'}`}
            >
              <span className="pointer-coarse:hidden">Arrastra para girar · rueda para acercar</span>
              <span className="hidden pointer-coarse:inline">Desliza para girar · pellizca para acercar</span>
            </p>
          )}

          <p
            aria-live="polite"
            className={`pointer-events-none absolute bottom-4 left-4 max-w-[60%] rounded-full bg-panel px-3.5 py-2 text-sm font-semibold shadow-ficha transition-opacity duration-200 ${senalada ? 'opacity-100' : 'opacity-0'}`}
          >
            {nombreRotulo}
          </p>

          {webgl && (
            <div role="group" aria-label="Controles del modelo" className="absolute right-4 bottom-4 flex gap-1 rounded-full bg-panel p-1 shadow-ficha">
              <button
                type="button"
                aria-pressed={girando}
                aria-label="Girar solo"
                title="Girar solo"
                onClick={() => setGirando((actual) => !actual)}
                className={`${botonVisor} aria-pressed:bg-accion aria-pressed:text-sobre-accion aria-pressed:hover:bg-accion aria-pressed:hover:text-sobre-accion`}
              >
                <IconoGirar />
              </button>
              <button type="button" aria-label="Acercar" title="Acercar" onClick={() => control.current?.acercar(0.8)} className={botonVisor}>
                <IconoAcercar />
              </button>
              <button type="button" aria-label="Alejar" title="Alejar" onClick={() => control.current?.acercar(1.25)} className={botonVisor}>
                <IconoAlejar />
              </button>
              <button
                type="button"
                aria-label="Vista inicial"
                title="Vista inicial"
                onClick={() => {
                  setSeleccionada(null);
                  control.current?.vistaInicial();
                }}
                className={botonVisor}
              >
                <IconoReiniciar />
              </button>
            </div>
          )}
        </div>

        {/* Ficha */}
        <div className="flex min-h-0 flex-1 flex-col md:border-l md:border-linea">
          <div className="flex-1 overflow-y-auto overscroll-contain px-6 pt-6 pb-5 md:px-7 md:pt-7">
            <div className="flex items-center gap-3 pr-12">
              <span className="font-mono text-[13px] font-medium text-texto-suave">{referencia.sku}</span>
              <Etiqueta tono="disponible" punto>
                {referencia.existencias} en bodega
              </Etiqueta>
            </div>
            <h2 id={`${id}-titulo`} className="mt-2 text-[28px] leading-[1.08] font-bold tracking-[-0.035em] text-balance">
              {referencia.producto}
            </h2>
            <p className="mt-1 text-sm text-texto-suave">
              {referencia.marca} · <span className="font-mono text-[13px]">{referencia.referenciaFabricante}</span> · garantía de{' '}
              {referencia.garantiaMeses} meses
            </p>

            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Especificaciones">
              {especificaciones.map((dato) => (
                <li key={dato} className="rounded-full bg-superficie px-3 py-1.5 text-[13px] font-semibold">
                  {dato}
                </li>
              ))}
            </ul>

            {ficha && (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={alterno}
                  onClick={alternar}
                  disabled={!webgl}
                  className="group mt-5 flex w-full cursor-pointer items-center gap-3.5 rounded-tarjeta border border-linea p-3.5 text-left transition-colors duration-150 hover:bg-superficie disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <IconoInterruptor size={22} className="shrink-0" />
                  <span className="flex flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{ficha.alternar.nombre}</span>
                    <span className="text-[13px] text-texto-suave">{ficha.alternar.descripcion}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative h-6 w-10 shrink-0 rounded-full bg-borde-campo transition-colors duration-200 group-aria-checked:bg-accion"
                  >
                    <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-panel shadow-ficha transition-[translate] duration-200 ease-salida group-aria-checked:translate-x-4" />
                  </span>
                </button>

                <h3 className="mt-6 text-[13px] font-semibold text-texto-suave">Partes</h3>
                <ul className="mt-1.5 flex flex-col">
                  {ficha.partes.map((parte) => {
                    const abierta = seleccionada === parte.id;
                    return (
                      <li key={parte.id}>
                        <button
                          type="button"
                          aria-expanded={abierta}
                          aria-controls={`${id}-${parte.id}`}
                          disabled={!webgl}
                          onClick={() => seleccionar(parte.id)}
                          onPointerEnter={() => setResaltada(parte.id)}
                          onPointerLeave={() => setResaltada(null)}
                          onFocus={() => setResaltada(parte.id)}
                          onBlur={() => setResaltada(null)}
                          data-resaltada={resaltada === parte.id || undefined}
                          className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold transition-colors duration-150 hover:bg-superficie disabled:cursor-default data-resaltada:bg-superficie aria-expanded:bg-superficie"
                        >
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full transition-colors duration-150 ${abierta ? 'bg-dato' : 'bg-linea-fuerte'}`}
                          />
                          <span className="flex-1">{parte.nombre}</span>
                          {parte.interna && <span className="text-[13px] font-medium text-texto-suave">{ficha.alternar.etiqueta}</span>}
                        </button>
                        <div id={`${id}-${parte.id}`} hidden={!abierta}>
                          <p className="px-3 pt-1.5 pb-3 pl-8 text-sm leading-relaxed text-texto-suave">{parte.detalle}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <p className="mt-5 text-[13px] leading-relaxed text-texto-suave">{ficha.nota}</p>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-linea px-6 py-4 md:px-7">
            <div className="flex flex-col gap-0.5">
              <span className="text-[13px] font-semibold text-texto-suave">Precio de lista</span>
              <span className="text-2xl leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(referencia.precioCop)}</span>
            </div>
            <button type="button" onClick={() => cerrar(true)} className={`${botonPrincipal} min-h-12 px-5 text-[15px]`}>
              Cotizar
              <IconoFlecha size={16} />
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => cerrar()}
        aria-label="Cerrar la vista 3D"
        className={`${botonVisor} absolute top-3 right-3 z-10 size-11 bg-panel text-texto shadow-ficha md:shadow-none`}
      >
        <IconoCerrar size={18} />
      </button>
    </dialog>
  );
}
