import { Link } from 'wouter';
import { EncabezadoPublico } from '../componentes/EncabezadoPublico';
import { Foto, type NombreFoto } from '../componentes/Foto';
import { IconoCamion, IconoEnlace, IconoFlecha, IconoReloj, IconoVehiculo } from '../componentes/iconos';
import { Pie } from '../componentes/MarcoPublico';
import { botonGrande, botonPrincipal, botonSecundario, iniciales } from '../componentes/ui';
import { useTitulo } from '../preferencias';

/*
  Sobre nosotros. Todo sale del expediente de Carsystem (julio a septiembre de 2026): la fundación, el
  equipo, la sede, la cobertura, el comunicado de la gerencia y los objetivos de 2027. Nada se inventa:
  la empresa es un caso educativo y el pie lo dice.
*/

const CIFRAS = [
  { valor: '2009', etiqueta: 'Año de fundación' },
  { valor: '9', etiqueta: 'Personas en el equipo' },
  { valor: '12', etiqueta: 'Referencias en 6 categorías' },
  { valor: '5', etiqueta: 'Municipios con entrega' },
  { valor: '2', etiqueta: 'Rutas de entrega al día' },
];

const DIFERENCIAS = [
  {
    Icono: IconoVehiculo,
    titulo: 'La pieza correcta',
    texto:
      'Nuestra diferencia siempre ha sido la asesoría técnica: identificar la referencia que le sirve a tu vehículo antes de venderla.',
  },
  {
    Icono: IconoCamion,
    titulo: 'Entrega rápida',
    texto: 'Dos rutas en moto, a las 10:00 a. m. y a las 3:00 p. m., por Medellín, Bello, Itagüí, Envigado y Sabaneta.',
  },
  {
    Icono: IconoReloj,
    titulo: 'Respuesta en segundos',
    texto:
      'Con Carsystem CONNECT, si la pieza está en bodega recibes el precio y su vigencia al instante. Si no, un asesor te responde.',
  },
];

const HISTORIA = [
  { cuando: '2009', titulo: 'Abrimos en Guayabal', texto: 'Repuestos con asesoría técnica para talleres y propietarios de vehículos del Valle de Aburrá.' },
  { cuando: '2009 – 2026', titulo: 'Crecimos con los talleres', texto: 'Compran de forma recurrente y con crédito. Hoy son el 59 % de lo que vendemos.' },
  {
    cuando: 'Julio a septiembre de 2026',
    titulo: 'Nos medimos sin maquillaje',
    texto: '96 cotizaciones, 45,8 % ganadas y una mediana de 4 horas para responder. Cuanto más tardábamos, menos vendíamos.',
  },
  { cuando: 'Octubre de 2026', titulo: 'Abrimos nuestra información', texto: 'La gerencia entregó el expediente completo a equipos consultores para transformar la cotización.' },
  {
    cuando: 'Diciembre de 2026',
    titulo: 'Lanzamos Carsystem CONNECT',
    texto: 'El catálogo, la cotización en segundos y el seguimiento, en la misma aplicación que usan asesores, bodega y gerencia.',
    actual: true,
  },
];

const EQUIPO: { foto: NombreFoto; area: string; texto: string; posicion?: string }[] = [
  { foto: '04-ingreso', area: 'Asesoría', texto: 'Atienden cada solicitud y confirman la compatibilidad.', posicion: 'object-[50%_28%]' },
  { foto: '06-inventario', area: 'Bodega', texto: 'Cuentan, alistan y avisan cuando hay que pedir.', posicion: 'object-[40%_50%]' },
  { foto: '09-entrega', area: 'Entregas', texto: 'Llevan cada pedido en las rutas de la mañana y la tarde.', posicion: 'object-[55%_50%]' },
  { foto: '05-tablero', area: 'Gerencia', texto: 'Decide con el tablero frente a la línea base.', posicion: 'object-[62%_50%]' },
];

const OBJETIVOS = [
  { codigo: 'OE-1', titulo: 'Vender más sin perder la asesoría', texto: 'Crecer 20 % en ventas en 2027 conservando la asesoría técnica.' },
  { codigo: 'OE-2', titulo: 'Responder con certeza', texto: 'Que sepas rápido si tenemos la pieza, cuánto vale y cuándo la recibes.' },
  { codigo: 'OE-3', titulo: 'Recuperar y crecer en talleres', texto: 'Más talleres con compra mensual, y saber por qué algunos dejan de comprar.' },
  { codigo: 'OE-4', titulo: 'Atraer particulares de forma medible', texto: 'Saber qué comunicación trae clientes que de verdad compran.' },
  { codigo: 'OE-5', titulo: 'Decidir con información confiable', texto: 'Inventario, cotizaciones y ventas en los que la gerencia pueda confiar.' },
  { codigo: 'OE-6', titulo: 'Proteger la operación', texto: 'Cuidar los datos de los clientes y seguir atendiendo aunque algo falle.' },
];

