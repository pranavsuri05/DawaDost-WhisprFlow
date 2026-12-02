/**
 * Text-to-speech proxy: Sarvam Bulbul (natural Indian voices). Runs on the server so the
 * API key never reaches the browser. Without SARVAM_API_KEY, GET reports { enabled: false }
 * and the app uses the device's own voices instead.
 *
 * Optional env: SARVAM_TTS_SPEAKER (a bulbul:v3 speaker name; default is Sarvam's own default).
 */

export const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
export const SARVAM_TTS_MODEL = 'bulbul:v3';
const LANGS = new Set(['hi-IN', 'en-IN', 'bn-IN', 'ta-IN', 'te-IN', 'mr-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'pa-IN', 'od-IN']);
const MAX_CHARS = 1500;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function handleTts(req: Request, apiKey: string | undefined, speaker?: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (req.method === 'GET') return json({ enabled: Boolean(apiKey), provider: apiKey ? 'sarvam' : null, model: apiKey ? SARVAM_TTS_MODEL : null });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!apiKey) return json({ error: 'not_configured' }, 501);

  const body = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown; pace?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const lang = typeof body?.lang === 'string' ? body.lang : 'hi-IN';
  const pace = typeof body?.pace === 'number' && body.pace >= 0.5 && body.pace <= 2 ? body.pace : 0.92;
  if (!text) return json({ error: 'empty_text' }, 400);
  if (text.length > MAX_CHARS) return json({ error: 'too_long' }, 413);
  if (!LANGS.has(lang)) return json({ error: 'bad_language' }, 400);

  const payload: Record<string, unknown> = {
    text,
    language_code: lang,
    model: SARVAM_TTS_MODEL,
    pace,
    speech_sample_rate: 24000,
    output_audio_codec: 'mp3',
    enable_preprocessing: true, // reads numbers and English words in Hindi sentences naturally
  };
  if (speaker) payload.speaker = speaker;

  const call = (p: Record<string, unknown>) =>
    fetchImpl(SARVAM_TTS_URL, { method: 'POST', headers: { 'api-subscription-key': apiKey, 'content-type': 'application/json' }, body: JSON.stringify(p) });

  let upstream: Response;
  try {
    upstream = await call(payload);
    // An unknown speaker name returns 400: retry once with the model's default voice.
    if (upstream.status === 400 && speaker) {
      delete payload.speaker;
      upstream = await call(payload);
    }
  } catch {
    return json({ error: 'upstream_unreachable' }, 502);
  }

  const data = (await upstream.json().catch(() => null)) as { audios?: string[]; error?: { code?: string } } | null;
  if (!upstream.ok || !data?.audios?.length) {
    return json({ error: data?.error?.code ?? 'upstream_error', status: upstream.status }, upstream.status === 429 ? 429 : 502);
  }

  const parts = data.audios.map(base64ToBytes);
  const total = parts.reduce((n, p) => n + p.length, 0);
  const audio = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    audio.set(p, off);
    off += p.length;
  }
  return new Response(audio, { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' } });
}
