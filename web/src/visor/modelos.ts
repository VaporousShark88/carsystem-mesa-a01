// Referencias del catálogo que tienen modelo 3D. Este archivo es lo único del visor que va en el
// paquete principal: three.js y el modelo se descargan solo cuando alguien abre la vitrina.

const CON_MODELO = new Set(['EL-401']);

export function tieneModelo3D(sku: string): boolean {
  return CON_MODELO.has(sku);
}

export const cargarVitrina = () => import('../componentes/Vitrina3D');
export const cargarEscena = () => import('./Escena');

/** Al acercar el puntero o el foco al botón, el navegador empieza a bajar el visor. */
export function precargarVisor(): void {
  void cargarVitrina();
  void cargarEscena();
}
