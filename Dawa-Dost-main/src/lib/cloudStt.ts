import type { Lang } from './types';

/**
 * Cloud speech-to-text through our own /api/transcribe proxy (Sarvam Saaras v4).
 * The browser records the microphone, stops on silence, and uploads the clip.
 * The API key stays on the server.
 */

export type CloudResult =
  | { ok: true; transcript: string; languageProbability: number | null }
  | { ok: false; error: 'no-speech' | 'denied' | 'aborted' | 'network' | 'quota' | 'error' };

let status: Promise<boolean> | null = null;
let failures = 0;

/** Ask the server once whether a speech provider is configured. */
export function cloudAvailable(): Promise<boolean> {
  if (failures >= 2) return Promise.resolve(false); // gave up for this session: use the browser engine
  if (typeof window === 'undefined' || !('MediaRecorder' in window) || !navigator.mediaDevices?.getUserMedia) return Promise.resolve(false);
  status ??= fetch('/api/transcribe', { method: 'GET' })
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((j: { enabled?: boolean }) => Boolean(j.enabled))
    .catch(() => false);
  return status;
}

export const CLOUD_LANG: Record<Lang, string> = { hi: 'hi-IN', en: 'en-IN' };

function pickMime(): string | undefined {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return options.find((m) => MediaRecorder.isTypeSupported?.(m));
}

interface Active {
  finish: () => void;
  abort: () => void;
}
let active: Active | null = null;

export function cloudFinish(): void {
  active?.finish();
}
export function cloudAbort(): void {
  active?.abort();
}
export function cloudIsActive(): boolean {
  return active !== null;
}

export interface RecordOptions {
  lang: Lang;
  /** Give up if no speech starts within this time. */
  noSpeechMs?: number;
  /** Stop after this much silence once speech has started (ignored when manual). */
  silenceMs?: number;
  /** Hard cap: the REST API accepts up to 30 s per request. */
  maxMs?: number;
  /** Keep recording through pauses until cloudFinish() is called. */
  manual?: boolean;
  keyterms?: string[];
  mode?: 'codemix' | 'transcribe' | 'translit';
  onState?: (s: 'listening' | 'speech' | 'transcribing', info?: { elapsedMs: number }) => void;
}

/**
 * Record one utterance with simple voice-activity detection:
 * learns the room's noise floor for 300 ms, treats audio well above it as speech,
 * and stops after a pause. Echo cancellation and noise suppression are on.
 */
export async function recordAndTranscribe(o: RecordOptions): Promise<CloudResult> {
  active?.abort();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
  } catch (e) {
    const name = (e as DOMException)?.name;
    return { ok: false, error: name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error' };
  }

  const mime = pickMime();
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

  const noSpeechMs = o.noSpeechMs ?? 6000;
  const silenceMs = o.silenceMs ?? 1300;
  const maxMs = Math.min(o.maxMs ?? 12000, 29000);
  const start = performance.now();
  let floor = 0;
  let floorSamples = 0;
  let speechStarted = false;
  let lastVoice = start;
  let outcome: 'pending' | 'finish' | 'abort' | 'no-speech' = 'pending';

  const cleanup = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => undefined);
    if (active === handle) active = null;
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  const end = (why: 'finish' | 'abort' | 'no-speech') => {
    if (outcome !== 'pending') return;
    outcome = why;
    if (recorder.state !== 'inactive') recorder.stop();
  };

  const handle: Active = { finish: () => end('finish'), abort: () => end('abort') };
  active = handle;

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    const elapsed = now - start;
    if (elapsed < 300) {
      floor = (floor * floorSamples + rms) / (floorSamples + 1);
      floorSamples++;
      return;
    }
    const threshold = Math.max(0.012, floor * 2.8);
    if (rms > threshold) {
      if (!speechStarted) o.onState?.('speech', { elapsedMs: elapsed });
      speechStarted = true;
      lastVoice = now;
    }
    if (!speechStarted && elapsed > noSpeechMs) end('no-speech');
    else if (speechStarted && !o.manual && now - lastVoice > silenceMs) end('finish');
    else if (elapsed > maxMs) end('finish');
    o.onState?.(speechStarted ? 'speech' : 'listening', { elapsedMs: elapsed });
  }, 80);

  recorder.start(250);
  o.onState?.('listening', { elapsedMs: 0 });
  await stopped;
  cleanup();

  // `outcome` is changed inside callbacks, so read it through a function to keep TypeScript honest.
  const final = (() => outcome)() as 'pending' | 'finish' | 'abort' | 'no-speech';
  if (final === 'abort') return { ok: false, error: 'aborted' };
  if (final === 'no-speech' || !speechStarted) return { ok: false, error: 'no-speech' };

  const blob = new Blob(chunks, { type: (mime ?? 'audio/webm').split(';')[0] });
  o.onState?.('transcribing');
  const params = new URLSearchParams({ lang: CLOUD_LANG[o.lang], mode: o.mode ?? 'codemix' });
  if (o.keyterms?.length) params.set('kt', JSON.stringify(o.keyterms.slice(0, 50)));

  try {
    const r = await fetch(`/api/transcribe?${params}`, { method: 'POST', headers: { 'content-type': blob.type }, body: blob });
    if (r.status === 429) {
      failures++;
      return { ok: false, error: 'quota' };
    }
    if (!r.ok) {
      failures++;
      return { ok: false, error: 'network' };
    }
    failures = 0;
    const j = (await r.json()) as { transcript?: string; language_probability?: number | null };
    const transcript = (j.transcript ?? '').trim();
    if (!transcript) return { ok: false, error: 'no-speech' };
    return { ok: true, transcript, languageProbability: j.language_probability ?? null };
  } catch {
    failures++;
    return { ok: false, error: 'network' };
  }
}
