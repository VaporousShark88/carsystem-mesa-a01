import { useState, type CSSProperties } from 'react';
import { Foto, type NombreFoto } from '../componentes/Foto';
import { Insignia, Simbolo } from '../componentes/Marca';
import {
  IconoCalendario,
  IconoCarrusel,
  IconoCorreo,
  IconoCuadricula,
  IconoInstagram,
  IconoReel,
  IconoWhatsApp,
  type ComponenteIcono,
} from '../componentes/iconos';
import { Etiqueta, Resumen, Segmentado } from './piezas';

/*
  Parrilla de publicaciones del lanzamiento (CMP-06, del 1 al 12 de diciembre). Es contenido
  editorial del frente de Marketing y Contenidos, no datos de la base: por eso vive aquí y no en la API.

  Cada pieza se dibuja con código y con el sistema visual de la aplicación. Las fotos de personas son
  las de la web (generadas con IA, con su marca); las de repuestos salen de los modelos 3D de la
  vitrina. Las cifras que justifican la mezcla vienen de data/expediente/publicaciones.csv.
*/

type Red = 'Instagram' | 'WhatsApp' | 'Correo';
type Formato = 'Publicación' | 'Carrusel' | 'Reel' | 'Historia' | 'Estado' | 'Difusión' | 'Cabecera';
type Proporcion = '4:5' | '1:1' | '9:16' | '1.91:1';
type Estilo = 'claro' | 'oscuro';
type Imagen = { foto: NombreFoto } | { repuesto: string } | null;

interface PiezaParrilla {
  id: string;
  /** Día de diciembre de 2026. */
  dia: number;
  red: Red;
  formato: Formato;
  proporcion: Proporcion;
  pilar: 'Lanzamiento' | 'Educativo' | 'Producto' | 'Talleres';
  estilo: Estilo;
  imagen: Imagen;
  titulo: string;
  acento: string;
  bajada?: string;
  llamado?: string;
  laminas?: string[];
  /** Lo que acompaña la pieza: el texto de la publicación o el asunto del correo. */
  texto: string;
  porQue: string;
  codigo: string;
  pauta?: boolean;
  /** Nombre de la historia destacada en el perfil. */
  destacada?: string;
}

