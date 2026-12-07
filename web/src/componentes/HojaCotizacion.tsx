import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { esquemaSolicitud, type SolicitudEntrada } from '@shared/esquemas';
import { CANALES, type Canal, type CotizacionPublica, type Referencia, type Segmento } from '@shared/tipos';
import { crearCotizacion, ErrorDeApi } from '../api';
import { fechaVigencia, pesos, segundos, unidades } from '../formato';
import { enlaceWhatsApp, numeroWhatsApp } from '../whatsapp';
import type { Vehiculo } from './BuscadorVehiculo';
import { IconoAviso, IconoCerrar, IconoCheck, IconoGarantia, IconoMas, IconoMenos, IconoReloj, IconoWhatsApp } from './iconos';
import { MiniaturaRepuesto } from './ImagenRepuesto';
import {
  Aviso,
  botonGrande,
  botonPrincipal,
  botonSecundario,
  claseCampo,
  claseErrorCampo as claseError,
  claseEtiquetaCampo as claseEtiqueta,
  Opciones,
  Segmentado,
} from './ui';

interface Props {
  referencia: Referencia;
  vehiculo: Vehiculo;
  /** Código de campaña capturado del enlace (?c=). */
  campana: string | null;
  /** Cotización de la que viene la persona cuando llega desde su encuesta (?desde=). */
  origen?: string | null;
  /** Cantidad con la que abre: la que propuso el asistente, o una. */
  cantidadInicial?: number;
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
export function HojaCotizacion({ referencia, vehiculo, campana, origen = null, cantidadInicial = 1, onCerrar }: Props) {
  const id = useId();
  const dialogo = useRef<HTMLDialogElement>(null);

  const [cantidad, setCantidad] = useState(() => Math.min(Math.max(Math.round(cantidadInicial), 1), CANTIDAD_MAXIMA));
  const [tipoCliente, setTipoCliente] = useState<Segmento | ''>('');
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [canal, setCanal] = useState<Canal | ''>(CANAL_POR_PREFIJO[campana?.split('-')[0] ?? ''] ?? '');
  const [aceptaTratamiento, setAceptaTratamiento] = useState(false);
  const [autorizaSeguimiento, setAutorizaSeguimiento] = useState(false);
  // Copia por WhatsApp: el celular solo arma el enlace, no viaja a la API ni se guarda.
  const [porWhatsApp, setPorWhatsApp] = useState(false);
  const [celular, setCelular] = useState('');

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
      mensaje: mensaje.trim() ? mensaje : undefined,
      aceptaTratamiento,
      autorizaSeguimiento,
      campana: campana ?? undefined,
      origen: origen ?? undefined,
    };

    // Aviso inmediato en la interfaz; la validación que cuenta la repite la API.
    const revision = esquemaSolicitud.safeParse(solicitud);
    const numero = porWhatsApp ? numeroWhatsApp(celular) : '';
    if (!revision.success || numero === null) {
      const nuevos: Errores = {};
      for (const problema of revision.success ? [] : revision.error.issues) nuevos[String(problema.path[0])] ??= problema.message;
      if (numero === null) nuevos.celular = 'Escribe tu celular de 10 dígitos, por ejemplo 300 123 4567.';
      setErrores(nuevos);
      const primero = Object.keys(nuevos)[0];
      if (primero) document.getElementById(`${id}-${primero}`)?.focus();
      return;
    }

