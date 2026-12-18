import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    // Optional speech backend (server/index.mjs) – keeps API keys off the client.
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
