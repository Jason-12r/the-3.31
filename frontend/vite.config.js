import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:12347',
      '/health': 'http://localhost:12347'
    }
  }
});

