import { describe, expect, it, vi } from 'vitest';
import { SARVAM_TTS_MODEL, SARVAM_TTS_URL, handleTts } from '../server/tts';
import { splitForSpeech } from '../src/lib/text';

const post = (body: unknown) => new Request('http://localhost/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));

describe('handleTts (server proxy)', () => {
  it('is disabled without a key', async () => {
    expect(await (await handleTts(new Request('http://localhost/api/tts'), undefined)).json()).toMatchObject({ enabled: false });
    expect((await handleTts(post({ text: 'नमस्ते' }), undefined)).status).toBe(501);
  });

  it('calls Sarvam Bulbul and returns playable mp3 bytes', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ request_id: 'r', audios: [b64([1, 2]), b64([3])] }), { status: 200 }));
    const r = await handleTts(post({ text: 'नमस्ते रामवती जी।', lang: 'hi-IN' }), 'key', undefined, fetchMock as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([1, 2, 3]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SARVAM_TTS_URL);
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('key');
    const sent = JSON.parse(init.body as string);
    expect(sent).toMatchObject({ text: 'नमस्ते रामवती जी।', language_code: 'hi-IN', model: SARVAM_TTS_MODEL, output_audio_codec: 'mp3', enable_preprocessing: true });
    expect(sent.speaker).toBeUndefined();
  });

  it('retries without the speaker if the configured speaker is rejected', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'invalid_request_error' } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ audios: [b64([9])] }), { status: 200 }));
    const r = await handleTts(post({ text: 'hi', lang: 'en-IN' }), 'key', 'nobody', fetchMock as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string).speaker).toBe('nobody');
    expect(JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string).speaker).toBeUndefined();
  });

  it('validates input', async () => {
    const f = vi.fn() as unknown as typeof fetch;
    expect((await handleTts(post({ text: '' }), 'k', undefined, f)).status).toBe(400);
    expect((await handleTts(post({ text: 'x'.repeat(2000) }), 'k', undefined, f)).status).toBe(413);
    expect((await handleTts(post({ text: 'hi', lang: 'xx-YY' }), 'k', undefined, f)).status).toBe(400);
  });
});

describe('splitForSpeech', () => {
  it('splits Hindi and English sentences, keeping "Dr." intact', () => {
    expect(splitForSpeech('नमस्ते जी। यह गोली है। क्या समझ आया? Dr. Mehra says hi. Okay!')).toEqual(['नमस्ते जी।', 'यह गोली है।', 'क्या समझ आया?', 'Dr. Mehra says hi.', 'Okay!']);
  });
  it('breaks very long sentences at commas', () => {
    const long = Array.from({ length: 12 }, (_, i) => `हिस्सा नंबर ${i} बहुत लंबा है`).join(', ') + '।';
    const parts = splitForSpeech(long, 80);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => p.length <= 80)).toBe(true);
    expect(parts.join(' ')).toBe(long);
  });
  it('does not split decimals like 0.5', () => {
    expect(splitForSpeech('Take 0.5 tablet daily.')).toEqual(['Take 0.5 tablet daily.']);
  });
});

import { devanagariToRoman } from '../src/lib/text';

describe('devanagariToRoman (fallback when a device has no Hindi voice)', () => {
  it.each([
    ['नमस्ते रामवती जी', 'namaste raamvatee jee'],
    ['सुबह नाश्ते के बाद एक गोली', 'subah naashte ke baad ek golee'],
    ['हां, ले ली', 'haan, le lee'],
    ['30 दिन तक।', '30 din tak.'],
    ['बीपी वाली छोटी सफ़ेद गोली', 'beepee vaalee chhotee safed golee'],
  ])('%s -> %s', (hi, roman) => expect(devanagariToRoman(hi)).toBe(roman));

  it('leaves Latin text and numbers alone', () => expect(devanagariToRoman('Amlodipine 5 mg')).toBe('Amlodipine 5 mg'));
});
