// Build do app web (roda só no navegador, dados no IndexedDB). O desktop continua em electron.vite.config.ts.
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// No build, a mesma política de segurança do desktop, liberando só o WebAssembly do SQLite.
// (No dev fica sem, porque o Vite injeta scripts inline.)
const csp: Plugin = {
  name: 'diario-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
      },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  root: resolve(__dirname, 'src/web'),
  base: './',
  publicDir: resolve(__dirname, 'src/web/publico'),
  resolve: { alias: { '@shared': resolve(__dirname, 'src/shared') } },
  plugins: [react(), tailwindcss(), csp],
  build: { outDir: resolve(__dirname, 'dist-web'), emptyOutDir: true, target: 'es2022' },
  server: { port: 5180 },
  preview: { port: 5180 },
});
