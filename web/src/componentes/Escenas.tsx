import { Foto, type NombreFoto } from './Foto';
import { IconoFlecha } from './iconos';

/*
  Lo que va debajo del catálogo: para quién es, la vitrina 3D y lo que pasa del lado de Carsystem.
  Las fotos muestran la aplicación real en sus pantallas.
*/

type Escena = { foto: NombreFoto; titulo: string; texto: string; posicion?: string };

const PARA_QUIEN: Escena[] = [
  {
    foto: '03-talleres',
    titulo: 'Talleres',
    texto: 'Cotiza las piezas de cada orden sin llamar ni esperar. Si algo no está en bodega, un asesor te responde con la alternativa.',
    posicion: 'object-[30%_50%]',
  },
  {
    foto: '02-particulares',
    titulo: 'Particulares',
    texto: 'Elige tu vehículo y recibe el precio con su vigencia. La cotización queda en un enlace que consultas cuando quieras, sin crear cuenta.',
    posicion: 'object-[50%_42%]',
  },
  {
    foto: '09-entrega',
    titulo: 'Entrega',
    texto: 'Llevamos a Medellín, Bello, Itagüí, Envigado y Sabaneta. Un asesor coordina contigo el pago y la entrega.',
    posicion: 'object-[55%_50%]',
  },
];

const DETRAS: Escena[] = [
  {
    foto: '11-asesoria',
    titulo: 'Lo urgente, primero',
    texto: 'Las solicitudes llegan a la bandeja ordenadas por urgencia, con un borrador de respuesta que el asesor revisa antes de enviar.',
  },
  {
    foto: '06-inventario',
    titulo: 'La bodega avisa',
    texto: 'Cuando una referencia llega a su punto de reorden, gerencia recibe el aviso y pide al proveedor con un clic.',
    posicion: 'object-[40%_50%]',
  },
  {
    foto: '05-tablero',
    titulo: 'Todo se mide',
    texto: 'El tablero compara el tiempo de respuesta, la tasa de cierre y la pauta con la línea base del expediente.',
    posicion: 'object-[62%_50%]',
  },
];

const tituloSeccion = 'text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.05] font-bold tracking-[-0.035em] text-balance';

function Tarjetas({ escenas }: { escenas: Escena[] }) {
  return (
    <ul className="grid gap-x-5 gap-y-10 md:grid-cols-3">
      {escenas.map(({ foto, titulo, texto, posicion = '' }) => (
        <li key={foto} className="flex flex-col gap-5">
          <div className="relative overflow-hidden rounded-tarjeta bg-superficie">
            <Foto nombre={foto} sizes="(min-width: 768px) 400px, 100vw" className={`aspect-[4/3] w-full object-cover ${posicion}`} />
          </div>
          <div className="flex flex-col gap-1.5 pr-4">
            <h3 className="text-xl font-bold tracking-[-0.025em]">{titulo}</h3>
            <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">{texto}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Escenas() {
  return (
    <>
      <section aria-labelledby="para-quien" className="contenedor flex flex-col gap-10 border-t border-linea pt-16 pb-20">
        <div className="flex max-w-[640px] flex-col gap-3">
          <h2 id="para-quien" className={tituloSeccion}>
            Para talleres y particulares.
          </h2>
          <p className="text-lg leading-snug text-texto-suave text-pretty">El mismo catálogo, con el precio y la vigencia por escrito.</p>
        </div>
        <Tarjetas escenas={PARA_QUIEN} />
      </section>

      <section aria-labelledby="vitrina" className="contenedor pb-20">
        {/* La foto va siempre sobre tinta: el texto es claro en los dos temas. */}
        <div className="relative overflow-hidden rounded-[28px] bg-[#0b0b0f] text-white md:flex md:min-h-[460px] md:items-center">
          <div className="relative md:absolute md:inset-y-0 md:right-0 md:w-[64%]">
            <Foto
              nombre="07-vitrina"
              sizes="(min-width: 768px) 800px, 100vw"
              className="aspect-[4/3] w-full object-cover object-[62%_50%] md:aspect-auto md:h-full"
            />
            <div aria-hidden="true" className="absolute inset-0 hidden bg-[linear-gradient(90deg,#0b0b0f,rgb(11_11_15/0.6)_14%,rgb(11_11_15/0)_38%)] md:block" />
          </div>
          <div className="relative flex flex-col items-start gap-4 p-7 md:max-w-[44%] md:p-12">
            <p className="rounded-full border border-white/25 px-3 py-1 text-[13px] font-semibold">Vitrina 3D</p>
            <h2 id="vitrina" className={tituloSeccion}>
              Mírala por dentro antes de pedirla.
            </h2>
            <p className="text-[17px] leading-snug text-white/80 text-pretty">
              Los doce repuestos del catálogo están en 3D: gíralos, acércalos y ábrelos en corte para ver cada parte.
            </p>
            <a
              href="#resultados"
              className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-[#0b0b0f] transition-[scale,background-color] duration-150 hover:bg-white/90 focus-visible:outline-white active:scale-[0.97]"
            >
              Ver el catálogo
              <IconoFlecha size={16} />
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="detras" className="border-t border-linea bg-superficie/70">
        <div className="contenedor flex flex-col gap-10 pt-16 pb-20">
          <div className="flex max-w-[640px] flex-col gap-3">
            <h2 id="detras" className={tituloSeccion}>
              Detrás de cada cotización.
            </h2>
            <p className="text-lg leading-snug text-texto-suave text-pretty">
              Asesores, bodega y gerencia trabajan en la misma aplicación con la que tú cotizas.
            </p>
          </div>
          <Tarjetas escenas={DETRAS} />
        </div>
      </section>
    </>
  );
}
