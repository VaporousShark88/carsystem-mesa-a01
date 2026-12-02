import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Cartera as DatosCartera, Reorden, SegmentoRfm } from '@shared/tipos';
import { mensajeDe, obtenerCartera } from '../api';
import { pesos } from '../formato';
import { Aviso, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen } from './piezas';

// Cartera e inventario (frente de E-Commerce): puntaje RFM, la regla comercial de cada segmento
// y el punto de reorden. Solo gerencia lo consulta: trae nombres de clientes y descuentos máximos.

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

function Seccion({ id, titulo, nota, children }: { id: string; titulo: string; nota: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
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

function Inventario({ reorden }: { reorden: Reorden[] }) {
  // Primero lo que hay que pedir, y dentro de eso lo que menos cobertura tiene.
  const filas = [...reorden].sort((a, b) => Number(b.pedir) - Number(a.pedir) || (a.diasCobertura ?? 9999) - (b.diasCobertura ?? 9999));
  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-reorden" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[900px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Referencia</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Existencias</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Punto de reorden</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Vendidas jul–sep</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Reposición</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Cobertura</th>
            <th scope="col" className="px-5 py-3 font-semibold">Estado</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={fila.sku} className={claseFila}>
              <th scope="row" className="px-5 py-3 text-left font-normal">
                <span className="font-mono text-[13px] whitespace-nowrap text-texto-suave">{fila.sku}</span> <span className="font-semibold">{fila.producto}</span>
              </th>
              <td className="px-4 py-3 text-right text-[15px] font-bold tabular-nums">{fila.existencias}</td>
              <td className="px-4 py-3 text-right tabular-nums">
                {fila.puntoReorden}
                <span className="block text-xs text-texto-suave">mínimo {fila.stockMinimo}</span>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{fila.vendidasTrimestre}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{fila.reposicionDias} días</td>
              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{fila.diasCobertura === null ? '—' : `${fila.diasCobertura} días`}</td>
              <td className="px-5 py-3">
                {fila.pedir ? (
                  <Etiqueta tono="senal" punto>
                    Pedir ahora
                  </Etiqueta>
                ) : (
                  <Etiqueta tono="disponible" punto>
                    Suficiente
                  </Etiqueta>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Cartera() {
  const consulta = useQuery({ queryKey: ['cartera'], queryFn: obtenerCartera, refetchInterval: 30_000 });
  const datos = consulta.data;
  const total = datos?.cartera.clientes.reduce((suma, cliente) => suma + cliente.montoCop, 0) ?? 0;
  const porPedir = datos?.reorden.filter((fila) => fila.pedir).length ?? 0;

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
              { etiqueta: 'Referencias por pedir', valor: porPedir, nota: `de ${datos.reorden.length}` },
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
            titulo="Punto de reorden"
            nota="Es el stock mínimo más lo que se vende mientras llega el pedido, al ritmo del trimestre. Si las existencias están en ese punto o por debajo, toca pedir."
          >
            <Inventario reorden={datos.reorden} />
          </Seccion>
        </>
      )}
    </Pagina>
  );
}
