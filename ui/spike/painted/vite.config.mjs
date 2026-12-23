// SPECTER-SPIKE-ONLY: dev server for the painted-map proof page. Never part of the release build.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const here = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({ root: here, server: { host: '127.0.0.1', port: Number(process.env.PAINTED_PORT ?? 4199), strictPort: true, fs: { allow: [fileURLToPath(new URL('../../..', import.meta.url))] } } });
