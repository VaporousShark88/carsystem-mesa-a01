import { existsSync } from 'node:fs';
import path from 'node:path';
import { crearAplicacion } from './app.js';
import { config } from './config.js';
import { cargarDatosIniciales } from './db/carga.js';
import { abrirBase } from './db/conexion.js';
import { crearServicioSesiones } from './seguridad/sesiones.js';

// Punto de entrada local: crea la base, carga los CSV si está vacía y levanta la API con la interfaz.
const db = abrirBase(config.rutaBase);
const carga = cargarDatosIniciales(db, config.rutaDatos);

const usuarios = await crearServicioSesiones(db, config, () => new Date()).asegurarUsuariosDePrueba();

const { app, tareas } = crearAplicacion(db, config);

// El reloj local del motor de seguimiento. En la nube lo reemplaza una tarea programada.
const reloj = setInterval(() => {
  try {
    const enviados = tareas();
    const total = enviados.recordatorios + enviados.ofertas + enviados.encuestas;
    if (total > 0) {
      console.log(`  Seguimiento:  ${enviados.recordatorios} recordatorios, ${enviados.ofertas} ofertas, ${enviados.encuestas} encuestas`);
    }
  } catch (error) {
    console.error(error);
  }
}, 15_000);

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
  console.log(
    usuarios.creados.length > 0
      ? `  Usuarios:     ${usuarios.creados.join(', ')}`
      : '  Usuarios:     ninguno. Define CLAVE_CLIENTE, CLAVE_ASESOR y CLAVE_GERENCIA en .env (10 caracteres o más).',
  );
  if (usuarios.omitidos.length > 0 && usuarios.creados.length > 0) {
    console.log(`  Sin crear:    ${usuarios.omitidos.join(', ')} (falta la contraseña o tiene menos de 10 caracteres)`);
  }
  console.log('');
});

function cerrar(): void {
  clearInterval(reloj);
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
