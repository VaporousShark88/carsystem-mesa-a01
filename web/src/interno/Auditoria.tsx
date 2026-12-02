import { useQuery } from '@tanstack/react-query';
import type { EventoAuditoria } from '@shared/tipos';
import { mensajeDe, obtenerAuditoria } from '../api';
import { fechaHora, pesos } from '../formato';
import { Aviso, Encabezado, Esqueleto, Pagina, Vacio } from './piezas';

const ACCIONES: Record<string, string> = {
  responder: 'Respondió la solicitud',
  cerrar_ganada: 'Cerró como ganada',
  cerrar_perdida: 'Cerró como perdida',
  cambiar_precio: 'Cambió el precio',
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
  if (typeof despues.motivo === 'string') partes.push(`motivo: ${despues.motivo}`);
  if (typeof despues.version === 'string') partes.push(`versión ${despues.version}`);
  if (typeof antes.origen === 'string') partes.push(`desde ${antes.origen}`);
  if (typeof despues.seguimiento === 'string') partes.push(`seguimiento: ${despues.seguimiento}`);
  if (typeof despues.total === 'number') partes.push(`total ${pesos(despues.total)}`);
  return partes.join(' · ');
}

/** Registro de auditoría: quién cambió qué y a qué hora. Solo gerencia lo consulta. */
export function Auditoria() {
  const registro = useQuery({ queryKey: ['auditoria'], queryFn: obtenerAuditoria, refetchInterval: 20_000 });
  const eventos = registro.data ?? [];

  return (
    <Pagina>
      <Encabezado
        titulo="Auditoría"
        descripcion="Cada cambio de estado o de precio queda aquí con usuario y hora. El registro solo crece: la base rechaza modificarlo o borrarlo."
      />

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
    </Pagina>
  );
}
