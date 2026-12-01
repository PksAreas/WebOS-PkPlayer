import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base relativa ('./') é obrigatória para apps LG webOS empacotados via file://
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'es2018',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: {
    port: 5173,
    host: true,
  },
});
