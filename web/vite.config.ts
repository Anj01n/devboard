import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The API's CORS allow-list names exactly http://localhost:5173. Without
    // strictPort, Vite silently moves to 5174 when 5173 is busy, and every API
    // call then fails with a CORS error that points nowhere near the real cause.
    strictPort: true,
  },
});
