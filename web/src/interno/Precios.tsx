import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState, type FormEvent } from 'react';
import type { ReferenciaInterna, Rol } from '@shared/tipos';
import { cambiarPrecio, catalogoInterno, ErrorDeApi, mensajeDe } from '../api';
import { IconoEditar } from '../componentes/iconos';
import { fechaCorta, pesos } from '../formato';
import { Aviso, botonIcono, botonPrincipal, botonSecundario, claseCampoInterno, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen } from './piezas';
import { MiniaturaRepuesto } from '../componentes/ImagenRepuesto';

const porcentaje = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const TOPE_MEDIDOR = 50;

const margenDe = (precio: number, costo: number): number => Math.round(((precio - costo) / precio) * 1000) / 10;

/** Medidor de margen: la barra es el margen actual y la marca vertical, el mínimo permitido. */
function Margen({ margenPct, minimoPct }: { margenPct: number; minimoPct: number }) {
  const holgado = margenPct >= minimoPct + 5;
  return (
    <div className="flex items-center gap-3">
      <div
        role="img"
        aria-label={`Margen de ${porcentaje.format(margenPct)} %; el mínimo es ${minimoPct} %`}
        className="relative h-1.5 w-20 rounded-full bg-superficie"
      >
        <div
          className={`h-full rounded-full ${holgado ? 'bg-disponible' : 'bg-atencion'}`}
          style={{ width: `${Math.min(100, (Math.max(0, margenPct) / TOPE_MEDIDOR) * 100)}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-texto"
          style={{ left: `${(minimoPct / TOPE_MEDIDOR) * 100}%` }}
        />
      </div>
      <span className="w-14 text-right text-sm font-semibold tabular-nums">{porcentaje.format(margenPct)} %</span>
    </div>
  );
}

/** Bodega con la misma regla del inventario de gerencia: el punto de reorden y el pedido en camino. */
function Bodega({ referencia }: { referencia: ReferenciaInterna }) {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap">
      <span className={`text-sm font-semibold tabular-nums ${referencia.pedir ? 'text-atencion-texto' : ''}`}>{referencia.existencias}</span>
      <span className="text-xs text-texto-suave">mín. {referencia.stockMinimo}</span>
      {referencia.pedir && <Etiqueta tono="atencion">Por pedir</Etiqueta>}
      {referencia.pedido && (
        <Etiqueta>
          {referencia.pedido.unidades} en camino · {fechaCorta(referencia.pedido.llegaEn)}
        </Etiqueta>
      )}
    </div>
  );
}

/**
 * Lista de precios. El botón de editar está a la vista de asesor y gerencia a propósito:
 * quien rechaza al asesor es la API, y aquí se ve su respuesta (control 2).
 * Costo, piso y margen solo llegan de la API cuando quien consulta es gerencia.
 */
export function Precios({ rol }: { rol: Rol }) {
  const catalogo = useQuery({ queryKey: ['catalogo-interno'], queryFn: catalogoInterno });
  const [enEdicion, setEnEdicion] = useState<string | null>(null);

  const referencias = catalogo.data?.referencias ?? [];
  const minimoPct = catalogo.data?.margenMinimoPct;
  const esGerencia = minimoPct !== undefined;
  const columnas = esGerencia ? 7 : 4;

  const unidades = referencias.reduce((suma, r) => suma + r.existencias, 0);
  const porPedir = referencias.filter((r) => r.pedir).length;
  const enCamino = referencias.filter((r) => r.pedido !== null).length;
  const conMargen = referencias.filter((r) => r.margenPct !== undefined);
  const masAjustada = conMargen.reduce<ReferenciaInterna | null>(
    (menor, r) => (menor === null || (r.margenPct ?? 0) < (menor.margenPct ?? 0) ? r : menor),
    null,
  );
  const margenPromedio = conMargen.length > 0 ? conMargen.reduce((suma, r) => suma + (r.margenPct ?? 0), 0) / conMargen.length : null;

  return (
    <Pagina>
      <Encabezado
        titulo="Precios"
        descripcion={
          rol === 'gerencia'
            ? 'Solo gerencia cambia precios. Cada cambio queda en auditoría y ninguno puede bajar del margen mínimo.'
            : 'Puedes consultar los precios. Cambiarlos es una operación de gerencia: si lo intentas, la API la rechaza.'
        }
      />

      {catalogo.isError && <Aviso>{mensajeDe(catalogo.error)}</Aviso>}
      {catalogo.isPending && <Esqueleto filas={5} />}

      {catalogo.isSuccess && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'Referencias', valor: referencias.length },
              { etiqueta: 'Unidades en bodega', valor: unidades, nota: 'conteo físico' },
              {
                etiqueta: 'Por pedir',
                valor: porPedir,
                nota: enCamino > 0 ? `en su punto de reorden; ${enCamino} en camino` : 'en su punto de reorden o por debajo',
              },
              ...(esGerencia && margenPromedio !== null
                ? [
                    {
                      etiqueta: 'Margen promedio',
                      valor: `${porcentaje.format(margenPromedio)} %`,
                      nota: masAjustada ? `el más ajustado es ${masAjustada.sku}, con ${porcentaje.format(masAjustada.margenPct ?? 0)} %` : undefined,
                    },
                  ]
                : []),
            ]}
          />

          <div tabIndex={0} role="region" aria-label="Lista de precios" className="overflow-x-auto rounded-2xl border border-linea">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
                  <th scope="col" className="px-5 py-3 font-semibold">Referencia</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Bodega</th>
                  {esGerencia && (
                    <>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Costo</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Piso</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Margen</th>
                    </>
                  )}
                  <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Precio de lista</th>
                  <th scope="col" className="w-14 px-3 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {referencias.map((referencia) => (
                  <Fragment key={referencia.sku}>
                    <tr className="border-b border-linea transition-colors duration-150 last:border-b-0 hover:bg-superficie/50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <MiniaturaRepuesto sku={referencia.sku} />
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-semibold">{referencia.producto}</span>
                            <span className="text-xs text-texto-suave">
                              <span className="font-mono">{referencia.sku}</span> · {referencia.marca} · {referencia.categoria}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Bodega referencia={referencia} />
                      </td>
                      {esGerencia && (
                        <>
                          <td className="px-4 py-3.5 text-right text-sm text-texto-suave tabular-nums">{pesos(referencia.costoCop ?? 0)}</td>
                          <td className="px-4 py-3.5 text-right text-sm text-texto-suave tabular-nums">{pesos(referencia.precioMinimoCop ?? 0)}</td>
                          <td className="px-4 py-3.5">
                            <Margen margenPct={referencia.margenPct ?? 0} minimoPct={minimoPct} />
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3.5 text-right text-[15px] font-bold tracking-[-0.01em] tabular-nums">{pesos(referencia.precioCop)}</td>
                      <td className="px-3 py-3.5">
                        <button
                          type="button"
                          onClick={() => setEnEdicion(enEdicion === referencia.sku ? null : referencia.sku)}
                          aria-label={`Cambiar el precio de ${referencia.producto}`}
                          aria-expanded={enEdicion === referencia.sku}
                          className={botonIcono}
                        >
                          <IconoEditar size={16} />
                        </button>
                      </td>
                    </tr>
                    {enEdicion === referencia.sku && (
                      <tr className="border-b border-linea bg-superficie/60 last:border-b-0">
                        <td colSpan={columnas} className="px-5 py-4">
                          <Edicion referencia={referencia} minimoPct={minimoPct} alTerminar={() => setEnEdicion(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {esGerencia && (
            <p className="text-[13px] text-texto-suave">
              La marca vertical del medidor es el margen mínimo ({minimoPct} %). El piso es el precio más bajo que lo conserva.
            </p>
          )}
        </>
      )}
    </Pagina>
  );
}

function Edicion({ referencia, minimoPct, alTerminar }: { referencia: ReferenciaInterna; minimoPct: number | undefined; alTerminar: () => void }) {
  const cliente = useQueryClient();
  const [valor, setValor] = useState(String(referencia.precioCop));
  const nuevo = Number(valor.replace(/\D/g, ''));
  const cambio = useMutation({
    mutationFn: (precio: number) => cambiarPrecio(referencia.sku, precio),
    onSuccess: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: ['catalogo-interno'] }),
        cliente.invalidateQueries({ queryKey: ['auditoria'] }),
      ]);
      alTerminar();
    },
  });
  const errorCampo = cambio.error instanceof ErrorDeApi ? cambio.error.campos.precioCop : undefined;
  // Vista previa del margen para gerencia. La regla que cuenta la aplica la API al guardar.
  const margenNuevo = referencia.costoCop !== undefined && nuevo > 0 ? margenDe(nuevo, referencia.costoCop) : null;

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    cambio.mutate(nuevo);
  }

  return (
    <form onSubmit={guardar} className="aparecer flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Nuevo precio de lista
          <input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="numeric"
            autoFocus
            aria-invalid={Boolean(errorCampo)}
            className={`${claseCampoInterno} w-[200px] tabular-nums`}
          />
        </label>
        {margenNuevo !== null && minimoPct !== undefined && (
          <div className="flex flex-col gap-1.5 pb-2.5">
            <span className="text-xs font-semibold text-texto-suave">Margen con ese precio</span>
            <Margen margenPct={margenNuevo} minimoPct={minimoPct} />
          </div>
        )}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={alTerminar} className={botonSecundario}>
            Cancelar
          </button>
          <button type="submit" disabled={cambio.isPending || nuevo === referencia.precioCop} className={botonPrincipal}>
            {cambio.isPending ? 'Guardando…' : 'Guardar precio'}
          </button>
        </div>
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
