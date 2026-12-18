import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serves the app under /<repo-name>/; BASE_PATH is set by the deploy workflow.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    host: true,
    // Optional speech backend (server/index.mjs) – keeps API keys off the client.
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
