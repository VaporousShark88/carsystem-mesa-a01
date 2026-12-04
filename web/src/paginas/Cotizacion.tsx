import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import type { CotizacionPublica, EstadoCotizacion } from '@shared/tipos';
import { aceptarOferta, ErrorDeApi, mensajeDe, obtenerCotizacion, responderEncuesta } from '../api';
import { IconoAviso, IconoCheck, IconoFlecha, IconoGarantia, IconoReloj, IconoWhatsApp } from '../componentes/iconos';
import { Foto } from '../componentes/Foto';
import { MarcoPublico } from '../componentes/MarcoPublico';
import {
  Aviso,
  botonGrande,
  botonPrincipal,
  botonSecundario,
  claseCampo,
  claseErrorCampo,
  claseEtiquetaCampo,
  Etiqueta,
  Opciones,
} from '../componentes/ui';
import { fechaLarga, fechaVigencia, hoyEnColombia, pesos, unidades } from '../formato';
import { useTitulo } from '../preferencias';
import { enlaceWhatsApp } from '../whatsapp';
import { ImagenRepuesto, MiniaturaRepuesto } from '../componentes/ImagenRepuesto';

// La página a la que llevan los correos: el cliente consulta su cotización con el código y, según
// en qué va, retoma el precio, acepta la oferta o responde la encuesta.

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string; noExiste: boolean }
  | { tipo: 'listo'; cotizacion: CotizacionPublica };

type Tono = 'neutro' | 'senal' | 'atencion' | 'disponible';

function encabezadoDe(cotizacion: CotizacionPublica, vencida: boolean): { etiqueta: string; tono: Tono; titulo: string; texto: string } {
  const pedido = `${unidades(cotizacion.cantidad)} de ${cotizacion.producto}`;
  const porEstado: Record<EstadoCotizacion, { etiqueta: string; tono: Tono; titulo: string; texto: string }> = {
    pendiente_asesor: {
      etiqueta: 'En revisión',
      tono: 'atencion',
      titulo: 'Un asesor revisa tu solicitud.',
      texto: `No tenemos ${pedido} en bodega. Te escribimos al correo con la alternativa y el precio.`,
    },
    respondida: vencida
      ? {
          etiqueta: 'Precio vencido',
          tono: 'atencion',
          titulo: 'Este precio ya venció.',
          texto: `La cotización de ${pedido} cumplió su vigencia. Cotiza de nuevo y recibes el precio de hoy en segundos.`,
        }
      : {
          etiqueta: 'Precio vigente',
          tono: 'disponible',
          titulo: 'Tu precio sigue en pie.',
          texto: `${pedido}, disponible en bodega.`,
        },
    ganada: {
      etiqueta: 'Compra confirmada',
      tono: 'disponible',
      titulo: 'Gracias por tu compra.',
      texto: `Registramos la venta de ${pedido}.`,
    },
    perdida: {
      etiqueta: 'Cerrada',
      tono: 'neutro',
      titulo: 'Esta cotización se cerró.',
      texto: `La cotización de ${pedido} quedó cerrada sin compra.`,
    },
  };
  return porEstado[cotizacion.estado];
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-tarjeta border border-linea p-5 sm:p-6">
      <h2 className="text-lg leading-snug font-bold tracking-[-0.02em]">{titulo}</h2>
      {children}
    </section>
  );
}

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-texto-suave">{etiqueta}</dt>
      <dd className="m-0 text-right font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

