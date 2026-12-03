import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { Link, useRoute } from 'wouter';
import type { Cierre } from '@shared/esquemas';
import { MOTIVOS_PERDIDA, type DetalleBandeja, type MotivoPerdida, type SolicitudBandeja } from '@shared/tipos';
import { cerrarSolicitud, detalleBandeja, ErrorDeApi, listarBandeja, mensajeDe, responderSolicitud } from '../api';
import {
  IconoAtras,
  IconoBandeja,
  IconoDeshacer,
  IconoEnviar,
  IconoGanada,
  IconoHistorial,
  IconoIA,
  IconoPaquete,
  IconoPerdida,
  IconoUsuario,
} from '../componentes/iconos';
import { fechaHora, fechaVigencia, haceCuanto, pesos, unidades } from '../formato';
import {
  Aviso,
  botonPrincipal,
  botonSecundario,
  Etiqueta,
  EtiquetaEstado,
  Esqueleto,
  EtiquetaUrgencia,
  Ficha,
  iniciales,
  Opciones,
  PUNTO_URGENCIA,
  Segmentado,
  Vacio,
} from './piezas';

type Vista = 'abiertas' | 'cerradas';

const ACCIONES: Record<string, string> = {
  responder: 'respondió la solicitud',
  cerrar_ganada: 'cerró como ganada',
  cerrar_perdida: 'cerró como perdida',
  seguimiento_recordatorio: 'envió el recordatorio',
  seguimiento_oferta: 'envió la oferta por precio',
  seguimiento_encuesta: 'envió la encuesta',
  baja_seguimiento: 'se dio de baja del seguimiento',
  aceptar_oferta: 'aceptó la oferta',
};

const SEGUIMIENTOS: Record<string, string> = {
  recordatorio: 'Recordatorio',
  oferta: 'Oferta por precio',
  encuesta: 'Encuesta y recompra',
};

const LARGO_MAXIMO = 1200;

