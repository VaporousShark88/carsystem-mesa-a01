import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { EventoAuditoria } from '@shared/tipos';
import { mensajeDe, obtenerAuditoria, obtenerResultados } from '../api';
import { fechaCorta, fechaHora, pesos, unidades } from '../formato';
import { Aviso, Encabezado, Esqueleto, Pagina, Segmentado, Vacio } from './piezas';
import { CierresResultados, ComparacionResultados } from './resultados';

const ACCIONES: Record<string, string> = {
  responder: 'Respondió la solicitud',
  cerrar_ganada: 'Cerró como ganada',
  cerrar_perdida: 'Cerró como perdida',
  cambiar_precio: 'Cambió el precio',
  pedir_reposicion: 'Pidió al proveedor',
  recibir_pedido: 'Registró la llegada a bodega',
  seguimiento_recordatorio: 'Envió el recordatorio',
  seguimiento_oferta: 'Envió la oferta por precio',
  seguimiento_encuesta: 'Envió la encuesta',
  baja_seguimiento: 'Se dio de baja del seguimiento',
  aceptar_oferta: 'Aceptó la oferta',
};

const ESTADOS: Record<string, string> = {
  pendiente_asesor: 'espera respuesta',
  respondida: 'respondida',
  ganada: 'ganada',
  perdida: 'perdida',
};

/** Resume el antes y el después de un evento en una frase legible. */
function cambio(evento: EventoAuditoria): string {
  const antes = evento.antes ?? {};
  const despues = evento.despues ?? {};
  const partes: string[] = [];
  if (typeof antes.precioCop === 'number' && typeof despues.precioCop === 'number') {
    partes.push(`${pesos(antes.precioCop)} → ${pesos(despues.precioCop)}`);
  }
  if (typeof antes.estado === 'string' && typeof despues.estado === 'string') {
    partes.push(`${ESTADOS[antes.estado] ?? antes.estado} → ${ESTADOS[despues.estado] ?? despues.estado}`);
  }
  if (typeof antes.existencias === 'number' && typeof despues.existencias === 'number' && antes.existencias !== despues.existencias) {
    partes.push(`bodega ${antes.existencias} → ${despues.existencias}`);
  }
  if (typeof despues.recibidas === 'number') {
    partes.push(typeof despues.pedido === 'number' ? `llegaron ${despues.recibidas} de ${despues.pedido}` : `llegaron ${despues.recibidas}`);
  } else if (typeof despues.pedido === 'number') {
    partes.push(unidades(despues.pedido));
  }
  if (typeof despues.llegaEn === 'string') partes.push(`llega hacia el ${fechaCorta(despues.llegaEn)}`);
  if (typeof despues.motivo === 'string') partes.push(`motivo: ${despues.motivo}`);
  if (typeof despues.version === 'string') partes.push(`versión ${despues.version}`);
  if (typeof antes.origen === 'string') partes.push(`desde ${antes.origen}`);
  if (typeof despues.seguimiento === 'string') partes.push(`seguimiento: ${despues.seguimiento}`);
  if (typeof despues.total === 'number') partes.push(`total ${pesos(despues.total)}`);
  return partes.join(' · ');
}

type Vista = 'registro' | 'resultados';

/** La vista inicial sale del enlace: el tablero enlaza a «?vista=resultados». */
function vistaDelEnlace(): Vista {
  return new URLSearchParams(window.location.search).get('vista') === 'resultados' ? 'resultados' : 'registro';
}

/** Auditoría para gerencia: el registro de cambios y las ganancias y pérdidas de cada cierre. */
export function Auditoria() {
  const [vista, setVista] = useState<Vista>(vistaDelEnlace);
  const cambiar = (nueva: Vista) => {
    setVista(nueva);
    const url = new URL(window.location.href);
    if (nueva === 'resultados') url.searchParams.set('vista', 'resultados');
    else url.searchParams.delete('vista');
    window.history.replaceState(window.history.state, '', url);
  };

  return (
    <Pagina>
      <Encabezado
        titulo="Auditoría"
        descripcion="Quién cambió qué y a qué hora, y lo que dejó en pesos cada cotización cerrada. El registro solo crece: la base rechaza modificarlo o borrarlo."
      />
      <Segmentado
        nombre="Vista de la auditoría"
        valor={vista}
        onCambio={cambiar}
        opciones={[
          { valor: 'registro', etiqueta: 'Registro de cambios' },
          { valor: 'resultados', etiqueta: 'Ganancias y pérdidas' },
        ]}
      />
      {vista === 'registro' ? <Registro /> : <GananciasYPerdidas />}
    </Pagina>
  );
}