const PIEZAS: PiezaParrilla[] = [
  {
    id: 'L01', dia: 1, red: 'Instagram', formato: 'Publicación', proporcion: '4:5', pilar: 'Lanzamiento', estilo: 'claro',
    imagen: { repuesto: 'FR-101' }, titulo: 'Tu repuesto,', acento: 'sin vueltas.',
    bajada: 'Busca por marca, línea y año. El precio te llega en segundos.', llamado: 'Cotiza ya',
    texto: 'Estrenamos Carsystem CONNECT. Eliges tu vehículo, pides la cantidad y, si lo tenemos, el precio te llega en segundos y te lo sostenemos 48 horas. Del 1 al 12 de diciembre, 8 % menos. Enlace en el perfil.',
    porQue: 'Abre el lanzamiento con la promesa y la oferta. Va con pauta: las piezas pagadas trajeron 25 mensajes cada una; las orgánicas, menos de 2.',
    codigo: 'IG-CMP06', pauta: true,
  },
  {
    id: 'L02', dia: 1, red: 'Correo', formato: 'Cabecera', proporcion: '1.91:1', pilar: 'Lanzamiento', estilo: 'oscuro',
    imagen: { foto: '01-portada' }, titulo: 'Antes, 4 horas.', acento: 'Ahora, segundos.', llamado: 'Cotizar',
    texto: 'Asunto: Tu cotización de repuestos, ahora en segundos. Solo a clientes que autorizaron mensajes, con enlace de baja.',
    porQue: 'Llega a quien ya compró. Sale el mismo día que la publicación para que el mensaje se refuerce.',
    codigo: 'CO-CMP06',
  },
  {
    id: 'L03', dia: 2, red: 'WhatsApp', formato: 'Estado', proporcion: '9:16', pilar: 'Lanzamiento', estilo: 'oscuro',
    imagen: { foto: '08-cotizacion' }, titulo: '4 horas para un precio.', acento: 'Ahora, segundos.',
    bajada: 'Para talleres y particulares.', llamado: 'Cotizar',
    texto: 'Estado del número de ventas, con el enlace al final. Lo ven los contactos que ya le escriben a Carsystem.',
    porQue: '56 de las 96 cotizaciones del trimestre llegaron por WhatsApp. El enlace con código las lleva a la cotización en línea.',
    codigo: 'WA-CMP06',
  },
  {
    id: 'L04', dia: 3, red: 'Instagram', formato: 'Reel', proporcion: '9:16', pilar: 'Educativo', estilo: 'oscuro',
    imagen: { repuesto: 'FR-101' }, titulo: '¿Ruido al frenar?', acento: '3 señales de cambio.', bajada: 'En 30 segundos.',
    texto: 'Chirrido al frenar, el pedal que baja más de lo normal y el testigo de frenos encendido. Si te toca cambio, busca tu referencia por marca, línea y año.',
    porQue: 'Los reels educativos tuvieron 7,1 % de interacción, cuatro veces la de las imágenes de «tenemos repuestos» (1,8 %).',
    codigo: 'IG-CMP06',
  },
  {
    id: 'L05', dia: 4, red: 'Instagram', formato: 'Carrusel', proporcion: '4:5', pilar: 'Lanzamiento', estilo: 'oscuro',
    imagen: { foto: '02-particulares' }, titulo: 'Cotiza en', acento: '3 pasos.',
    laminas: ['Portada: «Cotiza en 3 pasos».', 'Elige tu vehículo: marca, línea y año.', 'Elige el repuesto y la cantidad.', 'Recibe precio y vigencia en tu correo.'],
    texto: 'Guárdalo para cuando lo necesites: así se cotiza en Carsystem CONNECT, sin esperar a que te respondan. Enlace en el perfil.',
    porQue: 'Los carruseles lograron 3,9 % de interacción; las imágenes sueltas, 3,0 %.',
    codigo: 'IG-CMP06',
  },
  {
    id: 'L06', dia: 5, red: 'Instagram', formato: 'Historia', proporcion: '9:16', pilar: 'Producto', estilo: 'oscuro',
    imagen: { foto: '07-vitrina' }, destacada: 'Vitrina 3D', titulo: 'Míralo en 3D', acento: 'antes de comprar.', llamado: 'Ver la vitrina',
    texto: 'Historia con el sticker de enlace. En la vitrina el repuesto se gira, se acerca y se ve por dentro.',
    porQue: 'Muestra algo que ninguna pieza del trimestre tenía. Las historias tuvieron 4,4 % de interacción.',
    codigo: 'IG-CMP06',
  },
  {
    id: 'L07', dia: 7, red: 'WhatsApp', formato: 'Difusión', proporcion: '1:1', pilar: 'Talleres', estilo: 'oscuro',
    imagen: { foto: '03-talleres' }, titulo: 'Talleres:', acento: 'cotiza el volumen sin esperar.', llamado: 'Cotizar',
    texto: 'Lista de difusión de talleres. Piden varias unidades, reciben el precio de taller y la cotización queda en su correo.',
    porQue: 'La lista de talleres (CMP-03) vendió 4 veces sin un peso de pauta.',
    codigo: 'WA-CMP06',
  },
  {
    id: 'L08', dia: 8, red: 'Instagram', formato: 'Publicación', proporcion: '4:5', pilar: 'Producto', estilo: 'claro',
    imagen: { repuesto: 'EL-401' }, titulo: 'Que la lluvia', acento: 'no te deje varado.',
    bajada: 'Batería 12V 60Ah con 12 meses de garantía.', llamado: 'Cotiza ya',
    texto: 'Diciembre llega con lluvia y con viajes. Si el carro tarda en prender en las mañanas, revisa la batería antes de salir.',
    porQue: 'Baterías fue la campaña con mejor ROAS del trimestre (CMP-02, 1,81). Va con pauta.',
    codigo: 'IG-CMP06', pauta: true,
  },
  {
    id: 'L09', dia: 9, red: 'Instagram', formato: 'Reel', proporcion: '9:16', pilar: 'Educativo', estilo: 'claro',
    imagen: { repuesto: 'FI-601' }, titulo: 'Filtro de aire,', acento: 'paso a paso.', bajada: 'Renault Logan, Sandero y Duster 1.6.',
    texto: 'Cómo cambiar el filtro de aire en cinco minutos. Si no tienes el repuesto, cotízalo con tu vehículo.',
    porQue: 'Repite el tema de uno de los reels con más interacción del trimestre (P14, 283 interacciones), ahora con enlace con código.',
    codigo: 'IG-CMP06',
  },
  {
    id: 'L10', dia: 10, red: 'Instagram', formato: 'Historia', proporcion: '9:16', pilar: 'Lanzamiento', estilo: 'oscuro',
    imagen: null, destacada: 'Oferta', titulo: 'Quedan 3 días', acento: 'de 8 % menos.', bajada: 'La oferta de inauguración va hasta el 12 de diciembre.', llamado: 'Cotizar',
    texto: 'Historia con cuenta regresiva y sticker de enlace.',
    porQue: 'Le recuerda el cierre de la oferta a quien ya vio el lanzamiento.',
    codigo: 'IG-CMP06',
  },
  {
    id: 'L11', dia: 11, red: 'Correo', formato: 'Cabecera', proporcion: '1.91:1', pilar: 'Producto', estilo: 'claro',
    imagen: { foto: '09-entrega' }, titulo: 'Tu garantía,', acento: 'siempre a la vista.', llamado: 'Ver mi cotización',
    texto: 'Asunto: Hasta cuándo cubre tu repuesto. La página de cada cotización muestra la garantía y cómo hacerla efectiva.',
    porQue: 'Da una razón para volver a quien ya compró, sin descuento.',
    codigo: 'CO-CMP06',
  },
  {
    id: 'L12', dia: 12, red: 'Instagram', formato: 'Publicación', proporcion: '4:5', pilar: 'Lanzamiento', estilo: 'oscuro',
    imagen: { foto: '11-asesoria' }, titulo: 'Último día', acento: 'de 8 % menos.', bajada: 'Y si no lo tenemos, un asesor te responde.', llamado: 'Cotiza ya',
    texto: 'Hoy termina la oferta de inauguración. Busca tu repuesto y recibe el precio en segundos; si no está en bodega, un asesor te escribe.',
    porQue: 'Cierra la oferta con pauta. Desde el 13 se lee el resultado en el embudo, por el código del enlace.',
    codigo: 'IG-CMP06', pauta: true,
  },
];

