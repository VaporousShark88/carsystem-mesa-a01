import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useTema } from '../preferencias';
import { IconoCerrar, IconoLuna, IconoMenu, IconoSol, IconoUsuario } from './iconos';
import { Marca } from './Marca';
import { botonIcono, botonPrincipal } from './ui';

/** El menú de las páginas públicas. El pie repite estos enlaces. */
export const ENLACES_PUBLICOS = [
  { href: '/', etiqueta: 'Catálogo' },
  { href: '/nosotros', etiqueta: 'Sobre nosotros' },
  { href: '/ayuda', etiqueta: 'Preguntas frecuentes' },
] as const;

/**
 * Barra superior de las páginas públicas: la marca grande, el menú, el tema y el ingreso del equipo
 * con fondo propio. En el teléfono el menú se abre en un panel debajo de la barra.
 */
export function EncabezadoPublico() {
  const [ubicacion] = useLocation();
  const [tema, alternarTema] = useTema();
  const [abierto, setAbierto] = useState(false);
  const panelId = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // El panel se cierra al cambiar de página.
  useEffect(() => setAbierto(false), [ubicacion]);

  useEffect(() => {
    if (!abierto) return;
    panel.current?.querySelector<HTMLElement>('a')?.focus();
    const teclas = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    window.addEventListener('keydown', teclas);
    return () => window.removeEventListener('keydown', teclas);
  }, [abierto]);

  const etiquetaTema = tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro';

  return (
    <>
      <header className={`sticky top-0 z-30 border-b border-linea backdrop-blur-xl ${abierto ? 'bg-fondo' : 'bg-fondo/85'}`}>
        <div className="contenedor flex h-[68px] items-center gap-2 sm:h-[76px] sm:gap-4">
          <Link
            href="/"
            aria-label="Carsystem CONNECT, ir al catálogo"
            className="-ml-2 inline-flex min-h-12 shrink-0 items-center rounded-xl px-2 transition-colors duration-150 hover:bg-superficie"
          >
            <Marca tamano={40} claseInsignia="size-8 sm:size-10" className="text-[16px] sm:text-[21px]" />
          </Link>

          <nav aria-label="Principal" className="ml-6 hidden md:block">
            <ul className="flex items-center gap-1">
              {ENLACES_PUBLICOS.map(({ href, etiqueta }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={ubicacion === href ? 'page' : undefined}
                    className="relative inline-flex min-h-10 items-center rounded-full px-3.5 text-[15px] font-medium text-texto-suave transition-colors duration-150 hover:bg-superficie hover:text-texto aria-[current=page]:font-semibold aria-[current=page]:text-texto aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3.5 aria-[current=page]:after:-bottom-[15px] aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-senal lg:after:-bottom-[17px]"
                  >
                    {etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={alternarTema} aria-label={etiquetaTema} className={`${botonIcono} max-md:hidden`}>
              {tema === 'claro' ? <IconoLuna size={18} /> : <IconoSol size={18} />}
            </button>
            <Link
              href="/ingresar"
              className={`${botonPrincipal} min-h-10 px-3.5 max-[379px]:hidden shadow-[0_1px_2px_var(--sombra-suave)] hover:opacity-90 sm:min-h-11 sm:px-5 sm:text-[15px]`}
            >
              <IconoUsuario size={16} className="max-sm:hidden" />
              Ingresar
            </Link>
            <button
              ref={boton}
              type="button"
              onClick={() => setAbierto(!abierto)}
              aria-expanded={abierto}
              aria-controls={panelId}
              aria-label={abierto ? 'Cerrar el menú' : 'Abrir el menú'}
              className={`${botonIcono} -mr-2 md:hidden`}
            >
              {abierto ? <IconoCerrar size={20} /> : <IconoMenu size={22} />}
            </button>
          </div>
        </div>

        {abierto && (
          <div id={panelId} ref={panel} className="aparecer absolute inset-x-0 top-full z-10 border-b border-linea bg-fondo shadow-flotante md:hidden">
            <nav aria-label="Principal" className="contenedor flex flex-col py-3">
              {ENLACES_PUBLICOS.map(({ href, etiqueta }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={ubicacion === href ? 'page' : undefined}
                  className="flex min-h-13 items-center justify-between border-b border-linea text-lg font-semibold tracking-[-0.015em] last:border-b-0 aria-[current=page]:text-texto [&:not([aria-current])]:text-texto-suave"
                >
                  {etiqueta}
                  {ubicacion === href && <span aria-hidden="true" className="size-2 rounded-full bg-senal" />}
                </Link>
              ))}
              <button
                type="button"
                onClick={alternarTema}
                className="mt-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-1 text-[15px] font-medium text-texto-suave hover:text-texto"
              >
                {tema === 'claro' ? <IconoLuna size={18} /> : <IconoSol size={18} />}
                {tema === 'claro' ? 'Tema oscuro' : 'Tema claro'}
              </button>
              {/* En los teléfonos más angostos el ingreso no cabe en la barra: queda aquí. */}
              <Link href="/ingresar" className={`${botonPrincipal} mt-2 min-h-12 text-base min-[380px]:hidden`}>
                <IconoUsuario size={16} />
                Ingresar
              </Link>
            </nav>
          </div>
        )}
      </header>
      {/* El velo va fuera de la barra: su desenfoque encierra a los elementos fijos que lleva dentro. */}
      {abierto && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setAbierto(false)}
          className="aparecer fixed inset-0 z-20 cursor-default bg-velo md:hidden"
        />
      )}
    </>
  );
}
