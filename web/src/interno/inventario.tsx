import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'wouter';
import type { Reorden } from '@shared/tipos';
import { ErrorDeApi, mensajeDe, obtenerInventario, pedirAlProveedor, recibirPedido } from '../api';
import { IconoCampana, IconoCamion, IconoCerrar, IconoCheck, IconoFlecha } from '../componentes/iconos';
import { fechaCorta, hoyEnColombia, sumarDias, unidades as textoUnidades } from '../formato';
import { Aviso, botonIcono, botonPrincipal, botonSecundario, claseCampoInterno } from './piezas';

/** Número sobre una insignia: blanco sobre el naranja oscuro, legible en los dos temas. */
export const claseInsignia =
  'flex h-5 min-w-5 items-center justify-center rounded-full bg-insignia px-1.5 text-[11px] leading-none font-bold text-sobre-insignia tabular-nums';

// Inventario y pedidos al proveedor, solo para gerencia. La campana de la barra superior avisa qué
// toca pedir y qué ya debería haber llegado; la tabla de «Cartera e inventario» permite pedir o
// registrar la llegada con otra cantidad. Quien decide que solo gerencia puede hacerlo es la API.

type Movimiento = 'pedido' | 'llegada';

const CLAVE = ['inventario'];

export function useInventario(activo = true) {
  return useQuery({ queryKey: CLAVE, queryFn: obtenerInventario, refetchInterval: 30_000, enabled: activo });
}

/**
 * Lo que pide una acción de gerencia: referencias en su punto de reorden sin pedido y pedidos que ya
 * deberían haber llegado. La campana y el menú lateral leen la misma consulta.
 */
export function useAvisosInventario(activo = true) {
  const consulta = useInventario(activo);
  const filas = consulta.data ?? [];
  const porPedir = filas.filter((fila) => fila.pedir).sort(porUrgencia);
  const enCamino = filas
    .filter((fila) => fila.pedido !== null)
    .sort((a, b) => a.pedido!.llegaEn.localeCompare(b.pedido!.llegaEn) || a.sku.localeCompare(b.sku));
  const avisos = porPedir.length + enCamino.filter((fila) => fila.pedido!.porRecibir).length;
  return { consulta, porPedir, enCamino, avisos };
}

/** Pide al proveedor o registra la llegada. Al terminar se refresca todo lo que muestra existencias. */
function useMovimiento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ tipo, sku, unidades }: { tipo: Movimiento; sku: string; unidades: number }) =>
      tipo === 'pedido' ? pedirAlProveedor(sku, unidades) : recibirPedido(sku, unidades),
    onSuccess: async (referencia) => {
      cliente.setQueryData<Reorden[]>(CLAVE, (filas) => filas?.map((fila) => (fila.sku === referencia.sku ? referencia : fila)));
      await Promise.all(
        ['inventario', 'cartera', 'catalogo-interno', 'auditoria'].map((clave) => cliente.invalidateQueries({ queryKey: [clave] })),
      );
    },
  });
}

/** Del más urgente al más holgado: cuánto le falta o le sobra a cada referencia frente a su punto de reorden. */
export const porUrgencia = (a: Reorden, b: Reorden): number =>
  a.existencias - a.puntoReorden - (b.existencias - b.puntoReorden) || a.sku.localeCompare(b.sku);

function Grupo({ titulo, cantidad, children }: { titulo: string; cantidad: number; children: ReactNode }) {
  return (
    <section className="px-5 pt-3.5">
      <h3 className="flex items-center gap-2 text-xs font-semibold text-texto-suave">
        {titulo}
        <span className="rounded-full bg-superficie px-1.5 text-[11px] tabular-nums">{cantidad}</span>
      </h3>
      {children}
    </section>
  );
}

/**
 * Avisos de inventario en la barra superior de gerencia. Con avisos, el botón se tiñe de señal,
 * lleva el número en una insignia y la campana suena una vez cuando llega uno nuevo. Cada aviso se
 * resuelve con un clic: «Pedir» usa la cantidad sugerida y «Recibir», la que se pidió.
 */
