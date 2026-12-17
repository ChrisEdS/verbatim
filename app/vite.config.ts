/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { geminiCliPlugin } from './server/geminiCliPlugin';
import { llmProxyPlugin } from './server/llmProxyPlugin';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts']
  },
  plugins: [react(), geminiCliPlugin(), llmProxyPlugin()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true
  },
  preview: {
    host: '127.0.0.1',
    port: 3000
  },
});
