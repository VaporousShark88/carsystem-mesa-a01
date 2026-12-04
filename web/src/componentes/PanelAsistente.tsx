import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { LIMITES_ASISTENTE } from '@shared/esquemas';
import type { Referencia, RespuestaAsistente } from '@shared/tipos';
import { ErrorDeApi, preguntarAsistente } from '../api';
import { pesos, unidades } from '../formato';
import { IconoCerrar, IconoEnviar, IconoFlecha, IconoReiniciar } from './iconos';
import { MiniaturaRepuesto } from './ImagenRepuesto';
import { AvatarAsistente } from './Asistente';
import { botonIcono, botonPrincipal, botonSecundario } from './ui';

/*
  Panel del asistente del catálogo. La conversación vive solo en esta pestaña: la API no la guarda y
  en cada pregunta recibe los últimos mensajes. Las tarjetas muestran el precio y las existencias de
  la base; el asistente no cotiza: «Cotizar» abre el formulario de siempre, con la autorización de datos.
*/

type Mensaje =
  | { rol: 'cliente'; texto: string }
  | { rol: 'asistente'; texto: string; respuesta: RespuestaAsistente }
  | { rol: 'error'; texto: string };

const SUGERENCIAS = [
  '¿Qué pastillas le sirven a un Mazda 3 2017?',
  'Necesito batería para mi carro',
  '¿A dónde hacen entregas?',
  '¿Qué garantía tienen los repuestos?',
];

export interface PropsPanel {
  id: string;
  abierto: boolean;
  onCerrar: () => void;
  onCotizar: (referencia: Referencia, cantidad: number) => void;
}

function TarjetaReferencia({ referencia, onCotizar }: { referencia: Referencia; onCotizar: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-linea p-2.5 pr-3">
      <MiniaturaRepuesto sku={referencia.sku} className="size-14" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-sm font-semibold">{referencia.producto}</p>
        <p className="truncate text-xs text-texto-suave">
          <span className="font-mono">{referencia.sku}</span> ·{' '}
          {referencia.existencias > 0 ? `${referencia.existencias} en bodega` : 'por pedir'}
        </p>
        <p className="text-sm font-bold tabular-nums">
          {pesos(referencia.precioCop)} <span className="text-xs font-normal text-texto-suave">de lista</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onCotizar}
        aria-label={`Cotizar ${referencia.producto}`}
        className={`${botonSecundario} min-h-10 shrink-0 px-3.5 text-[13px]`}
      >
        Cotizar
      </button>
    </li>
  );
}

function RespuestaDelAsistente({ respuesta, onCotizar }: { respuesta: RespuestaAsistente; onCotizar: PropsPanel['onCotizar'] }) {
  const propuesta = respuesta.cotizar ? respuesta.referencias.find((r) => r.sku === respuesta.cotizar?.sku) : undefined;
  const otras = respuesta.referencias.filter((r) => r !== propuesta);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] leading-relaxed text-pretty">{respuesta.texto}</p>
      {propuesta && respuesta.cotizar && (
        <div className="flex flex-col gap-3 rounded-2xl bg-superficie p-3.5">
          <div className="flex items-center gap-3">
            <MiniaturaRepuesto sku={propuesta.sku} className="size-12" />
            <div className="flex min-w-0 flex-col">
              <p className="text-sm font-semibold">
                {unidades(respuesta.cotizar.cantidad)} de {propuesta.producto}
              </p>
              <p className="text-xs text-texto-suave">En el formulario escribes tus datos y autorizas su uso.</p>
            </div>
          </div>
          <button type="button" onClick={() => onCotizar(propuesta, respuesta.cotizar!.cantidad)} className={`${botonPrincipal} min-h-11`}>
            Abrir la cotización
            <IconoFlecha size={16} />
          </button>
        </div>
      )}
      {otras.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {otras.map((referencia) => (
            <TarjetaReferencia key={referencia.sku} referencia={referencia} onCotizar={() => onCotizar(referencia, 1)} />
          ))}
        </ul>
      )}
      {respuesta.origen === 'respaldo' && <p className="text-xs text-texto-suave">Respuesta por reglas, sin IA.</p>}
    </div>
  );
}

