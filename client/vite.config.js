import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const clientRoot = path.dirname(fileURLToPath(import.meta.url));
const certificatePath = path.join(clientRoot, 'certs', 'dev-cert.pem');
const privateKeyPath = path.join(clientRoot, 'certs', 'dev-key.pem');
const localHttps = existsSync(certificatePath) && existsSync(privateKeyPath)
  ? { cert: readFileSync(certificatePath), key: readFileSync(privateKeyPath) }
  : undefined;

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    ...(localHttps ? { https: localHttps } : {}),
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion', 'gsap'],
          charts: ['recharts'],
        },
      },
    },
  },
});
