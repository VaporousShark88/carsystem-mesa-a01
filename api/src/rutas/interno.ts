import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  esquemaCierre,
  esquemaCodigoCotizacion,
  esquemaIngreso,
  esquemaPrecio,
  esquemaRespuestaAsesor,
  esquemaUnidades,
} from '@shared/esquemas';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import type { ServicioBandeja } from '../dominio/bandeja.js';
import type { ServicioCotizaciones } from '../dominio/cotizaciones.js';
import type { ServicioInventario } from '../dominio/inventario.js';
import type { Tarifas } from '../dominio/tarifas.js';
import { ErrorHttp } from '../errores.js';
import { COOKIE_SESION, DURACION_SESION_MS, exigirRol, exigirSesion, type ServicioSesiones } from '../seguridad/sesiones.js';
import type { Auditoria } from '../servicios/auditoria.js';

// Rutas que exigen sesión. Cada una declara qué roles pueden usarla; la pantalla no decide nada.

function skuDe(valor: string | undefined): string {
  const sku = z.string().regex(/^[A-Z]{2}-\d{3}$/).safeParse(valor);
  if (!sku.success) throw new ErrorHttp(404, 'referencia_no_encontrada', 'Esa referencia no existe en el catálogo.');
  return sku.data;
}

function codigoDe(valor: string | undefined): string {
  const codigo = esquemaCodigoCotizacion.safeParse((valor ?? '').toUpperCase());
  if (!codigo.success) throw new ErrorHttp(404, 'cotizacion_no_encontrada', 'No encontramos una cotización con ese código.');
  return codigo.data;
}

export function rutasSesion(sesiones: ServicioSesiones, config: Config, limites: RequestHandler[]): Router {
  const router = Router();
  const opcionesCookie = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.urlApp.startsWith('https://'),
    path: '/',
  };

  router.post('/', ...limites, async (req, res) => {
    const { usuario, clave } = esquemaIngreso.parse(req.body);
    const sesion = await sesiones.ingresar(usuario, clave);
    // El mismo mensaje si falla el usuario o la contraseña: no se revela cuál existe.
    if (!sesion) throw new ErrorHttp(401, 'credenciales_invalidas', 'El usuario o la contraseña no coinciden.');
    res.cookie(COOKIE_SESION, sesion.token, { ...opcionesCookie, maxAge: DURACION_SESION_MS });
    res.json({ usuario: sesion.usuario });
  });

  router.get('/', exigirSesion, (req, res) => {
    res.json({ usuario: req.usuario });
  });

  router.delete('/', (req, res) => {
    if (req.tokenSesion) sesiones.cerrar(req.tokenSesion);
    res.clearCookie(COOKIE_SESION, opcionesCookie);
    res.status(204).end();
  });

  return router;
}

export function rutasBandeja(bandeja: ServicioBandeja): Router {
  const router = Router();
  router.use(exigirRol('asesor', 'gerencia'));

  router.get('/', (req, res) => {
    const vista = z.enum(['abiertas', 'cerradas']).catch('abiertas').parse(req.query.vista);
    res.json({ solicitudes: bandeja.listar(vista) });
  });

  router.get('/:codigo', (req, res) => {
    res.json({ solicitud: bandeja.detalle(codigoDe(req.params.codigo)) });
  });

  router.post('/:codigo/responder', (req, res) => {
    const { mensaje } = esquemaRespuestaAsesor.parse(req.body);
    res.json({ solicitud: bandeja.responder(codigoDe(req.params.codigo), mensaje, req.usuario!) });
  });

  router.post('/:codigo/cerrar', (req, res) => {
    const cierre = esquemaCierre.parse(req.body);
    res.json({ solicitud: bandeja.cerrar(codigoDe(req.params.codigo), cierre, req.usuario!) });
  });

  return router;
}

/**
 * Operaciones exclusivas de gerencia: cambiar precios, pedir al proveedor, registrar lo que llega a
 * bodega y consultar el registro de auditoría.
 */
