import type { Llegada } from '@shared/esquemas';
import type { Llegadas, TipoLlegada } from '@shared/tipos';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import { campanaDelCodigo, type ServicioCampanas } from './campanas.js';
import { fechaColombia } from './precios.js';

// Llegadas a la tienda: quién entra con un enlace de campaña (?c=IG-CMP06) o desde otra página
// (una red social, una landing page, un buscador). Solo se guarda la hora, el código y el dominio de
// la página anterior: nada que identifique a la persona. Quien entra directo no se registra.

const TIPO_DEL_ORIGEN: Record<string, TipoLlegada> = {
  Instagram: 'Red social',
  Facebook: 'Red social',
  TikTok: 'Red social',
  'Otra red social': 'Red social',
  WhatsApp: 'Mensajería',
  Google: 'Buscador',
  'Otro buscador': 'Buscador',
  Correo: 'Correo',
  'Landing page': 'Landing page',
};

/** El canal del prefijo del código: IG → Instagram, LP → Landing page. */
const ORIGEN_DEL_PREFIJO: Record<string, string> = {
  WA: 'WhatsApp',
  IG: 'Instagram',
  FB: 'Facebook',
  GO: 'Google',
  CO: 'Correo',
  LP: 'Landing page',
  TT: 'TikTok',
};

/** El canal por el dominio de la página anterior. El correo va antes que Google por mail.google.com. */
const ORIGEN_DEL_DOMINIO: [RegExp, string][] = [
  [/^(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com)$/, 'Correo'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(x\.com|twitter\.com|t\.co|linkedin\.com|lnkd\.in|youtube\.com|pinterest\.com|threads\.net)$/, 'Otra red social'],
  [/(^|\.)google\.[a-z.]+$/, 'Google'],
  [/(^|\.)(bing\.com|duckduckgo\.com|search\.yahoo\.com|search\.brave\.com)$/, 'Otro buscador'],
];

/**
 * De la llegada a su canal y su tipo. El código manda sobre la página anterior: así se mide aunque
 * Instagram o WhatsApp no digan de dónde viene la persona. Devuelve null si no hay nada que medir.
 */
export function clasificarLlegada(
  llegada: Llegada,
  dominioPropio: string,
): { codigo: string | null; origen: string; tipo: TipoLlegada; referente: string | null } | null {
  let referente: string | null = null;
  if (llegada.referente) {
    const dominio = new URL(llegada.referente).hostname.toLowerCase().replace(/^www\./, '');
    // Moverse dentro de la propia tienda no es una llegada.
    if (dominio && dominio !== dominioPropio) referente = dominio.slice(0, 120);
  }
  const codigo = llegada.codigo ?? null;
  if (!codigo && !referente) return null;

  const porCodigo = codigo ? ORIGEN_DEL_PREFIJO[codigo.split('-')[0] ?? ''] : undefined;
  const porDominio = referente ? ORIGEN_DEL_DOMINIO.find(([patron]) => patron.test(referente))?.[1] : undefined;
  const origen = porCodigo ?? porDominio ?? (codigo ? 'Otro enlace' : 'Otra página');
  return { codigo, origen, tipo: TIPO_DEL_ORIGEN[origen] ?? 'Otra página', referente };
}

export function crearServicioLlegadas(db: BaseDatos, config: Config, reloj: () => Date, campanas: ServicioCampanas) {
  const dominioPropio = new URL(config.urlApp).hostname.replace(/^www\./, '');
  const insertar = db.prepare(
    'INSERT INTO llegadas (llegada_en, codigo, origen, tipo, referente) VALUES (@llegadaEn, @codigo, @origen, @tipo, @referente)',
  );
  const todas = db.prepare('SELECT id, llegada_en AS llegadaEn, codigo, origen, tipo, referente FROM llegadas ORDER BY id DESC');
  const cotizacionesConCodigo = db.prepare('SELECT campana AS codigo, estado FROM cotizaciones WHERE campana IS NOT NULL');

  /** Registra la llegada si trae código o viene de otra página. Devuelve true si quedó guardada. */
  function registrar(llegada: Llegada): boolean {
    const clasificada = clasificarLlegada(llegada, dominioPropio);
    if (!clasificada) return false;
    insertar.run({ llegadaEn: reloj().toISOString(), ...clasificada });
    return true;
  }

  function panel(): Llegadas {
    const filas = todas.all() as Llegadas['recientes'];
    const cotizaciones = cotizacionesConCodigo.all() as { codigo: string; estado: string }[];
    const lista = campanas.listar();
    const nombres = new Map(lista.map((c) => [c.id, c.nombre]));
    const hoy = fechaColombia(reloj());

    // Las cotizaciones se atribuyen por el prefijo de su código, igual que las llegadas.
    const origenDeCodigo = (codigo: string) => clasificarLlegada({ codigo }, dominioPropio)?.origen ?? 'Otro enlace';
    const porOrigen = new Map<string, Llegadas['porOrigen'][number]>();
    const fila = (origen: string, tipo: TipoLlegada) => {
      const existente = porOrigen.get(origen) ?? { origen, tipo, llegadas: 0, conCodigo: 0, cotizaciones: 0, ganadas: 0 };
      porOrigen.set(origen, existente);
      return existente;
    };
    for (const f of filas) {
      const destino = fila(f.origen, f.tipo);
      destino.llegadas += 1;
      if (f.codigo) destino.conCodigo += 1;
    }
    for (const c of cotizaciones) {
      const origen = origenDeCodigo(c.codigo);
      const destino = fila(origen, TIPO_DEL_ORIGEN[origen] ?? 'Otra página');
      destino.cotizaciones += 1;
      if (c.estado === 'ganada') destino.ganadas += 1;
    }

    const lanzamiento = lista.find((c) => c.delMvp);
    return {
      actualizadoEn: reloj().toISOString(),
      total: filas.length,
      hoy: filas.filter((f) => fechaColombia(new Date(f.llegadaEn)) === hoy).length,
      conCodigo: filas.filter((f) => f.codigo).length,
      cotizacionesConCodigo: cotizaciones.length,
      porOrigen: [...porOrigen.values()].sort((a, b) => b.llegadas - a.llegadas || b.cotizaciones - a.cotizaciones),
      recientes: filas.slice(0, 12).map((f) => {
        const id = campanaDelCodigo(f.codigo);
        return { ...f, campana: id ? (nombres.get(id) ?? null) : null };
      }),
      enlaces: lanzamiento?.enlaces ?? [],
    };
  }

  return { registrar, panel };
}

export type ServicioLlegadas = ReturnType<typeof crearServicioLlegadas>;
