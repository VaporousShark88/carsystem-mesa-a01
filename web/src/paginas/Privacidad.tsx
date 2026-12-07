import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { EncabezadoPublico } from '../componentes/EncabezadoPublico';
import { IconoCheck } from '../componentes/iconos';
import { Pie } from '../componentes/MarcoPublico';
import { useTitulo } from '../preferencias';

/*
  Política de tratamiento de datos personales (Ley 1581 de 2012 y Decreto 1377 de 2013, compilado en
  el Decreto 1074 de 2015). Describe lo que hace la aplicación publicada, nada más: cada dato, cada
  encargado y cada plazo se puede comprobar en el código (api/src/db/esquema.ts, api/src/servicios/ia.ts,
  api/src/servicios/asistente.ts, web/src/whatsapp.ts) y en docs/despliegue.md.
*/

const SECCIONES = [
  { id: 'responsable', titulo: 'Quién es el responsable' },
  { id: 'datos', titulo: 'Qué datos tratamos' },
  { id: 'finalidades', titulo: 'Para qué los usamos' },
  { id: 'autorizaciones', titulo: 'Tus autorizaciones' },
  { id: 'ia', titulo: 'Inteligencia artificial' },
  { id: 'encargados', titulo: 'Con quién los compartimos' },
  { id: 'conservacion', titulo: 'Cuánto tiempo los guardamos' },
  { id: 'derechos', titulo: 'Tus derechos' },
  { id: 'ejercer', titulo: 'Cómo ejercerlos' },
  { id: 'seguridad', titulo: 'Cómo los protegemos' },
  { id: 'cookies', titulo: 'Cookies y almacenamiento' },
  { id: 'cambios', titulo: 'Cambios y vigencia' },
] as const;

const RESUMEN = [
  'Para cotizar solo pedimos tu nombre (o el de tu taller) y tu correo.',
  'El seguimiento necesita una autorización aparte: máximo dos mensajes, cada uno con su enlace de baja.',
  'No vendemos ni cedemos tus datos. La IA nunca recibe tu nombre ni tu correo.',
  'Puedes conocer, corregir o pedir que borremos tus datos cuando quieras.',
];

const DATOS = [
  { dato: 'Nombre o nombre del taller', cuando: 'Al cotizar', para: 'Dirigirnos a ti en la cotización y en los correos.' },
  { dato: 'Correo electrónico', cuando: 'Al cotizar', para: 'Enviarte la cotización, su enlace de consulta y, si lo autorizas, el seguimiento.' },
  {
    dato: 'Tipo de cliente y cómo nos conociste',
    cuando: 'Al cotizar',
    para: 'Aplicar la tarifa de talleres o de particulares y saber qué canales nos traen clientes.',
  },
  {
    dato: 'Vehículo, referencia, cantidad y tu mensaje',
    cuando: 'Al cotizar',
    para: 'Calcular el precio, revisar existencias y que el asesor entienda la urgencia.',
  },
  {
    dato: 'Código de la campaña y página de la que llegas',
    cuando: 'Si entras por un enlace con código o desde otro sitio',
    para: 'Saber qué publicidad funciona. Solo guardamos el código y el dominio de origen: no te identifican.',
  },
  {
    dato: 'Usuario y contraseña',
    cuando: 'Solo el equipo de Carsystem y los clientes con cuenta',
    para: 'Dar acceso según el rol. La contraseña se guarda cifrada con scrypt: nadie puede leerla.',
  },
];

const DERECHOS = [
  'Conocer, actualizar y rectificar tus datos, también si están incompletos o inducen a error.',
  'Pedir prueba de la autorización que nos diste.',
  'Saber, si lo pides, para qué hemos usado tus datos.',
  'Revocar la autorización o pedir que borremos tus datos, cuando no haya un deber legal o contractual de conservarlos.',
  'Consultar gratis tus datos.',
  'Presentar quejas ante la Superintendencia de Industria y Comercio, después de hacer tu consulta o reclamo con nosotros.',
];

