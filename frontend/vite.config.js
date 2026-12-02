import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // lets phones on the same WiFi open the app
    proxy: { '/api': 'http://localhost:4000' },
  },
});
