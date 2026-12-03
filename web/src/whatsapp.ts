import type { CotizacionPublica } from '@shared/tipos';
import { fechaVigencia, pesos } from './formato';

// Copia de la cotización por WhatsApp. No hay integración con la API de WhatsApp: se abre
// WhatsApp con el mensaje ya escrito y la persona lo envía. El número no se guarda en ningún lado.

/**
 * Del celular que escribe la persona al número que entiende wa.me.
 * «300 123 4567» → «573001234567». Vacío → '' (WhatsApp deja elegir el chat). Inválido → null.
 */
export function numeroWhatsApp(texto: string): string | null {
  const digitos = texto.replace(/\D/g, '');
  if (digitos.length === 0) return '';
  if (/^3\d{9}$/.test(digitos)) return `57${digitos}`;
  if (/^573\d{9}$/.test(digitos)) return digitos;
  if (/^\d{8,15}$/.test(digitos) && texto.trim().startsWith('+')) return digitos;
  return null;
}

/** El mensaje de confirmación, en texto plano, como lo vería la persona en su chat. */
export function mensajeWhatsApp(cotizacion: CotizacionPublica, origen: string = window.location.origin): string {
  const enlace = `${origen}/cotizacion/${cotizacion.codigo}`;
  const pedido = `${cotizacion.cantidad} × ${cotizacion.producto} (${cotizacion.sku})`;
  const precio = cotizacion.precio;
  return (
    precio
      ? [
          `Carsystem CONNECT · Cotización ${cotizacion.codigo}`,
          pedido,
          `Precio por unidad: ${pesos(precio.unitario)}`,
          `Total: ${pesos(precio.total)}`,
          `Precio sostenido hasta el ${fechaVigencia(precio.vigenteHasta)}`,
          `Consúltala aquí: ${enlace}`,
        ]
      : [
          `Carsystem CONNECT · Solicitud ${cotizacion.codigo}`,
          pedido,
          'Un asesor revisa disponibilidad y te responde al correo.',
          `Síguela aquí: ${enlace}`,
        ]
  ).join('\n');
}

/** Enlace que abre WhatsApp con el mensaje escrito; con número, directo a ese chat. */
export function enlaceWhatsApp(cotizacion: CotizacionPublica, numero = ''): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensajeWhatsApp(cotizacion))}`;
}
