import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  base: '/null-sector/',
  build: {
    outDir: 'docs',
    assetsDir: 'assets',
    sourcemap: true,
    minify: 'terser',
    terserOptions: {
      compress: { drop_console: false, drop_debugger: true }
    }
  },
  server: { port: 5173, host: true },
  define: { 'process.env.NODE_ENV': '"production"' }
});