import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { mensajeDe, misCotizaciones } from '../api';
import { fechaVigencia, haceCuanto, pesos } from '../formato';
import { Aviso, botonPrincipal, Encabezado, EtiquetaEstado, Esqueleto, Pagina, Vacio } from './piezas';

/** El cliente con cuenta ve sus cotizaciones: las que se hicieron con el correo de su usuario. */
export function MisCotizaciones() {
  const consulta = useQuery({ queryKey: ['mis-cotizaciones'], queryFn: misCotizaciones, refetchInterval: 20_000 });
  const cotizaciones = consulta.data ?? [];

  return (
    <Pagina>
      <Encabezado titulo="Mis cotizaciones" descripcion="Las cotizaciones hechas con el correo de tu cuenta, de la más reciente a la más antigua.">
        <Link href="/" className={botonPrincipal}>
          Cotizar otro repuesto
        </Link>
      </Encabezado>

      {consulta.isPending && <Esqueleto filas={4} />}
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}
      {consulta.isSuccess && cotizaciones.length === 0 && (
        <Vacio titulo="Aún no tienes cotizaciones">
          Busca tu repuesto en el catálogo y cotiza con el correo de tu cuenta. La respuesta aparece aquí.
        </Vacio>
      )}

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {cotizaciones.map((cotizacion) => (
          <li key={cotizacion.codigo} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-linea p-5 transition-colors duration-150 hover:bg-superficie/50">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <EtiquetaEstado estado={cotizacion.estado} />
                <Link
                  href={`/cotizacion/${cotizacion.codigo}`}
                  className="-my-3 inline-flex min-h-6 items-center py-3 font-mono text-xs font-medium underline underline-offset-2 hover:text-texto-suave pointer-coarse:min-h-11"
                >
                  {cotizacion.codigo}
                </Link>
                <span className="text-xs text-texto-suave">· {haceCuanto(cotizacion.creadaEn)}</span>
              </div>
              <p className="text-base leading-snug font-semibold tracking-[-0.01em]">
                {cotizacion.cantidad} × {cotizacion.producto}
              </p>
              <p className="text-sm text-texto-suave">
                {cotizacion.precio
                  ? `Precio vigente hasta el ${fechaVigencia(cotizacion.precio.vigenteHasta)}`
                  : 'Un asesor está revisando disponibilidad y te responde al correo.'}
              </p>
            </div>
            {cotizacion.precio && (
              <div className="flex flex-col items-end gap-0.5">
                <span className="text-xs font-semibold text-texto-suave">Total</span>
                <span className="text-2xl font-bold tracking-[-0.03em] tabular-nums">{pesos(cotizacion.precio.total)}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Pagina>
  );
}
