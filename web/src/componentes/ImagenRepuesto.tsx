import { tieneModelo3D } from '../visor/modelos';

/*
  Fotos de estudio del catálogo, sacadas de los modelos 3D de la vitrina con
  e2e/renderizar-catalogo.mjs. Hay una por tema: en el oscuro, la vitrina pone una luz de contorno
  que separa el repuesto del fondo. Las dos van con carga diferida y el navegador baja solo la que
  se ve. Son decorativas: el nombre del repuesto siempre está al lado.
*/

const FORMATOS = {
  tarjeta: { ancho: 720, alto: 480, sufijo: '' },
  miniatura: { ancho: 160, alto: 160, sufijo: '-160' },
} as const;

type Formato = keyof typeof FORMATOS;

export function ImagenRepuesto({ sku, formato, className = '' }: { sku: string; formato: Formato; className?: string }) {
  if (!tieneModelo3D(sku)) return null;
  const { ancho, alto, sufijo } = FORMATOS[formato];
  const comun = { alt: '', width: ancho, height: alto, loading: 'lazy', decoding: 'async', draggable: false } as const;
  return (
    <>
      <img {...comun} src={`/repuestos/${sku}${sufijo}.webp`} className={`solo-claro ${className}`} />
      <img {...comun} src={`/repuestos/${sku}-oscuro${sufijo}.webp`} className={`solo-oscuro ${className}`} />
    </>
  );
}

/** Miniatura cuadrada para tablas y listas, sobre el fondo de estudio de la vitrina. */
export function MiniaturaRepuesto({ sku, className = 'size-10' }: { sku: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`estudio block shrink-0 overflow-hidden rounded-[10px] ${className}`}>
      <ImagenRepuesto sku={sku} formato="miniatura" className="size-full object-contain" />
    </span>
  );
}
