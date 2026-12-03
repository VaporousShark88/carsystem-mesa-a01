import type { CampanaPanel, OpcionEscenario, PanelCampanas } from '@shared/tipos';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import { fechaColombia } from './precios.js';

// Frente de Marketing: atribución por campaña de punta a punta.
// El código del enlace de entrada (?c=WA-CMP01) queda en la cotización; con él se suma lo que el MVP
// vende a lo que el expediente ya atribuía, se calcula el ROAS y se avisa cuando cae bajo el umbral.

/**
 * Prefijo del código según el canal por el que se difunde el enlace. LP es el botón de una landing
 * page: lo llevan las campañas del MVP, que se miden de punta a punta con el código.
 */
export const PREFIJOS: { prefijo: string; canal: string; aplica: RegExp }[] = [
  { prefijo: 'WA', canal: 'WhatsApp', aplica: /whatsapp/i },
  { prefijo: 'IG', canal: 'Instagram', aplica: /instagram/i },
  { prefijo: 'FB', canal: 'Facebook', aplica: /facebook/i },
  { prefijo: 'GO', canal: 'Google', aplica: /google/i },
  { prefijo: 'CO', canal: 'Correo', aplica: /correo/i },
  { prefijo: 'LP', canal: 'Landing page', aplica: /landing/i },
];

/** WA-CMP03 → CMP-03: del código del enlace a la campaña. */
export function campanaDelCodigo(codigo: string | null): string | null {
  const numero = /CMP(\d{2})/.exec(codigo ?? '')?.[1];
  return numero ? `CMP-${numero}` : null;
}

interface FilaCampana {
  id: string;
  nombre: string;
  canal: string;
  tipo: string;
  fechaInicio: string;
  fechaFin: string;
  inversion: number;
  alcance: number | null;
  clics: number | null;
  mensajes: number | null;
  contactos: number | null;
  cotizaciones: number;
  ventas: number;
  valor: number;
  delMvp: number;
}

