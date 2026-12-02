import { existsSync } from 'node:fs';
import path from 'node:path';
import { crearApp } from './app.js';
import { config } from './config.js';
import { cargarDatosIniciales } from './db/carga.js';
import { abrirBase } from './db/conexion.js';

// Punto de entrada local: crea la base, carga los CSV si está vacía y levanta la API con la interfaz.
const db = abrirBase(config.rutaBase);
const carga = cargarDatosIniciales(db, config.rutaDatos);

const app = crearApp(db, config);

const servidor = app.listen(config.puerto, () => {
  const totalFilas = Object.values(carga.filas).reduce((suma, filas) => suma + filas, 0);
  console.log('');
  console.log('  Carsystem CONNECT');
  console.log(`  Abre:         http://localhost:${config.puerto}`);
  console.log(`  Base:         ${config.rutaBase}`);
  console.log(
    carga.cargada
      ? `  Datos:        cargados desde los CSV (${totalFilas} filas, ${carga.filas.referencias} referencias)`
      : `  Datos:        ya estaban cargados (${carga.filas.referencias} referencias)`,
  );
  if (!existsSync(path.join(config.rutaWeb, 'index.html'))) {
    console.log('  Interfaz:     sin compilar. Ejecuta "npm run build" o usa "npm run dev".');
  }
  if (config.secretoSesionTemporal) {
    console.log('  Aviso:        SESSION_SECRET vacío; se usa un secreto temporal para esta ejecución.');
  }
  console.log('');
});

function cerrar(): void {
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
