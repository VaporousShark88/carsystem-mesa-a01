import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import type { BaseDatos } from '../../api/src/db/conexion.js';

// El disco de una función se borra cuando la instancia se apaga. La base SQLite se guarda completa
// en un depósito privado después de cada cambio y se recupera al arrancar.
//
// El depósito conserva las versiones anteriores del archivo: esa es la copia de seguridad.
// Restaurar es volver a poner como vigente una versión anterior (docs/despliegue.md).

const OBJETO = 'estado/carsystem.db';

export function crearEstado(nombreDeposito: string) {
  if (getApps().length === 0) initializeApp();
  const deposito = getStorage().bucket(nombreDeposito);
  const archivo = deposito.file(OBJETO);

  let hayCambios = false;
  let cola: Promise<void> = Promise.resolve();

  /** Crea el depósito la primera vez: privado, sin acceso público posible y con historial de versiones. */
  async function asegurarDeposito(): Promise<void> {
    const [existe] = await deposito.exists();
    if (existe) return;
    await deposito.create({
      location: 'US-CENTRAL1',
      versioning: { enabled: true },
      iamConfiguration: {
        uniformBucketLevelAccess: { enabled: true },
        publicAccessPrevention: 'enforced',
      },
      lifecycle: {
        rule: [
          { action: { type: 'Delete' }, condition: { numNewerVersions: 300 } },
          { action: { type: 'Delete' }, condition: { daysSinceNoncurrentTime: 30 } },
        ],
      },
    });
    console.log(`Depósito ${nombreDeposito} creado: privado y con versiones.`);
  }

  return {
    /** Trae la última base guardada. Devuelve false si todavía no hay ninguna. */
    async restaurar(ruta: string): Promise<boolean> {
      await asegurarDeposito();
      const [existe] = await archivo.exists();
      if (!existe) return false;
      const [contenido] = await archivo.download();
      mkdirSync(path.dirname(ruta), { recursive: true });
      writeFileSync(ruta, contenido);
      return true;
    },

    /** Anota que la base cambió y hay que guardarla. */
    marcar(): void {
      hayCambios = true;
    },

    /** Guarda la base si cambió. Las copias van en fila: nunca se pisan dos a la vez. */
    guardar(db: BaseDatos): Promise<void> {
      cola = cola
        .catch(() => undefined)
        .then(async () => {
          if (!hayCambios) return;
          hayCambios = false;
          try {
            await archivo.save(db.serialize(), { resumable: false, contentType: 'application/vnd.sqlite3' });
          } catch (error) {
            hayCambios = true;
            throw error;
          }
        });
      return cola;
    },
  };
}

export type Estado = ReturnType<typeof crearEstado>;