const RED: Record<Red, { icono: ComponenteIcono; usuario: string }> = {
  Instagram: { icono: IconoInstagram, usuario: 'carsystem.connect' },
  WhatsApp: { icono: IconoWhatsApp, usuario: 'Carsystem · ventas' },
  Correo: { icono: IconoCorreo, usuario: 'Carsystem CONNECT' },
};

const TAMANO: Record<Proporcion, { css: string; px: string }> = {
  '4:5': { css: '4 / 5', px: '1080 × 1350' },
  '1:1': { css: '1 / 1', px: '1080 × 1080' },
  '9:16': { css: '9 / 16', px: '1080 × 1920' },
  '1.91:1': { css: '1200 / 628', px: '1200 × 628' },
};

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fecha = (dia: number) => `${DIAS[new Date(Date.UTC(2026, 11, dia)).getUTCDay()]} ${dia} dic`;

// Colores fijos: una publicación se ve igual en el tema claro y en el oscuro de la aplicación.
const COLORES: Record<Estilo, { fondo: string; texto: string; suave: string; acento: string; estudio: string; boton: string }> = {
  claro: {
    fondo: 'bg-white', texto: 'text-[#0b0b0f]', suave: 'text-[#636369]', acento: 'text-[#b93800]',
    estudio: 'bg-[radial-gradient(120%_90%_at_50%_38%,#ffffff_0%,#e9e9ee_78%)]', boton: 'bg-[#0b0b0f] text-white',
  },
  oscuro: {
    fondo: 'bg-[#0b0b0f]', texto: 'text-[#f2f4f5]', suave: 'text-[#a1a1a8]', acento: 'text-[#ff8a5c]',
    estudio: 'bg-[radial-gradient(120%_90%_at_50%_38%,#26262b_0%,#0b0b0d_78%)]', boton: 'bg-[#f2f4f5] text-[#0b0b0f]',
  },
};

