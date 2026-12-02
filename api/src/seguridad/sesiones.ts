import { createHash, randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Rol, UsuarioSesion } from '@shared/tipos';
import type { Config } from '../config.js';
import type { BaseDatos } from '../db/conexion.js';
import { ErrorHttp } from '../errores.js';
import { crearHash, verificarClave } from './claves.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioSesion;
      tokenSesion?: string;
    }
  }
}

/** Firebase Hosting solo reenvía a la función la cookie con este nombre. */
export const COOKIE_SESION = '__session';
export const DURACION_SESION_MS = 8 * 3_600_000;
const CLAVE_MINIMA = 10;

interface FilaUsuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: Rol;
  clave_hash: string;
}

const huella = (token: string): string => createHash('sha256').update(token).digest('hex');

function leerCookie(cabecera: string | undefined, nombre: string): string | null {
  for (const parte of (cabecera ?? '').split(';')) {
    const [clave, ...valor] = parte.trim().split('=');
    if (clave === nombre) return decodeURIComponent(valor.join('='));
  }
  return null;
}

export function crearServicioSesiones(db: BaseDatos, config: Config, reloj: () => Date) {
  const buscarUsuario = db.prepare(
    'SELECT id, usuario, nombre, rol, clave_hash FROM usuarios WHERE usuario = ? AND activo = 1',
  );
  const crearSesion = db.prepare('INSERT INTO sesiones (id, usuario_id, creada_en, expira_en) VALUES (?, ?, ?, ?)');
  const buscarSesion = db.prepare(`
    SELECT u.id, u.usuario, u.nombre, u.rol
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.id = ? AND s.expira_en > ? AND u.activo = 1
  `);
  const borrarSesion = db.prepare('DELETE FROM sesiones WHERE id = ?');
  const borrarVencidas = db.prepare('DELETE FROM sesiones WHERE expira_en <= ?');
  const guardarUsuario = db.prepare(`
    INSERT INTO usuarios (usuario, nombre, correo, rol, clave_hash, creado_en)
    VALUES (@usuario, @nombre, @correo, @rol, @claveHash, @creadoEn)
    ON CONFLICT (usuario) DO UPDATE SET clave_hash = excluded.clave_hash, correo = excluded.correo, activo = 1
  `);

  // Hash de relleno: si el usuario no existe se verifica igual, para que la respuesta tarde lo mismo.
  const hashDeRelleno = crearHash(randomBytes(16).toString('hex'));

  /** Devuelve el token de la sesión nueva, o null si el usuario o la contraseña no coinciden. */
  async function ingresar(usuario: string, clave: string): Promise<{ token: string; usuario: UsuarioSesion } | null> {
    const fila = buscarUsuario.get(usuario) as FilaUsuario | undefined;
    const coincide = await verificarClave(clave, fila?.clave_hash ?? (await hashDeRelleno));
    if (!fila || !coincide) return null;

    const ahora = reloj();
    borrarVencidas.run(ahora.toISOString());
    const token = randomBytes(32).toString('base64url');
    crearSesion.run(huella(token), fila.id, ahora.toISOString(), new Date(ahora.getTime() + DURACION_SESION_MS).toISOString());
    return { token, usuario: { id: fila.id, usuario: fila.usuario, nombre: fila.nombre, rol: fila.rol } };
  }

  function usuarioDe(token: string): UsuarioSesion | null {
    return (buscarSesion.get(huella(token), reloj().toISOString()) as UsuarioSesion | undefined) ?? null;
  }

  function cerrar(token: string): void {
    borrarSesion.run(huella(token));
  }

  /**
   * Crea (o actualiza) un usuario de prueba por rol con las contraseñas de las variables de entorno.
   * Sin contraseña, o con una de menos de 10 caracteres, el usuario no se crea: no hay claves por defecto.
   */
  async function asegurarUsuariosDePrueba(): Promise<{ creados: Rol[]; omitidos: Rol[] }> {
    const candidatos: { rol: Rol; nombre: string; clave: string | null }[] = [
      { rol: 'cliente', nombre: 'Taller de prueba', clave: config.claves.cliente },
      { rol: 'asesor', nombre: 'Asesor de prueba', clave: config.claves.asesor },
      { rol: 'gerencia', nombre: 'Gerencia de prueba', clave: config.claves.gerencia },
    ];
    const creados: Rol[] = [];
    const omitidos: Rol[] = [];
    for (const candidato of candidatos) {
      if (!candidato.clave || candidato.clave.length < CLAVE_MINIMA) {
        omitidos.push(candidato.rol);
        continue;
      }
      guardarUsuario.run({
        usuario: candidato.rol,
        nombre: candidato.nombre,
        correo: config.correoPruebas,
        rol: candidato.rol,
        claveHash: await crearHash(candidato.clave),
        creadoEn: reloj().toISOString(),
      });
      creados.push(candidato.rol);
    }
    return { creados, omitidos };
  }

  /** Lee la cookie y, si la sesión sigue vigente, deja el usuario en la petición. */
  const cargarSesion: RequestHandler = (req, _res, next) => {
    const token = leerCookie(req.headers.cookie, COOKIE_SESION);
    const usuario = token ? usuarioDe(token) : null;
    if (token && usuario) {
      req.usuario = usuario;
      req.tokenSesion = token;
    }
    next();
  };

  return { ingresar, usuarioDe, cerrar, asegurarUsuariosDePrueba, cargarSesion };
}

export type ServicioSesiones = ReturnType<typeof crearServicioSesiones>;

/** Control 1: sin sesión, la API rechaza la operación. */
export const exigirSesion: RequestHandler = (req, _res, next) => {
  if (!req.usuario) {
    next(new ErrorHttp(401, 'sin_sesion', 'Inicia sesión para continuar.'));
    return;
  }
  next();
};

/** Control 2: la API verifica el rol en cada operación, no la pantalla. */
export function exigirRol(...roles: Rol[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.usuario) {
      next(new ErrorHttp(401, 'sin_sesion', 'Inicia sesión para continuar.'));
      return;
    }
    if (!roles.includes(req.usuario.rol)) {
      next(new ErrorHttp(403, 'sin_permiso', 'Tu rol no permite esta operación.'));
      return;
    }
    next();
  };
}
