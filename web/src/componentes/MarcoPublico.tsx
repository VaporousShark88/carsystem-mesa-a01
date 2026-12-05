import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { useTema } from '../preferencias';
import { IconoLuna, IconoSol } from './iconos';
import { Marca } from './Marca';
import { botonIcono } from './ui';

/** Marco de las páginas a las que se llega desde un correo: la marca, el tema y el pie del catálogo. */
export function MarcoPublico({ children }: { children: ReactNode }) {
  const [tema, alternarTema] = useTema();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-linea/70 bg-fondo/80 backdrop-blur-xl">
        <div className="contenedor flex min-h-14 items-center justify-between gap-6">
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-11 items-center rounded-xl px-2 text-[16px] transition-colors sm:text-[18px] duration-150 hover:bg-superficie"
          >
            <Marca tamano={32} claseInsignia="size-7 sm:size-8" />
          </Link>
          <button
            type="button"
            onClick={alternarTema}
            aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            className={botonIcono}
          >
            {tema === 'claro' ? <IconoLuna size={18} /> : <IconoSol size={18} />}
          </button>
        </div>
      </header>

      <main className="contenedor flex flex-1 flex-col py-10 sm:py-14">{children}</main>

      <Pie />
    </div>
  );
}

/**
 * Pie de las páginas públicas: la firma con su promesa, para cerrar cada página con la marca, y los
 * datos de la empresa. `conAire` deja espacio abajo para el botón flotante del asistente.
 */
export function Pie({ conAire = false }: { conAire?: boolean }) {
  return (
    <footer className="border-t border-linea">
      <div className={`contenedor flex flex-col gap-6 pt-9 sm:flex-row sm:items-end sm:justify-between ${conAire ? 'pb-24' : 'pb-9'}`}>
        <Marca tamano={40} lema className="text-[19px]" />
        <div className="flex max-w-[520px] flex-col gap-1.5 text-[13px] leading-snug text-texto-suave sm:text-right">
          <p>
            Carsystem Repuestos S.A.S. · Guayabal, Medellín ·{' '}
            <a href="/ayuda" className="font-semibold text-texto underline decoration-linea-fuerte underline-offset-4 hover:decoration-texto">
              Preguntas frecuentes
            </a>
          </p>
          <p>
            Caso educativo de los Bootcamps Estud-IA: la empresa, los clientes y los registros son ficticios. Las fotos se
            generaron con IA y las personas no existen.
          </p>
        </div>
      </div>
    </footer>
  );
}
