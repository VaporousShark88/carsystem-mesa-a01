import { URL_PUBLICA } from './entorno.js';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { crearApp } from '../../api/src/app.js';
import { config } from '../../api/src/config.js';
import { cargarDatosIniciales } from '../../api/src/db/carga.js';
import { abrirBase } from '../../api/src/db/conexion.js';
import { crearServicioSesiones } from '../../api/src/seguridad/sesiones.js';
import { crearEstado } from './estado.js';

// La API de Carsystem CONNECT como función de Firebase (2.ª generación).
// Firebase Hosting sirve la interfaz y reenvía /api/** a esta función.

const SECRETO = defineSecret('CARSYSTEM_ENV');

/** Cuánto espera la respuesta por el trabajo en segundo plano (aviso a Make, borrador de la IA). */
const ESPERA_MAXIMA_MS = 5000;

async function arrancar() {
  const estado = crearEstado(`${process.env.GCLOUD_PROJECT}-carsystem-estado`);
  const restaurada = await estado.restaurar(config.rutaBase);
  const db = abrirBase(config.rutaBase);
  const carga = cargarDatosIniciales(db, config.rutaDatos);
  const usuarios = await crearServicioSesiones(db, config, () => new Date()).asegurarUsuariosDePrueba();

  const enCurso = new Set<Promise<unknown>>();
  const app = crearApp(db, config, {
    enSegundoPlano(tarea) {
      const seguida = tarea
        .catch((error: unknown) => console.error(error))
        .finally(() => {
          enCurso.delete(seguida);
          estado.marcar();
        });
      enCurso.add(seguida);
    },
  });

  /** Antes de cerrar una respuesta: deja terminar lo pendiente y guarda la base si cambió. */
  async function asentar(esperar: boolean): Promise<void> {
    if (esperar && enCurso.size > 0) {
      await Promise.race([
        Promise.allSettled([...enCurso]),
        new Promise((resolver) => setTimeout(resolver, ESPERA_MAXIMA_MS)),
      ]);
    }
    await estado.guardar(db);
  }

  // Los usuarios de prueba se vuelven a escribir en cada arranque: la primera respuesta los guarda.
  estado.marcar();
  process.on('SIGTERM', () => void estado.guardar(db).catch((error: unknown) => console.error(error)));

  console.log(
    `Carsystem CONNECT lista. Base ${restaurada ? 'recuperada del depósito' : carga.cargada ? 'creada desde los CSV' : 'local'}; ` +
      `usuarios: ${usuarios.creados.join(', ') || 'ninguno'}.`,
  );
  return { app, estado, asentar };
}

let lista: ReturnType<typeof arrancar> | null = null;
let cadenaAnotada = false;

export const carsystem = onRequest(
  {
    region: 'us-central1',
    secrets: [SECRETO],
    memory: '512MiB',
    timeoutSeconds: 60,
    // Una sola instancia: SQLite tiene un único escritor y así todos leen la misma base.
    maxInstances: 1,
    concurrency: 80,
    invoker: 'public',
  },
  async (req, res) => {
    lista ??= arrancar().catch((error: unknown) => {
      lista = null;
      throw error;
    });
    const { app, estado, asentar } = await lista;

    if (!cadenaAnotada) {
      // Solo la cantidad, nunca las direcciones: sirve para ajustar PROXIES_CONFIANZA.
      cadenaAnotada = true;
      const saltos = String(req.headers['x-forwarded-for'] ?? '').split(',').filter((salto) => salto.trim()).length;
      console.log(`Servidores en X-Forwarded-For: ${saltos}; se confía en ${config.proxies}.`);
    }

    const escribe = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    if (escribe) estado.marcar();

    // La respuesta se cierra solo cuando la base ya quedó guardada: después de responder,
    // la nube puede dejar la instancia sin procesador.
    const cerrar = res.end.bind(res) as (...argumentos: unknown[]) => typeof res;
    let cerrando = false;
    res.end = ((...argumentos: unknown[]) => {
      if (cerrando) return res;
      cerrando = true;
      void asentar(escribe)
        .catch((error: unknown) => console.error('No se pudo guardar la base en el depósito', error))
        .finally(() => cerrar(...argumentos));
      return res;
    }) as typeof res.end;

    app(req, res);
  },
);

// La función se apaga cuando nadie la usa, así que no puede llevar su propio reloj. Esta tarea la
// despierta cada minuto por la misma puerta que usa todo el mundo: así el motor de seguimiento corre
// en la única instancia que escribe en la base.
export const carsystemReloj = onSchedule(
  { schedule: 'every 1 minutes', region: 'us-central1', secrets: [SECRETO], memory: '256MiB', timeoutSeconds: 50, retryCount: 0 },
  async () => {
    if (!config.tareasClave) {
      console.warn('Falta TAREAS_CLAVE en el secreto: el seguimiento no corre.');
      return;
    }
    const respuesta = await fetch(`${URL_PUBLICA}/api/tareas/reloj`, {
      method: 'POST',
      headers: { 'x-tareas-clave': config.tareasClave },
      signal: AbortSignal.timeout(45_000),
    });
    if (!respuesta.ok) throw new Error(`El reloj recibió ${respuesta.status}`);
    const { seguimiento } = (await respuesta.json()) as { seguimiento: Record<string, number> };
    if (Object.values(seguimiento).some((cantidad) => cantidad > 0)) console.log('Seguimiento enviado', seguimiento);
  },
);
