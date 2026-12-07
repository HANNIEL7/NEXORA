import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Em desenvolvimento, "/api" é redirecionado para o NestJS: o navegador acha que é a mesma origem (sem CORS).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
});
