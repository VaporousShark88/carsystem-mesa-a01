import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { esquemaSolicitud, type SolicitudEntrada } from '@shared/esquemas';
import { CANALES, type Canal, type CotizacionPublica, type Referencia, type Segmento } from '@shared/tipos';
import { crearCotizacion, ErrorDeApi } from '../api';
import { fechaVigencia, pesos, segundos, unidades } from '../formato';
import type { Vehiculo } from './BuscadorVehiculo';
import { IconoAviso, IconoCerrar, IconoCheck, IconoMas, IconoMenos, IconoReloj } from './iconos';

interface Props {
  referencia: Referencia;
  vehiculo: Vehiculo;
  /** Código de campaña capturado del enlace (?c=). */
  campana: string | null;
  onCerrar: () => void;
}

type Errores = Record<string, string>;

const CANTIDAD_MAXIMA = 50;

/** Si la persona llegó por un enlace de campaña, el canal ya se conoce: WA-CMP01 es WhatsApp. */
const CANAL_POR_PREFIJO: Record<string, Canal> = {
  WA: 'WhatsApp',
  IG: 'Instagram',
  FB: 'Facebook',
  GO: 'Google',
};

const claseCampo =
  'min-h-11 w-full rounded-campo border border-linea-fuerte bg-elevada px-3.5 text-base transition-[border-color,box-shadow] duration-150 placeholder:text-texto-suave/70 hover:border-texto-suave focus:border-texto focus:shadow-[0_0_0_3px_rgb(11_11_15/0.08)] focus:outline-none aria-[invalid=true]:border-senal';

const claseEtiqueta = 'text-sm font-semibold';
const claseError = 'text-[13px] font-medium text-senal-texto';

