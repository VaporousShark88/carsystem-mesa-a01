// Referencias del catálogo que tienen modelo 3D. Este archivo es lo único del visor que va en el
// paquete principal: three.js y cada modelo se descargan solo cuando alguien abre la vitrina.

import type { DefinicionModelo } from './tipos';

type Cargador = () => Promise<{ default: DefinicionModelo }>;

const ESCENAS: Record<string, Cargador> = {
  'EL-401': () => import('./modelos/bateria'),
  'EL-402': () => import('./modelos/alternador'),
  'FI-601': () => import('./modelos/filtroAire'),
  'FI-602': () => import('./modelos/filtroCombustible'),
  'FR-101': () => import('./modelos/pastillas'),
  'FR-102': () => import('./modelos/disco'),
  'MO-201': () => import('./modelos/filtroAceite'),
  'MO-202': () => import('./modelos/distribucion'),
  'RE-501': () => import('./modelos/radiador'),
  'RE-502': () => import('./modelos/termostato'),
  'SU-301': () => import('./modelos/amortiguador'),
  'SU-302': () => import('./modelos/rotula'),
};

export function tieneModelo3D(sku: string): boolean {
  return sku in ESCENAS;
}

const cargados = new Map<string, Promise<DefinicionModelo>>();

/** La misma promesa para el mismo repuesto: React la usa para suspender mientras llega. */
export function cargarModelo(sku: string): Promise<DefinicionModelo> {
  let promesa = cargados.get(sku);
  if (!promesa) {
    const cargar = ESCENAS[sku];
    promesa = cargar ? cargar().then((modulo) => modulo.default) : Promise.reject(new Error(`Sin modelo 3D para ${sku}`));
    cargados.set(sku, promesa);
  }
  return promesa;
}

export const cargarVitrina = () => import('../componentes/Vitrina3D');
export const cargarEscena = () => import('./Escena');

/** Al acercar el puntero o el foco al botón, el navegador empieza a bajar el visor y el modelo. */
export function precargarVisor(sku: string): void {
  void cargarVitrina();
  void cargarEscena();
  void cargarModelo(sku).catch(() => undefined);
}
