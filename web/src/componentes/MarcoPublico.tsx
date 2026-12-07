import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { EncabezadoPublico, ENLACES_PUBLICOS } from './EncabezadoPublico';
import { Marca } from './Marca';

/** Marco de las páginas públicas con contenido angosto: la barra, el contenido y el pie. */
export function MarcoPublico({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <EncabezadoPublico />
      <main className="contenedor flex flex-1 flex-col py-10 sm:py-14">{children}</main>
      <Pie />
    </div>
  );
}

const claseEnlacePie =
  'inline-flex min-h-9 items-center text-[15px] text-texto-suave transition-colors duration-150 hover:text-texto pointer-coarse:min-h-11';
const claseTituloPie = 'text-[12px] font-semibold tracking-[0.12em] text-texto uppercase';

/**
 * Pie de las páginas públicas: la marca con su promesa, el menú, lo legal y dónde encontrarnos.
 * `conAire` deja espacio abajo para el botón flotante del asistente.
 */
export function Pie({ conAire = false }: { conAire?: boolean }) {
  return (
    <footer className="border-t border-linea bg-superficie/60">
      <div className="contenedor grid gap-x-10 gap-y-10 pt-14 pb-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1.1fr_1.3fr]">
        <div className="flex flex-col items-start gap-5 sm:col-span-2 lg:col-span-1">
          <Link href="/" className="-ml-1.5 rounded-xl p-1.5 transition-colors duration-150 hover:bg-superficie">
            <Marca tamano={48} lema className="text-[22px]" />
          </Link>
          <p className="max-w-[320px] text-[15px] leading-relaxed text-texto-suave text-pretty">
            Repuestos con asesoría técnica para talleres y particulares del Valle de Aburrá, desde 2009.
          </p>
        </div>

        <nav aria-label="Pie de página" className="flex flex-col gap-3">
          <h2 className={claseTituloPie}>Explora</h2>
          <ul className="flex flex-col">
            {ENLACES_PUBLICOS.map(({ href, etiqueta }) => (
              <li key={href}>
                <Link href={href} className={claseEnlacePie}>
                  {etiqueta}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/ingresar" className={claseEnlacePie}>
                Ingreso del equipo
              </Link>
            </li>
          </ul>
        </nav>

        <div className="flex flex-col gap-3">
          <h2 className={claseTituloPie}>Legal</h2>
          <ul className="flex flex-col">
            <li>
              <Link href="/privacidad" className={claseEnlacePie}>
                Política de privacidad y tratamiento de datos
              </Link>
            </li>
            <li>
              <Link href="/privacidad#derechos" className={claseEnlacePie}>
                Tus derechos sobre tus datos
              </Link>
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <h2 className={claseTituloPie}>Visítanos</h2>
          <address className="flex flex-col gap-2.5 text-[15px] leading-snug text-texto-suave not-italic">
            <p>
              <span className="font-semibold text-texto">Guayabal, Medellín</span>
              <br />
              Antioquia, Colombia
            </p>
            <p>
              Lunes a viernes, 7:30 a. m. a 6:00 p. m.
              <br />
              Sábados, 7:30 a. m. a 1:00 p. m.
            </p>
            <p>Entregas en Medellín, Bello, Itagüí, Envigado y Sabaneta.</p>
          </address>
        </div>
      </div>

      <div className="border-t border-linea">
        <div
          className={`contenedor flex flex-col gap-2 pt-6 text-[13px] leading-snug text-texto-suave sm:flex-row sm:items-start sm:justify-between sm:gap-10 ${conAire ? 'pb-28' : 'pb-8'}`}
        >
          <p className="shrink-0">© 2026 Carsystem Repuestos S.A.S.</p>
          <p className="max-w-[640px] sm:text-right">
            Caso educativo de los Bootcamps Estud-IA: la empresa, los clientes y los registros son ficticios. Las fotos se
            generaron con IA y las personas no existen.
          </p>
        </div>
      </div>
    </footer>
  );
}