    // La pestaña de WhatsApp se abre en el mismo clic (si no, el navegador la bloquea) y recibe el
    // mensaje cuando la API responde.
    const pestana = porWhatsApp ? window.open('', '_blank') : null;
    setErrores({});
    setEnviando(true);
    try {
      const cotizacion = await crearCotizacion(solicitud as SolicitudEntrada);
      setResultado(cotizacion);
      if (pestana) {
        pestana.opener = null;
        pestana.location.href = enlaceWhatsApp(cotizacion, numero);
      }
    } catch (error) {
      pestana?.close();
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
          <div className="flex min-w-0 items-center gap-3.5">
            <MiniaturaRepuesto sku={referencia.sku} className="size-12" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[13px] text-texto-suave">
                <span className="font-mono font-medium">{referencia.sku}</span> · Garantía de {referencia.garantiaMeses} meses
              </span>
              <h2 id={`${id}-titulo`} className="truncate text-xl leading-snug font-bold tracking-[-0.03em]">
                {referencia.producto}
              </h2>
            </div>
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
          <Respuesta cotizacion={resultado} whatsapp={porWhatsApp ? (numeroWhatsApp(celular) ?? '') : ''} onCerrar={cerrar} />
        ) : (
          <form onSubmit={enviar} noValidate className="flex flex-1 flex-col gap-5 px-6 pt-5">
            {errorGeneral && <Aviso>{errorGeneral}</Aviso>}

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
                className="flex shrink-0 items-center rounded-full border border-borde-campo bg-elevada"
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

            {/* El mensaje siempre está a la vista y queda en la solicitud. Cuando pasa al asesor, la IA lo lee para la urgencia. */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-mensaje`} className={claseEtiqueta}>
                Mensaje para el asesor <span className="font-normal text-texto-suave">Opcional</span>
              </label>
              <textarea
                id={`${id}-mensaje`}
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Ej.: la necesito para hoy, tengo un carro varado."
                aria-describedby={`${id}-mensaje-ayuda`}
                aria-invalid={Boolean(errores.mensaje)}
                className={`${claseCampo} py-2.5 leading-relaxed`}
              />
              <p id={`${id}-mensaje-ayuda`} className="text-[13px] leading-snug text-texto-suave">
                {superaExistencias
                  ? 'Dinos para cuándo la necesitas: un asesor lo lee y atiende primero lo urgente.'
                  : 'Tu precio llega al instante. El asesor ve tu mensaje junto a la solicitud.'}
              </p>
              {errores.mensaje && <p className={claseError}>{errores.mensaje}</p>}
            </div>

            {/* 2. Quién pide. */}
            <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
              <legend className={`mb-1.5 p-0 ${claseEtiqueta}`}>¿Para quién es?</legend>
              <div id={`${id}-tipoCliente`} tabIndex={-1}>
                <Segmentado
                  nombre="Para quién es"
                  ancho
                  valor={tipoCliente}
                  onCambio={setTipoCliente}
                  opciones={[
                    { valor: 'Particular', etiqueta: 'Mi vehículo' },
                    { valor: 'Taller', etiqueta: 'Mi taller' },
                  ]}
                />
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
                aria-required="true"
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
                aria-required="true"
                aria-invalid={Boolean(errores.correo)}
                aria-describedby={errores.correo ? `${id}-correo-error` : undefined}
                className={claseCampo}
              />
            </Campo>

            {/* Copia por WhatsApp: abre WhatsApp con la confirmación escrita. El correo sigue siendo el canal oficial. */}
            <div className="-mt-1 flex flex-col gap-3">
              <Casilla id={`${id}-porWhatsApp`} marcada={porWhatsApp} onCambio={setPorWhatsApp}>
                <span className="inline-flex items-center gap-1.5">
                  <IconoWhatsApp size={16} className="shrink-0" />
                  También quiero la confirmación en mi WhatsApp
                </span>
              </Casilla>
              {porWhatsApp && (
                <Campo id={`${id}-celular`} etiqueta="Tu celular" error={errores.celular}>
                  <input
                    id={`${id}-celular`}
                    type="tel"
                    inputMode="tel"
                    value={celular}
                    onChange={(e) => setCelular(e.target.value)}
                    autoComplete="tel-national"
                    maxLength={20}
                    placeholder="300 123 4567"
                    aria-invalid={Boolean(errores.celular)}
                    aria-describedby={`${id}-celular-ayuda${errores.celular ? ` ${id}-celular-error` : ''}`}
                    className={claseCampo}
                  />
                  <p id={`${id}-celular-ayuda`} className="text-[13px] leading-snug text-texto-suave">
                    Al enviar se abre WhatsApp en otra pestaña con tu cotización escrita: solo pulsa enviar. No guardamos tu número; si lo dejas vacío, eliges el chat.
                  </p>
                </Campo>
              )}
            </div>

            {/* 3. Canal: todas las opciones a la vista, un toque. */}
            <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
              <legend className={`mb-1.5 p-0 ${claseEtiqueta}`}>¿Por dónde nos conociste?</legend>
              <div id={`${id}-canal`} tabIndex={-1}>
                <Opciones nombre={`${id}-canal-opcion`} opciones={CANALES} valor={canal || null} onElegir={setCanal} />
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
              {/* En otra pestaña, para no perder lo escrito en el formulario. */}
              <p className="text-[13px] leading-snug text-texto-suave">
                Cómo tratamos tus datos:{' '}
                <a
                  href="/privacidad"
                  target="_blank"
                  rel="noopener"
                  className="font-semibold text-texto underline decoration-linea-fuerte underline-offset-4 hover:decoration-texto"
                >
                  política de privacidad y tratamiento de datos
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
                .
              </p>
            </div>

            <div className="sticky bottom-0 -mx-6 mt-auto border-t border-linea bg-fondo/90 px-6 py-4 backdrop-blur-md">
              <button
                type="submit"
                disabled={enviando}
                className={`${botonPrincipal} ${botonGrande} w-full`}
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
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm leading-snug pointer-coarse:min-h-11 pointer-coarse:items-center">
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
          className="flex size-5 shrink-0 items-center justify-center rounded-md border border-borde-campo bg-elevada text-transparent transition-[background-color,border-color,color,scale] duration-150 peer-checked:border-accion peer-checked:bg-accion peer-checked:text-sobre-accion peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco peer-active:scale-90 peer-aria-[invalid=true]:border-senal"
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
function Respuesta({ cotizacion, whatsapp, onCerrar }: { cotizacion: CotizacionPublica; whatsapp: string; onCerrar: () => void }) {
  const precio = cotizacion.precio;

  return (
    <div className="aparecer flex flex-1 flex-col gap-5 px-6 py-6" role="status">
      {precio ? (
        <>
          <div className="flex flex-col gap-2">
            <span className="flex size-10 items-center justify-center rounded-full bg-disponible-fondo text-disponible-texto">
              <IconoCheck size={20} />
            </span>
            <h3 className="text-2xl leading-[1.1] font-bold tracking-[-0.035em]">Tu precio está listo.</h3>
            <p className="text-[15px] leading-snug text-texto-suave">
              {unidades(cotizacion.cantidad)} de {cotizacion.producto}, disponible en bodega.
            </p>
          </div>

          <div className="flex flex-col gap-4 rounded-tarjeta bg-superficie p-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[13px] font-semibold text-texto-suave">Total</span>
              <span className="text-[40px] leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(precio.total)}</span>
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
              <div className="flex justify-between gap-4">
                <dt className="flex items-center gap-1.5 text-texto-suave">
                  <IconoGarantia size={15} className="shrink-0" />
                  Garantía
                </dt>
                <dd className="m-0 text-right font-semibold">{cotizacion.garantiaMeses} meses desde la compra</dd>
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
          <h3 className="text-2xl leading-[1.1] font-bold tracking-[-0.035em]">Recibimos tu solicitud.</h3>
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
      <p className="-mt-2 text-[13px] leading-snug text-texto-suave">
        Te enviamos esto mismo al correo. Con el código puedes{' '}
        <a href={`/cotizacion/${cotizacion.codigo}`} className="font-semibold text-texto underline underline-offset-2">
          consultar tu cotización
        </a>{' '}
        cuando quieras.
      </p>

      <div className="mt-auto flex flex-col gap-2.5 pt-1">
        {/* Por si el navegador bloqueó la pestaña, o la persona la quiere después. */}
        <a
          href={enlaceWhatsApp(cotizacion, whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${botonSecundario} ${botonGrande} w-full`}
        >
          <IconoWhatsApp size={18} />
          Enviármela por WhatsApp
        </a>
        <button
          type="button"
          onClick={onCerrar}
          className={`${botonSecundario} ${botonGrande} w-full`}
        >
          Seguir buscando
        </button>
      </div>
    </div>
  );
}