const dosDecimales = (valor: number): number => Math.round(valor * 100) / 100;
const pesos = new Intl.NumberFormat('es-CO');
const veces = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function crearServicioCampanas(db: BaseDatos, config: Config, reloj: () => Date) {
  // Las campañas del expediente y, aparte, las que nacen con el MVP (el lanzamiento).
  const todas = db.prepare(`
    SELECT campana_id AS id, nombre, canal, tipo, fecha_inicio AS fechaInicio, fecha_fin AS fechaFin, inversion_cop AS inversion,
           alcance, clics, mensajes_recibidos_plataforma AS mensajes, contactos_registrados AS contactos,
           cotizaciones_con_origen AS cotizaciones, ventas_con_origen AS ventas, valor_ventas_con_origen_cop AS valor, 0 AS delMvp
    FROM campanas
    UNION ALL
    SELECT campana_id, nombre, canal, tipo, fecha_inicio, fecha_fin, inversion_cop, NULL, NULL, NULL, NULL, 0, 0, 0, 1
    FROM campanas_mvp
    ORDER BY id
  `);
  // Margen bruto de las ventas que el expediente atribuye a cada campaña (INT-01 une el contacto con la cotización).
  const margenHistorico = db.prepare(`
    SELECT x.campana_id AS id, SUM(v.valor_cop - i.costo_promedio_cop * v.cantidad) AS margen
    FROM historico_ventas v
    JOIN inventario i ON i.sku = v.sku
    JOIN (
      SELECT DISTINCT cotizacion_id, campana_id FROM historico_interacciones
      WHERE cotizacion_id IS NOT NULL AND campana_id IS NOT NULL
    ) x ON x.cotizacion_id = v.cotizacion_id
    GROUP BY x.campana_id
  `);
  const ventasHistoricas = db.prepare(`
    SELECT COUNT(*) AS ventas, SUM(v.valor_cop) AS valor, SUM(v.valor_cop - i.costo_promedio_cop * v.cantidad) AS margen
    FROM historico_ventas v JOIN inventario i ON i.sku = v.sku
  `);
  const delMvp = db.prepare(`
    SELECT c.campana, c.estado, c.precio_unitario_cop IS NOT NULL AS conPrecio, c.total_cop AS total,
           c.total_cop - i.costo_promedio_cop * c.cantidad AS margen
    FROM cotizaciones c JOIN inventario i ON i.sku = c.sku
    WHERE c.campana IS NOT NULL
  `);
  const leerParametro = db.prepare('SELECT valor FROM parametros WHERE clave = ?');
  const alertas = db.prepare('SELECT campana_id AS id, enviada_en AS enviadaEn, roas, estado FROM alertas_roas');
  const guardarAlerta = db.prepare(`
    INSERT INTO alertas_roas (campana_id, enviada_en, roas, umbral, estado) VALUES (@id, @enviadaEn, @roas, @umbral, @estado)
    ON CONFLICT (campana_id) DO UPDATE SET enviada_en = excluded.enviada_en, roas = excluded.roas, umbral = excluded.umbral, estado = excluded.estado
  `);
  const marcarAlerta = db.prepare('UPDATE alertas_roas SET estado = ? WHERE campana_id = ?');

  function parametro(clave: string, porDefecto: number): number {
    const valor = Number((leerParametro.get(clave) as { valor: string } | undefined)?.valor);
    return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
  }

  function enlacesDe(fila: FilaCampana): CampanaPanel['enlaces'] {
    const numero = fila.id.replace('-', '');
    return PREFIJOS.filter((p) => p.aplica.test(fila.canal) || (fila.delMvp && p.prefijo === 'LP')).map((p) => ({
      codigo: `${p.prefijo}-${numero}`,
      canal: p.canal,
      url: `${config.urlApp}/?c=${p.prefijo}-${numero}`,
    }));
  }

  function listar(): CampanaPanel[] {
    const margenes = new Map((margenHistorico.all() as { id: string; margen: number }[]).map((m) => [m.id, m.margen]));
    const avisos = new Map((alertas.all() as { id: string; enviadaEn: string; roas: number; estado: 'enviada' | 'fallida' | 'sin_webhook' }[]).map((a) => [a.id, a]));
    const cotizaciones = delMvp.all() as { campana: string; estado: string; conPrecio: number; total: number | null; margen: number | null }[];

    return (todas.all() as FilaCampana[]).map((fila) => {
      const suyas = cotizaciones.filter((c) => campanaDelCodigo(c.campana) === fila.id);
      const ganadas = suyas.filter((c) => c.estado === 'ganada');
      const valorMvp = ganadas.reduce((suma, c) => suma + (c.total ?? 0), 0);
      const ventas = fila.ventas + ganadas.length;
      const valorCop = fila.valor + valorMvp;
      const margenCop = (margenes.get(fila.id) ?? 0) + ganadas.reduce((suma, c) => suma + (c.margen ?? 0), 0);
      const aviso = avisos.get(fila.id);
      return {
        id: fila.id,
        nombre: fila.nombre,
        canal: fila.canal,
        tipo: fila.tipo,
        delMvp: fila.delMvp === 1,
        fechaInicio: fila.fechaInicio,
        fechaFin: fila.fechaFin,
        inversionCop: fila.inversion,
        embudo: { alcance: fila.alcance, clics: fila.clics, mensajes: fila.mensajes, contactos: fila.contactos, cotizaciones: fila.cotizaciones, ventas: fila.ventas },
        mvp: { cotizaciones: suyas.length, respondidas: suyas.filter((c) => c.conPrecio).length, ganadas: ganadas.length, valorCop: valorMvp },
        ventas,
        valorCop,
        margenCop,
        roas: fila.inversion > 0 ? dosDecimales(valorCop / fila.inversion) : null,
        costoPorVentaCop: fila.inversion > 0 && ventas > 0 ? Math.round(fila.inversion / ventas) : null,
        rentable: fila.inversion > 0 ? margenCop >= fila.inversion : null,
        enlaces: enlacesDe(fila),
        alerta: aviso ? { enviadaEn: aviso.enviadaEn, roas: aviso.roas, estado: aviso.estado } : null,
      };
    });
  }

  /**
   * Escenario con menos inversión sobre la pauta del expediente. Supone que cada campaña rinde igual por
   * peso invertido que en el trimestre (rendimiento lineal): sirve para comparar opciones, no para prometer ventas.
   */
  function escenario(campanas: CampanaPanel[], recortePct: number): PanelCampanas['escenario'] {
    const pauta = campanas.filter((c) => !c.delMvp && c.inversionCop > 0).sort((a, b) => (a.roas ?? 0) - (b.roas ?? 0));
    const lanzamiento = campanas.find((c) => c.delMvp && c.inversionCop > 0) ?? null;
    const actual = pauta.reduce((suma, c) => suma + c.inversionCop, 0);
    const nueva = Math.round(actual * (1 - recortePct / 100));
    const rinde = (c: CampanaPanel, inversion: number): number => Math.round((c.roas ?? 0) * inversion);

    const armar = (
      clave: OpcionEscenario['clave'],
      nombre: string,
      descripcion: string,
      filas: OpcionEscenario['filas'],
    ): OpcionEscenario => {
      const inversionCop = filas.reduce((suma, fila) => suma + fila.inversionCop, 0);
      const ventasEsperadasCop = filas.reduce((suma, fila) => suma + (fila.ventasEsperadasCop ?? 0), 0);
      return { clave, nombre, descripcion, filas, inversionCop, ventasEsperadasCop, roas: inversionCop > 0 ? dosDecimales(ventasEsperadasCop / inversionCop) : 0 };
    };

    const proporcional = armar(
      'proporcional',
      'Recorte parejo',
      `Todas las campañas pagas bajan ${recortePct} %.`,
      pauta.map((c) => {
        const inversion = Math.round(c.inversionCop * (1 - recortePct / 100));
        return { id: c.id, nombre: c.nombre, inversionCop: inversion, ventasEsperadasCop: rinde(c, inversion) };
      }),
    );

    // El recorte se le quita primero a la campaña que menos recupera.
    let porRecortar = actual - nueva;
    const priorizado = armar(
      'priorizado',
      'Recorte a la que menos recupera',
      'Todo el recorte sale de la campaña con menor ROAS; las demás no se tocan.',
      pauta.map((c) => {
        const quita = Math.min(c.inversionCop, porRecortar);
        porRecortar -= quita;
        const inversion = c.inversionCop - quita;
        return { id: c.id, nombre: c.nombre, inversionCop: inversion, ventasEsperadasCop: rinde(c, inversion) };
      }),
    );

    const opciones = [proporcional, priorizado];
    // Con el lanzamiento: se pausa la de menor ROAS, se sostiene el resto y lo que queda del presupuesto
    // va al lanzamiento, que sí se mide con códigos. Su venta no se proyecta: no tiene historia.
    const peor = pauta[0];
    if (lanzamiento && peor && pauta.length > 1) {
      const sostenidas = pauta.slice(1);
      const paraLanzamiento = nueva - sostenidas.reduce((suma, c) => suma + c.inversionCop, 0);
      if (paraLanzamiento > 0) {
        opciones.push(
          armar(
            'reasignado',
            'Pausar la peor y medir el lanzamiento',
            `Se pausa ${peor.id}, se sostienen las demás y el resto va al lanzamiento, que se mide con enlaces con código. La venta del lanzamiento no se proyecta porque no tiene historia: el resultado es un piso.`,
            [
              { id: peor.id, nombre: peor.nombre, inversionCop: 0, ventasEsperadasCop: 0 },
              ...sostenidas.map((c) => ({ id: c.id, nombre: c.nombre, inversionCop: c.inversionCop, ventasEsperadasCop: rinde(c, c.inversionCop) })),
              { id: lanzamiento.id, nombre: lanzamiento.nombre, inversionCop: paraLanzamiento, ventasEsperadasCop: null },
            ],
          ),
        );
      }
    }

    const mejor = opciones.reduce((a, b) => (b.roas > a.roas ? b : a));
    // La opción con lanzamiento muestra un piso: su venta no se proyecta. Se recomienda cuando al lanzamiento
    // le basta recuperar menos que el umbral de alerta para superar a la mejor de las otras.
    const conLanzamiento = opciones.find((o) => o.clave === 'reasignado');
    const paraLanzamiento = conLanzamiento?.filas.find((fila) => fila.ventasEsperadasCop === null)?.inversionCop ?? 0;
    let recomendada = mejor;
    if (conLanzamiento && paraLanzamiento > 0) {
      const falta = Math.max(0, mejor.ventasEsperadasCop - conLanzamiento.ventasEsperadasCop);
      if (falta / paraLanzamiento < parametro('umbral_roas', 1)) {
        recomendada = conLanzamiento;
        conLanzamiento.descripcion += ` Supera a las otras opciones si el lanzamiento vende más de $${pesos.format(falta)}, es decir, si recupera ${veces.format(falta / paraLanzamiento)} por peso.`;
      }
    }
    return { recortePct, inversionActualCop: actual, inversionNuevaCop: nueva, opciones, recomendada: recomendada.clave };
  }

  function panel(): PanelCampanas {
    const campanas = listar();
    const historico = ventasHistoricas.get() as { ventas: number; valor: number; margen: number };
    const pagas = campanas.filter((c) => !c.delMvp && c.inversionCop > 0);
    const inversionCop = pagas.reduce((suma, c) => suma + c.inversionCop, 0);
    const valorCop = pagas.reduce((suma, c) => suma + c.valorCop, 0);
    const margenPct = historico.valor > 0 ? historico.margen / historico.valor : 0;
    return {
      campanas,
      costoMaximoPorVentaCop: historico.ventas > 0 ? Math.round(historico.margen / historico.ventas) : 0,
      ticketPromedioCop: historico.ventas > 0 ? Math.round(historico.valor / historico.ventas) : 0,
      margenPromedioPct: Math.round(margenPct * 1000) / 10,
      roasEquilibrio: margenPct > 0 ? dosDecimales(1 / margenPct) : 0,
      umbralRoas: parametro('umbral_roas', 1),
      pauta: { inversionCop, valorCop, margenCop: pagas.reduce((suma, c) => suma + c.margenCop, 0), roas: inversionCop > 0 ? dosDecimales(valorCop / inversionCop) : null },
      escenario: escenario(campanas, 20),
    };
  }

  /**
   * Avisa a gerencia, por el escenario de Make, cuando una campaña paga recupera menos que el umbral.
   * Una campaña en curso solo se evalúa cuando ya terminó: antes, su inversión no ha tenido tiempo de vender.
   * Sale una sola vez por campaña; si la entrega falla, se reintenta a los 30 minutos.
   */
  async function avisarRoasBajo(): Promise<number> {
    const datos = panel();
    const ahora = reloj();
    const hoy = fechaColombia(ahora);
    const mejor = datos.campanas.filter((c) => c.roas !== null).sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0))[0];
    let avisadas = 0;

    for (const campana of datos.campanas) {
      if (campana.roas === null || campana.roas >= datos.umbralRoas || campana.fechaFin >= hoy) continue;
      const previa = campana.alerta;
      const reintentar = previa?.estado === 'fallida' && ahora.getTime() - new Date(previa.enviadaEn).getTime() > 30 * 60_000;
      if (previa && !reintentar) continue;

      const url = config.make.alertas;
      const destinatario = config.correoPruebas;
      const registro = { id: campana.id, enviadaEn: ahora.toISOString(), roas: campana.roas, umbral: datos.umbralRoas };
      if (!url || !destinatario) {
        guardarAlerta.run({ ...registro, estado: 'sin_webhook' });
        continue;
      }
      guardarAlerta.run({ ...registro, estado: 'fallida' });
      try {
        const respuesta = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(config.make.clave ? { 'x-make-apikey': config.make.clave } : {}) },
          body: JSON.stringify({
            plantilla: 'alerta_roas',
            destinatario,
            asunto: `Alerta de ROAS: ${campana.nombre} recupera ${veces.format(campana.roas)} por peso invertido`,
            campana: campana.id,
            nombre_campana: campana.nombre,
            canal: campana.canal,
            roas: veces.format(campana.roas),
            umbral: veces.format(datos.umbralRoas),
            inversion: `$${pesos.format(campana.inversionCop)}`,
            ventas: `$${pesos.format(campana.valorCop)}`,
            costo_por_venta: campana.costoPorVentaCop === null ? 'Sin ventas' : `$${pesos.format(campana.costoPorVentaCop)}`,
            costo_maximo: `$${pesos.format(datos.costoMaximoPorVentaCop)}`,
            recomendacion:
              mejor && mejor.id !== campana.id
                ? `Pausar esta campaña y pasar su presupuesto a ${mejor.nombre} (ROAS ${veces.format(mejor.roas ?? 0)}) o a una campaña medida con enlaces con código.`
                : 'Pausar esta campaña hasta revisar el mensaje, el público y el enlace con código.',
            enlace: `${config.urlApp}/app/campanas`,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (respuesta.ok) {
          marcarAlerta.run('enviada', campana.id);
          avisadas += 1;
        }
      } catch {
        // Queda como fallida y se reintenta más tarde.
      }
    }
    return avisadas;
  }

  return { panel, listar, avisarRoasBajo };
}

export type ServicioCampanas = ReturnType<typeof crearServicioCampanas>;