function Campo({ id, etiqueta, error, children }: { id: string; etiqueta: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={claseEtiqueta}>
        {etiqueta}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className={claseError}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Hoja lateral con la solicitud y, al enviarla, la respuesta. Es un <dialog> nativo: atrapa el foco y cierra con Escape. */
export function HojaCotizacion({ referencia, vehiculo, campana, onCerrar }: Props) {
  const id = useId();
  const dialogo = useRef<HTMLDialogElement>(null);

  const [cantidad, setCantidad] = useState(1);
  const [tipoCliente, setTipoCliente] = useState<Segmento | ''>('');
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [canal, setCanal] = useState<Canal | ''>(CANAL_POR_PREFIJO[campana?.split('-')[0] ?? ''] ?? '');
  const [aceptaTratamiento, setAceptaTratamiento] = useState(false);
  const [autorizaSeguimiento, setAutorizaSeguimiento] = useState(false);

  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<CotizacionPublica | null>(null);

  useEffect(() => {
    const elemento = dialogo.current;
    if (elemento && !elemento.open) elemento.showModal();
  }, []);

  function cerrar() {
    dialogo.current?.close();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErrorGeneral(null);

    const solicitud = {
      nombre,
      correo,
      tipoCliente,
      canal,
      sku: referencia.sku,
      cantidad,
      vehiculo:
        vehiculo.marca && vehiculo.linea
          ? { marca: vehiculo.marca, linea: vehiculo.linea, anio: vehiculo.anio ?? null }
          : undefined,
      aceptaTratamiento,
      autorizaSeguimiento,
      campana: campana ?? undefined,
    };

    // Aviso inmediato en la interfaz; la validación que cuenta la repite la API.
    const revision = esquemaSolicitud.safeParse(solicitud);
    if (!revision.success) {
      const nuevos: Errores = {};
      for (const problema of revision.error.issues) nuevos[String(problema.path[0])] ??= problema.message;
      setErrores(nuevos);
      const primero = Object.keys(nuevos)[0];
      if (primero) document.getElementById(`${id}-${primero}`)?.focus();
      return;
    }

    setErrores({});
    setEnviando(true);
    try {
      setResultado(await crearCotizacion(solicitud as SolicitudEntrada));
    } catch (error) {
      if (error instanceof ErrorDeApi) {
        setErrores(error.campos);
        setErrorGeneral(error.message);
      } else {
        setErrorGeneral('No pudimos enviar tu solicitud. Intenta de nuevo.');
      }
    } finally {
      setEnviando(false);
    }
  }

  const superaExistencias = cantidad > referencia.existencias;

  return (
    <dialog
      ref={dialogo}
      className="hoja"
      aria-labelledby={`${id}-titulo`}
      onClose={onCerrar}
      onClick={(evento) => evento.target === dialogo.current && cerrar()}
    >
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-linea bg-fondo/90 px-6 py-4 backdrop-blur-md">
          <div className="flex min-w-0 flex-col">
            <span className="font-mono text-[13px] font-medium text-texto-suave">{referencia.sku}</span>
            <h2 id={`${id}-titulo`} className="truncate text-xl leading-snug font-bold tracking-[-0.03em]">
              {referencia.producto}
            </h2>
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[scale,background-color] duration-150 hover:bg-superficie active:scale-[0.94]"
          >
            <IconoCerrar size={18} />
          </button>
        </header>

        {resultado ? (
          <Respuesta cotizacion={resultado} onCerrar={cerrar} />
        ) : (
          <form onSubmit={enviar} noValidate className="flex flex-1 flex-col gap-5 px-6 pt-5">
            {errorGeneral && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-senal-fondo p-3.5 text-sm font-medium text-senal-texto">
                <IconoAviso className="mt-px shrink-0" />
                <span>{errorGeneral}</span>
              </div>
            )}

            {/* 1. El pedido: la cantidad va sola, junto a lo que hay en bodega. */}
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-superficie p-4">
              <div className="flex flex-col gap-0.5">
                <span id={`${id}-cantidad-etiqueta`} className={claseEtiqueta}>
                  ¿Cuántas necesitas?
                </span>
                <span className={`text-[13px] leading-snug ${superaExistencias ? 'text-atencion-texto' : 'text-texto-suave'}`}>
                  {superaExistencias
                    ? `Hay ${referencia.existencias} en bodega. Te responde un asesor.`
                    : `Hay ${referencia.existencias} en bodega. Precio al instante.`}
                </span>
              </div>
              <div
                role="group"
                aria-labelledby={`${id}-cantidad-etiqueta`}
                className="flex shrink-0 items-center rounded-full border border-linea-fuerte bg-elevada"
              >
                <button
                  type="button"
                  onClick={() => setCantidad((c) => Math.max(1, c - 1))}
                  disabled={cantidad <= 1}
                  aria-label="Quitar una unidad"
                  className="flex size-11 cursor-pointer items-center justify-center rounded-full transition-[scale,background-color] duration-150 hover:bg-superficie active:scale-90 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconoMenos size={16} />
                </button>
                <output aria-live="polite" className="w-8 text-center text-base font-semibold tabular-nums">
                  {cantidad}
                </output>
                <button
                  type="button"
                  onClick={() => setCantidad((c) => Math.min(CANTIDAD_MAXIMA, c + 1))}
                  disabled={cantidad >= CANTIDAD_MAXIMA}
                  aria-label="Agregar una unidad"
                  className="flex size-11 cursor-pointer items-center justify-center rounded-full transition-[scale,background-color] duration-150 hover:bg-superficie active:scale-90 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconoMas size={16} />
                </button>
              </div>
            </div>

            {/* 2. Quién pide. */}
            <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
              <legend className={`mb-1.5 p-0 ${claseEtiqueta}`}>¿Para quién es?</legend>
              <div id={`${id}-tipoCliente`} tabIndex={-1} className="grid grid-cols-2 gap-1 rounded-campo bg-superficie p-1">
                {(['Particular', 'Taller'] as const).map((opcion) => (
                  <label key={opcion} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`${id}-tipo`}
                      className="peer sr-only"
                      checked={tipoCliente === opcion}
                      onChange={() => setTipoCliente(opcion)}
                    />
                    <span className="flex min-h-9 items-center justify-center rounded-lg text-sm font-semibold text-texto-suave transition-[background-color,color,box-shadow] duration-150 peer-checked:bg-elevada peer-checked:text-texto peer-checked:shadow-[0_1px_3px_rgb(11_11_15/0.12)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-senal">
                      {opcion === 'Particular' ? 'Mi vehículo' : 'Mi taller'}
                    </span>
                  </label>
                ))}
              </div>
              {errores.tipoCliente && <p className={claseError}>{errores.tipoCliente}</p>}
            </fieldset>

            <Campo id={`${id}-nombre`} etiqueta={tipoCliente === 'Taller' ? 'Nombre del taller' : 'Tu nombre'} error={errores.nombre}>
              <input
                id={`${id}-nombre`}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                autoComplete={tipoCliente === 'Taller' ? 'organization' : 'name'}
                maxLength={80}
                aria-invalid={Boolean(errores.nombre)}
                aria-describedby={errores.nombre ? `${id}-nombre-error` : undefined}
                className={claseCampo}
              />
            </Campo>

            <Campo id={`${id}-correo`} etiqueta="Correo para enviarte la cotización" error={errores.correo}>
              <input
                id={`${id}-correo`}
                type="email"
                inputMode="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                autoComplete="email"
                maxLength={120}
                placeholder="nombre@correo.com"
                aria-invalid={Boolean(errores.correo)}
                aria-describedby={errores.correo ? `${id}-correo-error` : undefined}
                className={claseCampo}
              />
            </Campo>

            {/* 3. Canal: todas las opciones a la vista, un toque. */}
            <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
              <legend className={`mb-1.5 p-0 ${claseEtiqueta}`}>¿Por dónde nos conociste?</legend>
              <div id={`${id}-canal`} tabIndex={-1} className="flex flex-wrap gap-1.5">
                {CANALES.map((opcion) => (
                  <label key={opcion} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`${id}-canal`}
                      className="peer sr-only"
                      checked={canal === opcion}
                      onChange={() => setCanal(opcion)}
                    />
                    <span className="flex min-h-9 items-center rounded-full border border-linea-fuerte px-3.5 text-sm font-medium transition-[background-color,border-color,color,scale] duration-150 peer-checked:border-accion peer-checked:bg-accion peer-checked:font-semibold peer-checked:text-sobre-accion peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-senal hover:border-texto active:scale-[0.97]">
                      {opcion}
                    </span>
                  </label>
                ))}
              </div>
              {errores.canal && <p className={claseError}>{errores.canal}</p>}
            </fieldset>

            {/* 4. Autorizaciones: la de seguimiento es aparte y nunca viene marcada. */}
            <div className="flex flex-col gap-3 border-t border-linea pt-5">
              <Casilla
                id={`${id}-aceptaTratamiento`}
                marcada={aceptaTratamiento}
                onCambio={setAceptaTratamiento}
                error={errores.aceptaTratamiento}
              >
                Autorizo a Carsystem a tratar mis datos para responder esta cotización, según la Ley 1581 de 2012.
              </Casilla>
              <Casilla id={`${id}-autorizaSeguimiento`} marcada={autorizaSeguimiento} onCambio={setAutorizaSeguimiento}>
                Opcional: acepto recibir hasta dos mensajes de seguimiento. Puedo darme de baja cuando quiera.
              </Casilla>
            </div>

            <div className="sticky bottom-0 -mx-6 mt-auto border-t border-linea bg-fondo/90 px-6 py-4 backdrop-blur-md">
              <button
                type="submit"
                disabled={enviando}
                className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accion px-6 text-base font-semibold text-sobre-accion transition-[scale,opacity] duration-150 ease-salida active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
              >
                {enviando ? 'Calculando tu precio…' : 'Recibir mi cotización'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

function Casilla({
  id,
  marcada,
  onCambio,
  error,
  children,
}: {
  id: string;
  marcada: boolean;
  onCambio: (valor: boolean) => void;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm leading-snug">
        <input
          id={id}
          type="checkbox"
          checked={marcada}
          onChange={(e) => onCambio(e.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="flex size-5 shrink-0 items-center justify-center rounded-md border border-linea-fuerte bg-elevada text-transparent transition-[background-color,border-color,color,scale] duration-150 peer-checked:border-accion peer-checked:bg-accion peer-checked:text-sobre-accion peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-senal peer-active:scale-90 peer-aria-[invalid=true]:border-senal"
        >
          <IconoCheck size={13} />
        </span>
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className={`pl-8 ${claseError}`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** La respuesta: precio y vigencia si hubo existencias; si no, el aviso de que sigue un asesor. */
function Respuesta({ cotizacion, onCerrar }: { cotizacion: CotizacionPublica; onCerrar: () => void }) {
  const precio = cotizacion.precio;

  return (
    <div className="aparecer flex flex-1 flex-col gap-5 px-6 py-6" role="status">
      {precio ? (
        <>
          <div className="flex flex-col gap-2">
            <span className="flex size-10 items-center justify-center rounded-full bg-disponible-fondo text-disponible-texto">
              <IconoCheck size={20} />
            </span>
            <h3 className="text-[26px] leading-[1.1] font-bold tracking-[-0.035em]">Tu precio está listo.</h3>
            <p className="text-[15px] leading-snug text-texto-suave">
              {unidades(cotizacion.cantidad)} de {cotizacion.producto}, disponible en bodega.
            </p>
          </div>

          <div className="flex flex-col gap-4 rounded-tarjeta bg-superficie p-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[13px] font-semibold text-texto-suave">Total</span>
              <span className="text-[44px] leading-none font-bold tracking-[-0.05em] tabular-nums">{pesos(precio.total)}</span>
            </div>
            <dl className="m-0 flex flex-col gap-2 border-t border-linea pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-texto-suave">Precio por unidad</dt>
                <dd className="m-0 font-semibold tabular-nums">
                  {precio.unitario < precio.lista && <s className="mr-2 font-normal text-texto-suave">{pesos(precio.lista)}</s>}
                  {pesos(precio.unitario)}
                </dd>
              </div>
              {precio.reglas.map((regla) => (
                <div key={regla.codigo} className="flex justify-between gap-4">
                  <dt className="text-texto-suave">{regla.nombre}</dt>
                  <dd className="m-0 font-semibold text-disponible-texto tabular-nums">−{regla.descuentoPct} %</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4">
                <dt className="text-texto-suave">Precio vigente hasta</dt>
                <dd className="m-0 text-right font-semibold">{fechaVigencia(precio.vigenteHasta)}</dd>
              </div>
            </dl>
          </div>

          {cotizacion.segundosRespuesta !== null && (
            <p className="flex items-start gap-2.5 text-sm leading-snug text-texto-suave">
              <IconoReloj className="mt-px shrink-0 text-senal" />
              <span>
                Respondimos en <strong className="font-semibold text-texto">{segundos(cotizacion.segundosRespuesta)}</strong>.
                Entre julio y septiembre de 2026 la mediana fue de 4 horas.
              </span>
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="flex size-10 items-center justify-center rounded-full bg-atencion-fondo text-atencion-texto">
            <IconoReloj size={20} />
          </span>
          <h3 className="text-[26px] leading-[1.1] font-bold tracking-[-0.035em]">Recibimos tu solicitud.</h3>
          <p className="text-[15px] leading-snug text-texto-suave">
            No tenemos {unidades(cotizacion.cantidad)} de {cotizacion.producto} en bodega. Un asesor revisa alternativas y
            te escribe al correo.
          </p>
        </div>
      )}

      {cotizacion.nota && (
        <p className="flex items-start gap-2.5 rounded-xl bg-atencion-fondo p-3.5 text-sm leading-snug text-atencion-texto">
          <IconoAviso className="mt-px shrink-0" />
          <span>{cotizacion.nota}</span>
        </p>
      )}

      <div className="flex items-center justify-between gap-4 rounded-xl border border-linea px-4 py-3">
        <span className="text-sm text-texto-suave">Código de tu cotización</span>
        <span className="font-mono text-base font-medium tracking-wide">{cotizacion.codigo}</span>
      </div>

      <div className="mt-auto pt-1">
        <button
          type="button"
          onClick={onCerrar}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-full border border-linea-fuerte px-6 text-base font-semibold transition-[scale,background-color] duration-150 ease-salida hover:bg-superficie active:scale-[0.98]"
        >
          Seguir buscando
        </button>
      </div>
    </div>
  );
}
