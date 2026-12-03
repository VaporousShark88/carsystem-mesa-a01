import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Redirect, Route, Switch, useLocation } from 'wouter';
import type { Rol } from '@shared/tipos';
import { listarBandeja, salir } from '../api';
import {
  IconoBandeja,
  IconoBarraLateral,
  IconoCampanas,
  IconoCartera,
  IconoHistorial,
  IconoLuna,
  IconoMenu,
  IconoPrecio,
  IconoRecibo,
  IconoSalir,
  IconoSol,
  IconoTablero,
  IconoTienda,
  type ComponenteIcono,
} from '../componentes/iconos';
import { useEsEscritorio, useMenuColapsado, useTema, useTitulo } from '../preferencias';
import { INICIO_POR_ROL, NOMBRE_ROL, useGuardarSesion, useSesion } from '../sesion';
import { AvisosInventario, claseInsignia, useAvisosInventario } from './inventario';
import { botonIcono, iniciales } from './piezas';

const Bandeja = lazy(() => import('./Bandeja').then((m) => ({ default: m.Bandeja })));
const Tablero = lazy(() => import('./Tablero').then((m) => ({ default: m.Tablero })));
const Precios = lazy(() => import('./Precios').then((m) => ({ default: m.Precios })));
const Campanas = lazy(() => import('./Campanas').then((m) => ({ default: m.Campanas })));
const Cartera = lazy(() => import('./Cartera').then((m) => ({ default: m.Cartera })));
const Auditoria = lazy(() => import('./Auditoria').then((m) => ({ default: m.Auditoria })));
const MisCotizaciones = lazy(() => import('./MisCotizaciones').then((m) => ({ default: m.MisCotizaciones })));

interface Seccion {
  ruta: string;
  etiqueta: string;
  grupo: string;
  Icono: ComponenteIcono;
  roles: Rol[];
}

// El menú cambia con el rol. Es solo comodidad: quien decide qué puede hacer cada rol es la API.
const SECCIONES: Seccion[] = [
  { ruta: '/app/tablero', etiqueta: 'Tablero', grupo: 'Dirección', Icono: IconoTablero, roles: ['gerencia'] },
  { ruta: '/app/campanas', etiqueta: 'Campañas', grupo: 'Dirección', Icono: IconoCampanas, roles: ['gerencia'] },
  { ruta: '/app/cartera', etiqueta: 'Cartera e inventario', grupo: 'Dirección', Icono: IconoCartera, roles: ['gerencia'] },
  { ruta: '/app/bandeja', etiqueta: 'Bandeja', grupo: 'Operación', Icono: IconoBandeja, roles: ['asesor', 'gerencia'] },
  { ruta: '/app/precios', etiqueta: 'Precios', grupo: 'Operación', Icono: IconoPrecio, roles: ['asesor', 'gerencia'] },
  { ruta: '/app/auditoria', etiqueta: 'Auditoría', grupo: 'Control', Icono: IconoHistorial, roles: ['gerencia'] },
  { ruta: '/app/mis-cotizaciones', etiqueta: 'Mis cotizaciones', grupo: 'Mi cuenta', Icono: IconoRecibo, roles: ['cliente'] },
];

const esActiva = (ubicacion: string, ruta: string): boolean => ubicacion === ruta || ubicacion.startsWith(`${ruta}/`);

/**
 * Armazón de la aplicación interna. El menú descansa sobre el lienzo y el contenido vive en un
 * panel aparte. El menú se colapsa a una franja de iconos (botón o Ctrl+B) y la elección se recuerda.
 */