export function Cotizacion() {
  const { codigo = '' } = useParams<{ codigo: string }>();
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  useTitulo(`Cotización ${codigo.toUpperCase()}`);

  useEffect(() => {
    const control = new AbortController();
    setEstado({ tipo: 'cargando' });
    obtenerCotizacion(codigo, control.signal)
      .then((cotizacion) => setEstado({ tipo: 'listo', cotizacion }))
      .catch((error: unknown) => {
        if (control.signal.aborted) return;
        setEstado({ tipo: 'error', mensaje: mensajeDe(error), noExiste: error instanceof ErrorDeApi && error.estado === 404 });
      });
    return () => control.abort();
  }, [codigo]);

  return (
    <MarcoPublico>
      <div
        className={`mx-auto grid w-full max-w-[680px] gap-12 ${
          estado.tipo === 'listo' ? 'xl:max-w-none xl:grid-cols-[minmax(0,680px)_minmax(0,1fr)]' : ''
        }`}
      >
        <div className="flex w-full min-w-0 flex-col gap-6">
          {estado.tipo === 'cargando' && (
            <div role="status" aria-label="Cargando la cotización" className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none">
              <div className="h-6 w-32 rounded-full bg-superficie" />
              <div className="h-10 w-4/5 rounded-full bg-superficie" />
              <div className="h-48 rounded-tarjeta bg-superficie" />
            </div>
          )}

          {estado.tipo === 'error' && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-balance">
                {estado.noExiste ? 'No encontramos esa cotización.' : 'No pudimos cargar la cotización.'}
              </h1>
              <p className="max-w-xl text-[15px] leading-snug text-texto-suave">
                {estado.noExiste
                  ? 'Revisa el código: empieza por CS- y tiene seis caracteres más. Está en el correo que te enviamos.'
                  : estado.mensaje}
              </p>
              <Link href="/" className={botonPrincipal}>
                Ir al catálogo
              </Link>
            </div>
          )}

          {estado.tipo === 'listo' && (
            <Detalle cotizacion={estado.cotizacion} alCambiar={(cotizacion) => setEstado({ tipo: 'listo', cotizacion })} />
          )}
        </div>

        {estado.tipo === 'listo' && (
          <aside className="hidden xl:block">
            <figure className="sticky top-24 flex flex-col gap-3">
              <div className="relative overflow-hidden rounded-[24px] bg-superficie">
                <Foto nombre="01-portada" sizes="520px" className="aspect-square w-full object-cover object-[85%_50%]" />
              </div>
              <figcaption className="max-w-[44ch] text-sm leading-snug text-texto-suave">
                Esta página es tu cotización: ábrela desde el celular cuando la necesites, también en el taller.
              </figcaption>
            </figure>
          </aside>
        )}
      </div>
    </MarcoPublico>
  );
}

