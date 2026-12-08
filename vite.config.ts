import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    // The Android project holds a copy of dist/, which must not trigger reloads.
    watch: { ignored: ['**/android/**', '**/dist/**'] },
  },
});
