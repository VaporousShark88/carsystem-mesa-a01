import { defineConfig } from 'tsup';

// Empaqueta la API en un solo archivo. Las dependencias de node_modules quedan externas;
// el código de shared/ se incluye en el paquete.
export default defineConfig({
  entry: ['src/servidor.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
});
