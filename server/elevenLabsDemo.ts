import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const route = '/api/demo/elevenlabs/token';
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function demoEnabled(env: Record<string, string>) {
  return (
    env.ELEVENLABS_DEMO === '1' &&
    !!env.ELEVENLABS_API_KEY?.trim() &&
    !!env.ELEVENLABS_AGENT_ID?.trim() &&
    !env.VITE_SUPABASE_URL &&
    !env.VITE_SUPABASE_PUBLISHABLE_KEY
  );
}

// The browser receives only a token for the configured synthetic agent.
export function demoHandler(env: Record<string, string>, request = fetch) {
  const enabled = demoEnabled(env);
  let recent: number[] = [];
  return async (req: IncomingMessage, res: ServerResponse) => {
    const end = (status: number, body = '') => {
      res.statusCode = status;
      res.end(body);
    };
    res.setHeader('Cache-Control', 'no-store');
    const host = req.headers.host ?? '';
    if (
      !loopback.has(req.socket.remoteAddress ?? '') ||
      !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
      req.headers.origin !== 'http://' + host ||
      req.headers['x-mediai-demo'] !== 'synthetic-only'
    )
      return end(403);
    if (req.method !== 'POST') return end(405);
    if (!enabled) return end(503);
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) return end(400);
    try {
      recent = recent.filter((t) => Date.now() - t < 60000);
      if (recent.length >= 5) return end(429);
      recent.push(Date.now());
      const url = new URL('https://api.elevenlabs.io/v1/convai/conversation/token');
      url.searchParams.set('agent_id', env.ELEVENLABS_AGENT_ID.trim());
      const upstream = await request(url, {
        headers: { 'xi-api-key': env.ELEVENLABS_API_KEY.trim() },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      if (!upstream.ok) return end(upstream.status === 429 ? 429 : 502);
      const payload = await upstream.json();
      if (!payload || typeof payload !== 'object' || !('token' in payload)) return end(502);
      const { token } = payload;
      if (typeof token !== 'string' || !token.trim()) return end(502);
      res.setHeader('Content-Type', 'application/json');
      end(200, JSON.stringify({ token }));
    } catch {
      end(502);
    }
  };
}

export function elevenLabsDemo(env: Record<string, string>): Plugin {
  return {
    name: 'mediai-local-elevenlabs',
    apply: 'serve',
    configureServer(server) {
      const handle = demoHandler(env);
      server.middlewares.use((req, res, next) => {
        if (req.url !== route) return next();
        void handle(req, res);
      });
    },
  };
}