const CONSTRUCTORES = [
  { nombre: 'Sebastián Jiménez', disciplina: 'IA y automatización' },
  { nombre: 'Eliana Marcela Orozco Arias', disciplina: 'Cloud y ciberseguridad' },
  { nombre: 'Felipe Carrillo', disciplina: 'Análisis y visualización de datos' },
  { nombre: 'Trinidad Elena Sánchez Ospina', disciplina: 'IA y automatización' },
  { nombre: 'Angie Pamplona', disciplina: 'IA y automatización' },
];

const antetitulo = 'text-[13px] font-semibold tracking-[0.12em] text-senal-texto uppercase';
const tituloSeccion = 'text-[clamp(1.85rem,3.6vw,2.75rem)] leading-[1.04] font-bold tracking-[-0.035em] text-balance';
const bajada = 'text-lg leading-[1.5] text-texto-suave text-pretty';

export function Nosotros() {
  useTitulo('Sobre nosotros');

  return (
    <div className="flex min-h-dvh flex-col">
      <EncabezadoPublico />

      <main className="flex flex-1 flex-col">
        {/* Portada */}
        <section className="contenedor grid items-center gap-x-14 gap-y-10 pt-12 pb-16 sm:pt-20 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
          <div className="entrada flex flex-col items-start gap-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-linea px-3.5 py-1.5 text-[13px] font-semibold">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-senal" />
              Sobre nosotros · Desde 2009
            </p>
            <h1 className="text-[clamp(2.5rem,5.8vw,4.5rem)] leading-[0.98] font-bold tracking-[-0.045em] text-balance">
              Diecisiete años encontrando <span className="text-senal">la pieza correcta.</span>
            </h1>
            <p className={`${bajada} max-w-[560px]`}>
              Carsystem Repuestos vende repuestos a talleres mecánicos y a propietarios de vehículos del Valle de Aburrá.
              Compramos a distribuidores e importadores nacionales y te ayudamos a elegir la referencia que le sirve a tu
              carro.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/" className={`${botonPrincipal} ${botonGrande}`}>
                Cotiza tu repuesto
                <IconoFlecha size={16} />
              </Link>
              <a href="#visitanos" className={`${botonSecundario} ${botonGrande}`}>
                Dónde encontrarnos
              </a>
            </div>
          </div>

          <div className="entrada entrada-2 relative">
            <div className="relative overflow-hidden rounded-[28px] bg-superficie">
              <Foto
                nombre="11-asesoria"
                sizes="(min-width: 1024px) 560px, 100vw"
                className="aspect-[4/3] w-full object-cover object-[45%_50%] lg:aspect-[5/5.2]"
              />
            </div>
            <div className="absolute -bottom-6 left-5 flex items-center gap-3.5 rounded-2xl border border-linea bg-elevada px-4 py-3.5 shadow-flotante sm:left-[-24px]">
              <span className="text-[34px] leading-none font-bold tracking-[-0.04em] tabular-nums">59 %</span>
              <span className="max-w-[150px] text-[13px] leading-snug text-texto-suave">de lo que vendemos va a talleres mecánicos</span>
            </div>
          </div>
        </section>

        {/* Cifras */}
        <section aria-label="Carsystem en cifras" className="border-y border-linea bg-superficie/60">
          <dl className="contenedor grid grid-cols-2 gap-y-8 py-10 sm:grid-cols-3 lg:grid-cols-5">
            {CIFRAS.map(({ valor, etiqueta }, indice) => (
              <div
                key={etiqueta}
                className={`flex flex-col gap-1.5 px-1 lg:px-6 ${indice > 0 ? 'lg:border-l lg:border-linea' : 'lg:pl-0'} ${indice === CIFRAS.length - 1 ? 'max-sm:col-span-2' : ''}`}
              >
                <dt className="order-2 text-[14px] leading-snug text-texto-suave">{etiqueta}</dt>
                <dd className="order-1 text-[clamp(2.25rem,4vw,3rem)] leading-none font-bold tracking-[-0.045em] tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Lo que nos diferencia */}
        <section aria-labelledby="diferencia" className="contenedor flex flex-col gap-10 pt-20 pb-20">
          <div className="flex max-w-[680px] flex-col gap-3">
            <p className={antetitulo}>Lo que nos diferencia</p>
            <h2 id="diferencia" className={tituloSeccion}>
              Asesoría de mostrador, a la velocidad de hoy.
            </h2>
          </div>
          <ul className="grid gap-4 md:grid-cols-3">
            {DIFERENCIAS.map(({ Icono, titulo, texto }) => (
              <li key={titulo} className="flex flex-col gap-4 rounded-tarjeta border border-linea bg-elevada p-7">
                <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-2xl bg-senal-fondo text-senal-texto">
                  <Icono size={24} />
                </span>
                <h3 className="text-xl font-bold tracking-[-0.025em]">{titulo}</h3>
                <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">{texto}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Palabras de la gerencia: siempre sobre tinta, como la vitrina del inicio. */}
        <section aria-labelledby="gerencia" className="contenedor pb-20">
          <figure className="relative overflow-hidden rounded-[28px] bg-[#0b0b0f] px-7 py-12 text-white sm:px-14 sm:py-16">
            <div aria-hidden="true" className="absolute -top-24 -right-24 size-72 rounded-full bg-[#ff5b1f]/20 blur-3xl" />
            <h2 id="gerencia" className="sr-only">
              Palabras de la gerencia
            </h2>
            <span aria-hidden="true" className="block text-[88px] leading-[0.6] font-bold text-[#ff5b1f]">
              “
            </span>
            <blockquote className="relative mt-4 max-w-[900px] text-[clamp(1.5rem,3.2vw,2.35rem)] leading-[1.2] font-semibold tracking-[-0.025em] text-balance">
              Durante diecisiete años crecimos gracias a la confianza de los talleres y al conocimiento de nuestro equipo.
              Quiero entender cómo una persona pasa de descubrir Carsystem a encontrar el repuesto correcto, recibir respuesta,
              comprar y volver.
            </blockquote>
            <figcaption className="relative mt-8 flex items-center gap-3.5">
              <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-white/10 text-sm font-bold">
                HC
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-semibold">Hernán Castaño</span>
                <span className="text-sm text-white/65">Gerente general y fundador</span>
              </span>
            </figcaption>
          </figure>
        </section>

        {/* Historia */}
        <section aria-labelledby="historia" className="border-t border-linea">
          <div className="contenedor grid gap-x-16 gap-y-12 pt-20 pb-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
              <div className="flex flex-col gap-3">
                <p className={antetitulo}>Nuestra historia</p>
                <h2 id="historia" className={tituloSeccion}>
                  De la libreta del mostrador a la cotización en segundos.
                </h2>
              </div>
              <div className="relative overflow-hidden rounded-tarjeta bg-superficie max-lg:hidden">
                <Foto nombre="03-talleres" sizes="480px" className="aspect-[4/3] w-full object-cover object-[30%_50%]" />
              </div>
            </div>

            <ol className="relative flex flex-col">
              {HISTORIA.map(({ cuando, titulo, texto, actual }, indice) => (
                <li key={titulo} className="relative grid grid-cols-[28px_1fr] gap-x-5 pb-10 last:pb-0">
                  {indice < HISTORIA.length - 1 && (
                    <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-0.5 rounded-full bg-linea" />
                  )}
                  <span
                    aria-hidden="true"
                    className={`relative mt-1 flex size-7 items-center justify-center rounded-full border-2 ${actual ? 'border-senal bg-senal' : 'border-linea-fuerte bg-fondo'}`}
                  >
                    {actual && <span className="size-2 rounded-full bg-white" />}
                  </span>
                  <div className="flex flex-col gap-1.5">
                    <p className={`text-[13px] font-semibold tracking-[0.04em] uppercase ${actual ? 'text-senal-texto' : 'text-texto-suave'}`}>{cuando}</p>
                    <h3 className="text-[22px] leading-tight font-bold tracking-[-0.025em]">{titulo}</h3>
                    <p className="max-w-[520px] text-[16px] leading-relaxed text-texto-suave text-pretty">{texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Equipo */}
        <section aria-labelledby="equipo" className="border-t border-linea bg-superficie/60">
          <div className="contenedor flex flex-col gap-10 pt-20 pb-20">
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <div className="flex max-w-[640px] flex-col gap-3">
                <p className={antetitulo}>Nuestro equipo</p>
                <h2 id="equipo" className={tituloSeccion}>
                  Nueve personas detrás de cada pedido.
                </h2>
              </div>
              <p className={`${bajada} max-w-[420px]`}>Asesoría, bodega, entregas, administración y gerencia, en la misma aplicación con la que tú cotizas.</p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {EQUIPO.map(({ foto, area, texto, posicion = '' }) => (
                <li key={foto} className="group flex flex-col overflow-hidden rounded-tarjeta border border-linea bg-elevada">
                  <div className="relative overflow-hidden bg-superficie">
                    <Foto
                      nombre={foto}
                      sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
                      className={`aspect-[4/3.4] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none ${posicion}`}
                    />
                  </div>
                  <div className="flex flex-col gap-1 p-5">
                    <h3 className="text-lg font-bold tracking-[-0.02em]">{area}</h3>
                    <p className="text-[15px] leading-snug text-texto-suave">{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Objetivos 2027 */}
        <section aria-labelledby="horizonte" className="contenedor flex flex-col gap-10 pt-20 pb-20">
          <div className="flex max-w-[680px] flex-col gap-3">
            <p className={antetitulo}>Horizonte 2027</p>
            <h2 id="horizonte" className={tituloSeccion}>
              Seis objetivos para crecer sin perder lo que nos trajo hasta aquí.
            </h2>
          </div>
          <ol className="grid gap-px overflow-hidden rounded-tarjeta border border-linea bg-linea sm:grid-cols-2 lg:grid-cols-3">
            {OBJETIVOS.map(({ codigo, titulo, texto }) => (
              <li key={codigo} className="flex flex-col gap-2.5 bg-fondo p-7">
                <span className="font-mono text-[13px] font-medium text-senal-texto">{codigo}</span>
                <h3 className="text-lg leading-snug font-bold tracking-[-0.02em]">{titulo}</h3>
                <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Visítanos */}
        <section id="visitanos" aria-labelledby="visitanos-titulo" className="contenedor scroll-mt-24 pb-20">
          <div className="grid overflow-hidden rounded-[28px] border border-linea bg-elevada lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-8 p-7 sm:p-12">
              <div className="flex flex-col gap-3">
                <p className={antetitulo}>Visítanos</p>
                <h2 id="visitanos-titulo" className={tituloSeccion}>
                  Guayabal, Medellín.
                </h2>
              </div>
              <dl className="grid gap-6 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <dt className="text-sm font-semibold">Horario</dt>
                  <dd className="text-[15px] leading-relaxed text-texto-suave">
                    Lunes a viernes, 7:30 a. m. a 6:00 p. m.
                    <br />
                    Sábados, 7:30 a. m. a 1:00 p. m.
                    <br />
                    Domingos y festivos, cerrado.
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5">
                  <dt className="text-sm font-semibold">Entregas</dt>
                  <dd className="text-[15px] leading-relaxed text-texto-suave">
                    Medellín, Bello, Itagüí, Envigado y Sabaneta. Rutas a las 10:00 a. m. y a las 3:00 p. m.
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <dt className="text-sm font-semibold">Cotizaciones</dt>
                  <dd className="text-[15px] leading-relaxed text-texto-suave">
                    A cualquier hora en esta página. Si la pieza está en bodega, el precio llega al instante; si no, un asesor
                    te responde en el horario de atención.
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-3">
                <Link href="/" className={`${botonPrincipal} ${botonGrande}`}>
                  Cotiza tu repuesto
                  <IconoFlecha size={16} />
                </Link>
                <Link href="/ayuda" className={`${botonSecundario} ${botonGrande}`}>
                  Preguntas frecuentes
                </Link>
              </div>
            </div>
            <div className="relative min-h-[260px] overflow-hidden bg-superficie">
              <Foto nombre="02-particulares" sizes="(min-width: 1024px) 560px, 100vw" className="absolute inset-0 size-full object-cover object-[50%_38%]" />
            </div>
          </div>
        </section>

        {/* Quién construyó CONNECT */}
        <section aria-labelledby="mesa" className="border-t border-linea">
          <div className="contenedor grid gap-x-14 gap-y-8 pt-16 pb-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="flex flex-col items-start gap-4">
              <p className={antetitulo}>Quién construyó Carsystem CONNECT</p>
              <h2 id="mesa" className="text-[26px] leading-tight font-bold tracking-[-0.03em] text-balance">
                La mesa A-01 del Bootcamp 2 «Carsystem 360», nivel alto.
              </h2>
              <p className="text-[15px] leading-relaxed text-texto-suave text-pretty">
                ESUMER y Estud-IA, diciembre de 2026. El código, las decisiones y los aportes de cada integrante están en el
                repositorio.
              </p>
              <a
                href="https://github.com/VaporousShark88/carsystem-mesa-a01"
                target="_blank"
                rel="noreferrer"
                className={`${botonSecundario} mt-1`}
              >
                Ver el repositorio
                <IconoEnlace size={15} />
                <span className="sr-only">(se abre en otra pestaña)</span>
              </a>
            </div>
            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {CONSTRUCTORES.map(({ nombre, disciplina }) => (
                <li key={nombre} className="flex items-center gap-3.5 border-b border-linea py-3.5">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-superficie text-[13px] font-bold">
                    {iniciales(nombre)}
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate font-semibold">{nombre}</span>
                    <span className="text-[13px] text-texto-suave">{disciplina}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <Pie />
    </div>
  );
}
