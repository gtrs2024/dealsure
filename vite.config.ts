import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // While you work on it, the browser may ask for source files, but never for secrets, saved data or the server.
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/data/**', '**/server/**'] } },
  // The strict security rules only allow files, not files hidden inside other files.
  build: { assetsInlineLimit: 0 },
});
