import type { Indicador, Segmento, Tablero } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';

// Tablero de gerencia: los nueve indicadores de la guía, cada uno frente a su línea base (el
// expediente de julio a septiembre de 2026) y su meta. Solo lectura: no cambia nada en la base.

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? (orden[mitad] as number) : ((orden[mitad - 1] as number) + (orden[mitad] as number)) / 2;
}

const pct = (parte: number, total: number): number | null => (total > 0 ? Math.round((parte / total) * 1000) / 10 : null);

/** WA-CMP03 → CMP-03: del código del enlace a la campaña del expediente. */
function campanaDelCodigo(codigo: string | null): string | null {
  const numero = /CMP(\d{2})/.exec(codigo ?? '')?.[1];
  return numero ? `CMP-${numero}` : null;
}

export function crearTablero(db: BaseDatos, reloj: () => Date) {
  const leerParametro = db.prepare('SELECT valor FROM parametros WHERE clave = ?');
  const historico = db.prepare(`
    SELECT h.fecha, h.canal, h.horas_respuesta AS horas, h.estado, h.motivo_perdida AS motivo, c.segmento
    FROM historico_cotizaciones h JOIN clientes c ON c.cliente_id = h.cliente_id
  `);
  const conOrigen = db.prepare(`
    SELECT COUNT(DISTINCT cotizacion_id) AS total
    FROM historico_interacciones
    WHERE motivo = 'Solicitud de cotización' AND cotizacion_id IS NOT NULL AND origen_contacto <> 'No registrado'
  `);
  const actuales = db.prepare(`
    SELECT codigo, creada_en AS creadaEn, rama, estado, tipo_cliente AS segmento, canal, campana, segundos_respuesta AS segundos,
           motivo_perdida AS motivo, total_cop AS total
    FROM cotizaciones
    ORDER BY creada_en
  `);
  const campanas = db.prepare(`
    SELECT campana_id AS id, nombre, canal, inversion_cop AS inversion, cotizaciones_con_origen AS cotizaciones,
           ventas_con_origen AS ventas, valor_ventas_con_origen_cop AS valor
    FROM campanas ORDER BY campana_id
  `);

  const contactos = db.prepare('SELECT COUNT(*) AS total FROM historico_interacciones');

  // Seguimiento: cada mensaje enviado y lo que pasó después con esa cotización.
  const enviados = db.prepare(`
    SELECT s.tipo, s.version, s.aceptada_en IS NOT NULL AS aceptada, s.calificacion,
           (c.estado = 'ganada' AND c.cerrada_en >= s.enviado_en) AS ganadaDespues,
           EXISTS (
             SELECT 1 FROM cotizaciones d
             WHERE d.origen_codigo = c.codigo AND d.origen_tipo = 'encuesta' AND d.estado = 'ganada'
           ) AS sumoReferencia
    FROM seguimientos s JOIN cotizaciones c ON c.id = s.cotizacion_id
  `);
  const permisos = db.prepare(`
    SELECT COALESCE(SUM(autoriza_seguimiento), 0) AS autorizadas,
           COALESCE(SUM(autoriza_seguimiento = 1 AND baja_en IS NOT NULL), 0) AS bajas
    FROM cotizaciones
  `);

  function meta(clave: string, porDefecto: number): number {
    const valor = Number((leerParametro.get(clave) as { valor: string } | undefined)?.valor);
    return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
  }

  return function tablero(): Tablero {
    const base = historico.all() as {
      fecha: string;
      canal: string;
      horas: number;
      estado: 'Ganada' | 'Perdida';
      motivo: string | null;
      segmento: Segmento;
    }[];
    const hoy = actuales.all() as {
      codigo: string;
      creadaEn: string;
      rama: 'automatica' | 'asesor';
      estado: 'respondida' | 'pendiente_asesor' | 'ganada' | 'perdida';
      segmento: Segmento;
      canal: string;
      campana: string | null;
      segundos: number | null;
      motivo: string | null;
      total: number | null;
    }[];
    const listaCampanas = campanas.all() as {
      id: string;
      nombre: string;
      canal: string;
      inversion: number;
      cotizaciones: number;
      ventas: number;
      valor: number;
    }[];

    const baseGanadas = base.filter((c) => c.estado === 'Ganada');
    const respondidas = hoy.filter((c) => c.segundos !== null);
    const cerradas = hoy.filter((c) => c.estado === 'ganada' || c.estado === 'perdida');
    const ganadas = hoy.filter((c) => c.estado === 'ganada');
    const medianaHistorica = mediana(base.map((c) => c.horas)) ?? 0;
    const medianaHoy = mediana(respondidas.map((c) => (c.segundos as number) / 3600));

    const porSegmento = (segmento: Segmento) => {
      const baseSegmento = base.filter((c) => c.segmento === segmento);
      const cerradasSegmento = cerradas.filter((c) => c.segmento === segmento);
      return {
        lineaBase: pct(baseSegmento.filter((c) => c.estado === 'Ganada').length, baseSegmento.length),
        actual: pct(cerradasSegmento.filter((c) => c.estado === 'ganada').length, cerradasSegmento.length),
        muestra: cerradasSegmento.length,
      };
    };
    const taller = porSegmento('Taller');
    const particular = porSegmento('Particular');

    const pauta = listaCampanas.filter((c) => c.inversion > 0);
    const roasPauta =
      pauta.length > 0
        ? Math.round((pauta.reduce((s, c) => s + c.valor, 0) / pauta.reduce((s, c) => s + c.inversion, 0)) * 100) / 100
        : null;

    const cierreBase = pct(baseGanadas.length, base.length);

    const mensajes = enviados.all() as {
      tipo: 'recordatorio' | 'oferta' | 'encuesta';
      version: 'A' | 'B' | null;
      aceptada: number;
      calificacion: number | null;
      ganadaDespues: number;
      sumoReferencia: number;
    }[];
    const recordatorios = mensajes.filter((m) => m.tipo === 'recordatorio');
    const ofertas = mensajes.filter((m) => m.tipo === 'oferta');
    const encuestas = mensajes.filter((m) => m.tipo === 'encuesta');
    const calificaciones = encuestas.flatMap((m) => (m.calificacion === null ? [] : [m.calificacion]));
    const ab = (['A', 'B'] as const).map((version) => {
      const deVersion = recordatorios.filter((m) => m.version === version);
      const ganadasVersion = deVersion.filter((m) => m.ganadaDespues).length;
      return { version, enviados: deVersion.length, ganadas: ganadasVersion, pct: pct(ganadasVersion, deVersion.length) };
    });
    const [versionA, versionB] = ab as [(typeof ab)[number], (typeof ab)[number]];
    const hayAB = versionA.enviados > 0 && versionB.enviados > 0;
    const gana = (versionA.pct ?? 0) === (versionB.pct ?? 0) ? null : (versionA.pct ?? 0) > (versionB.pct ?? 0) ? versionA : versionB;
    const { autorizadas, bajas } = permisos.get() as { autorizadas: number; bajas: number };

    const indicadores: Indicador[] = [
      {
        clave: 'tiempo',
        nombre: 'Tiempo de respuesta',
        detalle: 'Mediana entre la solicitud y el precio',
        unidad: 'horas',
        mejorSiBaja: true,
        lineaBase: medianaHistorica,
        actual: medianaHoy,
        meta: meta('meta_tiempo_respuesta_horas', 0.25),
        muestra: respondidas.length,
      },
      {
        clave: 'automaticas',
        nombre: 'Respuestas automáticas',
        detalle: 'Cotizaciones que recibieron precio sin esperar a un asesor',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: 0,
        actual: pct(hoy.filter((c) => c.rama === 'automatica').length, hoy.length),
        meta: meta('meta_automaticas_pct', 70),
        muestra: hoy.length,
      },
      {
        clave: 'cierre',
        nombre: 'Tasa de cierre',
        detalle: 'Ganadas sobre cotizaciones cerradas',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: cierreBase,
        actual: pct(ganadas.length, cerradas.length),
        meta: meta('meta_cierre_pct', cierreBase ?? 45.8),
        muestra: cerradas.length,
      },
      {
        clave: 'canal',
        nombre: 'Cotizaciones con canal',
        detalle: 'Solicitudes que registran por dónde llegó el cliente',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: pct((conOrigen.get() as { total: number }).total, base.length),
        actual: pct(hoy.filter((c) => c.canal).length, hoy.length),
        meta: 100,
        muestra: hoy.length,
      },
      {
        clave: 'segmento_taller',
        nombre: 'Conversión de talleres',
        detalle: 'Ganadas sobre cerradas, clientes taller',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: taller.lineaBase,
        actual: taller.actual,
        meta: taller.lineaBase,
        muestra: taller.muestra,
      },
      {
        clave: 'segmento_particular',
        nombre: 'Conversión de particulares',
        detalle: 'Ganadas sobre cerradas, clientes particulares',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: particular.lineaBase,
        actual: particular.actual,
        meta: particular.lineaBase,
        muestra: particular.muestra,
      },
      {
        clave: 'roas',
        nombre: 'ROAS de la pauta',
        detalle: 'Ventas atribuidas por cada peso invertido en campañas pagas',
        unidad: 'veces',
        mejorSiBaja: false,
        lineaBase: roasPauta,
        actual: null,
        meta: meta('meta_roas', 1),
        muestra: 0,
        pendiente: 'Se mide cuando haya ventas del MVP atribuidas a una campaña con inversión.',
      },
      {
        clave: 'recuperadas',
        nombre: 'Recuperadas tras recordatorio',
        detalle: 'Cotizaciones sin decisión que se ganaron después del recordatorio',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: null,
        actual: pct(recordatorios.filter((m) => m.ganadaDespues).length, recordatorios.length),
        meta: meta('meta_recuperadas_pct', 10),
        muestra: recordatorios.length,
        ...(recordatorios.length === 0 ? { pendiente: 'Se mide desde el primer recordatorio enviado. El expediente no lo registraba.' } : {}),
      },
      {
        clave: 'venta_cruzada',
        nombre: 'Venta cruzada',
        detalle: 'Compras que suman una segunda referencia tras la encuesta',
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: null,
        actual: pct(encuestas.filter((m) => m.sumoReferencia).length, encuestas.length),
        meta: meta('meta_venta_cruzada_pct', 10),
        muestra: encuestas.length,
        ...(encuestas.length === 0 ? { pendiente: 'Se mide desde la primera encuesta enviada. El expediente no lo registraba.' } : {}),
      },
      {
        clave: 'ab',
        nombre: 'Versión A/B del recordatorio',
        detalle: !hayAB
          ? 'Conversión de cada versión del mensaje; gana la que convierte mejor'
          : gana
            ? `Gana la versión ${gana.version}: A convierte ${versionA.pct} % de ${versionA.enviados} y B ${versionB.pct} % de ${versionB.enviados}`
            : `Empate: A y B convierten ${versionA.pct} % (${versionA.enviados} y ${versionB.enviados} envíos)`,
        unidad: 'pct',
        mejorSiBaja: false,
        lineaBase: null,
        actual: hayAB ? Math.max(versionA.pct ?? 0, versionB.pct ?? 0) : null,
        meta: null,
        muestra: recordatorios.length,
        ...(hayAB ? {} : { pendiente: 'Se mide cuando las dos versiones tengan al menos un envío.' }),
      },
    ];

    const motivos = new Map<string, { historico: number; mvp: number }>();
    for (const c of base) {
      if (c.estado !== 'Perdida' || !c.motivo) continue;
      const fila = motivos.get(c.motivo) ?? { historico: 0, mvp: 0 };
      fila.historico += 1;
      motivos.set(c.motivo, fila);
    }
    for (const c of hoy) {
      if (c.estado !== 'perdida' || !c.motivo) continue;
      const fila = motivos.get(c.motivo) ?? { historico: 0, mvp: 0 };
      fila.mvp += 1;
      motivos.set(c.motivo, fila);
    }

    return {
      actualizadoEn: reloj().toISOString(),
      indicadores,
      tiempos: {
        historico: base.map((c) => c.horas),
        mvp: respondidas.map((c) => ({ codigo: c.codigo, horas: (c.segundos as number) / 3600, rama: c.rama })),
        medianaHistorica,
        medianaMvp: medianaHoy,
      },
      motivos: [...motivos.entries()]
        .map(([motivo, cuenta]) => ({ motivo, ...cuenta }))
        .sort((a, b) => b.historico + b.mvp - (a.historico + a.mvp)),
      campanas: listaCampanas.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        canal: c.canal,
        inversionCop: c.inversion,
        cotizaciones: c.cotizaciones,
        ventas: c.ventas,
        valorCop: c.valor,
        roas: c.inversion > 0 ? Math.round((c.valor / c.inversion) * 100) / 100 : null,
        cotizacionesMvp: hoy.filter((q) => campanaDelCodigo(q.campana) === c.id).length,
      })),
      filas: {
        historico: base.map((c) => ({ fecha: c.fecha, segmento: c.segmento, canal: c.canal, horas: c.horas, ganada: c.estado === 'Ganada', motivo: c.motivo })),
        mvp: hoy.map((c) => ({
          codigo: c.codigo,
          creadaEn: c.creadaEn,
          segmento: c.segmento,
          canal: c.canal,
          horas: c.segundos === null ? null : c.segundos / 3600,
          rama: c.rama,
          estado: c.estado,
          motivo: c.motivo,
        })),
      },
      seguimiento: {
        autorizadas,
        bajas,
        recordatorios: recordatorios.length,
        ganadasTrasRecordatorio: recordatorios.filter((m) => m.ganadaDespues).length,
        ofertas: ofertas.length,
        ofertasAceptadas: ofertas.filter((m) => m.aceptada).length,
        encuestas: encuestas.length,
        encuestasRespondidas: calificaciones.length,
        satisfaccion:
          calificaciones.length > 0 ? Math.round((calificaciones.reduce((s, c) => s + c, 0) / calificaciones.length) * 10) / 10 : null,
        ab,
      },
      totales: {
        contactosHistoricos: (contactos.get() as { total: number }).total,
        historico: { cotizaciones: base.length, ganadas: baseGanadas.length },
        mvp: {
          cotizaciones: hoy.length,
          automaticas: hoy.filter((c) => c.rama === 'automatica').length,
          enEspera: hoy.filter((c) => c.estado === 'pendiente_asesor').length,
          cerradas: cerradas.length,
          ganadas: ganadas.length,
        },
      },
    };
  };
}