function Detalle({ cotizacion, alCambiar }: { cotizacion: CotizacionPublica; alCambiar: (cotizacion: CotizacionPublica) => void }) {
  const precio = cotizacion.precio;
  const vencida = precio !== null && new Date(precio.vigenteHasta).getTime() <= Date.now();
  const encabezado = encabezadoDe(cotizacion, vencida);
  const abierta = cotizacion.estado === 'respondida' && !vencida;

  return (
    <>
      <header className="entrada flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-sm font-medium text-texto-suave">{cotizacion.codigo}</span>
          <Etiqueta tono={encabezado.tono} punto>
            {encabezado.etiqueta}
          </Etiqueta>
        </div>
        <h1 className="text-[clamp(2rem,5vw,2.75rem)] leading-[1.05] font-bold tracking-[-0.04em] text-balance">{encabezado.titulo}</h1>
        <p className="text-[17px] leading-snug text-texto-suave text-pretty">{encabezado.texto}</p>
      </header>

      {precio && (
        <section aria-label="Resumen de la cotización" className="entrada entrada-2 flex flex-col gap-4 rounded-tarjeta bg-superficie p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-[13px] font-semibold text-texto-suave">Total</span>
              <span className="text-[44px] leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(precio.total)}</span>
            </div>
            <div className="flex flex-col items-end gap-2">
              {/* En el teléfono no cabe junto al total; el subtítulo ya nombra el repuesto. */}
              <span aria-hidden="true" className="estudio hidden w-[132px] overflow-hidden rounded-xl sm:block">
                <ImagenRepuesto sku={cotizacion.sku} formato="tarjeta" className="aspect-[3/2] w-full object-contain" />
              </span>
              <span className="font-mono text-[13px] font-medium text-texto-suave">{cotizacion.sku}</span>
            </div>
          </div>
          <dl className="m-0 flex flex-col gap-2 border-t border-linea pt-4 text-sm">
            <Renglon etiqueta="Cantidad">{unidades(cotizacion.cantidad)}</Renglon>
            <Renglon etiqueta="Precio por unidad">
              {precio.unitario < precio.lista && <s className="mr-2 font-normal text-texto-suave">{pesos(precio.lista)}</s>}
              {pesos(precio.unitario)}
            </Renglon>
            {precio.reglas.map((regla) => (
              <Renglon key={regla.codigo} etiqueta={regla.nombre}>
                <span className="text-disponible-texto">−{regla.descuentoPct} %</span>
              </Renglon>
            ))}
            {cotizacion.estado === 'respondida' && (
              <Renglon etiqueta={vencida ? 'Venció el' : 'Precio vigente hasta'}>{fechaVigencia(precio.vigenteHasta)}</Renglon>
            )}
            {cotizacion.estado !== 'perdida' && (
              <Renglon etiqueta="Garantía">
                {cotizacion.garantiaHasta ? `Hasta el ${fechaLarga(cotizacion.garantiaHasta)}` : `${cotizacion.garantiaMeses} meses desde la compra`}
              </Renglon>
            )}
          </dl>
        </section>
      )}

      {cotizacion.nota && (
        <p className="flex items-start gap-2.5 rounded-xl bg-atencion-fondo p-3.5 text-sm leading-snug text-atencion-texto">
          <IconoAviso className="mt-px shrink-0" />
          <span>{cotizacion.nota}</span>
        </p>
      )}

      {abierta && (
        <Bloque titulo="Para comprarla">
          <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">
            Responde el correo de tu cotización o acércate al punto de venta con el código{' '}
            <span className="font-mono text-sm font-medium text-texto">{cotizacion.codigo}</span>. Un asesor confirma el pago y la
            entrega, y el precio se respeta hasta la fecha de vigencia.
          </p>
          <p className="flex items-start gap-2.5 text-sm leading-snug text-texto-suave">
            <IconoReloj className="mt-px shrink-0" />
            <span>Guayabal, Medellín · Lunes a viernes de 7:30 a 18:00 · Sábados de 7:30 a 13:00</span>
          </p>
        </Bloque>
      )}

      {cotizacion.estado === 'respondida' && vencida && (
        <Link href="/" className={`${botonPrincipal} ${botonGrande} self-start`}>
          Cotizar de nuevo
          <IconoFlecha size={16} />
        </Link>
      )}

      {(cotizacion.estado === 'respondida' || cotizacion.estado === 'pendiente_asesor') && !vencida && (
        <a href={enlaceWhatsApp(cotizacion)} target="_blank" rel="noopener noreferrer" className={`${botonSecundario} self-start`}>
          <IconoWhatsApp size={17} />
          Enviármela por WhatsApp
        </a>
      )}

      {cotizacion.estado === 'perdida' && cotizacion.oferta && <Oferta cotizacion={cotizacion} />}
      {cotizacion.estado === 'perdida' && !cotizacion.oferta && (
        <Link href="/" className={`${botonSecundario} self-start`}>
          Volver al catálogo
        </Link>
      )}

      {cotizacion.estado === 'ganada' && cotizacion.garantiaHasta && <Garantia cotizacion={cotizacion} hasta={cotizacion.garantiaHasta} />}

      {cotizacion.estado === 'ganada' && cotizacion.encuesta && <Encuesta cotizacion={cotizacion} alCambiar={alCambiar} />}
    </>
  );
}