/** Bandeja del asesor en tres zonas: la lista, la conversación con el cliente y el contexto del pedido. */
export function Bandeja() {
  const [, parametros] = useRoute('/app/bandeja/:codigo');
  const codigo = parametros?.codigo ?? null;
  const [vista, setVista] = useState<Vista>('abiertas');

  // La lista se refresca sola: una solicitud nueva aparece sin recargar la página.
  const lista = useQuery({ queryKey: ['bandeja', vista], queryFn: () => listarBandeja(vista), refetchInterval: 15_000 });
  const solicitudes = lista.data ?? [];

  return (
    <div className="lg:grid lg:h-full lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
      <section aria-label="Solicitudes" className={`flex-col border-linea lg:flex lg:h-full lg:min-h-0 lg:border-r ${codigo ? 'hidden' : 'flex'}`}>
        <div className="flex flex-col gap-4 px-4 pt-5 pb-3">
          <h1 className="px-1 text-xl leading-tight font-bold tracking-[-0.03em]">Bandeja</h1>
          <Segmentado
            nombre="Qué solicitudes ver"
            ancho
            valor={vista}
            onCambio={setVista}
            opciones={[
              { valor: 'abiertas', etiqueta: 'Abiertas' },
              { valor: 'cerradas', etiqueta: 'Cerradas' },
            ]}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {lista.isPending && <Esqueleto filas={4} />}
          {lista.isError && (
            <div className="p-2">
              <Aviso>{mensajeDe(lista.error)}</Aviso>
            </div>
          )}
          {lista.isSuccess && solicitudes.length === 0 && (
            <div className="p-2">
              <Vacio titulo={vista === 'abiertas' ? 'No hay solicitudes abiertas' : 'Aún no hay cotizaciones cerradas'}>
                {vista === 'abiertas'
                  ? 'Cuando un cliente cotice desde el catálogo, la solicitud aparece aquí en segundos.'
                  : 'Las cotizaciones que cierres como ganadas o perdidas quedan en esta lista.'}
              </Vacio>
            </div>
          )}
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {solicitudes.map((solicitud) => (
              <FilaSolicitud key={solicitud.codigo} solicitud={solicitud} activa={solicitud.codigo === codigo} />
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Detalle de la solicitud" className={`@container lg:block lg:h-full lg:min-h-0 lg:overflow-y-auto ${codigo ? 'block' : 'hidden'}`}>
        {codigo ? (
          <Detalle key={codigo} codigo={codigo} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-superficie text-texto-suave">
              <IconoBandeja size={22} />
            </span>
            <p className="text-[15px] font-semibold">Elige una solicitud</p>
            <p className="max-w-xs text-sm leading-snug text-texto-suave">
              Verás el pedido, el borrador que preparó la IA y las opciones para responder y cerrar.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function FilaSolicitud({ solicitud, activa }: { solicitud: SolicitudBandeja; activa: boolean }) {
  const pendiente = solicitud.estado === 'pendiente_asesor';
  return (
    <li>
      <Link
        href={`/app/bandeja/${solicitud.codigo}`}
        aria-current={activa ? 'true' : undefined}
        className={`flex gap-3 rounded-xl p-3 transition-colors duration-150 ${activa ? 'bg-superficie' : 'hover:bg-superficie/60'}`}
      >
        <span className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-superficie text-xs font-bold text-texto-suave ring-1 ring-linea">
          {iniciales(solicitud.nombre)}
          {pendiente && solicitud.urgencia && (
            <span
              aria-hidden="true"
              className={`absolute -top-0.5 -right-0.5 size-3 rounded-full ring-2 ring-panel ${PUNTO_URGENCIA[solicitud.urgencia]}`}
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${pendiente ? 'font-bold' : 'font-semibold'}`}>{solicitud.nombre}</span>
            <span className="shrink-0 text-xs text-texto-suave">{haceCuanto(solicitud.creadaEn)}</span>
          </span>
          <span className="truncate text-[13px] text-texto-suave">
            {solicitud.cantidad} × {solicitud.producto}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <EtiquetaEstado estado={solicitud.estado} />
            {solicitud.total !== null && <span className="text-[13px] font-semibold tabular-nums">{pesos(solicitud.total)}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <dt className="shrink-0 text-texto-suave">{etiqueta}</dt>
      <dd className="m-0 min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}

function Detalle({ codigo }: { codigo: string }) {
  const cliente = useQueryClient();
  const detalle = useQuery({
    queryKey: ['bandeja', 'detalle', codigo],
    queryFn: () => detalleBandeja(codigo),
    // Mientras la IA prepara el borrador, se vuelve a consultar cada dos segundos.
    refetchInterval: (consulta) => {
      const datos = consulta.state.data;
      return datos?.estado === 'pendiente_asesor' && datos.borrador === null ? 2_000 : false;
    },
  });

  function alGuardar(actualizada: DetalleBandeja) {
    cliente.setQueryData(['bandeja', 'detalle', codigo], actualizada);
    void cliente.invalidateQueries({ queryKey: ['bandeja', 'abiertas'] });
    void cliente.invalidateQueries({ queryKey: ['bandeja', 'cerradas'] });
  }

  if (detalle.isPending) {
    return (
      <div className="mx-auto w-[90%] max-w-[1320px] py-7">
        <Esqueleto filas={3} />
      </div>
    );
  }
  if (detalle.isError) {
    return (
      <div className="flex flex-col items-start gap-4 p-6 lg:p-8">
        <Aviso>{mensajeDe(detalle.error)}</Aviso>
        <Link href="/app/bandeja" className={botonSecundario}>
          Volver a la bandeja
        </Link>
      </div>
    );
  }

  const s = detalle.data;
  const abierta = s.estado === 'pendiente_asesor' || s.estado === 'respondida';
  const alcanza = s.existencias >= s.cantidad;
  const cobertura = Math.min(100, Math.round((s.existencias / s.cantidad) * 100));

  return (
    <article className="aparecer mx-auto flex w-[90%] max-w-[1320px] flex-col gap-7 py-7 pb-16">
      <Link
        href="/app/bandeja"
        className="-ml-2 inline-flex min-h-10 items-center pointer-coarse:min-h-11 gap-2 self-start rounded-full px-2 text-sm font-semibold text-texto-suave hover:text-texto lg:hidden"
      >
        <IconoAtras size={16} />
        Bandeja
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <EtiquetaEstado estado={s.estado} />
            {s.urgencia && s.estado === 'pendiente_asesor' && <EtiquetaUrgencia urgencia={s.urgencia} />}
            <Etiqueta>{s.rama === 'automatica' ? 'Respuesta automática' : 'Atendida por asesor'}</Etiqueta>
          </div>
          <h2 className="text-[28px] leading-[1.08] font-bold tracking-[-0.04em] text-balance">
            {s.cantidad} × {s.producto}
          </h2>
          <p className="text-sm text-texto-suave">
            {s.nombre} · {s.tipoCliente} · recibida {haceCuanto(s.creadaEn)}
          </p>
        </div>
        <span className="rounded-lg bg-superficie px-2.5 py-1.5 font-mono text-[13px] font-medium">{s.codigo}</span>
      </header>

      <div className="grid gap-7 @5xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-7">
          {s.mensaje && (
            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-superficie text-xs font-bold text-texto-suave ring-1 ring-linea">
                {iniciales(s.nombre)}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[13px] font-semibold">{s.nombre} escribió</span>
                <p className="rounded-2xl rounded-tl-md bg-superficie px-4 py-3 text-[15px] leading-relaxed">{s.mensaje}</p>
              </div>
            </div>
          )}

          {s.estado === 'pendiente_asesor' && <Responder solicitud={s} alGuardar={alGuardar} />}

          {s.respuestaAsesor && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Respuesta enviada al cliente</h3>
              <p className="rounded-2xl border border-linea px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">{s.respuestaAsesor}</p>
            </div>
          )}

          {s.estado !== 'pendiente_asesor' && s.borrador && <PropuestaIA solicitud={s} />}

          {s.precio && (
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 rounded-2xl bg-superficie p-5">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-texto-suave">Total cotizado</span>
                <span className="text-[40px] leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(s.precio.total)}</span>
              </div>
              <dl className="m-0 flex min-w-[240px] flex-1 flex-col gap-1.5 sm:max-w-[340px]">
                <Renglon etiqueta="Por unidad">
                  {s.precio.unitario < s.precio.lista && <s className="mr-2 font-normal text-texto-suave">{pesos(s.precio.lista)}</s>}
                  {pesos(s.precio.unitario)}
                </Renglon>
                {s.precio.reglas.map((regla) => (
                  <Renglon key={regla.codigo} etiqueta={regla.nombre}>
                    <span className="text-disponible-texto">−{regla.descuentoPct} %</span>
                  </Renglon>
                ))}
                <Renglon etiqueta="Vigente hasta">{fechaVigencia(s.precio.vigenteHasta)}</Renglon>
              </dl>
            </div>
          )}

          {abierta && <Cerrar solicitud={s} alGuardar={alGuardar} />}

          {s.estado === 'perdida' && s.motivoPerdida && (
            <p className="rounded-2xl bg-atencion-fondo px-4 py-3 text-sm text-atencion-texto">
              Se perdió por: <strong className="font-semibold">{s.motivoPerdida}</strong>
            </p>
          )}
        </div>

        <aside className="order-first grid content-start gap-4 @2xl:grid-cols-2 @5xl:order-none @5xl:grid-cols-1">
          <Ficha titulo="Pedido" icono={<IconoPaquete size={14} />}>
            <div className="flex flex-col gap-2">
              <span className={`text-xl leading-none font-bold tracking-[-0.03em] tabular-nums ${alcanza ? '' : 'text-atencion-texto'}`}>
                {s.existencias} <span className="text-sm font-medium text-texto-suave">de {s.cantidad} en bodega</span>
              </span>
              <div
                role="img"
                aria-label={`En bodega hay ${s.existencias} de las ${s.cantidad} unidades pedidas`}
                className="h-2 overflow-hidden rounded-full bg-superficie"
              >
                <div
                  className={`h-full origin-left rounded-full transition-transform duration-500 ease-salida ${alcanza ? 'bg-disponible' : 'bg-atencion'}`}
                  style={{ transform: `scaleX(${cobertura / 100})` }}
                />
              </div>
            </div>
            <dl className="m-0 flex flex-col gap-2">
              <Renglon etiqueta="Referencia">
                <span className="font-mono text-[13px]">{s.sku}</span>
              </Renglon>
              <Renglon etiqueta="Reposición">{s.reposicionDias} días</Renglon>
              <Renglon etiqueta="Vehículo">{s.vehiculo ?? 'No indicado'}</Renglon>
            </dl>
          </Ficha>

          <Ficha titulo="Cliente" icono={<IconoUsuario size={14} />}>
            <dl className="m-0 flex flex-col gap-2">
              <Renglon etiqueta="Tipo">{s.tipoCliente}</Renglon>
              <Renglon etiqueta="Correo">{s.correo}</Renglon>
              <Renglon etiqueta="Llegó por">
                {s.canal}
                {s.campana && <span className="ml-1.5 font-mono text-xs text-texto-suave">{s.campana}</span>}
              </Renglon>
              <Renglon etiqueta="Seguimiento">
                {s.deBaja ? 'Se dio de baja' : s.autorizaSeguimiento ? 'Autorizado' : 'No autorizado'}
              </Renglon>
            </dl>
          </Ficha>

          {s.seguimientos.length > 0 && (
            <Ficha titulo="Seguimiento enviado" icono={<IconoEnviar size={14} />}>
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {s.seguimientos.map((seguimiento) => (
                  <li key={seguimiento.tipo} className="flex flex-col gap-0.5 text-sm">
                    <span className="font-semibold">
                      {SEGUIMIENTOS[seguimiento.tipo]}
                      {seguimiento.version && <span className="font-normal text-texto-suave"> · versión {seguimiento.version}</span>}
                    </span>
                    <span className="font-mono text-xs text-texto-suave">{fechaHora(seguimiento.enviadoEn)}</span>
                  </li>
                ))}
              </ol>
              <p className="text-xs leading-snug text-texto-suave">Máximo dos mensajes por cotización, cada uno con enlace de baja.</p>
            </Ficha>
          )}

          {s.historial.length > 0 && (
            <Ficha titulo="Registro de cambios" icono={<IconoHistorial size={14} />}>
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {s.historial.map((evento) => (
                  <li key={evento.id} className="flex gap-3 text-sm">
                    <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-linea-fuerte" />
                    <span className="flex flex-col gap-0.5">
                      <span>
                        <strong className="font-semibold">{evento.usuario}</strong> {ACCIONES[evento.accion] ?? evento.accion}
                      </span>
                      <span className="font-mono text-xs text-texto-suave">{fechaHora(evento.ocurridoEn)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Ficha>
          )}
        </aside>
      </div>
    </article>
  );
}

/** El asesor parte del borrador de la IA, lo edita y confirma. Sin esa confirmación nada sale al cliente. */
function Responder({ solicitud, alGuardar }: { solicitud: DetalleBandeja; alGuardar: (s: DetalleBandeja) => void }) {
  const id = useId();
  const [texto, setTexto] = useState<string | null>(null);
  const mensaje = texto ?? solicitud.borrador ?? '';
  const editado = texto !== null && texto !== solicitud.borrador;

  const envio = useMutation({
    mutationFn: () => responderSolicitud(solicitud.codigo, mensaje),
    onSuccess: alGuardar,
  });
  const errorCampo = envio.error instanceof ErrorDeApi ? envio.error.campos.mensaje : undefined;

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault();
        envio.mutate();
      }}
      className="flex flex-col overflow-hidden rounded-2xl border border-linea-fuerte transition-colors duration-150 focus-within:border-texto"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-superficie px-4 py-2.5">
        <label htmlFor={`${id}-respuesta`} className="flex items-center gap-2 text-[13px] font-semibold">
          <IconoIA size={15} className="text-senal" />
          Borrador de la IA
          {editado && <span className="font-normal text-texto-suave">· editado por ti</span>}
        </label>
        <span className="text-xs text-texto-suave">
          {solicitud.iaOrigen === 'gemini' ? 'Gemini' : 'Clasificador de respaldo'}
          {solicitud.iaVersion && ` · instrucciones ${solicitud.iaVersion}`}
        </span>
      </div>

      {solicitud.borrador === null && texto === null ? (
        <p role="status" className="px-4 py-6 text-sm text-texto-suave">
          La IA está preparando el borrador…
        </p>
      ) : (
        <textarea
          id={`${id}-respuesta`}
          value={mensaje}
          onChange={(e) => setTexto(e.target.value)}
          rows={8}
          maxLength={LARGO_MAXIMO}
          aria-invalid={Boolean(errorCampo)}
          aria-describedby={`${id}-nota`}
          className="min-h-40 w-full resize-y bg-transparent px-4 py-3.5 text-[15px] leading-relaxed [field-sizing:content]"
        />
      )}

      <div className="flex flex-col gap-3 border-t border-linea px-4 py-3">
        {solicitud.urgenciaMotivo && (
          <p className="text-[13px] text-texto-suave">
            <span className="font-semibold text-texto">Por qué esta urgencia:</span> {solicitud.urgenciaMotivo}
          </p>
        )}
        {errorCampo && <p className="text-[13px] font-medium text-senal-texto">{errorCampo}</p>}
        {envio.isError && !errorCampo && <Aviso>{mensajeDe(envio.error)}</Aviso>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id={`${id}-nota`} className="max-w-md text-[13px] leading-snug text-texto-suave">
            Nada se envía hasta que confirmes. El precio lo calcula el sistema y se agrega al correo.
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-texto-suave tabular-nums">
              {mensaje.length}/{LARGO_MAXIMO}
            </span>
            {editado && (
              <button type="button" onClick={() => setTexto(null)} className={botonSecundario}>
                <IconoDeshacer size={15} />
                Restaurar
              </button>
            )}
            <button type="submit" disabled={envio.isPending || mensaje.trim().length === 0} className={botonPrincipal}>
              <IconoEnviar size={15} />
              {envio.isPending ? 'Enviando…' : 'Confirmar y enviar'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

/** Después de responder queda la traza de la IA: urgencia, motivo, borrador original y si el asesor lo cambió. */
function PropuestaIA({ solicitud }: { solicitud: DetalleBandeja }) {
  const editada = solicitud.respuestaAsesor !== null && solicitud.respuestaAsesor.trim() !== solicitud.borrador?.trim();
  return (
    <section aria-labelledby="propuesta-ia" className="flex flex-col overflow-hidden rounded-2xl border border-linea">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-superficie px-4 py-2.5">
        <h3 id="propuesta-ia" className="flex items-center gap-2 text-[13px] font-semibold">
          <IconoIA size={15} className="text-senal" />
          Lo que propuso la IA
        </h3>
        <span className="text-xs text-texto-suave">
          {solicitud.iaOrigen === 'gemini' ? 'Gemini' : 'Clasificador de respaldo'}
          {solicitud.iaVersion && ` · instrucciones ${solicitud.iaVersion}`}
        </span>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3.5">
        {solicitud.urgencia && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <EtiquetaUrgencia urgencia={solicitud.urgencia} />
            {solicitud.urgenciaMotivo && <p className="text-[13px] text-texto-suave">{solicitud.urgenciaMotivo}</p>}
          </div>
        )}
        {/* Si salió sin cambios ya está arriba como respuesta enviada; aquí solo se repite cuando difiere. */}
        {(editada || solicitud.respuestaAsesor === null) && (
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-texto-suave">{solicitud.borrador}</p>
        )}
      </div>
      <p className="border-t border-linea px-4 py-2.5 text-[13px] text-texto-suave">
        {solicitud.respuestaAsesor === null
          ? 'No se envió: la solicitud se cerró sin responder.'
          : editada
            ? 'Borrador original: el asesor lo editó antes de enviarlo.'
            : 'La respuesta enviada es este borrador, sin cambios del asesor.'}{' '}
        La IA no pone precios: el precio lo calcula el sistema.
      </p>
    </section>
  );
}

/** Cierre con motivo: ganada descuenta existencias; perdida exige elegir por qué. */
function Cerrar({ solicitud, alGuardar }: { solicitud: DetalleBandeja; alGuardar: (s: DetalleBandeja) => void }) {
  const [paso, setPaso] = useState<'ganada' | 'perdida' | null>(null);
  const [motivo, setMotivo] = useState<MotivoPerdida | null>(null);
  const cierre = useMutation({
    mutationFn: (datos: Cierre) => cerrarSolicitud(solicitud.codigo, datos),
    onSuccess: alGuardar,
  });
  const puedeGanar = solicitud.estado === 'respondida';

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-linea p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-[15px] font-semibold">¿Cómo terminó?</h3>
          <p className="max-w-md text-[13px] leading-snug text-texto-suave">
            {puedeGanar
              ? 'Registra el resultado cuando el cliente decida. Una venta ganada descuenta las unidades de bodega.'
              : 'Para cerrarla como ganada primero hay que responderla. Como perdida se puede cerrar ya.'}
          </p>
        </div>
        {paso === null && (
          <div className="flex gap-2">
            <button type="button" disabled={!puedeGanar} onClick={() => setPaso('ganada')} className={botonSecundario}>
              <IconoGanada size={15} />
              Ganada
            </button>
            <button type="button" onClick={() => setPaso('perdida')} className={botonSecundario}>
              <IconoPerdida size={15} />
              Perdida
            </button>
          </div>
        )}
      </div>

      {cierre.isError && <Aviso>{mensajeDe(cierre.error)}</Aviso>}

      {paso === 'ganada' && (
        <div className="aparecer flex flex-wrap items-center justify-between gap-3 rounded-xl bg-superficie p-4">
          <p className="text-sm">
            Se descuentan <strong className="font-semibold">{unidades(solicitud.cantidad)}</strong> de{' '}
            <span className="font-mono text-[13px]">{solicitud.sku}</span>. Quedan {Math.max(0, solicitud.existencias - solicitud.cantidad)} en bodega.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPaso(null)} className={botonSecundario}>
              Cancelar
            </button>
            <button type="button" disabled={cierre.isPending} onClick={() => cierre.mutate({ resultado: 'ganada' })} className={botonPrincipal}>
              {cierre.isPending ? 'Guardando…' : 'Confirmar venta'}
            </button>
          </div>
        </div>
      )}

      {paso === 'perdida' && (
        <fieldset className="aparecer m-0 flex flex-col gap-3.5 rounded-xl border-0 bg-superficie p-4">
          <legend className="float-left w-full p-0 text-sm font-semibold">¿Por qué se perdió?</legend>
          <Opciones
            className="clear-both"
            nombre={`motivo-${solicitud.codigo}`}
            opciones={MOTIVOS_PERDIDA}
            valor={motivo}
            onElegir={setMotivo}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPaso(null)} className={botonSecundario}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={cierre.isPending || motivo === null}
              onClick={() => motivo && cierre.mutate({ resultado: 'perdida', motivo })}
              className={botonPrincipal}
            >
              {cierre.isPending ? 'Guardando…' : 'Cerrar como perdida'}
            </button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