export function AvisosInventario() {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const estado = useRef<HTMLParagraphElement>(null);
  const { consulta, porPedir, enCamino, avisos } = useAvisosInventario();
  const movimiento = useMovimiento();
  const [hecho, setHecho] = useState<string | null>(null);
  const hoy = hoyEnColombia();

  // Cada vez que sube el número (también al entrar con avisos), la campana suena una vez.
  const [timbre, setTimbre] = useState(0);
  const anteriores = useRef(0);
  useEffect(() => {
    if (avisos > anteriores.current) setTimbre((veces) => veces + 1);
    anteriores.current = avisos;
  }, [avisos]);
  const conAvisos = avisos > 0;

  function mover(fila: Reorden, tipo: Movimiento) {
    const cantidad = tipo === 'pedido' ? fila.sugerido : fila.pedido!.unidades;
    setHecho(null);
    movimiento.mutate(
      { tipo, sku: fila.sku, unidades: cantidad },
      {
        onSuccess: (referencia) => {
          setHecho(
            tipo === 'pedido'
              ? `Pedido registrado: ${textoUnidades(cantidad)} de ${fila.producto}. Llega hacia el ${fechaCorta(referencia.pedido!.llegaEn)}.`
              : `Llegada registrada: ${fila.producto} queda con ${referencia.existencias} en bodega.`,
          );
          // El botón que se pulsó desaparece con el aviso: el foco pasa al mensaje de confirmación.
          if (!panel.current?.contains(document.activeElement)) estado.current?.focus();
        },
      },
    );
  }

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        title={conAvisos ? 'Hay referencias por pedir o pedidos por recibir' : 'Inventario al día'}
        className={`-mr-1.5 ml-auto inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border text-[13px] font-semibold whitespace-nowrap transition-[background-color,border-color,color,scale] duration-150 active:scale-[0.97] pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${
          conAvisos
            ? 'border-senal/35 bg-senal-fondo pr-1.5 pl-3 text-senal-texto hover:border-senal/70'
            : 'border-transparent px-3 text-texto-suave hover:bg-superficie hover:text-texto'
        }`}
      >
        <span key={timbre} className={`inline-flex ${timbre > 0 ? 'campanada' : ''}`}>
          <IconoCampana size={18} weight={conAvisos ? 'fill' : 'bold'} />
        </span>
        {/* El nombre del botón sale de lo que se ve: «Inventario 5 avisos» o «Inventario sin avisos». */}
        <span className="sr-only sm:not-sr-only">Inventario</span>
        {conAvisos ? (
          <span className={claseInsignia}>
            {avisos}
            <span className="sr-only">{avisos === 1 ? ' aviso' : ' avisos'}</span>
          </span>
        ) : (
          <span className="sr-only"> sin avisos</span>
        )}
      </button>

      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-titulo`}
        onToggle={(evento) => {
          if (evento.newState === 'closed') {
            setHecho(null);
            movimiento.reset();
          }
        }}
        className="aparecer fixed top-15 right-2 bottom-auto left-auto m-0 max-h-[calc(100dvh-5rem)] w-[min(25rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-linea bg-panel p-0 text-texto shadow-flotante lg:top-17 lg:right-4"
      >
        <div className="flex items-start gap-3 border-b border-linea py-3.5 pr-3 pl-5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id={`${id}-titulo`} className="text-[15px] font-bold tracking-[-0.01em]">
              Inventario
            </h2>
            <p className="text-[13px] leading-snug text-texto-suave">Lo que toca pedir al proveedor y lo que ya debería estar en bodega.</p>
          </div>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Cerrar" className={botonIcono}>
            <IconoCerrar size={16} />
          </button>
        </div>

        <p
          ref={estado}
          tabIndex={-1}
          role="status"
          className={
            hecho
              ? 'aparecer mx-5 mt-3.5 flex items-start gap-2 rounded-xl bg-disponible-fondo px-3 py-2.5 text-[13px] leading-snug font-medium text-disponible-texto outline-none'
              : 'sr-only'
          }
        >
          {hecho && <IconoCheck size={15} className="mt-px shrink-0" />}
          {hecho}
        </p>
        {movimiento.isError && (
          <div className="mx-5 mt-3.5">
            <Aviso>{mensajeDe(movimiento.error)}</Aviso>
          </div>
        )}
        {consulta.isError && (
          <div className="mx-5 mt-3.5">
            <Aviso>{mensajeDe(consulta.error)}</Aviso>
          </div>
        )}

        {consulta.isSuccess && (
          <Grupo titulo="Por pedir" cantidad={porPedir.length}>
            {porPedir.length === 0 ? (
              <p className="py-3 text-sm text-texto-suave">Ninguna referencia está en su punto de reorden.</p>
            ) : (
              <ul>
                {porPedir.map((fila) => (
                  <li key={fila.sku} className="flex items-center gap-3 border-b border-linea py-3 last:border-b-0">
                    <span aria-hidden="true" className="flex w-4 shrink-0 justify-center self-start pt-[7px]">
                      <span className="size-2 rounded-full bg-senal" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-semibold">{fila.producto}</span>
                      <span className="text-xs text-texto-suave tabular-nums">
                        <span className="font-mono">{fila.sku}</span> · quedan {fila.existencias} · reorden en {fila.puntoReorden}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => mover(fila, 'pedido')}
                      disabled={movimiento.isPending}
                      aria-label={`Pedir ${fila.sugerido} de ${fila.producto}`}
                      className={botonSecundario}
                    >
                      Pedir {fila.sugerido}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Grupo>
        )}

        {enCamino.length > 0 && (
          <Grupo titulo="En camino" cantidad={enCamino.length}>
            <ul>
              {enCamino.map((fila) => {
                const pedido = fila.pedido!;
                return (
                  <li key={fila.sku} className="flex items-center gap-3 border-b border-linea py-3 last:border-b-0">
                    <span aria-hidden="true" className="flex w-4 shrink-0 justify-center self-start pt-0.5">
                      <IconoCamion size={16} className={pedido.porRecibir ? 'text-atencion-texto' : 'text-texto-suave'} />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-semibold">{fila.producto}</span>
                      <span className="text-xs text-texto-suave tabular-nums">
                        {textoUnidades(pedido.unidades)} ·{' '}
                        {pedido.porRecibir ? (
                          <span className="font-semibold text-atencion-texto">
                            {pedido.llegaEn === hoy ? 'llega hoy' : `debía llegar el ${fechaCorta(pedido.llegaEn)}`}
                          </span>
                        ) : (
                          `hacia el ${fechaCorta(pedido.llegaEn)}`
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => mover(fila, 'llegada')}
                      disabled={movimiento.isPending}
                      aria-label={`Recibir ${pedido.unidades} de ${fila.producto}`}
                      className={botonSecundario}
                    >
                      Recibir {pedido.unidades}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Grupo>
        )}

        <div className="mt-3.5 border-t border-linea px-5 py-3">
          <Link
            href="/app/cartera#inventario"
            onClick={() => {
              panel.current?.hidePopover();
              // Si la tabla ya está en pantalla, se lleva hasta ella; si no, la página lo hace al cargar.
              requestAnimationFrame(() => document.getElementById('inventario')?.scrollIntoView({ block: 'start' }));
            }}
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold hover:underline pointer-coarse:min-h-11"
          >
            Ver todo el inventario
            <IconoFlecha size={14} />
          </Link>
        </div>
      </div>
    </>
  );
}

/**
 * Formulario de una fila del inventario: pedir con la cantidad que se quiera o registrar cuánto
 * llegó. La API valida las unidades (de 1 a 500) y que solo haya un pedido en camino.
 */
export function FormularioMovimiento({ fila, alTerminar }: { fila: Reorden; alTerminar: () => void }) {
  const tipo: Movimiento = fila.pedido ? 'llegada' : 'pedido';
  const nota = useId();
  const [valor, setValor] = useState(String(fila.pedido ? fila.pedido.unidades : fila.sugerido));
  const cantidad = Number(valor.replace(/\D/g, ''));
  const movimiento = useMovimiento();
  const errorCampo = movimiento.error instanceof ErrorDeApi ? movimiento.error.campos.unidades : undefined;
  const llegada = fechaCorta(sumarDias(hoyEnColombia(), fila.reposicionDias));

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    movimiento.mutate({ tipo, sku: fila.sku, unidades: cantidad }, { onSuccess: alTerminar });
  }

  return (
    <form onSubmit={guardar} className="aparecer flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {tipo === 'pedido' ? 'Unidades a pedir' : 'Unidades que llegaron'}
          <input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="numeric"
            autoFocus
            aria-invalid={Boolean(errorCampo)}
            aria-describedby={nota}
            className={`${claseCampoInterno} w-[140px] tabular-nums`}
          />
        </label>
        <p id={nota} className="max-w-[52ch] pb-2.5 text-[13px] leading-snug text-texto-suave">
          {tipo === 'llegada'
            ? `Se pidieron ${fila.pedido!.unidades}. Lo que llegue se suma a las ${fila.existencias} que hay en bodega.`
            : fila.pedir
              ? `Sugerido: ${fila.sugerido}, para quedar en el punto de reorden más un mes de ventas. Llega hacia el ${llegada}.`
              : `Todavía está por encima de su punto de reorden (${fila.puntoReorden}). Llega hacia el ${llegada}.`}
        </p>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={alTerminar} className={botonSecundario}>
            Cancelar
          </button>
          <button type="submit" disabled={movimiento.isPending || cantidad < 1} className={botonPrincipal}>
            {movimiento.isPending ? 'Guardando…' : tipo === 'pedido' ? 'Registrar pedido' : 'Registrar llegada'}
          </button>
        </div>
      </div>
      {movimiento.isError && (
        <Aviso>
          {mensajeDe(movimiento.error)}
          {errorCampo && ` ${errorCampo}`}
        </Aviso>
      )}
    </form>
  );
}
