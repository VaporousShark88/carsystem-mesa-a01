import { cpSync, rmSync } from 'node:fs';
import { defineConfig } from 'tsup';

// Empaqueta la API (api/src) y el código compartido en un solo archivo para la función.
// Las dependencias de package.json quedan externas: Firebase las instala en la nube.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'lib',
  clean: true,
  sourcemap: true,
  onSuccess: async () => {
    // Los CSV viajan con la función: con ellos se crea la base la primera vez.
    rmSync('data', { recursive: true, force: true });
    cpSync('../data', 'data', { recursive: true });
  },
});
