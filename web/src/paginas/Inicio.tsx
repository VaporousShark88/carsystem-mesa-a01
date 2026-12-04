import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { MarcaVehiculo, Referencia } from '@shared/tipos';
import { buscarReferencias, obtenerVehiculos, registrarLlegada } from '../api';
import { Asistente } from '../componentes/Asistente';
import { BuscadorVehiculo, type Vehiculo } from '../componentes/BuscadorVehiculo';
import { Link } from 'wouter';
import { IconoBuscar, IconoCerrar, IconoLuna, IconoSol, IconoTexto, IconoUsuario, IconoVehiculo } from '../componentes/iconos';
import { Escenas } from '../componentes/Escenas';
import { Foto } from '../componentes/Foto';
import { Marca } from '../componentes/Marca';
import { botonIcono, botonPrincipal, Segmentado } from '../componentes/ui';
import { useTema, useTitulo } from '../preferencias';
import { TarjetaCargando, TarjetaProducto } from '../componentes/TarjetaProducto';
import { cargarVitrina } from '../visor/modelos';

// La hoja de cotización (con la validación) se descarga solo cuando alguien pulsa «Cotizar».
const HojaCotizacion = lazy(() =>
  import('../componentes/HojaCotizacion').then((modulo) => ({ default: modulo.HojaCotizacion })),
);
// La vitrina 3D (con three.js) también se descarga solo al abrirla.
const Vitrina3D = lazy(() => cargarVitrina().then((modulo) => ({ default: modulo.Vitrina3D })));

type Modo = 'vehiculo' | 'texto';
type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; referencias: Referencia[] };

/** Código de campaña del enlace de entrada (?c=WA-CMP01). Se guarda con la cotización. */
function campanaDelEnlace(): string | null {
  const codigo = new URLSearchParams(window.location.search).get('c')?.trim().toUpperCase();
  return codigo && /^[A-Z0-9]{2,6}-[A-Z0-9]{3,12}$/.test(codigo) ? codigo : null;
}

/**
 * Quien llega con un enlace de campaña o desde otra página (una red social, una landing page) queda
 * en el panel de llegadas del tablero. Una vez por pestaña, y de la página anterior solo va el dominio.
 */
function avisarLlegada(codigo: string | null): void {
  let referente: string | undefined;
  try {
    const anterior = document.referrer ? new URL(document.referrer) : null;
    if (anterior && anterior.host !== window.location.host) referente = anterior.origin;
  } catch {
    // Una página anterior ilegible se ignora.
  }
  if (!codigo && !referente) return;
  const clave = `llegada:${codigo ?? referente}`;
  try {
    if (window.sessionStorage.getItem(clave)) return;
    window.sessionStorage.setItem(clave, '1');
  } catch {
    // Sin almacenamiento del navegador se avisa igual.
  }
  registrarLlegada({ codigo: codigo ?? undefined, referente });
}

/** Quien llega desde su encuesta trae la referencia sugerida (?ref=) y su cotización de origen (?desde=). */
function llegadaDesdeEncuesta(): { referencia: string; origen: string | null } {
  const parametros = new URLSearchParams(window.location.search);
  const referencia = parametros.get('ref')?.trim().toUpperCase() ?? '';
  const origen = parametros.get('desde')?.trim().toUpperCase() ?? '';
  return {
    referencia: /^[A-Z]{2}-\d{3}$/.test(referencia) ? referencia : '',
    origen: /^CS-[A-Z2-9]{6}$/.test(origen) ? origen : null,
  };
}

function tituloResultados(vehiculo: Vehiculo, texto: string, total: number): string {
  const cuenta = total === 1 ? '1 repuesto' : `${total} repuestos`;
  if (vehiculo.marca) {
    const nombre = [vehiculo.linea ?? vehiculo.marca, vehiculo.anio].filter(Boolean).join(' ');
    return `${cuenta} para tu ${nombre}`;
  }
  return texto ? `${cuenta} para «${texto}»` : 'Todo el catálogo';
}

const MODOS: { modo: Modo; etiqueta: string; Icono: typeof IconoVehiculo }[] = [
  { modo: 'vehiculo', etiqueta: 'Por vehículo', Icono: IconoVehiculo },
  { modo: 'texto', etiqueta: 'Por nombre o referencia', Icono: IconoTexto },
];

