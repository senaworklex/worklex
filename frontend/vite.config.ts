import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const rootEnvDir = path.resolve(__dirname, '..');
  const rootEnv = loadEnv(mode, rootEnvDir, '');
  const localEnv = loadEnv(mode, process.cwd(), '');
  const env = { ...rootEnv, ...localEnv };

  // En Linux/Docker usamos el hostname de la red docker 'worklex_backend', en host local 'localhost'
  const isLinuxContainer = process.platform === 'linux';
  const defaultTarget = isLinuxContainer ? 'http://worklex_backend:8000' : 'http://localhost:8000';
  const backendTarget = process.env.BACKEND_URL || env.BACKEND_URL || defaultTarget;

  const domainName = (
    process.env.DOMAIN_NAME ||
    env.DOMAIN_NAME ||
    process.env.VITE_HMR_HOST ||
    env.VITE_HMR_HOST ||
    'localhost'
  ).trim();

  const hmrHost = (process.env.VITE_HMR_HOST || env.VITE_HMR_HOST || domainName).trim();
  const isLocalHost = hmrHost === 'localhost' || hmrHost === '127.0.0.1';
  const hmrProtocol = (
    process.env.VITE_HMR_PROTOCOL ||
    env.VITE_HMR_PROTOCOL ||
    (isLocalHost ? 'ws' : 'wss')
  ).trim();
  const hmrClientPort = Number(
    process.env.VITE_HMR_CLIENT_PORT ||
      env.VITE_HMR_CLIENT_PORT ||
      (hmrProtocol === 'wss' ? 443 : 5173),
  );

  const serverIp = (process.env.SERVER_IP || env.SERVER_IP || '').trim();
  const allowedHosts = Array.from(
    new Set(
      [domainName, serverIp, 'localhost', '127.0.0.1', 'worklex_frontend', 'worklex_proxy'].filter(
        Boolean,
      ),
    ),
  );

  const hmrEnabled =
    (process.env.VITE_HMR_ENABLED || env.VITE_HMR_ENABLED || 'true').trim().toLowerCase() !== 'false';
  const port = Number(process.env.VITE_PORT || env.VITE_PORT || 5173);

  const apiProxy = {
    '/api': {
      target: backendTarget,
      changeOrigin: false,
      secure: false,
      headers: {
        Host: 'localhost:8000',
      },
    },
  };

  return {
    envPrefix: 'VITE_',
    plugins: [react()],
    build: {
      emptyOutDir: true,
      chunkSizeWarningLimit: 2500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (
                id.includes('node_modules/react/') ||
                id.includes('node_modules/react-dom/') ||
                id.includes('node_modules/react-router-dom/')
              ) {
                return 'react-core';
              }
            }
          },
        },
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        '@tabler/icons-react',
        'lucide-react',
        'motion/react',
      ],
    },
    preview: {
      host: true,
      port,
      strictPort: true,
      allowedHosts,
      proxy: apiProxy,
    },
    server: {
      host: true,
      port,
      strictPort: true,
      allowedHosts,
      hmr: hmrEnabled
        ? {
            host: hmrHost,
            clientPort: hmrClientPort,
            protocol: hmrProtocol,
          }
        : false,
      watch: {
        usePolling: true,
        interval: 1000,
        ignored: ['**/node_modules/**', '**/.git/**', '**/dist/**'],
      },
      proxy: apiProxy,
    },
  };
});
