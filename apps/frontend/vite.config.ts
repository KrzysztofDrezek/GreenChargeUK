
import { defineConfig } from 'vitest/config';

import react from '@vitejs/plugin-react';

import tailwindcss from '@tailwindcss/vite';

import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],

  resolve: {
    alias: {
      '@': fileURLToPath(
        new URL('./src', import.meta.url),
      ),
    },
  },

  server: {
    host: 'localhost',

    port: 5173,

    strictPort: true,
  },

  preview: {
    host: 'localhost',

    port: 4173,

    strictPort: true,
  },

  build: {
    target: 'es2022',

    sourcemap: false,

    chunkSizeWarningLimit: 500,
  },

  test: {
    environment: 'jsdom',

    globals: false,

    clearMocks: true,

    restoreMocks: true,

    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'src/**/*.spec.ts',
      'src/**/*.spec.tsx',
    ],

    coverage: {
      provider: 'v8',

      reporter: [
        'text',
        'html',
        'json-summary',
      ],

      reportsDirectory: './coverage',

      include: [
        'src/**/*.{ts,tsx}',
      ],

      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/**/*.d.ts',
        'src/main.tsx',
        'src/tests/**',
      ],
    },
  },
});