/** Ganancias y pérdidas: el MVP frente al expediente y cada cierre con su resultado. */
function GananciasYPerdidas() {
  const consulta = useQuery({ queryKey: ['resultados'], queryFn: obtenerResultados, refetchInterval: 20_000 });
  const datos = consulta.data;
  return (
    <>
      {consulta.isPending && <Esqueleto filas={4} />}
      {consulta.isError && <Aviso>{mensajeDe(consulta.error)}</Aviso>}
      {datos && (
        <>
          <section aria-labelledby="titulo-comparacion" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="titulo-comparacion" className="text-lg font-bold tracking-[-0.02em]">
                Lo que dejaron las ventas y lo que se dejó de vender
              </h2>
              <p className="max-w-3xl text-sm text-texto-suave">
                El costo es el costo promedio del inventario (INV-01), así que la ganancia es bruta: no descuenta operación ni pauta. Lo dejado de vender es el
                valor cotizado de cada perdida.
              </p>
            </div>
            <ComparacionResultados datos={datos} />
            {(datos.mvp.abiertas > 0 || datos.mvp.descuentosCop > 0) && (
              <p className="text-[13px] text-texto-suave">
                {datos.mvp.descuentosCop > 0 && <>Descuentos concedidos en las ventas de hoy: {pesos(datos.mvp.descuentosCop)}. </>}
                {datos.mvp.abiertas > 0 && (
                  <>
                    {datos.mvp.abiertas === 1 ? 'Queda 1 cotización abierta' : `Quedan ${datos.mvp.abiertas} cotizaciones abiertas`} por{' '}
                    {pesos(datos.mvp.enJuegoCop)}: todavía no suman ni restan.
                  </>
                )}
              </p>
            )}
          </section>
          <section aria-labelledby="titulo-cierres" className="flex flex-col gap-3">
            <h2 id="titulo-cierres" className="text-lg font-bold tracking-[-0.02em]">
              Cada cierre
            </h2>
            {datos.cierres.length === 0 ? (
              <Vacio titulo="Todavía no hay cotizaciones cerradas">
                Cierra una solicitud como ganada o perdida en la bandeja y aquí aparece con su valor, su costo y quién la cerró.
              </Vacio>
            ) : (
              <CierresResultados cierres={datos.cierres} />
            )}
          </section>
        </>
      )}
    </>
  );
}

/** Registro de auditoría: quién cambió qué y a qué hora. */
function Registro() {
  const registro = useQuery({ queryKey: ['auditoria'], queryFn: obtenerAuditoria, refetchInterval: 20_000 });
  const eventos = registro.data ?? [];

  return (
    <>
      {registro.isPending && <Esqueleto filas={4} />}
      {registro.isError && <Aviso>{mensajeDe(registro.error)}</Aviso>}
      {registro.isSuccess && eventos.length === 0 && (
        <Vacio titulo="Todavía no hay cambios registrados">
          Responde o cierra una solicitud en la bandeja, o cambia un precio, y el evento aparece aquí.
        </Vacio>
      )}

      {eventos.length > 0 && (
        <div tabIndex={0} role="region" aria-label="Registro de auditoría" className="overflow-x-auto rounded-2xl border border-linea">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-linea bg-superficie text-xs text-texto-suave">
                <th scope="col" className="px-5 py-3 font-semibold">Hora</th>
                <th scope="col" className="px-4 py-3 font-semibold">Usuario</th>
                <th scope="col" className="px-4 py-3 font-semibold">Acción</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sobre</th>
                <th scope="col" className="px-4 py-3 font-semibold">Cambio</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((evento) => (
                <tr key={evento.id} className="border-b border-linea align-top transition-colors duration-150 last:border-b-0 hover:bg-superficie/50">
                  <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-texto-suave">{fechaHora(evento.ocurridoEn)}</td>
                  <td className="px-4 py-3.5 font-semibold">{evento.usuario}</td>
                  <td className="px-4 py-3.5">{ACCIONES[evento.accion] ?? evento.accion}</td>
                  <td className="px-4 py-3.5 font-mono text-[13px]">{evento.entidadId}</td>
                  <td className="px-4 py-3.5 text-texto-suave">{cambio(evento)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