function Imagen({ imagen, estilo, className = '' }: { imagen: Imagen; estilo: Estilo; className?: string }) {
  if (!imagen) return null;
  if ('foto' in imagen) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <Foto nombre={imagen.foto} sizes="320px" decorativa claseMarca="top-[8cqw] right-[4cqw]" className="size-full object-cover" />
      </div>
    );
  }
  const archivo = estilo === 'oscuro' ? `${imagen.repuesto}-oscuro` : imagen.repuesto;
  return (
    <div className={`overflow-hidden ${COLORES[estilo].estudio} ${className}`}>
      <img src={`/repuestos/${archivo}.webp`} alt="" width={720} height={480} loading="lazy" decoding="async" className="size-full object-contain" />
    </div>
  );
}

/** La firma de cada pieza: la insignia con el nombre, como en la aplicación. En el correo va más chica. */
function Firma({ claseTexto, chica = false }: { claseTexto: string; chica?: boolean }) {
  return (
    <span className={`flex items-center leading-none ${chica ? 'gap-[1.2cqw] text-[2.5cqw]' : 'gap-[2.2cqw] text-[4.6cqw]'} ${claseTexto}`}>
      <Insignia tamano={20} className={chica ? 'size-[4.4cqw]' : 'size-[8cqw]'} />
      <span className="flex items-baseline gap-[0.4em] font-bold tracking-[-0.035em]">
        Carsystem
        <span className="text-[0.6em] tracking-[0.22em]">CONNECT</span>
      </span>
    </span>
  );
}

