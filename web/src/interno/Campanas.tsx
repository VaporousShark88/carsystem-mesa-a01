import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { CampanaPanel, OpcionEscenario, PanelCampanas } from '@shared/tipos';
import { mensajeDe, obtenerCampanas } from '../api';
import { IconoCheck, IconoCopiar } from '../componentes/iconos';
import { fechaHora, pesos } from '../formato';
import { Parrilla } from './parrilla';
import { Aviso, botonSecundario, Encabezado, Esqueleto, Etiqueta, Pagina, Resumen } from './piezas';

// Panel de campañas (frente de Marketing). Atribución de punta a punta: lo que el expediente ya
// atribuía más lo que el MVP mide con el código del enlace. Solo gerencia lo consulta.

const veces = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const entero = new Intl.NumberFormat('es-CO');
const unDecimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const roas = (valor: number | null): string => (valor === null ? '—' : `${veces.format(valor)}×`);
const cifra = (valor: number | null): string => (valor === null ? '—' : entero.format(valor));

const claseTabla = 'w-full border-collapse text-left text-sm';
const claseCabecera = 'border-b border-linea bg-superficie text-xs text-texto-suave';
const claseFila = 'border-b border-linea align-top transition-colors duration-150 last:border-b-0 hover:bg-superficie/50';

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

function estadoDe(campana: CampanaPanel, panel: PanelCampanas) {
  if (campana.roas === null) return <Etiqueta>Sin inversión</Etiqueta>;
  if (campana.delMvp && campana.ventas === 0) return <Etiqueta punto>En medición</Etiqueta>;
  if (campana.roas < panel.umbralRoas) {
    return (
      <Etiqueta tono="senal" punto>
        Bajo el umbral
      </Etiqueta>
    );
  }
  if (campana.rentable) {
    return (
      <Etiqueta tono="disponible" punto>
        El margen cubre la inversión
      </Etiqueta>
    );
  }
  return (
    <Etiqueta tono="atencion" punto>
      Vende, pero el margen no la cubre
    </Etiqueta>
  );
}

const ALERTA: Record<NonNullable<CampanaPanel['alerta']>['estado'], string> = {
  enviada: 'Alerta enviada a gerencia',
  fallida: 'Alerta pendiente de reintento',
  sin_webhook: 'Alerta registrada, sin correo configurado',
};

