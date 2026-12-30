// Standalone browser fixture. Never load project environment files, the
// production Vite config, an API key, or a real microphone in this test.
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const fixture = fileURLToPath(new URL('./elevenLabsStub.js', import.meta.url));
const server = await createServer({
  configFile: false,
  resolve: { alias: { '@elevenlabs/client': fixture } },
  envFile: false,
  server: { host: 'localhost', port: 5191, strictPort: true },
  define: {
    'import.meta.env.ELEVENLABS_DEMO_READY': 'true',
    'import.meta.env.VITE_SUPABASE_URL': '""',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
  },
  plugins: [
    react(),
    {
      name: 'synthetic-elevenlabs',
      configureServer(vite) {
        vite.middlewares.use('/api/demo/elevenlabs/token', (_req, res) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ token: 'fixture' }));
        });
        vite.middlewares.use((_req, res, next) => {
          res.setHeader('Permissions-Policy', 'microphone=(), camera=()');
          res.setHeader(
            'Content-Security-Policy',
            "connect-src 'self' ws://localhost:5191; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'",
          );
          next();
        });
      },
    },
  ],
});
await server.listen();
server.printUrls();
