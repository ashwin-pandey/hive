import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server proxies the API so the browser keeps one origin (cookie auth).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/v1': 'http://127.0.0.1:8787' } },
  build: { outDir: 'dist', sourcemap: true },
});