function Rendimiento({ panel }: { panel: PanelCampanas }) {
  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-rendimiento" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[920px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Campaña</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Inversión</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Ventas</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Valor vendido</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">ROAS</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">Costo por venta</th>
            <th scope="col" className="px-5 py-3 font-semibold">Lectura</th>
          </tr>
        </thead>
        <tbody>
          {panel.campanas.map((campana) => {
            const caro = campana.costoPorVentaCop !== null && campana.costoPorVentaCop > panel.costoMaximoPorVentaCop;
            return (
              <tr key={campana.id} className={claseFila}>
                <th scope="row" className="px-5 py-3.5 text-left font-normal">
                  <span className="flex items-baseline gap-2">
                    <span className="font-mono text-[13px] whitespace-nowrap text-texto-suave">{campana.id}</span>
                    <span className="min-w-[16ch] font-semibold">{campana.nombre}</span>
                  </span>
                  <span className="block text-xs text-texto-suave">
                    {campana.canal} · {campana.tipo}
                  </span>
                </th>
                <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">{campana.inversionCop > 0 ? pesos(campana.inversionCop) : '—'}</td>
                <td className="px-4 py-3.5 text-right tabular-nums">
                  {campana.ventas}
                  {campana.mvp.ganadas > 0 && <span className="block text-xs text-texto-suave">{campana.mvp.ganadas} del MVP</span>}
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">{pesos(campana.valorCop)}</td>
                <td className="px-4 py-3.5 text-right text-[15px] font-bold tracking-[-0.01em] whitespace-nowrap tabular-nums">{roas(campana.roas)}</td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                  {campana.costoPorVentaCop === null ? '—' : pesos(campana.costoPorVentaCop)}
                  {caro && <span className="block text-xs font-semibold text-senal-texto">Sobre el máximo</span>}
                </td>
                <td className="px-5 py-3.5">
                  <span className="flex flex-col items-start gap-1.5">
                    {estadoDe(campana, panel)}
                    {campana.alerta && (
                      <span className="text-xs text-texto-suave">
                        {ALERTA[campana.alerta.estado]} · {fechaHora(campana.alerta.enviadaEn)}
                      </span>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Embudo({ campanas }: { campanas: CampanaPanel[] }) {
  return (
    <div tabIndex={0} role="region" aria-labelledby="titulo-embudo" className="overflow-x-auto rounded-2xl border border-linea">
      <table className={`${claseTabla} min-w-[860px]`}>
        <thead>
          <tr className={claseCabecera}>
            <th scope="col" className="px-5 py-3 font-semibold">Campaña</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Alcance</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Clics</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Contactos</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Cotizaciones</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Ventas</th>
            <th scope="col" className="px-5 py-3 text-right font-semibold whitespace-nowrap">Con código en el MVP</th>
          </tr>
        </thead>
        <tbody>
          {campanas.map((campana) => (
            <tr key={campana.id} className={claseFila}>
              <th scope="row" className="px-5 py-3.5 text-left font-normal">
                <span className="font-mono text-[13px] whitespace-nowrap text-texto-suave">{campana.id}</span> <span className="font-semibold">{campana.nombre}</span>
              </th>
              <td className="px-4 py-3.5 text-right tabular-nums">{cifra(campana.embudo.alcance)}</td>
              <td className="px-4 py-3.5 text-right tabular-nums">{cifra(campana.embudo.clics)}</td>
              <td className="px-4 py-3.5 text-right tabular-nums">{cifra(campana.embudo.contactos)}</td>
              <td className="px-4 py-3.5 text-right tabular-nums">{campana.delMvp ? '—' : cifra(campana.embudo.cotizaciones)}</td>
              <td className="px-4 py-3.5 text-right tabular-nums">{campana.delMvp ? '—' : cifra(campana.embudo.ventas)}</td>
              <td className="px-5 py-3.5 text-right whitespace-nowrap tabular-nums">
                {campana.mvp.cotizaciones === 0 ? (
                  <span className="text-texto-suave">Aún sin cotizaciones</span>
                ) : (
                  `${campana.mvp.cotizaciones} cotizadas · ${campana.mvp.respondidas} con precio · ${campana.mvp.ganadas} ganadas`
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Enlaces({ campanas }: { campanas: CampanaPanel[] }) {
  const [copiado, setCopiado] = useState<string | null>(null);
  const enlaces = campanas.flatMap((campana) => campana.enlaces.map((enlace) => ({ ...enlace, campana })));

  async function copiar(codigo: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(codigo);
      window.setTimeout(() => setCopiado((actual) => (actual === codigo ? null : actual)), 2000);
    } catch {
      // Sin permiso para el portapapeles, el enlace sigue visible y se puede seleccionar.
    }
  }

  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 2xl:grid-cols-3">
      {enlaces.map(({ codigo, canal, url, campana }) => (
        <li key={codigo} className="flex items-center gap-3 rounded-2xl border border-linea p-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-mono text-[13px] font-semibold">{codigo}</span>
              <span className="text-texto-suave">
                {canal} · {campana.nombre}
              </span>
            </span>
            <span className="truncate font-mono text-xs text-texto-suave">{url}</span>
          </div>
          <button type="button" onClick={() => copiar(codigo, url)} aria-label={`Copiar el enlace ${codigo}`} className={`${botonSecundario} shrink-0`}>
            {copiado === codigo ? <IconoCheck size={16} /> : <IconoCopiar size={16} />}
            <span aria-live="polite">{copiado === codigo ? 'Copiado' : 'Copiar'}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Opcion({ opcion, recomendada }: { opcion: OpcionEscenario; recomendada: boolean }) {
  return (
    <article className={`flex flex-col gap-4 rounded-2xl border p-5 ${recomendada ? 'border-texto' : 'border-linea'}`}>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-bold tracking-[-0.01em]">{opcion.nombre}</h3>
          {recomendada && (
            <Etiqueta tono="disponible" punto>
              Recomendada
            </Etiqueta>
          )}
        </div>
        <p className="text-[13px] leading-snug text-texto-suave">{opcion.descripcion}</p>
      </div>
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-linea text-xs text-texto-suave">
            <th scope="col" className="py-2 pr-2 font-semibold">Campaña</th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">Inversión</th>
            <th scope="col" className="py-2 pl-2 text-right font-semibold whitespace-nowrap">Venta esperada</th>
          </tr>
        </thead>
        <tbody>
          {opcion.filas.map((fila) => (
            <tr key={fila.id} className="border-b border-linea last:border-b-0">
              <th scope="row" className="py-2 pr-2 text-left font-normal">
                <span className="font-mono text-xs whitespace-nowrap text-texto-suave">{fila.id}</span> {fila.nombre}
              </th>
              <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{pesos(fila.inversionCop)}</td>
              <td className="py-2 pl-2 text-right whitespace-nowrap tabular-nums">
                {fila.ventasEsperadasCop === null ? <span className="text-texto-suave">Por medir</span> : pesos(fila.ventasEsperadasCop)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="m-0 mt-auto flex flex-wrap gap-x-8 gap-y-2 border-t border-linea pt-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-texto-suave">Venta esperada</dt>
          <dd className="m-0 text-[15px] font-bold tabular-nums">{pesos(opcion.ventasEsperadasCop)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-semibold text-texto-suave">ROAS</dt>
          <dd className="m-0 text-[15px] font-bold tabular-nums">{roas(opcion.roas)}</dd>
        </div>
      </dl>
    </article>
  );
}

export function Campanas() {
  const consulta = useQuery({ queryKey: ['campanas'], queryFn: obtenerCampanas, refetchInterval: 30_000 });
  const panel = consulta.data;

  return (
    <Pagina>
      <Encabezado
        titulo="Campañas"
        descripcion="Cuánto vende cada peso invertido. Suma lo que el expediente atribuía a cada campaña y lo que el MVP mide con el código del enlace."
      />

      {consulta.isPending && <Esqueleto filas={5} />}
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}

      {panel && (
        <>
          <Resumen
            datos={[
              { etiqueta: 'ROAS de la pauta', valor: roas(panel.pauta.roas), nota: `${pesos(panel.pauta.valorCop)} vendidos con ${pesos(panel.pauta.inversionCop)}` },
              { etiqueta: 'Costo máximo por venta', valor: pesos(panel.costoMaximoPorVentaCop), nota: 'margen bruto promedio de una venta' },
              { etiqueta: 'ROAS de equilibrio', valor: roas(panel.roasEquilibrio), nota: `con margen de ${unDecimal.format(panel.margenPromedioPct)}\u00a0%` },
              { etiqueta: 'Umbral de alerta', valor: roas(panel.umbralRoas), nota: 'por debajo se avisa a gerencia' },
            ]}
          />

          <Seccion
            id="titulo-rendimiento"
            titulo="Rendimiento por campaña"
            nota={`Una venta no puede costar más de ${pesos(panel.costoMaximoPorVentaCop)}: es lo que deja de margen en promedio. Para que el margen cubra la inversión, la campaña debe recuperar ${roas(panel.roasEquilibrio)} o más.`}
          >
            <Rendimiento panel={panel} />
          </Seccion>

          <Seccion
            id="titulo-embudo"
            titulo="Embudo"
            nota="Del alcance a la venta, con los datos del trimestre. La última columna es lo que el MVP ya midió de punta a punta con el código del enlace. Una raya indica que la plataforma no exportó ese dato."
          >
            <Embudo campanas={panel.campanas} />
          </Seccion>

          <Seccion
            id="titulo-escenario"
            titulo={`Escenario con ${panel.escenario.recortePct} % menos de inversión`}
            nota={`La pauta pasa de ${pesos(panel.escenario.inversionActualCop)} a ${pesos(panel.escenario.inversionNuevaCop)}. Cada campaña se proyecta con el ROAS que tuvo en el trimestre: sirve para comparar opciones, no para prometer ventas.`}
          >
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {panel.escenario.opciones.map((opcion) => (
                <Opcion key={opcion.clave} opcion={opcion} recomendada={opcion.clave === panel.escenario.recomendada} />
              ))}
            </div>
          </Seccion>

          <Seccion
            id="titulo-enlaces"
            titulo="Enlaces con código"
            nota="Cada pieza se publica con su enlace. Quien llega por él queda marcado con el código, y la cotización y la venta se suman a la campaña sin que nadie lo digite."
          >
            <Enlaces campanas={panel.campanas} />
          </Seccion>

          <Seccion
            id="titulo-parrilla"
            titulo="Parrilla de publicaciones del lanzamiento"
            nota="Doce piezas para CMP-06, del 1 al 12 de diciembre, con la nueva imagen. La mezcla de formatos sale de lo que funcionó en el trimestre, y cada pieza lleva su enlace con código para que su resultado aparezca en el embudo."
          >
            <Parrilla />
          </Seccion>
        </>
      )}
    </Pagina>
  );
}
