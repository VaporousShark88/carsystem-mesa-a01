import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import type { Cartera as DatosCartera, Reorden, SegmentoRfm } from '@shared/tipos';
import { mensajeDe, obtenerCartera } from '../api';
import { fechaCorta, pesos } from '../formato';
import { FormularioMovimiento, porUrgencia, useInventario } from './inventario';
import { Aviso, botonSecundario, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen } from './piezas';
import { MiniaturaRepuesto } from '../componentes/ImagenRepuesto';

// Cartera e inventario (frente de E-Commerce): puntaje RFM, la regla comercial de cada segmento,
// el punto de reorden y los pedidos al proveedor. Solo gerencia lo consulta: trae nombres de
// clientes y descuentos máximos, y solo gerencia pide y registra llegadas.

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const NB = ' ';
const pct = (valor: number): string => `${numero.format(valor)}${NB}%`;

const claseTabla = 'w-full border-collapse text-left text-sm';
const claseCabecera = 'border-b border-linea bg-superficie text-xs text-texto-suave';
const claseFila = 'border-b border-linea align-top transition-colors duration-150 last:border-b-0 hover:bg-superficie/50';

const TONO_SEGMENTO: Record<SegmentoRfm, 'disponible' | 'neutro' | 'atencion' | 'senal'> = {
  Campeones: 'disponible',
  Leales: 'neutro',
  'En desarrollo': 'atencion',
  'En riesgo': 'senal',
};

function Seccion({ id, ancla, titulo, nota, children }: { id: string; ancla?: string; titulo: string; nota: string; children: ReactNode }) {
  return (
    <section id={ancla} aria-labelledby={id} className="flex scroll-mt-4 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-xl font-bold tracking-[-0.02em]">
          {titulo}
        </h2>
        <p className="max-w-3xl text-sm leading-snug text-texto-suave">{nota}</p>
      </div>
      {children}
    </section>
  );
}

/** Barra de participación: una sola serie, con el valor escrito al lado. */
function Participacion({ valor }: { valor: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden="true" className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-superficie">
        <span className="block h-full rounded-full bg-dato" style={{ width: `${Math.min(100, valor)}%` }} />
      </span>
      <span className="whitespace-nowrap tabular-nums">{pct(valor)}</span>
    </span>
  );
}

