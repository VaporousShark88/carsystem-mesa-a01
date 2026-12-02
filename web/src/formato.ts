const entero = new Intl.NumberFormat('es-CO');
const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
const vigencia = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});
const momento = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'America/Bogota',
});
const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export const pesos = (valor: number): string => `$${entero.format(valor)}`;

/** «3 de diciembre, 7:28 p. m.» en hora de Colombia. */
export const fechaVigencia = (iso: string): string => vigencia.format(new Date(iso));

/** «5 dic, 3:00:12 p. m.»: con segundos, para el registro de auditoría. */
export const fechaHora = (iso: string): string => momento.format(new Date(iso));

export const segundos = (valor: number): string => `${decimal.format(valor)} s`;

export const unidades = (cantidad: number): string => (cantidad === 1 ? '1 unidad' : `${cantidad} unidades`);

/** «hace 5 minutos», «hace 2 horas», «ayer». */
export function haceCuanto(iso: string, ahora: number = Date.now()): string {
  const minutos = Math.round((new Date(iso).getTime() - ahora) / 60_000);
  if (Math.abs(minutos) < 1) return 'ahora';
  if (Math.abs(minutos) < 60) return relativo.format(minutos, 'minute');
  const horas = Math.round(minutos / 60);
  if (Math.abs(horas) < 24) return relativo.format(horas, 'hour');
  return relativo.format(Math.round(horas / 24), 'day');
}
