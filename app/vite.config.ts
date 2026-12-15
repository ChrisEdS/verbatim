import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { geminiCliPlugin } from './server/geminiCliPlugin';

export default defineConfig({
  plugins: [react(), geminiCliPlugin()],
  base: './',
  server: {
    port: 3000,
  },
});
