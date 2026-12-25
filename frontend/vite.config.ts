import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@zxing') || id.includes('qrcode')) {
              return 'vendor-barcode-qr';
            }
            if (id.includes('@radix-ui') || id.includes('lucide-react')) {
              return 'vendor-ui';
            }
            if (
              id.includes('@tanstack') ||
              id.includes('react-hook-form') ||
              id.includes('zod') ||
              id.includes('zustand') ||
              id.includes('axios')
            ) {
              return 'vendor-data';
            }
            if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) {
              return 'vendor-react';
            }
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost/taphoa',
        changeOrigin: true,
      },
      '/payment-simulator': {
        target: 'http://localhost/taphoa',
        changeOrigin: true,
      },
    },
  },
});
