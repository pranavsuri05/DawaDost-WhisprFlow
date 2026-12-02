import { describe, expect, it, vi } from 'vitest';
import { SARVAM_MODEL, SARVAM_URL, handleTranscribe } from '../server/transcribe';

const audio = new Uint8Array([1, 2, 3, 4]);
const post = (qs = 'lang=hi-IN&mode=codemix', type = 'audio/webm;codecs=opus', body: BodyInit = audio) =>
  new Request(`http://localhost/api/transcribe?${qs}`, { method: 'POST', headers: { 'content-type': type }, body });

describe('handleTranscribe (server proxy)', () => {
  it('reports disabled without a key, so the app falls back to browser speech', async () => {
    const r = await handleTranscribe(new Request('http://localhost/api/transcribe'), undefined);
    expect(await r.json()).toEqual({ enabled: false, provider: null, model: null });
    expect((await handleTranscribe(post(), undefined)).status).toBe(501);
  });

  it('reports enabled with a key, without revealing it', async () => {
    const r = await handleTranscribe(new Request('http://localhost/api/transcribe'), 'secret-key');
    const text = await r.text();
    expect(JSON.parse(text)).toMatchObject({ enabled: true, provider: 'sarvam' });
    expect(text).not.toContain('secret-key');
  });

  it('forwards audio to Sarvam Saaras v4 with code-mix mode, language and key terms', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ request_id: 'x', transcript: 'Amlodipine 5 mg, सुबह एक', language_code: 'hi-IN' }), { status: 200 }));
    const kt = encodeURIComponent(JSON.stringify(['Amlodipine', 'Metformin']));
    const r = await handleTranscribe(post(`lang=hi-IN&mode=codemix&kt=${kt}`), 'secret-key', fetchMock as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ transcript: 'Amlodipine 5 mg, सुबह एक', provider: 'sarvam' });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SARVAM_URL);
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('secret-key');
    const form = init.body as FormData;
    expect(form.get('model')).toBe(SARVAM_MODEL);
    expect(form.get('mode')).toBe('codemix');
    expect(form.get('language_code')).toBe('hi-IN');
    expect(JSON.parse(form.get('keyterms') as string)).toEqual(['Amlodipine', 'Metformin']);
    const file = form.get('file') as File;
    expect(file.name).toBe('speech.webm');
    expect(file.type).toBe('audio/webm');
    expect(file.size).toBe(4);
  });

  it('rejects bad input before calling the provider', async () => {
    const fetchMock = vi.fn();
    const f = fetchMock as unknown as typeof fetch;
    expect((await handleTranscribe(post('lang=xx'), 'k', f)).status).toBe(400);
    expect((await handleTranscribe(post('lang=hi-IN&mode=shout'), 'k', f)).status).toBe(400);
    expect((await handleTranscribe(post('lang=hi-IN&kt=notjson'), 'k', f)).status).toBe(400);
    expect((await handleTranscribe(post(undefined, 'text/plain'), 'k', f)).status).toBe(415);
    expect((await handleTranscribe(post(undefined, undefined, new Uint8Array()), 'k', f)).status).toBe(400);
    expect((await handleTranscribe(post(undefined, undefined, new Uint8Array(5 * 1024 * 1024)), 'k', f)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps provider errors without leaking details', async () => {
    const quota = vi.fn(async () => new Response(JSON.stringify({ error: { code: 'insufficient_quota_error', message: 'x' } }), { status: 429 }));
    const r = await handleTranscribe(post(), 'k', quota as unknown as typeof fetch);
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: 'insufficient_quota_error', status: 429 });

    const down = vi.fn(async () => { throw new Error('offline'); });
    expect((await handleTranscribe(post(), 'k', down as unknown as typeof fetch)).status).toBe(502);
  });
});