/** La garantía de una compra: hasta cuándo cubre y cómo hacerla efectiva (KB-09 y KB-10 de la base de conocimiento). */
function Garantia({ cotizacion, hasta }: { cotizacion: CotizacionPublica; hasta: string }) {
  const vigente = hasta >= hoyEnColombia();
  return (
    <section aria-label="Tu garantía" className="flex flex-col gap-4 rounded-tarjeta border border-linea p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg leading-snug font-bold tracking-[-0.02em]">
          <IconoGarantia size={20} className="shrink-0" />
          Tu garantía
        </h2>
        <Etiqueta tono={vigente ? 'disponible' : 'neutro'} punto>
          {vigente ? 'Vigente' : 'Vencida'}
        </Etiqueta>
      </div>
      <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">
        {vigente ? 'Cubre' : 'Cubrió'} tu compra hasta el{' '}
        <strong className="font-semibold text-texto">{fechaLarga(hasta)}</strong>: {cotizacion.garantiaMeses} meses desde la compra.
      </p>
      {vigente && (
        <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">
          Si la pieza falla, escríbenos con el código <span className="font-mono text-sm font-medium text-texto">{cotizacion.codigo}</span> y
          cuéntanos qué observas. La revisamos con el proveedor antes de decidir el cambio.
        </p>
      )}
      <Link href="/ayuda" className={`${botonSecundario} self-start`}>
        Cómo funciona la garantía
        <IconoFlecha size={15} />
      </Link>
    </section>
  );
}

/** La oferta que llega tras una pérdida por precio. Aceptarla crea una cotización nueva con ese precio. */
function Oferta({ cotizacion }: { cotizacion: CotizacionPublica }) {
  const oferta = cotizacion.oferta!;
  const [, navegar] = useLocation();
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const vencida = new Date(oferta.vigenteHasta).getTime() <= Date.now();
  const totalAntes = cotizacion.precio?.total ?? null;

  async function aceptar() {
    setEnviando(true);
    setFallo(null);
    try {
      const nueva = await aceptarOferta(cotizacion.codigo);
      navegar(`/cotizacion/${nueva.codigo}`);
    } catch (error) {
      setFallo(mensajeDe(error));
      setEnviando(false);
    }
  }

  return (
    <Bloque titulo={oferta.aceptadaComo ? 'Aceptaste nuestra oferta' : vencida ? 'La oferta venció' : 'Revisamos tu precio'}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-semibold text-texto-suave">Nuevo total</span>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-[36px] leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(oferta.total)}</span>
            {totalAntes !== null && <s className="text-base text-texto-suave tabular-nums">{pesos(totalAntes)}</s>}
          </span>
        </div>
        {totalAntes !== null && !vencida && <Etiqueta tono="disponible">Ahorras {pesos(totalAntes - oferta.total)}</Etiqueta>}
      </div>
      <dl className="m-0 flex flex-col gap-2 border-t border-linea pt-4 text-sm">
        <Renglon etiqueta="Nuevo precio por unidad">{pesos(oferta.unitario)}</Renglon>
        <Renglon etiqueta={vencida ? 'Venció el' : 'Oferta válida hasta'}>{fechaVigencia(oferta.vigenteHasta)}</Renglon>
      </dl>
      {fallo && <Aviso>{fallo}</Aviso>}
      {oferta.aceptadaComo ? (
        <Link href={`/cotizacion/${oferta.aceptadaComo}`} className={`${botonSecundario} self-start`}>
          Ver la cotización con la oferta
          <IconoFlecha size={15} />
        </Link>
      ) : vencida ? (
        <Link href="/" className={`${botonSecundario} self-start`}>
          Cotizar de nuevo
        </Link>
      ) : (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={aceptar} disabled={enviando} className={`${botonPrincipal} ${botonGrande} self-start`}>
            {enviando ? 'Apartando tu precio…' : 'Aceptar la oferta'}
          </button>
          <p className="text-[13px] leading-snug text-texto-suave">
            Al aceptar te apartamos este precio en una cotización nueva y un asesor te contacta para el pago y la entrega.
          </p>
        </div>
      )}
    </Bloque>
  );
}

const CALIFICACIONES = [1, 2, 3, 4, 5] as const;