export function Inicio() {
  const [marcas, setMarcas] = useState<MarcaVehiculo[]>([]);
  const llegada = useMemo(llegadaDesdeEncuesta, []);
  const [modo, setModo] = useState<Modo>(llegada.referencia ? 'texto' : 'vehiculo');
  const [vehiculo, setVehiculo] = useState<Vehiculo>({});
  const [texto, setTexto] = useState(llegada.referencia);
  const [textoBuscado, setTextoBuscado] = useState(llegada.referencia);
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [enCotizacion, setEnCotizacion] = useState<Referencia | null>(null);
  // El asistente puede proponer otra cantidad; desde una tarjeta siempre arranca en una.
  const [cantidadInicial, setCantidadInicial] = useState(1);
  const [enVitrina, setEnVitrina] = useState<Referencia | null>(null);
  const campana = useMemo(campanaDelEnlace, []);
  useEffect(() => avisarLlegada(campana), [campana]);
  const [tema, alternarTema] = useTema();
  useTitulo('Catálogo de repuestos');

  useEffect(() => {
    obtenerVehiculos()
      .then(setMarcas)
      .catch(() => setMarcas([]));
  }, [intento]);

  // El texto espera a que la persona deje de escribir.
  useEffect(() => {
    const espera = window.setTimeout(() => setTextoBuscado(texto.trim()), 250);
    return () => window.clearTimeout(espera);
  }, [texto]);

  useEffect(() => {
    const control = new AbortController();
    setEstado((actual) => (actual.tipo === 'listo' ? actual : { tipo: 'cargando' }));
    buscarReferencias({ ...vehiculo, q: textoBuscado || undefined }, control.signal)
      .then((referencias) => setEstado({ tipo: 'listo', referencias }))
      .catch((error: unknown) => {
        if (control.signal.aborted) return;
        setEstado({
          tipo: 'error',
          mensaje: error instanceof Error ? error.message : 'No pudimos cargar el catálogo.',
        });
      });
    return () => control.abort();
  }, [vehiculo, textoBuscado, intento]);

  // Un modo a la vez: al cambiar se limpia el filtro del otro, para que el resultado se entienda.
  function cambiarModo(nuevo: Modo) {
    if (nuevo === modo) return;
    setModo(nuevo);
    setVehiculo({});
    setTexto('');
    setTextoBuscado('');
  }

  function limpiar() {
    setVehiculo({});
    setTexto('');
    setTextoBuscado('');
  }

  const cotizar = useCallback((referencia: Referencia, cantidad = 1) => {
    setCantidadInicial(cantidad);
    setEnCotizacion(referencia);
  }, []);

  const cerrarCotizacion = useCallback(() => {
    setEnCotizacion(null);
    // Una venta posterior puede cambiar las existencias: se refresca el catálogo al volver.
    setIntento((n) => n + 1);
  }, []);

  const referencias = estado.tipo === 'listo' ? estado.referencias : [];
  const firma = `${vehiculo.marca ?? ''}|${vehiculo.linea ?? ''}|${vehiculo.anio ?? ''}|${textoBuscado}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#resultados"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-accion focus:px-5 focus:py-3 focus:font-semibold focus:text-sobre-accion"
      >
        Saltar a los repuestos
      </a>

      <header className="sticky top-0 z-30 border-b border-linea/70 bg-fondo/80 backdrop-blur-xl">
        <div className="contenedor flex min-h-14 items-center justify-between gap-6">
          <Marca tamano={26} className="text-[16px]" />
          <div className="flex items-center gap-2">
            <p className="mr-3 hidden text-[13px] text-texto-suave md:block">
              Guayabal, Medellín · Lun a vie 7:30–18:00 · Sáb 7:30–13:00
            </p>
            <button
              type="button"
              onClick={alternarTema}
              aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
              className={botonIcono}
            >
              {tema === 'claro' ? <IconoLuna size={18} /> : <IconoSol size={18} />}
            </button>
            <Link
              href="/ingresar"
              className="-mr-2 inline-flex min-h-10 items-center pointer-coarse:min-h-11 gap-2 rounded-full px-3 text-sm font-semibold transition-colors duration-150 hover:bg-superficie"
            >
              <IconoUsuario size={16} />
              Ingresar
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="contenedor flex flex-col gap-9 pt-14 pb-12 sm:pt-20 sm:pb-16">
          <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="entrada flex max-w-[820px] flex-col gap-5">
              <h1 className="text-[clamp(2.5rem,6.2vw,4.75rem)] leading-[0.98] font-bold tracking-[-0.04em] text-balance lg:text-[clamp(3rem,5vw,4.5rem)]">
                Tu repuesto, cotizado <span className="text-senal">en segundos.</span>
              </h1>
              <p className="max-w-[560px] text-lg leading-[1.45] tracking-[-0.005em] text-texto-suave text-pretty">
                Para talleres y particulares. Elige tu vehículo: si la pieza está en bodega, recibes precio y vigencia al
                instante; si no, un asesor te responde con la alternativa.
              </p>
            </div>
            <div className="entrada entrada-2 relative hidden overflow-hidden rounded-[24px] bg-superficie lg:block">
              <Foto nombre="08-cotizacion" sizes="(min-width: 1024px) 580px, 100vw" className="aspect-[5/4] w-full object-cover object-[50%_80%]" />
            </div>
          </div>

          <div className="entrada entrada-2 flex flex-col gap-3">
            <Segmentado
              nombre="Cómo quieres buscar"
              valor={modo}
              onCambio={cambiarModo}
              opciones={MODOS.map(({ modo: opcion, etiqueta, Icono }) => ({
                valor: opcion,
                etiqueta: (
                  <>
                    <Icono size={16} />
                    {etiqueta}
                  </>
                ),
              }))}
            />

            {modo === 'vehiculo' ? (
              <BuscadorVehiculo marcas={marcas} valor={vehiculo} onCambio={setVehiculo} />
            ) : (
              <label className="aparecer flex min-h-[68px] items-center gap-3 rounded-2xl bg-elevada px-5 shadow-flotante transition-shadow duration-150 focus-within:shadow-[0_0_0_2px_var(--texto)]">
                <IconoBuscar size={20} className="shrink-0 text-texto-suave" />
                <span className="sr-only">Buscar por nombre o referencia</span>
                <input
                  type="search"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  maxLength={60}
                  autoFocus
                  placeholder="Batería, pastillas, FR-101…"
                  className="h-14 w-full bg-transparent text-lg font-medium tracking-[-0.01em] outline-none placeholder:font-normal placeholder:text-texto-suave [&::-webkit-search-cancel-button]:hidden"
                />
                {texto && (
                  <button
                    type="button"
                    onClick={() => setTexto('')}
                    aria-label="Borrar la búsqueda"
                    className="-mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-texto-suave transition-[scale,color,background-color] duration-150 hover:bg-superficie hover:text-texto active:scale-90"
                  >
                    <IconoCerrar size={16} />
                  </button>
                )}
              </label>
            )}
          </div>
        </section>

        <section id="resultados" className="contenedor flex scroll-mt-20 flex-col gap-6 pb-20">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1.5 border-t border-linea pt-7">
            <h2 aria-live="polite" className="text-[28px] leading-[1.1] font-bold tracking-[-0.03em]">
              {estado.tipo === 'listo' ? tituloResultados(vehiculo, textoBuscado, referencias.length) : 'Catálogo'}
            </h2>
            <p className="text-sm text-texto-suave">
              Existencias del conteo físico. Entregas en Medellín, Bello, Itagüí, Envigado y Sabaneta.
            </p>
          </div>

          {estado.tipo === 'cargando' && (
            <ul className="cuadricula" aria-label="Cargando el catálogo">
              {Array.from({ length: 6 }, (_, i) => (
                <TarjetaCargando key={i} />
              ))}
            </ul>
          )}

          {estado.tipo === 'error' && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-tarjeta bg-superficie p-7">
              <h3 className="text-xl font-bold tracking-[-0.03em]">No pudimos cargar el catálogo</h3>
              <p className="max-w-xl text-[15px] text-texto-suave">{estado.mensaje}</p>
              <button type="button" onClick={() => setIntento((n) => n + 1)} className={botonPrincipal}>
                Intentar de nuevo
              </button>
            </div>
          )}

          {estado.tipo === 'listo' && referencias.length === 0 && (
            <div className="flex flex-col items-start gap-3 rounded-tarjeta bg-superficie p-7">
              <h3 className="text-xl font-bold tracking-[-0.03em]">No encontramos esa pieza en el catálogo</h3>
              <p className="max-w-xl text-[15px] text-texto-suave">
                Prueba con otro nombre o cambia el vehículo. Hoy manejamos 12 referencias de frenos, motor, suspensión,
                eléctrico, refrigeración y filtros.
              </p>
              <button type="button" onClick={limpiar} className={botonPrincipal}>
                Ver todo el catálogo
              </button>
            </div>
          )}

          {estado.tipo === 'listo' && referencias.length > 0 && (
            <ul key={firma} className="cuadricula">
              {referencias.map((referencia, indice) => (
                <TarjetaProducto
                  key={referencia.sku}
                  referencia={referencia}
                  vehiculo={vehiculo}
                  indice={indice}
                  onCotizar={cotizar}
                  onVer3D={setEnVitrina}
                />
              ))}
            </ul>
          )}
        </section>

        <Escenas />
      </main>

      <footer className="border-t border-linea">
        {/* Abajo queda aire para el botón del asistente, que flota en la esquina. */}
        <div className="contenedor flex flex-col gap-1.5 pt-6 pb-24 text-[13px] text-texto-suave sm:flex-row sm:items-center sm:justify-between">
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

      {enVitrina && (
        <Suspense fallback={null}>
          <Vitrina3D
            key={enVitrina.sku}
            referencia={enVitrina}
            onCerrar={(quiereCotizar) => {
              setEnVitrina(null);
              if (quiereCotizar) cotizar(enVitrina);
            }}
          />
        </Suspense>
      )}

      {enCotizacion && (
        <Suspense fallback={null}>
          <HojaCotizacion
            key={enCotizacion.sku}
            referencia={enCotizacion}
            vehiculo={vehiculo}
            campana={campana}
            origen={llegada.origen}
            cantidadInicial={cantidadInicial}
            onCerrar={cerrarCotizacion}
          />
        </Suspense>
      )}

      <Asistente onCotizar={cotizar} />
    </div>
  );
}
