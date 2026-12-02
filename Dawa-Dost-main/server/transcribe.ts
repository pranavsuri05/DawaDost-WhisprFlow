/**
 * Speech-to-text proxy. Runs on the server (Vercel Edge Function in production,
 * Vite middleware in development) so the API key never reaches the browser.
 *
 * Provider: Sarvam AI, model Saaras v4 (Indian languages, Hinglish code-mixing,
 * key-term biasing for medicine names). If SARVAM_API_KEY is not set, GET reports
 * { enabled: false } and the app falls back to the browser's own speech recognition,
 * so the project still starts without any secret keys.
 */

export const SARVAM_URL = 'https://api.sarvam.ai/speech-to-text';
export const SARVAM_MODEL = 'saaras:v4';

const LANGS = new Set(['unknown', 'hi-IN', 'en-IN', 'bn-IN', 'ta-IN', 'te-IN', 'mr-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'pa-IN', 'od-IN', 'ur-IN']);
const MODES = new Set(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']);
const MAX_BYTES = 4 * 1024 * 1024; // ~4 MB: far more than 30 s of Opus audio

const EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export interface TranscribeOk {
  transcript: string;
  language_code: string | null;
  language_probability: number | null;
  provider: 'sarvam';
}

export async function handleTranscribe(req: Request, apiKey: string | undefined, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (req.method === 'GET') return json({ enabled: Boolean(apiKey), provider: apiKey ? 'sarvam' : null, model: apiKey ? SARVAM_MODEL : null });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!apiKey) return json({ error: 'not_configured' }, 501);

  const url = new URL(req.url);
  const lang = url.searchParams.get('lang') ?? 'unknown';
  const mode = url.searchParams.get('mode') ?? 'codemix';
  if (!LANGS.has(lang)) return json({ error: 'bad_language' }, 400);
  if (!MODES.has(mode)) return json({ error: 'bad_mode' }, 400);

  let keyterms: string[] = [];
  const kt = url.searchParams.get('kt');
  if (kt) {
    try {
      const parsed = JSON.parse(kt);
      if (Array.isArray(parsed)) keyterms = parsed.filter((t) => typeof t === 'string' && t.trim()).map((t: string) => t.trim().slice(0, 64)).slice(0, 50);
    } catch {
      return json({ error: 'bad_keyterms' }, 400);
    }
  }

  const contentType = (req.headers.get('content-type') ?? 'audio/webm').split(';')[0].trim().toLowerCase();
  if (!contentType.startsWith('audio/')) return json({ error: 'not_audio' }, 415);
  const audio = await req.arrayBuffer();
  if (audio.byteLength === 0) return json({ error: 'empty_audio' }, 400);
  if (audio.byteLength > MAX_BYTES) return json({ error: 'too_large' }, 413);

  const form = new FormData();
  form.append('file', new Blob([audio], { type: contentType }), `speech.${EXT[contentType] ?? 'webm'}`);
  form.append('model', SARVAM_MODEL);
  form.append('mode', mode);
  form.append('language_code', lang);
  if (keyterms.length) form.append('keyterms', JSON.stringify(keyterms));

  let upstream: Response;
  try {
    upstream = await fetchImpl(SARVAM_URL, { method: 'POST', headers: { 'api-subscription-key': apiKey }, body: form });
  } catch {
    return json({ error: 'upstream_unreachable' }, 502);
  }

  const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
  if (!upstream.ok || !data) {
    const err = (data?.error ?? {}) as { code?: string; message?: string };
    // Never echo the key; pass through only the provider's error code.
    return json({ error: err.code ?? 'upstream_error', status: upstream.status }, upstream.status === 429 ? 429 : 502);
  }

  const out: TranscribeOk = {
    transcript: typeof data.transcript === 'string' ? data.transcript : '',
    language_code: typeof data.language_code === 'string' ? data.language_code : null,
    language_probability: typeof data.language_probability === 'number' ? data.language_probability : null,
    provider: 'sarvam',
  };
  return json(out);
}
