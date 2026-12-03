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
            className="-ml-2 inline-flex min-h-10 items-center gap-2 rounded-full px-2 text-[15px] font-semibold tracking-[-0.01em] transition-colors duration-150 hover:bg-superficie pointer-coarse:min-h-11"
          >
            <Marca tamano={26} />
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

      <footer className="border-t border-linea">
        <div className="contenedor flex flex-col gap-1.5 py-6 text-[13px] text-texto-suave sm:flex-row sm:items-center sm:justify-between">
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
      </footer>
    </div>
  );
}
