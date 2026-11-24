import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
// Folder referensi berada di luar root proyek; izinkan hanya untuk dev tool
// (dev/reference-viewer.html) yang memuat scene.gltf. Build akhir tidak
// menyentuh folder ini sama sekali.
const referensiDir = path.resolve(projectRoot, '../Referensi');

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    open: true,
    fs: {
      allow: [projectRoot, referensiDir],
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    sourcemap: false,
  },
});