export function Armazon() {
  const [ubicacion, navegar] = useLocation();
  const sesion = useSesion();
  const guardarSesion = useGuardarSesion();
  const [tema, alternarTema] = useTema();
  const [colapsado, alternarMenu] = useMenuColapsado();
  const [abiertoEnMovil, setAbiertoEnMovil] = useState(false);
  const esEscritorio = useEsEscritorio();

  const usuario = sesion.data;
  useTitulo(SECCIONES.find((seccion) => esActiva(ubicacion, seccion.ruta))?.etiqueta ?? 'Aplicación');
  const esEquipo = usuario?.rol === 'asesor' || usuario?.rol === 'gerencia';

  // Mismo dato que usa la bandeja: el contador del menú no hace una consulta aparte.
  const abiertas = useQuery({
    queryKey: ['bandeja', 'abiertas'],
    queryFn: () => listarBandeja('abiertas'),
    refetchInterval: 15_000,
    enabled: esEquipo,
  });
  const pendientes = (abiertas.data ?? []).filter((s) => s.estado === 'pendiente_asesor').length;
  // Los avisos de inventario también se ven en el menú, junto a «Cartera e inventario».
  const { avisos: avisosInventario } = useAvisosInventario(usuario?.rol === 'gerencia');

  useEffect(() => {
    function alTeclear(evento: KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'b') {
        evento.preventDefault();
        alternarMenu();
      }
      if (evento.key === 'Escape') setAbiertoEnMovil(false);
    }
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [alternarMenu]);

  useEffect(() => setAbiertoEnMovil(false), [ubicacion]);

  if (sesion.isPending) {
    return <div className="flex min-h-dvh items-center justify-center bg-lienzo text-sm text-texto-suave">Cargando…</div>;
  }
  if (!usuario) return <Redirect to="/ingresar" />;

  const secciones = SECCIONES.filter((s) => s.roles.includes(usuario.rol));
  const inicio = INICIO_POR_ROL[usuario.rol];
  const actual = secciones.find((s) => esActiva(ubicacion, s.ruta));
  if (!actual) return <Redirect to={inicio} />;

  const grupos = [...new Set(secciones.map((s) => s.grupo))];

  async function cerrarSesion() {
    await salir().catch(() => undefined);
    guardarSesion(null);
    navegar('/ingresar');
  }

  // En pantallas angostas el menú es un cajón y siempre se muestra completo.
  const angosto = colapsado && !abiertoEnMovil;
  // Con el menú colapsado el texto se oculta a la vista, pero sigue nombrando el enlace para lectores de pantalla.
  const claseTexto = `truncate ${angosto ? 'lg:sr-only' : ''}`;
  const claseEnlace = (activa: boolean) =>
    `group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold pointer-coarse:min-h-11 transition-[background-color,color,box-shadow] duration-150 ${
      angosto ? 'lg:justify-center lg:px-0' : ''
    } ${activa ? 'bg-panel text-texto shadow-ficha' : 'text-texto-suave hover:bg-panel/60 hover:text-texto'}`;

  return (
    <div className="flex min-h-dvh bg-lienzo text-texto">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-accion focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-sobre-accion"
      >
        Saltar al contenido
      </a>
      {abiertoEnMovil && (
        <button
          type="button"
          aria-label="Cerrar el menú"
          onClick={() => setAbiertoEnMovil(false)}
          className="fixed inset-0 z-30 cursor-default bg-velo lg:hidden"
        />
      )}

      {/* En pantallas angostas el cajón cerrado queda fuera del foco: no se puede tabular hacia algo que no se ve. */}
      <aside
        aria-label="Menú principal"
        inert={!esEscritorio && !abiertoEnMovil}
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] shrink-0 flex-col gap-6 bg-lienzo px-3 py-4 transition-[translate] duration-300 ease-salida lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          abiertoEnMovil ? 'translate-x-0 shadow-flotante' : '-translate-x-full'
        } ${angosto ? 'lg:w-[68px]' : 'lg:w-[248px]'}`}
      >
        <div className={`flex min-h-11 items-center gap-2 ${angosto ? 'lg:justify-center' : 'justify-between pl-3'}`}>
          <Link href={inicio} className={`flex min-h-11 items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] whitespace-nowrap ${angosto ? 'lg:hidden' : ''}`}>
            <span aria-hidden="true" className="size-2 rounded-full bg-senal" />
            Carsystem CONNECT
          </Link>
          <button
            type="button"
            onClick={alternarMenu}
            aria-label={colapsado ? 'Expandir el menú' : 'Colapsar el menú'}
            aria-pressed={colapsado}
            title={`${colapsado ? 'Expandir' : 'Colapsar'} el menú (Ctrl+B)`}
            className={`${botonIcono} hidden hover:bg-panel lg:inline-flex`}
          >
            <IconoBarraLateral size={18} />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto">
          {grupos.map((grupo) => (
            <div key={grupo} className="flex flex-col gap-1">
              <p className={`px-3 pb-1 text-[11px] font-semibold tracking-[0.06em] text-texto-suave uppercase ${angosto ? 'lg:hidden' : ''}`}>
                {grupo}
              </p>
              {secciones
                .filter((s) => s.grupo === grupo)
                .map(({ ruta, etiqueta, Icono }) => {
                  const activa = esActiva(ubicacion, ruta);
                  const contador =
                    ruta === '/app/bandeja' && pendientes > 0
                      ? { valor: pendientes, nombre: `${pendientes} esperan respuesta` }
                      : ruta === '/app/cartera' && avisosInventario > 0
                        ? { valor: avisosInventario, nombre: `${avisosInventario} ${avisosInventario === 1 ? 'aviso' : 'avisos'} de inventario` }
                        : null;
                  return (
                    <Link
                      key={ruta}
                      href={ruta}
                      aria-current={activa ? 'page' : undefined}
                      title={angosto ? etiqueta : undefined}
                      className={claseEnlace(activa)}
                    >
                      <Icono size={18} weight={activa ? 'fill' : 'bold'} className={`shrink-0 ${activa ? 'text-senal' : ''}`} />
                      <span className={`flex-1 ${claseTexto}`}>{etiqueta}</span>
                      {contador !== null && (
                        <span aria-label={contador.nombre} className={`${claseInsignia} ${angosto ? 'lg:absolute lg:top-0.5 lg:right-1.5' : ''}`}>
                          {contador.valor}
                        </span>
                      )}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-1">
          <a href="/" title={angosto ? 'Catálogo público' : undefined} className={claseEnlace(false)}>
            <IconoTienda size={18} className="shrink-0" />
            <span className={claseTexto}>Catálogo público</span>
          </a>
          <button
            type="button"
            onClick={alternarTema}
            title={angosto ? (tema === 'claro' ? 'Tema oscuro' : 'Tema claro') : undefined}
            className={`${claseEnlace(false)} w-full cursor-pointer`}
          >
            {tema === 'claro' ? <IconoLuna size={18} className="shrink-0" /> : <IconoSol size={18} className="shrink-0" />}
            <span className={claseTexto}>{tema === 'claro' ? 'Tema oscuro' : 'Tema claro'}</span>
          </button>

          <div className={`mt-2 flex items-center gap-3 rounded-xl bg-panel p-2 shadow-ficha ${angosto ? 'lg:flex-col lg:gap-1 lg:p-1.5' : ''}`}>
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-texto text-xs font-bold text-fondo"
            >
              {iniciales(usuario.nombre)}
            </span>
            <div className={`flex min-w-0 flex-1 flex-col ${angosto ? 'lg:hidden' : ''}`}>
              <span className="text-[13px] leading-tight font-semibold">{usuario.nombre}</span>
              <span className="text-xs text-texto-suave">{NOMBRE_ROL[usuario.rol]}</span>
            </div>
            <button type="button" onClick={cerrarSesion} aria-label="Cerrar sesión" title="Cerrar sesión" className={botonIcono}>
              <IconoSalir size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Con el cajón abierto, el contenido de atrás queda fuera del foco y de los lectores de pantalla. */}
      <div inert={abiertoEnMovil} className="flex min-w-0 flex-1 flex-col lg:p-2 lg:pl-0">
        <div className="flex min-h-dvh flex-1 flex-col bg-panel lg:h-[calc(100dvh-16px)] lg:min-h-0 lg:rounded-2xl lg:border lg:border-linea">
          <div className="sticky top-0 z-10 flex min-h-13 shrink-0 items-center gap-2 border-b border-linea bg-panel px-4 lg:static lg:rounded-t-2xl lg:px-5">
            <button type="button" onClick={() => setAbiertoEnMovil(true)} aria-label="Abrir el menú" className={`${botonIcono} -ml-1.5 lg:hidden`}>
              <IconoMenu size={20} />
            </button>
            <p className="flex items-center gap-2 text-sm">
              <span className="text-texto-suave">{actual.grupo}</span>
              <span aria-hidden="true" className="text-linea-fuerte">
                /
              </span>
              <span className="font-semibold">{actual.etiqueta}</span>
            </p>
            {usuario.rol === 'gerencia' && <AvisosInventario />}
          </div>

          <main id="contenido" tabIndex={-1} className="min-h-0 flex-1 outline-none lg:overflow-y-auto">
            <Suspense fallback={<div className="p-8 text-sm text-texto-suave">Cargando…</div>}>
              <Switch>
                <Route path="/app/bandeja/:codigo?" component={Bandeja} />
                <Route path="/app/tablero" component={Tablero} />
                <Route path="/app/precios">{() => <Precios rol={usuario.rol} />}</Route>
                <Route path="/app/campanas" component={Campanas} />
                <Route path="/app/cartera" component={Cartera} />
                <Route path="/app/auditoria" component={Auditoria} />
                <Route path="/app/mis-cotizaciones" component={MisCotizaciones} />
                <Route>{() => <Redirect to={inicio} />}</Route>
              </Switch>
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}
