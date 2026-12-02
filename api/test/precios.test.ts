import { describe, expect, it } from 'vitest';
import { calcularPrecio, type ReglaPrecio } from '../src/dominio/precios.js';

// Los cinco casos de precio del frente de E-Commerce, convertidos en pruebas automáticas.
// Usan los precios y costos reales del expediente (PRD-01 e INV-01).

const REGLAS: ReglaPrecio[] = [
  { codigo: 'TALLER', tipo: 'segmento', nombre: 'Precio para talleres', segmento: 'Taller', descuentoPct: 5, vigenteDesde: null, vigenteHasta: null, activa: true },
  { codigo: 'PARTICULAR', tipo: 'segmento', nombre: 'Precio de lista', segmento: 'Particular', descuentoPct: 0, vigenteDesde: null, vigenteHasta: null, activa: true },
  { codigo: 'INAUGURACION', tipo: 'oferta', nombre: 'Oferta de inauguración', segmento: null, descuentoPct: 8, vigenteDesde: '2026-12-01', vigenteHasta: '2026-12-12', activa: true },
];

const PASTILLAS = { precioLista: 128_000, costo: 82_000 }; // FR-101
const BATERIA = { precioLista: 385_000, costo: 277_000 }; // EL-401, el margen más ajustado del catálogo

const ANTES_DE_LA_OFERTA = new Date('2026-11-20T15:00:00-05:00');
const EN_LA_OFERTA = new Date('2026-12-05T15:00:00-05:00');
const DESPUES_DE_LA_OFERTA = new Date('2026-12-13T09:00:00-05:00');

const base = { cantidad: 1, reglas: REGLAS, margenMinimoPct: 20, vigenciaHoras: 48 };

describe('Cinco casos de precio de E-Commerce', () => {
  it('Caso 1 · un particular fuera de la oferta paga el precio de lista', () => {
    const precio = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Particular', ahora: ANTES_DE_LA_OFERTA });
    expect(precio.precioUnitario).toBe(128_000);
    expect(precio.reglasAplicadas).toEqual([]);
  });

  it('Caso 2 · un taller recibe su 5 %', () => {
    const precio = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Taller', ahora: ANTES_DE_LA_OFERTA });
    expect(precio.precioUnitario).toBe(121_600);
    expect(precio.reglasAplicadas.map((r) => r.codigo)).toEqual(['TALLER']);
  });

  it('Caso 3 · la oferta de inauguración da 8 % a un particular mientras está vigente', () => {
    const precio = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Particular', ahora: EN_LA_OFERTA });
    expect(precio.precioUnitario).toBe(117_800);
    expect(precio.reglasAplicadas.map((r) => r.codigo)).toEqual(['INAUGURACION']);
  });

  it('Caso 4 · la oferta de inauguración no vende por debajo del margen mínimo', () => {
    // Taller (5 %) + inauguración (8 %) pedirían $335.000, pero el 20 % de margen exige $346.300.
    const precio = calcularPrecio({ ...base, ...BATERIA, segmento: 'Taller', ahora: EN_LA_OFERTA });
    expect(precio.descuentoSolicitadoPct).toBe(13);
    expect(precio.limitadoPorMargen).toBe(true);
    expect(precio.precioUnitario).toBe(346_300);
    expect(precio.margenPct).toBeGreaterThanOrEqual(20);
  });

  it('Caso 5 · al vencer la oferta el taller vuelve a su precio de segmento', () => {
    const precio = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Taller', ahora: DESPUES_DE_LA_OFERTA });
    expect(precio.precioUnitario).toBe(121_600);
    expect(precio.reglasAplicadas.map((r) => r.codigo)).toEqual(['TALLER']);
  });
});

describe('Reglas que siempre se cumplen', () => {
  it('ninguna combinación de segmento y oferta baja del margen mínimo ni sube del precio de lista', () => {
    const referencias = [PASTILLAS, BATERIA, { precioLista: 690_000, costo: 497_000 }, { precioLista: 59_000, costo: 34_000 }];
    for (const referencia of referencias) {
      for (const segmento of ['Taller', 'Particular'] as const) {
        const precio = calcularPrecio({ ...base, ...referencia, segmento, ahora: EN_LA_OFERTA });
        expect(precio.margenPct).toBeGreaterThanOrEqual(20);
        expect(precio.precioUnitario).toBeLessThanOrEqual(referencia.precioLista);
      }
    }
  });

  it('el total es el precio unitario por la cantidad', () => {
    const precio = calcularPrecio({ ...base, ...PASTILLAS, cantidad: 3, segmento: 'Taller', ahora: ANTES_DE_LA_OFERTA });
    expect(precio.total).toBe(364_800);
  });

  it('la cotización vale 48 horas, pero no sobrevive a la oferta que la abarató', () => {
    const sinOferta = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Taller', ahora: ANTES_DE_LA_OFERTA });
    expect(sinOferta.vigenteHasta.toISOString()).toBe(new Date('2026-11-22T15:00:00-05:00').toISOString());

    const ultimoDia = new Date('2026-12-12T10:00:00-05:00');
    const conOferta = calcularPrecio({ ...base, ...PASTILLAS, segmento: 'Particular', ahora: ultimoDia });
    expect(conOferta.vigenteHasta.toISOString()).toBe(new Date('2026-12-12T23:59:59-05:00').toISOString());
  });

  it('una regla inactiva no se aplica', () => {
    const reglas = REGLAS.map((r) => (r.codigo === 'INAUGURACION' ? { ...r, activa: false } : r));
    const precio = calcularPrecio({ ...base, ...PASTILLAS, reglas, segmento: 'Particular', ahora: EN_LA_OFERTA });
    expect(precio.precioUnitario).toBe(128_000);
  });
});