function Segmentos({ cartera }: { cartera: DatosCartera }) {
  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-segmentos" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[900px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Segmento</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Clientes</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Compras del trimestre</th>
            <th scope="col" className="px-4 py-3 font-semibold">Participación</th>
            <th scope="col" className="w-[34%] px-4 py-3 font-semibold">Regla comercial</th>
            <th scope="col" className="px-5 py-3 text-right font-semibold whitespace-nowrap">Descuento máximo</th>
          </tr>
        </thead>
        <tbody>
          {cartera.segmentos.map((segmento) => (
            <tr key={segmento.segmento} className={claseFila}>
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                <Etiqueta tono={TONO_SEGMENTO[segmento.segmento]} punto>
                  {segmento.segmento}
                </Etiqueta>
                <span className="mt-1.5 block max-w-[30ch] text-xs leading-snug text-texto-suave">{segmento.descripcion}</span>
              </th>
              <td className="px-4 py-3.5 text-right tabular-nums">{segmento.clientes}</td>
              <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap tabular-nums">{pesos(segmento.montoCop)}</td>
              <td className="px-4 py-3.5">
                <Participacion valor={segmento.participacionPct} />
              </td>
              <td className="px-4 py-3.5 leading-snug">{segmento.accion}</td>
              <td className="px-5 py-3.5 text-right whitespace-nowrap tabular-nums">
                {segmento.descuentoMaxPct > 0 ? pct(segmento.descuentoMaxPct) : <span className="text-texto-suave">Sin descuento</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Clientes({ cartera }: { cartera: DatosCartera }) {
  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-clientes" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[860px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Cliente</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Última compra</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Compras</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Monto</th>
            <th scope="col" className="px-4 py-3 text-center font-semibold">
              <abbr title="Recencia, frecuencia y monto, de 1 a 3" className="no-underline">
                R · F · M
              </abbr>
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Puntaje</th>
            <th scope="col" className="px-5 py-3 font-semibold">Segmento</th>
          </tr>
        </thead>
        <tbody>
          {cartera.clientes.map((cliente) => (
            <tr key={cliente.id} className={claseFila}>
              <th scope="row" className="px-5 py-3 text-left font-normal">
                <span className="font-semibold">{cliente.nombre}</span>
                <span className="block text-xs text-texto-suave">
                  <span className="font-mono">{cliente.id}</span> · {cliente.tipo}
                </span>
              </th>
              <td className="px-4 py-3 text-right whitespace-nowrap text-texto-suave tabular-nums">
                hace {cliente.recenciaDias === 1 ? '1 día' : `${cliente.recenciaDias} días`}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{cliente.frecuencia}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{pesos(cliente.montoCop)}</td>
              <td className="px-4 py-3 text-center font-mono text-[13px] whitespace-nowrap">
                {cliente.r} · {cliente.f} · {cliente.m}
              </td>
              <td className="px-4 py-3 text-right text-[15px] font-bold tabular-nums">{cliente.puntaje}</td>
              <td className="px-5 py-3">
                <Etiqueta tono={TONO_SEGMENTO[cliente.segmento]}>{cliente.segmento}</Etiqueta>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Estado({ fila }: { fila: Reorden }) {
  if (fila.pedido) {
    return (
      <div className="flex flex-col items-start gap-1">
        <Etiqueta tono={fila.pedido.porRecibir ? 'atencion' : 'neutro'} punto>
          {fila.pedido.porRecibir ? 'Por recibir' : 'En camino'}
        </Etiqueta>
        <span className="text-xs whitespace-nowrap text-texto-suave tabular-nums">
          {fila.pedido.unidades} · hacia el {fechaCorta(fila.pedido.llegaEn)}
        </span>
      </div>
    );
  }
  if (fila.pedir) {
    return (
      <div className="flex flex-col items-start gap-1">
        <Etiqueta tono="senal" punto>
          Pedir ahora
        </Etiqueta>
        <span className="text-xs whitespace-nowrap text-texto-suave tabular-nums">sugerido {fila.sugerido}</span>
      </div>
    );
  }
  return (
    <Etiqueta tono="disponible" punto>
      Suficiente
    </Etiqueta>
  );
}

function Inventario({ reorden }: { reorden: Reorden[] }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  // Primero lo más urgente. Pedir no cambia el orden; una llegada baja la fila porque sube la bodega.
  const filas = [...reorden].sort(porUrgencia);

  function cerrar(sku: string) {
    setAbierta(null);
    requestAnimationFrame(() => document.getElementById(`accion-${sku}`)?.focus());
  }

  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-reorden" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[1000px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Referencia</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Existencias</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Punto de reorden</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Vendidas jul–sep</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Reposición</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Cobertura</th>
            <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
            <th scope="col" className="px-5 py-3 text-right font-semibold">Proveedor</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <Fragment key={fila.sku}>
              <tr className={claseFila}>
                <th scope="row" className="min-w-[15rem] px-5 py-3 text-left font-normal">
                  <span className="flex items-center gap-3">
                    <MiniaturaRepuesto sku={fila.sku} />
                    <span>
                      <span className="block font-semibold">{fila.producto}</span>
                      <span className="font-mono text-xs text-texto-suave">{fila.sku}</span>
                    </span>
                  </span>
                </th>
                <td className="px-4 py-3 text-right text-[15px] font-bold tabular-nums">{fila.existencias}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {fila.puntoReorden}
                  <span className="block text-xs text-texto-suave">mínimo {fila.stockMinimo}</span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{fila.vendidasTrimestre}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{fila.reposicionDias} días</td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{fila.diasCobertura === null ? '—' : `${fila.diasCobertura} días`}</td>
                <td className="px-4 py-3">
                  <Estado fila={fila} />
                </td>
                <td className="px-5 py-2.5 text-right">
                  <button
                    id={`accion-${fila.sku}`}
                    type="button"
                    onClick={() => setAbierta(abierta === fila.sku ? null : fila.sku)}
                    aria-expanded={abierta === fila.sku}
                    aria-label={fila.pedido ? `Recibir el pedido de ${fila.producto}` : `Pedir ${fila.producto}`}
                    className={botonSecundario}
                  >
                    {fila.pedido ? 'Recibir' : 'Pedir'}
                  </button>
                </td>
              </tr>
              {abierta === fila.sku && (
                <tr className="border-b border-linea bg-superficie/60 last:border-b-0">
                  <td colSpan={8} className="px-5 py-4">
                    <FormularioMovimiento fila={fila} alTerminar={() => cerrar(fila.sku)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Cartera() {
  const consulta = useQuery({ queryKey: ['cartera'], queryFn: obtenerCartera, refetchInterval: 30_000 });
  // El inventario es la misma consulta de la campana: un pedido hecho allí se ve aquí al instante.
  const inventario = useInventario();
  const datos = consulta.data;
  const reorden = inventario.data ?? datos?.reorden ?? [];
  const total = datos?.cartera.clientes.reduce((suma, cliente) => suma + cliente.montoCop, 0) ?? 0;
  const porPedir = reorden.filter((fila) => fila.pedir).length;
  const enCamino = reorden.filter((fila) => fila.pedido !== null).length;

  // La campana enlaza a «#inventario»: al cargar, la página baja hasta la tabla.
  const listo = Boolean(datos);
  useEffect(() => {
    if (listo && window.location.hash === '#inventario') document.getElementById('inventario')?.scrollIntoView({ block: 'start' });
  }, [listo]);

  return (
    <Pagina>
      <Encabezado
        titulo="Cartera e inventario"
        descripcion="A quién cuidar, a quién recuperar y qué pedir al proveedor. El puntaje RFM sale de las ventas del trimestre, con corte al 30 de septiembre de 2026."
      />

      {consulta.isPending && <Esqueleto filas={5} />}
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}

      {datos && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'Clientes con compras', valor: datos.cartera.clientes.length, nota: `${pesos(total)} en el trimestre` },
              ...datos.cartera.porTipo.map((tipo) => ({
                etiqueta: tipo.tipo === 'Taller' ? 'Talleres' : 'Particulares',
                valor: pct(tipo.participacionPct),
                nota: `${pesos(tipo.montoCop)} · compra promedio ${pesos(tipo.ticketCop)}`,
              })),
              { etiqueta: 'Referencias por pedir', valor: porPedir, nota: enCamino > 0 ? `${enCamino} en camino` : `de ${reorden.length}` },
            ]}
          />

          <Seccion
            id="titulo-segmentos"
            titulo="Regla por segmento"
            nota={`Cada segmento tiene una acción y un tope de descuento. Ningún precio baja del margen mínimo de ${pct(datos.cartera.margenMinimoPct)}: lo hace cumplir la API, no esta pantalla.`}
          >
            <Segmentos cartera={datos.cartera} />
          </Seccion>

          <Seccion
            id="titulo-clientes"
            titulo="Puntaje de cada cliente"
            nota="Recencia, frecuencia y monto se califican de 1 a 3 por terciles de la propia cartera; el puntaje es la suma. El archivo se regenera con npm run rfm:generar."
          >
            <Clientes cartera={datos.cartera} />
          </Seccion>

          <Seccion
            id="titulo-reorden"
            ancla="inventario"
            titulo="Inventario y pedidos"
            nota="El punto de reorden es el stock mínimo más lo que se vende mientras llega el pedido, al ritmo del trimestre. En ese punto o por debajo toca pedir, y el sugerido deja la bodega en el punto de reorden más un mes de ventas. Solo gerencia pide y registra llegadas, y cada paso queda en auditoría."
          >
            <Inventario reorden={reorden} />
          </Seccion>
        </>
      )}
    </Pagina>
  );
}