function Llamado({ texto, clase }: { texto: string; clase: string }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-[3.6cqw] py-[1.8cqw] text-[3.4cqw] leading-none font-bold ${clase}`}>{texto}</span>;
}

/** La pieza dibujada en su proporción. El texto se mide contra el ancho de la pieza (cqw). */
export function Pieza({ pieza, className = '', style }: { pieza: PiezaParrilla; className?: string; style?: CSSProperties }) {
  const c = COLORES[pieza.estilo];
  const conFoto = pieza.imagen !== null && 'foto' in pieza.imagen;
  const vertical = pieza.proporcion === '9:16';
  const enlace = `carsystem-connect.web.app/?c=${pieza.codigo}`;
  const base = `@container relative isolate flex overflow-hidden rounded-[10px] ${c.fondo} ${c.texto} ${className}`;

  if (pieza.proporcion === '1.91:1') {
    return (
      <div className={`${base} flex-row`} style={{ aspectRatio: TAMANO[pieza.proporcion].css, ...style }}>
        <div className="flex w-[54%] flex-col justify-between p-[4cqw]">
          <Firma claseTexto="" chica />
          <p className="m-0 text-[5.4cqw] leading-[0.98] font-bold tracking-[-0.04em]">
            {pieza.titulo} <span className={`block ${c.acento}`}>{pieza.acento}</span>
          </p>
          <span className="flex items-center justify-between gap-[2cqw]">
            <span className={`truncate font-mono text-[1.7cqw] ${c.suave}`}>{enlace}</span>
            {pieza.llamado && <Llamado texto={pieza.llamado} clase={`${c.boton} text-[2.2cqw]`} />}
          </span>
        </div>
        <Imagen imagen={pieza.imagen} estilo={pieza.estilo} className="relative w-[46%]" />
      </div>
    );
  }

  const titular = (
    <p className={`m-0 font-bold tracking-[-0.045em] ${vertical ? 'text-[11cqw] leading-[0.95]' : 'text-[9.4cqw] leading-[0.95]'}`}>
      {pieza.titulo} <span className={`block ${conFoto ? 'text-[#ff8a5c]' : c.acento}`}>{pieza.acento}</span>
    </p>
  );

  const pie = (
    <div className="flex flex-col gap-[3cqw]">
      {conFoto && <Firma claseTexto="text-white" />}
      {titular}
      {pieza.bajada && <p className={`m-0 text-[4.2cqw] leading-[1.25] ${conFoto ? 'text-white/80' : c.suave}`}>{pieza.bajada}</p>}
      <span className="flex items-center justify-between gap-[3cqw]">
        <span className={`truncate font-mono text-[2.8cqw] ${conFoto ? 'text-white/75' : c.suave}`}>{enlace}</span>
        {pieza.llamado && <Llamado texto={pieza.llamado} clase={conFoto ? 'bg-white text-[#0b0b0f]' : c.boton} />}
      </span>
      {pieza.formato === 'Carrusel' && (
        <span aria-hidden="true" className="flex justify-center gap-[1.6cqw]">
          {pieza.laminas?.map((l, i) => (
            <span key={l} className={`size-[1.6cqw] rounded-full ${i === 0 ? 'bg-current' : 'bg-current opacity-35'}`} />
          ))}
        </span>
      )}
    </div>
  );

  // Barra de progreso de las historias y los estados, o la marca de reel.
  const cromo =
    pieza.formato === 'Historia' || pieza.formato === 'Estado' ? (
      <span aria-hidden="true" className="absolute inset-x-[4cqw] top-[3cqw] z-[2] flex gap-[1.2cqw]">
        <span className="h-[0.7cqw] flex-1 rounded-full bg-white/90" />
        <span className="h-[0.7cqw] flex-1 rounded-full bg-white/35" />
        <span className="h-[0.7cqw] flex-1 rounded-full bg-white/35" />
      </span>
    ) : null;

  if (conFoto) {
    return (
      <div className={`${base} flex-col justify-between`} style={{ aspectRatio: TAMANO[pieza.proporcion].css, ...style }}>
        <Imagen imagen={pieza.imagen} estilo={pieza.estilo} className="absolute inset-0 -z-10" />
        <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />
        {cromo}
        <span />
        <div className="p-[5cqw] text-white">{pie}</div>
      </div>
    );
  }

  return (
    <div className={`${base} flex-col`} style={{ aspectRatio: TAMANO[pieza.proporcion].css, ...style }}>
      {cromo}
      <div className={`flex items-center justify-between p-[5cqw] ${vertical ? 'pt-[8cqw]' : ''}`}>
        <Firma claseTexto={c.texto} />
        <span className={`text-[3cqw] ${c.suave}`}>Repuestos · Medellín</span>
      </div>
      {pieza.imagen ? (
        <Imagen imagen={pieza.imagen} estilo={pieza.estilo} className="mx-[5cqw] min-h-0 flex-1 rounded-[2.4cqw]" />
      ) : (
        <div className="flex-1" />
      )}
      <div className="p-[5cqw]">{pie}</div>
    </div>
  );
}

function Formato({ pieza }: { pieza: PiezaParrilla }) {
  const Icono = RED[pieza.red].icono;
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-texto-suave">
      <Icono size={15} />
      <span>
        <span className="font-semibold text-texto">{pieza.red}</span> · {pieza.formato}
      </span>
    </span>
  );
}

function Tarjeta({ pieza }: { pieza: PiezaParrilla }) {
  const ancho = pieza.proporcion === '9:16' ? 'h-full' : 'w-full';
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-linea bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-bold tracking-[-0.01em] first-letter:uppercase">{fecha(pieza.dia)}</span>
        <Formato pieza={pieza} />
      </div>
      <div className="flex aspect-[4/5] items-center justify-center rounded-xl bg-superficie p-3">
        <Pieza pieza={pieza} className={`${ancho} max-w-full shadow-ficha`} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Etiqueta>{pieza.pilar}</Etiqueta>
        {pieza.pauta && (
          <Etiqueta tono="senal" punto>
            Con pauta
          </Etiqueta>
        )}
        <span className="ml-auto text-xs text-texto-suave tabular-nums">{TAMANO[pieza.proporcion].px}</span>
      </div>
      <p className="m-0 text-[13px] leading-snug">{pieza.texto}</p>
      {pieza.laminas && (
        <ol className="m-0 flex list-decimal flex-col gap-0.5 pl-5 text-[13px] leading-snug text-texto-suave">
          {pieza.laminas.map((lamina) => (
            <li key={lamina}>{lamina}</li>
          ))}
        </ol>
      )}
      <p className="m-0 mt-auto border-t border-linea pt-3 text-[13px] leading-snug text-texto-suave">
        <span className="font-semibold text-texto">Por qué: </span>
        {pieza.porQue}
      </p>
      <span className="font-mono text-xs text-texto-suave">?c={pieza.codigo}</span>
    </li>
  );
}

function Calendario() {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {PIEZAS.map((pieza) => (
        <Tarjeta key={pieza.id} pieza={pieza} />
      ))}
    </ul>
  );
}

/** Cómo queda el perfil de Instagram al terminar el lanzamiento: lo más nuevo primero. */
function Perfil() {
  const feed = PIEZAS.filter((p) => p.red === 'Instagram' && p.formato !== 'Historia').reverse();
  const historias = PIEZAS.filter((p) => p.red === 'Instagram' && p.formato === 'Historia');
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 rounded-2xl border border-linea bg-panel p-5 sm:p-6">
      <div className="flex items-center gap-4 sm:gap-6">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#0b0b0f] text-white ring-2 ring-linea ring-offset-2 ring-offset-panel sm:size-20">
          <Simbolo tamano={40} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[15px] font-bold">carsystem.connect</span>
          <span className="text-sm leading-snug">Carsystem CONNECT · Repuestos en Medellín</span>
          <span className="text-sm leading-snug text-texto-suave">Elige tu vehículo y recibe el precio en segundos. Talleres y particulares.</span>
          <span className="truncate font-mono text-xs text-texto-suave">carsystem-connect.web.app/?c=IG-CMP06</span>
        </div>
      </div>
      <ul aria-label="Historias destacadas" className="m-0 flex list-none gap-4 p-0">
        {historias.map((p) => (
          <li key={p.id} className="flex w-16 flex-col items-center gap-1.5">
            <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-[#0b0b0f] text-white ring-2 ring-linea-fuerte ring-offset-2 ring-offset-panel">
              <Simbolo tamano={30} />
            </span>
            <span className="max-w-full truncate text-xs text-texto-suave">{p.destacada}</span>
          </li>
        ))}
      </ul>
      <ul aria-label="Publicaciones del perfil" className="m-0 grid list-none grid-cols-3 gap-1 p-0">
        {feed.map((p) => {
          const Tipo = p.formato === 'Reel' ? IconoReel : p.formato === 'Carrusel' ? IconoCarrusel : null;
          return (
            <li key={p.id} className="relative flex aspect-[4/5] items-center overflow-hidden bg-superficie" title={`${fecha(p.dia)} · ${p.formato}`}>
              {/* En la cuadrícula, el reel se ve con su portada 4:5. */}
              <Pieza pieza={p.proporcion === '9:16' ? { ...p, proporcion: '4:5' } : p} className="w-full shrink-0 rounded-none" />
              {Tipo && (
                <span className="absolute right-1.5 bottom-1.5 z-[3] flex size-6 items-center justify-center rounded-full bg-black/60 text-white">
                  <Tipo size={13} />
                  <span className="sr-only">{p.formato}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Parrilla() {
  const [vista, setVista] = useState<'calendario' | 'perfil'>('calendario');
  const porRed = (red: Red) => PIEZAS.filter((p) => p.red === red).length;
  return (
    <div className="flex flex-col gap-5">
      <Resumen
        datos={[
          { etiqueta: 'Piezas del lanzamiento', valor: PIEZAS.length, nota: `${porRed('Instagram')} en Instagram, ${porRed('WhatsApp')} en WhatsApp y ${porRed('Correo')} por correo` },
          { etiqueta: 'Interacción de un reel educativo', valor: '7,1 %', nota: 'frente a 1,8 % de «tenemos repuestos»' },
          { etiqueta: 'Mensajes por pieza con pauta', valor: '25,1', nota: 'frente a 1,9 de las orgánicas' },
          { etiqueta: 'Piezas con pauta', valor: PIEZAS.filter((p) => p.pauta).length, nota: 'las de la oferta, dentro de los $350.000' },
        ]}
      />
      <Segmentado
          nombre="Vista de la parrilla"
          valor={vista}
          onCambio={setVista}
          opciones={[
            { valor: 'calendario', etiqueta: <><IconoCalendario size={16} /> Calendario</> },
            { valor: 'perfil', etiqueta: <><IconoCuadricula size={16} /> Perfil de Instagram</> },
          ]}
        />
      {vista === 'calendario' ? <Calendario /> : <Perfil />}
      <p className="m-0 max-w-3xl text-[13px] leading-snug text-texto-suave">
        Las fotos con personas son las de la web: están generadas con IA y llevan la marca. Para publicar se cambian por fotos propias o de bancos con licencia
        libre. Las de repuestos salen de los modelos 3D de la vitrina.
      </p>
    </div>
  );
}
