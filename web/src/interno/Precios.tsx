import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import type { Referencia, Rol } from '@shared/tipos';
import { buscarReferencias, cambiarPrecio, ErrorDeApi, mensajeDe } from '../api';
import { IconoEditar } from '../componentes/iconos';
import { pesos } from '../formato';
import { Aviso, botonPrincipal, botonSecundario, claseCampoInterno, Encabezado } from './piezas';

/**
 * Lista de precios. El botón de editar está a la vista de asesor y gerencia a propósito:
 * quien rechaza al asesor es la API, y aquí se ve su respuesta (control 2).
 */
export function Precios({ rol }: { rol: Rol }) {
  const catalogo = useQuery({ queryKey: ['catalogo'], queryFn: () => buscarReferencias() });
  const [enEdicion, setEnEdicion] = useState<string | null>(null);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-5 pb-16 lg:p-8">
      <Encabezado
        titulo="Precios"
        descripcion={
          rol === 'gerencia'
            ? 'Solo gerencia cambia precios. Cada cambio queda en el registro de auditoría y ninguno puede bajar del margen mínimo.'
            : 'Puedes consultar los precios. Cambiarlos es una operación de gerencia: si lo intentas, la API la rechaza.'
        }
      />

      {catalogo.isPending && <p className="text-sm text-texto-suave">Cargando precios…</p>}
      {catalogo.isError && <Aviso>{mensajeDe(catalogo.error)}</Aviso>}

      <ul className="m-0 flex list-none flex-col p-0">
        {(catalogo.data ?? []).map((referencia) => (
          <li key={referencia.sku} className="border-b border-linea py-3.5 first:border-t">
            {enEdicion === referencia.sku ? (
              <Edicion referencia={referencia} alTerminar={() => setEnEdicion(null)} />
            ) : (
              <div className="flex items-center gap-4">
                <span className="w-16 shrink-0 font-mono text-[13px] text-texto-suave">{referencia.sku}</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{referencia.producto}</span>
                  <span className="text-xs text-texto-suave">
                    {referencia.marca} · {referencia.existencias} en bodega
                  </span>
                </div>
                <span className="text-lg font-bold tracking-[-0.02em] tabular-nums">{pesos(referencia.precioCop)}</span>
                <button
                  type="button"
                  onClick={() => setEnEdicion(referencia.sku)}
                  aria-label={`Cambiar el precio de ${referencia.producto}`}
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-texto-suave transition-[background-color,color,scale] duration-150 hover:bg-elevada hover:text-texto active:scale-95"
                >
                  <IconoEditar size={16} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Edicion({ referencia, alTerminar }: { referencia: Referencia; alTerminar: () => void }) {
  const cliente = useQueryClient();
  const [valor, setValor] = useState(String(referencia.precioCop));
  const cambio = useMutation({
    mutationFn: (precio: number) => cambiarPrecio(referencia.sku, precio),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['catalogo'] });
      alTerminar();
    },
  });
  const errorCampo = cambio.error instanceof ErrorDeApi ? cambio.error.campos.precioCop : undefined;

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    cambio.mutate(Number(valor.replace(/\D/g, '')));
  }

  return (
    <form onSubmit={guardar} className="aparecer flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold">
          <span>
            Nuevo precio de {referencia.producto} <span className="font-mono text-xs font-normal text-texto-suave">{referencia.sku}</span>
          </span>
          <input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="numeric"
            autoFocus
            aria-invalid={Boolean(errorCampo)}
            className={`${claseCampoInterno} max-w-[220px] tabular-nums`}
          />
        </label>
        <button type="submit" disabled={cambio.isPending} className={botonPrincipal}>
          {cambio.isPending ? 'Guardando…' : 'Guardar precio'}
        </button>
        <button type="button" onClick={alTerminar} className={botonSecundario}>
          Cancelar
        </button>
      </div>
      {cambio.isError && (
        <Aviso>
          {mensajeDe(cambio.error)}
          {errorCampo && ` ${errorCampo}`}
        </Aviso>
      )}
    </form>
  );
}
