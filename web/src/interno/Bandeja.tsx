import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { Link, useRoute } from 'wouter';
import type { Cierre } from '@shared/esquemas';
import { MOTIVOS_PERDIDA, type DetalleBandeja, type MotivoPerdida, type SolicitudBandeja } from '@shared/tipos';
import { cerrarSolicitud, detalleBandeja, ErrorDeApi, listarBandeja, mensajeDe, responderSolicitud } from '../api';
import { IconoAtras, IconoEnviar, IconoGanada, IconoIA, IconoPerdida } from '../componentes/iconos';
import { fechaHora, fechaVigencia, haceCuanto, pesos, unidades } from '../formato';
import { Aviso, botonPrincipal, botonSecundario, claseCampoInterno, Etiqueta, EtiquetaEstado, EtiquetaUrgencia, Vacio } from './piezas';

type Vista = 'abiertas' | 'cerradas';

const ACCIONES: Record<string, string> = {
  responder: 'respondió la solicitud',
  cerrar_ganada: 'cerró como ganada',
  cerrar_perdida: 'cerró como perdida',
};

/** Bandeja del asesor: la lista a la izquierda y la solicitud elegida a la derecha. */
export function Bandeja() {
  const [, parametros] = useRoute('/app/bandeja/:codigo');
  const codigo = parametros?.codigo ?? null;
  const [vista, setVista] = useState<Vista>('abiertas');

  // La lista se refresca sola: una solicitud nueva aparece sin recargar la página.
  const lista = useQuery({ queryKey: ['bandeja', vista], queryFn: () => listarBandeja(vista), refetchInterval: 15_000 });
  const solicitudes = lista.data ?? [];
  const pendientes = vista === 'abiertas' ? solicitudes.filter((s) => s.estado === 'pendiente_asesor').length : 0;

  return (
    <div className="lg:grid lg:h-dvh lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)]">
      <section
        aria-label="Solicitudes"
        className={`flex flex-col border-linea lg:h-dvh lg:border-r ${codigo ? 'hidden lg:flex' : 'flex'}`}
      >
        <div className="flex flex-col gap-4 border-b border-linea px-5 pt-6 pb-4">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-2xl leading-tight font-bold tracking-[-0.03em]">Bandeja</h1>
            {pendientes > 0 && (
              <Etiqueta tono="senal">{pendientes === 1 ? '1 espera respuesta' : `${pendientes} esperan respuesta`}</Etiqueta>
            )}
          </div>
          <div role="tablist" aria-label="Qué solicitudes ver" className="flex gap-1 rounded-full bg-elevada p-1">
            {(['abiertas', 'cerradas'] as const).map((opcion) => (
              <button
                key={opcion}
                type="button"
                role="tab"
                aria-selected={vista === opcion}
                onClick={() => setVista(opcion)}
                className={`min-h-9 flex-1 cursor-pointer rounded-full text-sm font-semibold transition-colors duration-150 ${
                  vista === opcion ? 'bg-fondo text-texto' : 'text-texto-suave hover:text-texto'
                }`}
              >
                {opcion === 'abiertas' ? 'Abiertas' : 'Cerradas'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {lista.isPending && <p className="p-3 text-sm text-texto-suave">Cargando solicitudes…</p>}
          {lista.isError && <Aviso>{mensajeDe(lista.error)}</Aviso>}
          {lista.isSuccess && solicitudes.length === 0 && (
            <Vacio titulo={vista === 'abiertas' ? 'No hay solicitudes abiertas' : 'Aún no hay cotizaciones cerradas'}>
              {vista === 'abiertas'
                ? 'Cuando un cliente cotice desde el catálogo, la solicitud aparece aquí en segundos.'
                : 'Las cotizaciones que cierres como ganadas o perdidas quedan en esta lista.'}
            </Vacio>
          )}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {solicitudes.map((solicitud) => (
              <FilaSolicitud key={solicitud.codigo} solicitud={solicitud} activa={solicitud.codigo === codigo} />
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Detalle de la solicitud" className={`lg:h-dvh lg:overflow-y-auto ${codigo ? 'block' : 'hidden lg:block'}`}>
        {codigo ? (
          <Detalle key={codigo} codigo={codigo} />
        ) : (
          <div className="flex h-full items-center justify-center p-10">
            <p className="max-w-xs text-center text-sm text-texto-suave">
              Elige una solicitud de la lista para ver el pedido, el borrador de la IA y cerrarla.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function FilaSolicitud({ solicitud, activa }: { solicitud: SolicitudBandeja; activa: boolean }) {
  return (
    <li>
      <Link
        href={`/app/bandeja/${solicitud.codigo}`}
        aria-current={activa ? 'true' : undefined}
        className={`flex flex-col gap-2 rounded-2xl border p-4 transition-colors duration-150 ${
          activa ? 'border-linea-fuerte bg-elevada' : 'border-transparent hover:bg-superficie'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="text-[15px] leading-snug font-semibold">{solicitud.nombre}</span>
          <span className="shrink-0 text-xs text-texto-suave">{haceCuanto(solicitud.creadaEn)}</span>
        </div>
        <p className="text-sm text-texto-suave">
          {solicitud.cantidad} × {solicitud.producto}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <EtiquetaEstado estado={solicitud.estado} />
          {solicitud.estado === 'pendiente_asesor' && solicitud.urgencia && <EtiquetaUrgencia urgencia={solicitud.urgencia} />}
          <span className="ml-auto font-mono text-xs text-texto-suave">{solicitud.codigo}</span>
        </div>
      </Link>
    </li>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-semibold text-texto-suave">{etiqueta}</dt>
      <dd className="m-0 text-sm font-medium">{children}</dd>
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

  if (detalle.isPending) return <p className="p-8 text-sm text-texto-suave">Cargando la solicitud…</p>;
  if (detalle.isError) {
    return (
      <div className="flex flex-col gap-4 p-6 lg:p-8">
        <Aviso>{mensajeDe(detalle.error)}</Aviso>
        <Link href="/app/bandeja" className={`${botonSecundario} self-start`}>
          Volver a la bandeja
        </Link>
      </div>
    );
  }

  const s = detalle.data;
  const abierta = s.estado === 'pendiente_asesor' || s.estado === 'respondida';

  return (
    <article className="aparecer mx-auto flex max-w-3xl flex-col gap-6 p-5 pb-16 lg:p-8">
      <Link
        href="/app/bandeja"
        className="-ml-2 inline-flex min-h-10 items-center gap-2 self-start rounded-full px-2 text-sm font-semibold text-texto-suave hover:text-texto lg:hidden"
      >
        <IconoAtras size={16} />
        Bandeja
      </Link>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <EtiquetaEstado estado={s.estado} />
          {s.urgencia && s.estado === 'pendiente_asesor' && <EtiquetaUrgencia urgencia={s.urgencia} />}
          <Etiqueta>{s.rama === 'automatica' ? 'Respuesta automática' : 'Atendida por asesor'}</Etiqueta>
          <span className="ml-auto font-mono text-[13px] text-texto-suave">{s.codigo}</span>
        </div>
        <h2 className="text-[28px] leading-[1.1] font-bold tracking-[-0.035em]">
          {s.cantidad} × {s.producto}
        </h2>
        <p className="text-sm text-texto-suave">
          {s.nombre} · recibida {haceCuanto(s.creadaEn)}
        </p>
      </header>

      <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl bg-superficie p-5 sm:grid-cols-3">
        <Dato etiqueta="Cliente">{s.tipoCliente}</Dato>
        <Dato etiqueta="Correo">
          <span className="break-all">{s.correo}</span>
        </Dato>
        <Dato etiqueta="Llegó por">
          {s.canal}
          {s.campana && <span className="ml-1.5 font-mono text-xs text-texto-suave">{s.campana}</span>}
        </Dato>
        <Dato etiqueta="Referencia">
          <span className="font-mono text-[13px]">{s.sku}</span>
        </Dato>
        <Dato etiqueta="En bodega">
          <span className={s.existencias < s.cantidad ? 'text-atencion-texto' : 'text-disponible-texto'}>
            {unidades(s.existencias)}
          </span>
          <span className="text-texto-suave"> · reposición en {s.reposicionDias} días</span>
        </Dato>
        <Dato etiqueta="Vehículo">{s.vehiculo ?? 'No indicado'}</Dato>
      </dl>

      {s.mensaje && (
        <blockquote className="m-0 border-l-2 border-linea-fuerte pl-4 text-[15px] leading-relaxed text-texto-suave">
          «{s.mensaje}»
        </blockquote>
      )}

      {s.precio && (
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-linea p-5">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-texto-suave">Total cotizado</span>
            <span className="text-[32px] leading-none font-bold tracking-[-0.04em] tabular-nums">{pesos(s.precio.total)}</span>
          </div>
          <p className="text-sm text-texto-suave">
            {pesos(s.precio.unitario)} por unidad
            {s.precio.reglas.length > 0 && ` · ${s.precio.reglas.map((r) => `${r.nombre} −${r.descuentoPct} %`).join(' · ')}`}
            <br />
            Vigente hasta el {fechaVigencia(s.precio.vigenteHasta)}
          </p>
        </div>
      )}

      {s.estado === 'pendiente_asesor' && <Responder solicitud={s} alGuardar={alGuardar} />}

      {s.respuestaAsesor && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Respuesta enviada al cliente</h3>
          <p className="rounded-2xl bg-superficie p-4 text-[15px] leading-relaxed whitespace-pre-wrap">{s.respuestaAsesor}</p>
        </div>
      )}

      {abierta && <Cerrar solicitud={s} alGuardar={alGuardar} />}

      {s.estado === 'perdida' && s.motivoPerdida && (
        <p className="text-sm text-texto-suave">
          Motivo de la pérdida: <strong className="font-semibold text-texto">{s.motivoPerdida}</strong>
        </p>
      )}

      {s.historial.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-linea pt-6">
          <h3 className="text-sm font-semibold">Registro de cambios</h3>
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
            {s.historial.map((evento) => (
              <li key={evento.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-mono text-xs text-texto-suave">{fechaHora(evento.ocurridoEn)}</span>
                <span>
                  <strong className="font-semibold">{evento.usuario}</strong> {ACCIONES[evento.accion] ?? evento.accion}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}

/** El asesor parte del borrador de la IA, lo edita y confirma. Sin esa confirmación nada sale al cliente. */
function Responder({ solicitud, alGuardar }: { solicitud: DetalleBandeja; alGuardar: (s: DetalleBandeja) => void }) {
  const id = useId();
  const [texto, setTexto] = useState<string | null>(null);
  const mensaje = texto ?? solicitud.borrador ?? '';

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
      className="flex flex-col gap-3 rounded-2xl border border-linea-fuerte p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${id}-respuesta`} className="flex items-center gap-2 text-sm font-semibold">
          <IconoIA size={16} className="text-senal" />
          Borrador de la IA
        </label>
        {solicitud.iaOrigen && (
          <Etiqueta>
            {solicitud.iaOrigen === 'gemini' ? 'Gemini' : 'Clasificador de respaldo'} · instrucciones {solicitud.iaVersion}
          </Etiqueta>
        )}
      </div>

      {solicitud.urgenciaMotivo && <p className="text-sm text-texto-suave">Urgencia: {solicitud.urgenciaMotivo}</p>}

      {solicitud.borrador === null && texto === null ? (
        <p role="status" className="rounded-campo bg-superficie p-4 text-sm text-texto-suave">
          La IA está preparando el borrador…
        </p>
      ) : (
        <textarea
          id={`${id}-respuesta`}
          value={mensaje}
          onChange={(e) => setTexto(e.target.value)}
          rows={7}
          maxLength={1200}
          aria-invalid={Boolean(errorCampo)}
          className={`${claseCampoInterno} resize-y py-3 leading-relaxed`}
        />
      )}
      {errorCampo && <p className="text-[13px] font-medium text-senal-texto">{errorCampo}</p>}
      {envio.isError && !errorCampo && <Aviso>{mensajeDe(envio.error)}</Aviso>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-sm text-[13px] leading-snug text-texto-suave">
          No se envía nada hasta que confirmes. El precio lo calcula el sistema con las reglas vigentes y se agrega al correo.
        </p>
        <button type="submit" disabled={envio.isPending || mensaje.trim().length === 0} className={botonPrincipal}>
          <IconoEnviar size={16} />
          {envio.isPending ? 'Enviando…' : 'Confirmar y enviar'}
        </button>
      </div>
    </form>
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
    <div className="flex flex-col gap-4 border-t border-linea pt-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">Cerrar la cotización</h3>
        <p className="text-sm text-texto-suave">
          {puedeGanar
            ? 'Cuando el cliente decida, registra el resultado. Una venta ganada descuenta las unidades de bodega.'
            : 'Para cerrarla como ganada primero hay que responderla con precio. Como perdida se puede cerrar ya.'}
        </p>
      </div>

      {cierre.isError && <Aviso>{mensajeDe(cierre.error)}</Aviso>}

      {paso === null && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!puedeGanar} onClick={() => setPaso('ganada')} className={botonSecundario}>
            <IconoGanada size={16} />
            Ganada
          </button>
          <button type="button" onClick={() => setPaso('perdida')} className={botonSecundario}>
            <IconoPerdida size={16} />
            Perdida
          </button>
        </div>
      )}

      {paso === 'ganada' && (
        <div className="aparecer flex flex-col gap-3 rounded-2xl bg-superficie p-4">
          <p className="text-sm">
            Se descontarán <strong className="font-semibold">{unidades(solicitud.cantidad)}</strong> de {solicitud.sku}. En bodega hay{' '}
            {solicitud.existencias}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={cierre.isPending} onClick={() => cierre.mutate({ resultado: 'ganada' })} className={botonPrincipal}>
              {cierre.isPending ? 'Guardando…' : 'Confirmar venta'}
            </button>
            <button type="button" onClick={() => setPaso(null)} className={botonSecundario}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {paso === 'perdida' && (
        <fieldset className="aparecer m-0 flex flex-col gap-3 rounded-2xl border-0 bg-superficie p-4">
          <legend className="float-left mb-1 w-full p-0 text-sm font-semibold">¿Por qué se perdió?</legend>
          <div className="clear-both flex flex-wrap gap-1.5">
            {MOTIVOS_PERDIDA.map((opcion) => (
              <label key={opcion} className="cursor-pointer">
                <input
                  type="radio"
                  name={`motivo-${solicitud.codigo}`}
                  className="peer sr-only"
                  checked={motivo === opcion}
                  onChange={() => setMotivo(opcion)}
                />
                <span className="flex min-h-9 items-center rounded-full border border-linea-fuerte px-3.5 text-sm font-medium transition-colors duration-150 peer-checked:border-texto peer-checked:bg-texto peer-checked:font-semibold peer-checked:text-fondo peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-senal hover:border-texto-suave">
                  {opcion}
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={cierre.isPending || motivo === null}
              onClick={() => motivo && cierre.mutate({ resultado: 'perdida', motivo })}
              className={botonPrincipal}
            >
              {cierre.isPending ? 'Guardando…' : 'Cerrar como perdida'}
            </button>
            <button type="button" onClick={() => setPaso(null)} className={botonSecundario}>
              Cancelar
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
