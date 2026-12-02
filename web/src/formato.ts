const entero = new Intl.NumberFormat('es-CO');
const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });
const vigencia = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});

export const pesos = (valor: number): string => `$${entero.format(valor)}`;

/** «3 de diciembre, 7:28 p. m.» en hora de Colombia. */
export const fechaVigencia = (iso: string): string => vigencia.format(new Date(iso));

export const segundos = (valor: number): string => `${decimal.format(valor)} s`;

export const unidades = (cantidad: number): string => (cantidad === 1 ? '1 unidad' : `${cantidad} unidades`);