export default function PanelAsistente({ id, abierto, onCerrar, onCotizar }: PropsPanel) {
  const tituloId = useId();
  const campoId = useId();
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const registro = useRef<HTMLDivElement>(null);
  const control = useRef<AbortController | null>(null);

  useEffect(() => {
    if (abierto) campo.current?.focus();
  }, [abierto]);

  // La conversación baja sola con cada mensaje nuevo.
  useEffect(() => {
    const lista = registro.current;
    if (!lista) return;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    lista.scrollTo({ top: lista.scrollHeight, behavior: reducido ? 'auto' : 'smooth' });
  }, [mensajes, pensando]);

  useEffect(() => () => control.current?.abort(), []);

  async function preguntar(pregunta: string, previos: Mensaje[]) {
    const limpia = pregunta.trim().slice(0, LIMITES_ASISTENTE.caracteres);
    if (!limpia || pensando) return;
    const conPregunta: Mensaje[] = [...previos, { rol: 'cliente', texto: limpia }];
    setMensajes(conPregunta);
    setTexto('');
    setPensando(true);
    control.current = new AbortController();
    // A la API van los últimos mensajes de la conversación, sin los avisos de error.
    const historial = conPregunta
      .filter((mensaje): mensaje is Exclude<Mensaje, { rol: 'error' }> => mensaje.rol !== 'error')
      .map(({ rol, texto: contenido }) => ({ rol, texto: contenido.slice(0, LIMITES_ASISTENTE.caracteres) }))
      .slice(-LIMITES_ASISTENTE.mensajes);
    try {
      const respuesta = await preguntarAsistente(historial, control.current.signal);
      setMensajes((actuales) => [...actuales, { rol: 'asistente', texto: respuesta.texto, respuesta }]);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const aviso = error instanceof ErrorDeApi ? error.message : 'No pude responder. Intenta de nuevo.';
      setMensajes((actuales) => [...actuales, { rol: 'error', texto: aviso }]);
    } finally {
      setPensando(false);
    }
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    void preguntar(texto, mensajes);
  }

  function teclas(evento: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter envía; Mayúscula + Enter hace un salto de línea.
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      void preguntar(texto, mensajes);
    }
  }

  /** Repite la última pregunta después de un error. */
  function reintentar() {
    const indice = mensajes.findLastIndex((mensaje) => mensaje.rol === 'cliente');
    const ultima = mensajes[indice];
    if (ultima) void preguntar(ultima.texto, mensajes.slice(0, indice));
  }

  return (
    <section
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={tituloId}
      hidden={!abierto}
      onKeyDown={(evento) => {
        if (evento.key === 'Escape') {
          evento.stopPropagation();
          onCerrar();
        }
      }}
      className="aparecer fixed inset-0 z-40 flex flex-col overflow-hidden bg-elevada sm:inset-auto sm:right-6 sm:bottom-[92px] sm:h-[min(640px,calc(100dvh-124px))] sm:w-[400px] sm:rounded-[20px] sm:border sm:border-linea sm:shadow-flotante"
    >
      <header className="flex items-center gap-3 border-b border-linea px-4 py-3">
        <span className="avatar-claro">
          <AvatarAsistente tamano={40} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={tituloId} className="text-[15px] leading-tight font-bold tracking-[-0.01em]">
            Asesor virtual de Carsystem
          </h2>
          <p className="flex items-center gap-1.5 truncate text-xs text-texto-suave">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-disponible" />
            En línea las 24 horas · responde con IA
          </p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar el asistente" className={botonIcono}>
          <IconoCerrar size={18} />
        </button>
      </header>

      <div ref={registro} role="log" aria-label="Conversación con el asistente" className="flex flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-4 py-5">
        <div className="flex flex-col gap-3">
          <p className="text-[15px] leading-relaxed text-pretty">
            Hola, soy el asesor virtual de Carsystem. Dime la marca, la línea y el año de tu carro y te digo qué repuesto
            le sirve. También resuelvo dudas de entregas, garantía y cotizaciones. Para cotizar te abro el formulario:
            aquí no necesito tus datos.
          </p>
          {mensajes.length === 0 && (
            <ul aria-label="Preguntas sugeridas" className="m-0 flex list-none flex-wrap gap-2 p-0">
              {SUGERENCIAS.map((sugerencia) => (
                <li key={sugerencia}>
                  <button
                    type="button"
                    onClick={() => void preguntar(sugerencia, mensajes)}
                    className="min-h-10 cursor-pointer rounded-full border border-linea-fuerte px-3.5 py-2 text-left text-[13px] leading-snug font-medium transition-[background-color,scale] duration-150 hover:bg-superficie active:scale-[0.97]"
                  >
                    {sugerencia}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {mensajes.map((mensaje, indice) => {
          if (mensaje.rol === 'cliente') {
            return (
              <p
                key={indice}
                className="ml-auto max-w-[85%] rounded-[18px] rounded-br-md bg-accion px-4 py-2.5 text-[15px] leading-snug whitespace-pre-line text-sobre-accion"
              >
                <span className="sr-only">Tú: </span>
                {mensaje.texto}
              </p>
            );
          }
          if (mensaje.rol === 'error') {
            return (
              <div key={indice} role="alert" className="flex flex-col items-start gap-2.5">
                <p className="text-[15px] leading-relaxed text-atencion-texto">{mensaje.texto}</p>
                {indice === mensajes.length - 1 && (
                  <button type="button" onClick={reintentar} className={`${botonSecundario} min-h-10 text-[13px]`}>
                    <IconoReiniciar size={14} />
                    Intentar de nuevo
                  </button>
                )}
              </div>
            );
          }
          return <RespuestaDelAsistente key={indice} respuesta={mensaje.respuesta} onCotizar={onCotizar} />;
        })}

        {pensando && (
          <p role="status" className="flex items-center gap-1.5 py-1" aria-label="El asistente está escribiendo">
            {[0, 1, 2].map((punto) => (
              <span
                key={punto}
                aria-hidden="true"
                className="size-2 animate-pulse rounded-full bg-texto-suave motion-reduce:animate-none"
                style={{ animationDelay: `${punto * 160}ms` }}
              />
            ))}
          </p>
        )}
      </div>

      <form onSubmit={enviar} className="flex flex-col gap-2 border-t border-linea p-3">
        <div className="flex items-end gap-2">
          <label htmlFor={campoId} className="sr-only">
            Escribe tu pregunta
          </label>
          <textarea
            id={campoId}
            ref={campo}
            rows={1}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={teclas}
            maxLength={LIMITES_ASISTENTE.caracteres}
            placeholder="Escribe tu pregunta…"
            className="max-h-32 min-h-11 w-full resize-none rounded-[22px] border border-borde-campo bg-fondo px-4 py-2.5 text-[15px] leading-snug transition-[border-color] duration-150 [field-sizing:content] placeholder:text-texto-suave hover:border-texto-suave focus:border-texto"
          />
          <button
            type="submit"
            disabled={!texto.trim() || pensando}
            aria-label="Enviar la pregunta"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accion text-sobre-accion transition-[scale,opacity] duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <IconoEnviar size={18} />
          </button>
        </div>
        <p className="px-1 text-[12px] leading-snug text-texto-suave">
          Responde con IA (Gemini) a partir del catálogo. El precio final llega al cotizar. No escribas datos personales.
        </p>
      </form>
    </section>
  );
}