export function rutasGerencia(db: BaseDatos, tarifas: Tarifas, auditoria: Auditoria, inventario: ServicioInventario): Router {
  const router = Router();
  router.use(exigirRol('gerencia'));

  const leer = db.prepare(`
    SELECT r.precio_cop, i.costo_promedio_cop FROM referencias r JOIN inventario i ON i.sku = r.sku WHERE r.sku = ?
  `);
  const actualizar = db.prepare('UPDATE referencias SET precio_cop = ? WHERE sku = ?');

  router.put('/precios/:sku', (req, res) => {
    const sku = z.string().regex(/^[A-Z]{2}-\d{3}$/).safeParse(req.params.sku);
    const { precioCop } = esquemaPrecio.parse(req.body);
    const actual = sku.success ? (leer.get(sku.data) as { precio_cop: number; costo_promedio_cop: number } | undefined) : undefined;
    if (!sku.success || !actual) {
      throw new ErrorHttp(404, 'referencia_no_encontrada', 'Esa referencia no existe en el catálogo.');
    }

    const minimo = tarifas.precioMinimo(actual.costo_promedio_cop);
    if (precioCop < minimo) {
      throw new ErrorHttp(422, 'bajo_margen_minimo', 'Ese precio deja la referencia por debajo del margen mínimo.', {
        precioCop: `El precio más bajo que conserva el margen mínimo es $${new Intl.NumberFormat('es-CO').format(minimo)}.`,
      });
    }

    db.transaction(() => {
      actualizar.run(precioCop, sku.data);
      auditoria.registrar({
        usuario: req.usuario!,
        accion: 'cambiar_precio',
        entidad: 'referencia',
        entidadId: sku.data,
        antes: { precioCop: actual.precio_cop },
        despues: { precioCop },
      });
    })();
    res.json({ sku: sku.data, precioCop });
  });

  // Inventario: qué pedir, qué viene en camino y la recepción en bodega, que suma a las existencias.
  router.get('/inventario', (_req, res) => {
    res.json({ inventario: inventario.estado() });
  });

  router.post('/inventario/:sku/pedido', (req, res) => {
    const sku = skuDe(req.params.sku);
    const { unidades } = esquemaUnidades.parse(req.body);
    res.status(201).json({ referencia: inventario.pedir(sku, unidades, req.usuario!) });
  });

  router.post('/inventario/:sku/recepcion', (req, res) => {
    const sku = skuDe(req.params.sku);
    const { unidades } = esquemaUnidades.parse(req.body);
    res.json({ referencia: inventario.recibir(sku, unidades, req.usuario!) });
  });

  router.get('/auditoria', (_req, res) => {
    res.json({ eventos: auditoria.recientes(200) });
  });

  return router;
}

/** El cliente con cuenta ve solo las cotizaciones hechas con su correo. */
export function rutasCliente(db: BaseDatos, cotizaciones: ServicioCotizaciones): Router {
  const router = Router();
  router.use(exigirRol('cliente'));
  const correoDe = db.prepare('SELECT correo FROM usuarios WHERE id = ?');

  router.get('/', (req, res) => {
    const fila = correoDe.get(req.usuario!.id) as { correo: string | null } | undefined;
    res.json({ cotizaciones: fila?.correo ? cotizaciones.listarPorCorreo(fila.correo) : [] });
  });

  return router;
}

/**
 * Catálogo para el equipo. Asesor y gerencia ven existencias, mínimos y pedidos en camino; solo
 * gerencia ve costo y margen.
 */
export function rutasCatalogoInterno(db: BaseDatos, tarifas: Tarifas, inventario: ServicioInventario): Router {
  const router = Router();
  router.use(exigirRol('asesor', 'gerencia'));
  const listar = db.prepare(`
    SELECT r.sku, r.producto, r.categoria, r.marca, r.precio_cop, i.existencias, i.stock_minimo,
           i.tiempo_reposicion_dias, i.costo_promedio_cop
    FROM referencias r JOIN inventario i ON i.sku = r.sku
    ORDER BY r.categoria, r.sku
  `);

  router.get('/', (req, res) => {
    const esGerencia = req.usuario!.rol === 'gerencia';
    const margenMinimoPct = tarifas.margenMinimoPct();
    const reorden = new Map(inventario.estado().map((fila) => [fila.sku, fila]));
    const referencias = (
      listar.all() as {
        sku: string;
        producto: string;
        categoria: string;
        marca: string;
        precio_cop: number;
        existencias: number;
        stock_minimo: number;
        tiempo_reposicion_dias: number;
        costo_promedio_cop: number;
      }[]
    ).map((fila) => ({
      sku: fila.sku,
      producto: fila.producto,
      categoria: fila.categoria,
      marca: fila.marca,
      existencias: fila.existencias,
      stockMinimo: fila.stock_minimo,
      reposicionDias: fila.tiempo_reposicion_dias,
      precioCop: fila.precio_cop,
      pedir: reorden.get(fila.sku)?.pedir ?? false,
      pedido: reorden.get(fila.sku)?.pedido ?? null,
      ...(esGerencia
        ? {
            costoCop: fila.costo_promedio_cop,
            precioMinimoCop: tarifas.precioMinimo(fila.costo_promedio_cop),
            margenPct: Math.round(((fila.precio_cop - fila.costo_promedio_cop) / fila.precio_cop) * 1000) / 10,
          }
        : {}),
    }));
    res.json({ referencias, ...(esGerencia ? { margenMinimoPct } : {}) });
  });

  return router;
}