/** Encuesta tras la compra, con la fecha sugerida de recompra y referencias para el mismo vehículo. */
function Encuesta({ cotizacion, alCambiar }: { cotizacion: CotizacionPublica; alCambiar: (cotizacion: CotizacionPublica) => void }) {
  const encuesta = cotizacion.encuesta!;
  const id = useId();
  const [calificacion, setCalificacion] = useState<(typeof CALIFICACIONES)[number] | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [sinElegir, setSinElegir] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (calificacion === null) {
      setSinElegir(true);
      return;
    }
    setEnviando(true);
    setFallo(null);
    try {
      alCambiar(await responderEncuesta(cotizacion.codigo, { calificacion, comentario: comentario.trim() || undefined }));
    } catch (error) {
      setFallo(mensajeDe(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      {encuesta.calificacion === null ? (
        <Bloque titulo="¿Cómo te fue con tu compra?">
          <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className={`mb-2 p-0 ${claseEtiquetaCampo}`}>De 1 a 5, donde 1 es muy mal y 5 es excelente</legend>
              <Opciones
                nombre={`${id}-calificacion`}
                opciones={CALIFICACIONES}
                valor={calificacion}
                onElegir={(valor) => {
                  setCalificacion(valor);
                  setSinElegir(false);
                }}
                tamano="lg"
              />
              {sinElegir && (
                <p role="alert" className={claseErrorCampo}>
                  Elige una calificación de 1 a 5.
                </p>
              )}
            </fieldset>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-comentario`} className={claseEtiquetaCampo}>
                ¿Algo que debamos mejorar? <span className="font-normal text-texto-suave">Opcional</span>
              </label>
              <textarea
                id={`${id}-comentario`}
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                rows={3}
                maxLength={500}
                className={`${claseCampo} py-2.5 leading-relaxed`}
              />
            </div>
            {fallo && <Aviso>{fallo}</Aviso>}
            <button type="submit" disabled={enviando} className={`${botonPrincipal} ${botonGrande} self-start`}>
              {enviando ? 'Enviando…' : 'Enviar mi respuesta'}
            </button>
          </form>
        </Bloque>
      ) : (
        <div role="status" className="aparecer flex items-start gap-3 rounded-tarjeta bg-disponible-fondo p-5 text-disponible-texto">
          <IconoCheck size={20} className="mt-0.5 shrink-0" />
          <p className="text-[15px] leading-snug">
            <strong className="font-semibold">Gracias por tu respuesta.</strong> Nos calificaste con {encuesta.calificacion} de 5.
          </p>
        </div>
      )}

      {encuesta.fechaRecompra && (
        <Bloque titulo="Tu próximo cambio">
          <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">
            Por el uso típico de {cotizacion.producto.toLowerCase()}, el próximo cambio sería hacia{' '}
            <strong className="font-semibold text-texto">{encuesta.fechaRecompra}</strong>. Es una fecha orientativa: depende de
            cuánto uses el vehículo.
          </p>
        </Bloque>
      )}

      {encuesta.sugeridas.length > 0 && (
        <Bloque titulo="También le sirven a tu vehículo">
          <ul className="m-0 flex list-none flex-col p-0">
            {encuesta.sugeridas.map((sugerida) => (
              <li key={sugerida.sku} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-linea py-3 first:border-t-0 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-center gap-3">
                  <MiniaturaRepuesto sku={sugerida.sku} className="size-12" />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-semibold">{sugerida.producto}</span>
                    <span className="text-[13px] text-texto-suave">
                      <span className="font-mono">{sugerida.sku}</span> · desde {pesos(sugerida.precioCop)}
                    </span>
                  </div>
                </div>
                <a href={`/?ref=${sugerida.sku}&desde=${cotizacion.codigo}`} className={botonSecundario} aria-label={`Cotizar ${sugerida.producto}`}>
                  Cotizar
                  <IconoFlecha size={15} />
                </a>
              </li>
            ))}
          </ul>
        </Bloque>
      )}
    </>
  );
}
