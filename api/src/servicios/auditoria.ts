import type { EventoAuditoria, UsuarioSesion } from '@shared/tipos';
import type { BaseDatos } from '../db/conexion.js';

// Trazabilidad (control 6): quién hizo qué y a qué hora. La tabla solo admite inserciones.

interface Evento {
  usuario: UsuarioSesion | null;
  /** Quién actuó cuando no hay sesión: «cliente» (por su enlace) o, por defecto, «sistema». */
  actor?: string;
  accion: string;
  entidad: string;
  entidadId: string;
  antes?: Record<string, unknown>;
  despues?: Record<string, unknown>;
}

interface Fila {
  id: number;
  ocurrido_en: string;
  usuario: string;
  accion: string;
  entidad: string;
  entidad_id: string;
  antes: string | null;
  despues: string | null;
}

const aEvento = (fila: Fila): EventoAuditoria => ({
  id: fila.id,
  ocurridoEn: fila.ocurrido_en,
  usuario: fila.usuario,
  accion: fila.accion,
  entidad: fila.entidad,
  entidadId: fila.entidad_id,
  antes: fila.antes ? (JSON.parse(fila.antes) as Record<string, unknown>) : null,
  despues: fila.despues ? (JSON.parse(fila.despues) as Record<string, unknown>) : null,
});

export function crearAuditoria(db: BaseDatos, reloj: () => Date) {
  const insertar = db.prepare(`
    INSERT INTO auditoria (ocurrido_en, usuario_id, usuario, accion, entidad, entidad_id, antes, despues)
    VALUES (@ocurridoEn, @usuarioId, @usuario, @accion, @entidad, @entidadId, @antes, @despues)
  `);
  const deEntidad = db.prepare(`
    SELECT id, ocurrido_en, usuario, accion, entidad, entidad_id, antes, despues
    FROM auditoria WHERE entidad = ? AND entidad_id = ? ORDER BY id
  `);
  const recientes = db.prepare(`
    SELECT id, ocurrido_en, usuario, accion, entidad, entidad_id, antes, despues
    FROM auditoria ORDER BY id DESC LIMIT ?
  `);

  return {
    registrar(evento: Evento): void {
      insertar.run({
        ocurridoEn: reloj().toISOString(),
        usuarioId: evento.usuario?.id ?? null,
        usuario: evento.usuario?.usuario ?? evento.actor ?? 'sistema',
        accion: evento.accion,
        entidad: evento.entidad,
        entidadId: evento.entidadId,
        antes: evento.antes ? JSON.stringify(evento.antes) : null,
        despues: evento.despues ? JSON.stringify(evento.despues) : null,
      });
    },
    deEntidad(entidad: string, entidadId: string): EventoAuditoria[] {
      return (deEntidad.all(entidad, entidadId) as Fila[]).map(aEvento);
    },
    recientes(limite = 100): EventoAuditoria[] {
      return (recientes.all(limite) as Fila[]).map(aEvento);
    },
  };
}

export type Auditoria = ReturnType<typeof crearAuditoria>;
