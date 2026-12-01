import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Portal em <tenant>.localhost:5173: o hostname define o tenant e o tema.
export default defineConfig({
  plugins: [react()],
  // Em GitHub Pages o site fica em /<repositório>/; em dev e no contêiner, na raiz.
  base: process.env.VITE_BASE ?? "/",
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
});
