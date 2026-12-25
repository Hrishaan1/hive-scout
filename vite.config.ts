import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import ftcHandler from './api/ftc.js';

// Serve the Vercel function api/ftc.js locally in dev and preview so the FTC
// Events API proxy behaves the same as it does on Vercel.
function ftcProxy(): Plugin {
  const middleware = (req: any, res: any, next: () => void) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/api/ftc') return next();
    void ftcHandler(req, res);
  };
  return {
    name: 'firstpick-ftc-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), ftcProxy()],
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
