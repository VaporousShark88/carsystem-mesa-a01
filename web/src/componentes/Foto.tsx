/*
  Fotos de la aplicación. Son imágenes generadas con IA (las personas no existen) y en sus pantallas
  están las capturas reales de Carsystem CONNECT, puestas con e2e/componer-fotos.mjs. Cada una tiene
  dos tamaños: el original y uno de 800 px para teléfonos.
*/

const FOTOS = {
  '01-portada': { ancho: 1672, alto: 941, alt: 'Un mecánico en su taller sonríe al ver en el celular la cotización que le acaba de llegar.' },
  '02-particulares': { ancho: 1122, alto: 1402, alt: 'Una conductora junto a su carro revisa en el celular el catálogo de Carsystem CONNECT.' },
  '03-talleres': { ancho: 1536, alto: 1024, alt: 'La dueña de un taller compara unas pastillas de freno con el catálogo abierto en su portátil.' },
  '04-ingreso': { ancho: 1122, alto: 1402, alt: 'Una asesora con diadema atiende una solicitud urgente en la bandeja de Carsystem CONNECT.' },
  '05-tablero': { ancho: 1586, alto: 992, alt: 'La gerente señala en el tablero cómo bajó el tiempo de respuesta frente al expediente.' },
  '06-inventario': { ancho: 1536, alto: 1024, alt: 'Un bodeguero revisa en la tableta el inventario y los pedidos al proveedor.' },
  '07-vitrina': { ancho: 1536, alto: 1024, alt: 'Un asesor le muestra a un cliente el disco de freno en 3D, junto al disco real sobre el mostrador.' },
  '08-cotizacion': { ancho: 1254, alto: 1254, alt: 'Las manos de un mecánico sostienen el celular con la cotización sobre el motor abierto.' },
  '09-entrega': { ancho: 1536, alto: 1024, alt: 'Un mensajero en moto entrega una caja de repuestos en la puerta del taller.' },
  '10-ayuda': { ancho: 1672, alto: 941, alt: 'Una batería, pastillas de freno y un filtro junto a un portátil con las preguntas frecuentes.' },
  '11-asesoria': { ancho: 1448, alto: 1086, alt: 'Una asesora y un mecánico revisan juntos la solicitud en el portátil y el repuesto en 3D en la tableta.' },
} as const;

export type NombreFoto = keyof typeof FOTOS;

type Props = {
  nombre: NombreFoto;
  /** Ancho con que se muestra, para que el navegador elija el archivo (atributo sizes). */
  sizes: string;
  className?: string;
  /** Sin texto alternativo cuando la foto solo acompaña y no agrega información. */
  decorativa?: boolean;
  /** Dónde va la marca de IA, si arriba a la derecha estorba (por ejemplo, en las piezas de la parrilla). */
  claseMarca?: string;
};

/**
 * Cada foto lleva su marca de «generada con IA», arriba a la derecha. El contenedor de la foto debe
 * tener `relative` para que la marca quede sobre ella.
 */
export function Foto({ nombre, sizes, className = '', decorativa = false, claseMarca = 'top-2.5 right-2.5' }: Props) {
  const foto = FOTOS[nombre];
  return (
    <>
      <img
        src={`/fotos/${nombre}.webp`}
        srcSet={`/fotos/${nombre}-800.webp 800w, /fotos/${nombre}.webp ${foto.ancho}w`}
        sizes={sizes}
        width={foto.ancho}
        height={foto.alto}
        alt={decorativa ? '' : `${foto.alt} (Imagen generada con IA.)`}
        loading="lazy"
        decoding="async"
        className={className}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${claseMarca} z-[1] rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] leading-4 font-medium tracking-[0.01em] text-white backdrop-blur-sm`}
      >
        Generada con IA · uso educativo
      </span>
    </>
  );
}
