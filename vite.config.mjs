import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = fileURLToPath(new URL('./client', import.meta.url));
const apiPort = process.env.PORT || 3000;

export default defineConfig({
  root,
  plugins: [vue()],
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        site: `${root}/index.html`,
        admin: `${root}/admin/index.html`,
      },
    },
  },
  server: {
    port: 5173,
    // En développement, Vite sert les pages et transmet /api au serveur Express.
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
});
