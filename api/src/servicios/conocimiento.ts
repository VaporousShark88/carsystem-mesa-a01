import type { EntradaConocimiento } from '@shared/tipos';
import { sinTildes, type BaseDatos } from '../db/conexion.js';

// Base de conocimiento del frente de Contenidos (data/derivados/conocimiento.csv → tabla conocimiento).
// La consulta el público como preguntas frecuentes y la recibe Gemini como único respaldo de lo que afirma.

export function crearConocimiento(db: BaseDatos) {
  const todas = db.prepare('SELECT id, categoria, pregunta, respuesta FROM conocimiento ORDER BY id');
  const buscar = db.prepare(`
    SELECT id, categoria, pregunta, respuesta FROM conocimiento
    WHERE sin_tildes(pregunta) LIKE @patron ESCAPE '\\' OR sin_tildes(respuesta) LIKE @patron ESCAPE '\\'
       OR sin_tildes(categoria) LIKE @patron ESCAPE '\\'
    ORDER BY id
  `);

  return {
    listar(texto?: string): EntradaConocimiento[] {
      const limpio = sinTildes(texto?.trim() ?? '');
      if (!limpio) return todas.all() as EntradaConocimiento[];
      // El texto va como parámetro y con los comodines escapados: no altera la consulta.
      const patron = `%${limpio.replace(/[\\%_]/g, (caracter) => `\\${caracter}`)}%`;
      return buscar.all({ patron }) as EntradaConocimiento[];
    },
    /** Lo que recibe Gemini. Sin la categoría Precios: la IA no habla de precios ni de descuentos. */
    paraIA(): string {
      const entradas = (todas.all() as EntradaConocimiento[]).filter((entrada) => entrada.categoria !== 'Precios');
      return entradas.length > 0 ? entradas.map((e) => `- ${e.pregunta} ${e.respuesta}`).join('\n') : 'Sin entradas.';
    },
  };
}

export type Conocimiento = ReturnType<typeof crearConocimiento>;
