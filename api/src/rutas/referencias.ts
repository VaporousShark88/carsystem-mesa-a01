import { Router } from 'express';
import { esquemaBusqueda } from '@shared/esquemas';
import type { Catalogo } from '../dominio/catalogo.js';

export function rutasReferencias(catalogo: Catalogo): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json({ referencias: catalogo.buscar(esquemaBusqueda.parse(req.query)) });
  });

  // Marcas, líneas y años que el catálogo cubre, para armar el buscador por vehículo.
  router.get('/vehiculos', (_req, res) => {
    res.json({ marcas: catalogo.vehiculos() });
  });

  return router;
}
