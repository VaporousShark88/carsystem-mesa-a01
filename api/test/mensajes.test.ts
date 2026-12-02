import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { camposParaMake, type MensajeNuevo } from '../src/servicios/mensajes.js';

// El contrato con Make: la API envía exactamente los campos que el escenario declara,
// y las plantillas no usan ninguno que la API no envíe.

const mensaje: MensajeNuevo = {
  cotizacionId: 1,
  tipo: 'cotizacion',
  destinatario: 'compras@example.com',
  asunto: 'Tu cotización CS-ABC234 de Carsystem',
  cuerpo: 'Texto plano',
  plantilla: {
    plantilla: 'cotizacion',
    titular: 'Tu precio está listo',
    mensaje: 'Hola, Taller <b>El Piñón</b> & Cía.\nSegunda línea',
    nombre: 'Taller <script>alert(1)</script>',
    codigo: 'CS-ABC234',
    producto: 'Batería 12V 60Ah "libre"',
    sku: 'EL-401',
    cantidad: 2,
    precioUnitario: 346300,
    total: 692600,
    vigenteHasta: new Date('2026-12-03T21:30:00Z'),
  },
};

function escenario(nombre: string) {
  const ruta = fileURLToPath(new URL(`../../make/blueprints/${nombre}.blueprint.json`, import.meta.url));
  return JSON.parse(readFileSync(ruta, 'utf8')) as {
    flow: {
      mapper: { content?: string } | null;
      metadata: { interface?: { name: string }[] };
      routes?: { flow: { mapper: { content: string }; filter: { conditions: { b: string }[][] } }[] }[];
    }[];
  };
}

describe('Datos que recibe Make', () => {
  const campos = camposParaMake(mensaje, 'https://carsystem.example');

  it('nada de lo que escribe una persona llega como HTML', () => {
    expect(campos.nombre).toBe('Taller &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(campos.mensaje).toBe('Hola, Taller &lt;b&gt;El Piñón&lt;/b&gt; &amp; Cía.<br>Segunda línea');
    expect(campos.producto).toBe('Batería 12V 60Ah &quot;libre&quot;');
  });

  it('el precio y la vigencia van listos para mostrar', () => {
    expect(campos.precio_unitario).toBe('$346.300');
    expect(campos.total).toBe('$692.600');
    expect(campos.vigencia).toMatch(/3 de diciembre de 2026/);
    expect(campos.enlace).toBe('https://carsystem.example/cotizacion/CS-ABC234');
    expect(campos.enlace_bandeja).toBe('https://carsystem.example/app/bandeja');
  });

  it('los campos sin dato viajan vacíos, nunca como «undefined»', () => {
    expect(campos.enlace_baja).toBe('');
    expect(campos.fecha_recompra).toBe('');
    expect(Object.values(campos).some((valor) => valor === undefined || valor === null)).toBe(false);
  });

  it('envía exactamente los campos que declara el webhook del escenario', () => {
    const declarados = (escenario('mensajes').flow[0]?.metadata.interface ?? []).map((campo) => campo.name);
    expect(Object.keys(campos).sort()).toEqual([...declarados].sort());
  });

  it('cada plantilla de Make usa solo campos que la API envía, y hay una por tipo de mensaje', () => {
    const rutas = escenario('mensajes').flow[1]?.routes ?? [];
    expect(rutas.map((ruta) => ruta.flow[0]?.filter.conditions[0]?.[0]?.b)).toEqual([
      'cotizacion',
      'en_revision',
      'aviso_asesor',
      'recordatorio',
      'oferta',
      'encuesta',
    ]);
    for (const ruta of rutas) {
      const usados = [...(ruta.flow[0]?.mapper.content ?? '').matchAll(/\{\{1\.(\w+)\}\}/g)].map((hallazgo) => hallazgo[1]);
      expect(usados.length).toBeGreaterThan(0);
      for (const campo of usados) expect(Object.keys(campos)).toContain(campo);
    }
  });

  it('los escenarios del repositorio no llevan identificadores de ninguna cuenta', () => {
    for (const nombre of ['mensajes', 'alerta-roas']) {
      const texto = JSON.stringify(escenario(nombre));
      expect(texto).not.toMatch(/@gmail\.com|hook\.[a-z0-9]+\.make\.com/);
      expect(texto).toContain('"hook":0');
      expect(texto).toContain('"__IMTCONN__":0');
    }
  });
});