const ENCARGADOS = [
  { quien: 'Google Cloud y Firebase', para: 'Alojan la aplicación, la base de datos y sus copias de respaldo.' },
  { quien: 'Make', para: 'Arma cada correo con su plantilla y lo entrega al servicio de correo.' },
  { quien: 'Gmail (Google)', para: 'Entrega los correos a tu buzón.' },
  { quien: 'Google Gemini', para: 'Redacta el borrador del asesor y responde en el asistente, sin tu nombre ni tu correo.' },
];

function Seccion({ id, numero, titulo, children }: { id: string; numero: number; titulo: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="flex scroll-mt-28 flex-col gap-4 border-t border-linea pt-10">
      <h2 id={`${id}-titulo`} className="flex items-baseline gap-3 text-[26px] leading-tight font-bold tracking-[-0.03em]">
        <span className="font-mono text-[15px] font-medium text-senal-texto tabular-nums">{String(numero).padStart(2, '0')}</span>
        {titulo}
      </h2>
      <div className="flex flex-col gap-4 text-[16px] leading-[1.7] text-texto-suave [&_strong]:font-semibold [&_strong]:text-texto">
        {children}
      </div>
    </section>
  );
}

function Lista({ elementos }: { elementos: ReactNode[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {elementos.map((elemento, indice) => (
        <li key={indice} className="grid grid-cols-[18px_1fr] gap-3">
          <span aria-hidden="true" className="mt-[11px] size-1.5 rounded-full bg-senal" />
          <span>{elemento}</span>
        </li>
      ))}
    </ul>
  );
}

/** Marca en el índice la sección que se está leyendo. */
function useSeccionVisible(): string {
  const [visible, setVisible] = useState<string>(SECCIONES[0].id);
  useEffect(() => {
    const observador = new IntersectionObserver(
      (entradas) => {
        const enPantalla = entradas.filter((entrada) => entrada.isIntersecting);
        const primera = enPantalla[0];
        if (primera) setVisible(primera.target.id);
      },
      { rootMargin: '-100px 0px -65% 0px' },
    );
    for (const { id } of SECCIONES) {
      const elemento = document.getElementById(id);
      if (elemento) observador.observe(elemento);
    }
    return () => observador.disconnect();
  }, []);
  return visible;
}

export function Privacidad() {
  useTitulo('Política de privacidad y tratamiento de datos');
  const visible = useSeccionVisible();

  // Quien llega con un ancla (por ejemplo, #derechos desde el pie) va directo a esa sección.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <EncabezadoPublico />

      <main className="flex flex-1 flex-col">
        <header className="border-b border-linea bg-superficie/60">
          <div className="contenedor flex flex-col gap-5 pt-14 pb-12 sm:pt-20 sm:pb-14">
            <p className="text-[13px] font-semibold tracking-[0.12em] text-senal-texto uppercase">Legal</p>
            <h1 className="max-w-[880px] text-[clamp(2.1rem,4.6vw,3.6rem)] leading-[1.02] font-bold tracking-[-0.04em] text-balance">
              Política de privacidad y tratamiento de datos personales
            </h1>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-[15px] text-texto-suave">
              <span>Vigente desde el 6 de diciembre de 2026</span>
              <span aria-hidden="true">·</span>
              <span>Ley 1581 de 2012 y Decreto 1377 de 2013</span>
            </p>
          </div>
        </header>

        <div className="contenedor grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 pt-12 pb-24 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Contenido de la política" className="max-lg:hidden">
            <div className="sticky top-28 flex flex-col gap-3">
              <p className="text-[12px] font-semibold tracking-[0.12em] text-texto uppercase">En esta página</p>
              <ol className="flex flex-col border-l border-linea">
                {SECCIONES.map(({ id, titulo }) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      aria-current={visible === id ? 'location' : undefined}
                      className="-ml-px flex min-h-9 items-center border-l-2 border-transparent pl-4 text-[14px] text-texto-suave transition-colors duration-150 hover:text-texto aria-[current=location]:border-senal aria-[current=location]:font-semibold aria-[current=location]:text-texto"
                    >
                      {titulo}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <article className="flex min-w-0 max-w-[760px] flex-col gap-10">
            <div className="flex flex-col gap-5 rounded-tarjeta border border-linea bg-elevada p-6 sm:p-8">
              <h2 className="text-lg font-bold tracking-[-0.02em]">En pocas palabras</h2>
              <ul className="grid gap-4 sm:grid-cols-2">
                {RESUMEN.map((punto) => (
                  <li key={punto} className="grid grid-cols-[24px_1fr] gap-3 text-[15px] leading-snug">
                    <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-disponible-fondo text-disponible-texto">
                      <IconoCheck size={13} />
                    </span>
                    {punto}
                  </li>
                ))}
              </ul>
              <p className="border-t border-linea pt-4 text-[14px] leading-relaxed text-texto-suave">
                <strong className="font-semibold text-texto">Caso educativo.</strong> Carsystem Repuestos S.A.S. es una empresa
                ficticia de los Bootcamps Estud-IA. Esta política describe con exactitud cómo trata los datos la aplicación
                publicada. En una operación real, el responsable completaría su NIT, su dirección y sus canales de atención.
              </p>
            </div>

            <Seccion id="responsable" numero={1} titulo="Quién es el responsable">
              <p>
                <strong>Carsystem Repuestos S.A.S.</strong>, con sede en Guayabal, Medellín (Antioquia, Colombia), decide cómo y
                para qué se tratan los datos que recibe en esta aplicación. La <strong>gerencia general</strong> atiende las
                consultas y los reclamos sobre datos personales.
              </p>
            </Seccion>

            <Seccion id="datos" numero={2} titulo="Qué datos tratamos">
              <p>Solo los necesarios para atenderte. No pedimos datos sensibles ni datos de niñas, niños o adolescentes.</p>
              <div role="region" aria-label="Datos que tratamos" tabIndex={0} className="overflow-x-auto rounded-tarjeta border border-linea">
                <table className="w-full min-w-[560px] border-collapse text-left text-[15px] leading-snug">
                  <thead className="bg-superficie text-[12px] tracking-[0.08em] text-texto uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Dato</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Cuándo lo pedimos</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Para qué</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DATOS.map(({ dato, cuando, para }) => (
                      <tr key={dato} className="border-t border-linea align-top">
                        <th scope="row" className="px-4 py-3.5 font-semibold text-texto">{dato}</th>
                        <td className="px-4 py-3.5">{cuando}</td>
                        <td className="px-4 py-3.5">{para}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                <strong>Copia por WhatsApp.</strong> Si la pides, tu celular solo se usa en tu navegador para abrir WhatsApp con
                la cotización escrita. No llega a nuestros servidores y no se guarda.
              </p>
            </Seccion>

            <Seccion id="finalidades" numero={3} titulo="Para qué los usamos">
              <Lista
                elementos={[
                  'Responder tu cotización con precio y vigencia, o pasarla a un asesor cuando la pieza no está en bodega.',
                  'Enviarte por correo la cotización y el enlace para consultarla.',
                  'Coordinar contigo el pago y la entrega cuando aceptas.',
                  <>
                    <strong>Solo con tu autorización aparte:</strong> enviarte hasta dos mensajes de seguimiento. Puede ser un
                    recordatorio antes de que venza el precio, una oferta si no compraste por el precio o una encuesta después de
                    comprar.
                  </>,
                  'Medir la operación con cifras agregadas: tiempos de respuesta, ventas por tipo de cliente y resultados de las campañas.',
                  'Registrar quién hizo cada cambio en la aplicación, por seguridad.',
                ]}
              />
              <p>No usamos tus datos para publicidad de terceros, no los vendemos y no armamos perfiles fuera de lo anterior.</p>
            </Seccion>

            <Seccion id="autorizaciones" numero={4} titulo="Tus autorizaciones">
              <p>El formulario de cotización tiene dos casillas, y ninguna viene marcada:</p>
              <Lista
                elementos={[
                  <>
                    <strong>Tratamiento de datos para responder la cotización.</strong> Es obligatoria: sin ella no podemos
                    registrar tu solicitud, y la base de datos tampoco la acepta.
                  </>,
                  <>
                    <strong>Mensajes de seguimiento.</strong> Es opcional. Si no la marcas, no te escribimos más allá de la
                    cotización. Si la marcas, la base de datos impide un tercer mensaje.
                  </>,
                ]}
              />
              <p>
                Cada cotización guarda las dos respuestas y la fecha. Es la prueba de tu autorización, y puedes pedirla. Cada
                correo trae su enlace de baja: al usarlo, el seguimiento se detiene de inmediato.
              </p>
            </Seccion>

            <Seccion id="ia" numero={5} titulo="Inteligencia artificial">
              <p>Usamos Gemini, de Google, en dos lugares, con límites claros:</p>
              <Lista
                elementos={[
                  <>
                    <strong>Borrador del asesor.</strong> Cuando la pieza no está en bodega, la IA propone una respuesta. Recibe
                    los datos del pedido y tu mensaje, <strong>nunca tu nombre ni tu correo</strong>. Un asesor la revisa antes de
                    enviarla.
                  </>,
                  <>
                    <strong>Asistente del catálogo.</strong> Responde preguntas con el catálogo y las preguntas frecuentes. No
                    guarda la conversación, y los correos y teléfonos que escribas se tachan antes de enviarla a Gemini.
                  </>,
                ]}
              />
              <p>La IA no fija precios ni envía nada por su cuenta: el precio sale de las reglas de precio que define la gerencia.</p>
            </Seccion>

            <Seccion id="encargados" numero={6} titulo="Con quién los compartimos">
              <p>
                No vendemos, alquilamos ni cedemos tus datos. Estos proveedores los tratan solo por cuenta nuestra y para lo que
                aquí se describe:
              </p>
              <dl className="grid gap-px overflow-hidden rounded-tarjeta border border-linea bg-linea sm:grid-cols-2">
                {ENCARGADOS.map(({ quien, para }) => (
                  <div key={quien} className="flex flex-col gap-1 bg-fondo p-5">
                    <dt className="font-semibold text-texto">{quien}</dt>
                    <dd className="text-[15px] leading-snug">{para}</dd>
                  </div>
                ))}
              </dl>
              <p>
                <strong>Transferencia internacional.</strong> Los servidores están en Estados Unidos (región us-central1 de
                Google). La Superintendencia de Industria y Comercio reconoce a Estados Unidos con un nivel adecuado de protección
                de datos (Circular Externa 005 de 2017).
              </p>
            </Seccion>

            <Seccion id="conservacion" numero={7} titulo="Cuánto tiempo los guardamos">
              <Lista
                elementos={[
                  'Los datos de tu cotización, mientras sean necesarios para atenderla, cubrir la garantía de lo que compraste y cumplir las obligaciones contables y tributarias.',
                  'Los mensajes de seguimiento se detienen al llegar al segundo mensaje o al darte de baja, lo que pase primero.',
                  'Las copias de respaldo de la base se borran solas a los 30 días.',
                  <>
                    <strong>En este caso educativo</strong>, todos los datos se borran después del 12 de diciembre de 2026, al
                    retirar la aplicación.
                  </>,
                ]}
              />
            </Seccion>

            <Seccion id="derechos" numero={8} titulo="Tus derechos">
              <p>Como titular de tus datos, la Ley 1581 de 2012 (artículo 8) te da derecho a:</p>
              <Lista elementos={DERECHOS} />
            </Seccion>

            <Seccion id="ejercer" numero={9} titulo="Cómo ejercerlos">
              <ol className="flex flex-col gap-3">
                {[
                  {
                    titulo: 'Darte de baja de los mensajes',
                    texto: 'Con el enlace que trae cada correo. Es inmediato y no tienes que explicar nada.',
                  },
                  {
                    titulo: 'Consultas',
                    texto:
                      'Para saber qué datos tenemos y cómo los usamos. Respondemos en máximo 10 días hábiles; si no alcanzamos, te avisamos y respondemos en máximo 5 días hábiles más.',
                  },
                  {
                    titulo: 'Reclamos',
                    texto:
                      'Para corregir, actualizar o borrar tus datos, o revocar tu autorización. Respondemos en máximo 15 días hábiles, prorrogables hasta 8 días hábiles más con aviso. Si falta información, te la pedimos en los 5 días siguientes; si pasan 2 meses sin respuesta, el reclamo se entiende desistido.',
                  },
                  {
                    titulo: 'Queja ante la autoridad',
                    texto:
                      'Si no quedas conforme después de tu consulta o reclamo, puedes acudir a la Superintendencia de Industria y Comercio (sic.gov.co).',
                  },
                ].map(({ titulo, texto }, indice) => (
                  <li key={titulo} className="grid grid-cols-[32px_1fr] gap-3.5 rounded-tarjeta border border-linea p-5">
                    <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-superficie text-sm font-bold text-texto">
                      {indice + 1}
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="font-semibold text-texto">{titulo}</span>
                      <span className="text-[15px] leading-relaxed">{texto}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <p>
                Las consultas y los reclamos se reciben en la sede de Guayabal, en el horario de atención, o con el asesor que
                atiende tu cotización.
              </p>
            </Seccion>

            <Seccion id="seguridad" numero={10} titulo="Cómo los protegemos">
              <Lista
                elementos={[
                  'Toda la comunicación viaja cifrada (HTTPS).',
                  'Las contraseñas se guardan cifradas con scrypt, y el ingreso frena los intentos repetidos.',
                  'Cada persona del equipo ve solo lo que su rol necesita.',
                  'Un registro de auditoría anota quién hizo cada cambio, y nadie lo puede modificar ni borrar.',
                  'La base de datos se guarda en un depósito privado, con versiones para restaurarla si algo falla.',
                  'Las claves de los servicios viven en un almacén de secretos, nunca en el código ni en tu navegador.',
                ]}
              />
            </Seccion>

            <Seccion id="cookies" numero={11} titulo="Cookies y almacenamiento">
              <p>
                <strong>No usamos cookies de publicidad ni de analítica.</strong> Solo hay una cookie, <code className="font-mono text-[14px] text-texto">__session</code>,
                y aparece únicamente cuando el equipo de Carsystem o un cliente con cuenta inicia sesión. El código de la página no
                puede leerla, solo viaja por HTTPS y vence a las 8 horas.
              </p>
              <p>
                Tu navegador guarda tu tema preferido (claro u oscuro) y, durante la visita, si ya avisamos de qué campaña
                llegaste, para no contarla dos veces. Tu dirección IP se usa hasta por una hora, en memoria, para frenar abusos, y no se
                guarda en nuestra base de datos. Los registros técnicos de Google Cloud pueden incluirla.
              </p>
            </Seccion>

            <Seccion id="cambios" numero={12} titulo="Cambios y vigencia">
              <p>
                Esta política rige desde el <strong>6 de diciembre de 2026</strong>. Si cambia, publicamos aquí la versión nueva
                con su fecha. Si el cambio afecta para qué usamos tus datos, te pediremos una nueva autorización.
              </p>
              <p>
                ¿Tienes dudas? Revisa las{' '}
                <Link href="/ayuda" className="font-semibold text-texto underline decoration-linea-fuerte underline-offset-4 hover:decoration-texto">
                  preguntas frecuentes
                </Link>
                .
              </p>
            </Seccion>
          </article>
        </div>
      </main>

      <Pie />
    </div>
  );
}
