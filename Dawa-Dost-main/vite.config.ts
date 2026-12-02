import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleTranscribe } from './server/transcribe';
import { handleTts } from './server/tts';

/**
 * Serves /api/transcribe and /api/tts during `npm run dev` and `npm run preview`, using the same
 * handler as the Vercel function. The key is read from .env.local on the server side only.
 */
function devApi(apiKey: string | undefined, speaker: string | undefined): Plugin {
  const adapt = (handler: (r: Request) => Promise<Response>) => async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const request = new Request(`http://localhost${req.url ?? '/'}`, {
      method: req.method,
      headers,
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    });
    const response = await handler(request);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
  return {
    name: 'dawa-dost-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/transcribe', adapt((r) => handleTranscribe(r, apiKey)));
      server.middlewares.use('/api/tts', adapt((r) => handleTts(r, apiKey, speaker)));
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/transcribe', adapt((r) => handleTranscribe(r, apiKey)));
      server.middlewares.use('/api/tts', adapt((r) => handleTts(r, apiKey, speaker)));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), devApi(env.SARVAM_API_KEY, env.SARVAM_TTS_SPEAKER || undefined)],
  };
});
