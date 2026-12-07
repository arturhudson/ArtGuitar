import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8766',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react')) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('zustand')) return 'vendor-state';
            return 'vendor';
          }
          if (id.includes('synnerCourses.json') || id.includes('mastersLicks.json') || id.includes('unit1Enriched') || id.includes('unit2_3Enriched')) {
            return 'academy-data';
          }
          if (id.includes('/src/theory/') || id.includes('\\src\\theory\\')) {
            return 'theory-engine';
          }
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
  },
});
