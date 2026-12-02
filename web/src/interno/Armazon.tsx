import { lazy, Suspense } from 'react';
import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import type { Rol } from '@shared/tipos';
import { salir } from '../api';
import {
  IconoBandeja,
  IconoEnlace,
  IconoHistorial,
  IconoPrecio,
  IconoRecibo,
  IconoSalir,
  type ComponenteIcono,
} from '../componentes/iconos';
import { useTemaOscuro } from '../paginas/Ingreso';
import { INICIO_POR_ROL, NOMBRE_ROL, useGuardarSesion, useSesion } from '../sesion';

const Bandeja = lazy(() => import('./Bandeja').then((m) => ({ default: m.Bandeja })));
const Precios = lazy(() => import('./Precios').then((m) => ({ default: m.Precios })));
const Auditoria = lazy(() => import('./Auditoria').then((m) => ({ default: m.Auditoria })));
const MisCotizaciones = lazy(() => import('./MisCotizaciones').then((m) => ({ default: m.MisCotizaciones })));

interface Seccion {
  ruta: string;
  etiqueta: string;
  Icono: ComponenteIcono;
  roles: Rol[];
}

// El menú cambia con el rol. Es solo comodidad: quien decide qué puede hacer cada rol es la API.
const SECCIONES: Seccion[] = [
  { ruta: '/app/bandeja', etiqueta: 'Bandeja', Icono: IconoBandeja, roles: ['asesor', 'gerencia'] },
  { ruta: '/app/precios', etiqueta: 'Precios', Icono: IconoPrecio, roles: ['asesor', 'gerencia'] },
  { ruta: '/app/auditoria', etiqueta: 'Auditoría', Icono: IconoHistorial, roles: ['gerencia'] },
  { ruta: '/app/mis-cotizaciones', etiqueta: 'Mis cotizaciones', Icono: IconoRecibo, roles: ['cliente'] },
];

/** Armazón de la aplicación interna: menú lateral por rol y el contenido de cada sección. */
export function Armazon() {
  useTemaOscuro();
  const [ubicacion, navegar] = useLocation();
  const sesion = useSesion();
  const guardarSesion = useGuardarSesion();

  if (sesion.isPending) {
    return <div className="flex min-h-dvh items-center justify-center bg-fondo text-sm text-texto-suave">Cargando…</div>;
  }
  const usuario = sesion.data;
  if (!usuario) return <Redirect to="/ingresar" />;

  const secciones = SECCIONES.filter((s) => s.roles.includes(usuario.rol));
  const inicio = INICIO_POR_ROL[usuario.rol];
  const permitida = secciones.some((s) => ubicacion === s.ruta || ubicacion.startsWith(`${s.ruta}/`));
  if (!permitida) return <Redirect to={inicio} />;

  async function cerrarSesion() {
    await salir().catch(() => undefined);
    guardarSesion(null);
    navegar('/ingresar');
  }

  return (
    <div className="min-h-dvh bg-fondo text-texto lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 flex flex-col gap-1 border-b border-linea bg-superficie px-3 py-2 lg:h-dvh lg:gap-6 lg:border-r lg:border-b-0 lg:px-3 lg:py-5">
        <div className="hidden items-center gap-2 px-3 text-[15px] font-semibold tracking-[-0.01em] lg:flex">
          <span aria-hidden="true" className="size-2 rounded-full bg-senal" />
          Carsystem CONNECT
        </div>

        <nav aria-label="Secciones" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {secciones.map(({ ruta, etiqueta, Icono }) => {
            const activa = ubicacion === ruta || ubicacion.startsWith(`${ruta}/`);
            return (
              <Link
                key={ruta}
                href={ruta}
                aria-current={activa ? 'page' : undefined}
                className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors duration-150 ${
                  activa ? 'bg-elevada text-texto' : 'text-texto-suave hover:bg-elevada/60 hover:text-texto'
                }`}
              >
                <Icono size={18} weight={activa ? 'fill' : 'bold'} className={activa ? 'text-senal' : ''} />
                {etiqueta}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={cerrarSesion}
            className="ml-auto flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-texto-suave transition-colors duration-150 hover:bg-elevada/60 hover:text-texto lg:hidden"
          >
            <IconoSalir size={18} />
            Salir
          </button>
        </nav>

        <div className="mt-auto hidden flex-col gap-1 lg:flex">
          <a
            href="/"
            className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-texto-suave transition-colors duration-150 hover:bg-elevada/60 hover:text-texto"
          >
            <IconoEnlace size={18} />
            Ver el catálogo público
          </a>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-linea px-3 pt-4">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold">{usuario.nombre}</span>
              <span className="text-xs text-texto-suave">{NOMBRE_ROL[usuario.rol]}</span>
            </div>
            <button
              type="button"
              onClick={cerrarSesion}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-texto-suave transition-[background-color,color,scale] duration-150 hover:bg-elevada hover:text-texto active:scale-95"
            >
              <IconoSalir size={18} />
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0">
        <Suspense fallback={<div className="p-8 text-sm text-texto-suave">Cargando…</div>}>
          <Switch>
            <Route path="/app/bandeja/:codigo?" component={Bandeja} />
            <Route path="/app/precios">{() => <Precios rol={usuario.rol} />}</Route>
            <Route path="/app/auditoria" component={Auditoria} />
            <Route path="/app/mis-cotizaciones" component={MisCotizaciones} />
            <Route>{() => <Redirect to={inicio} />}</Route>
          </Switch>
        </Suspense>
      </main>
    </div>
  );
}
