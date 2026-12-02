import { cloudAbort, cloudAvailable, cloudFinish, recordAndTranscribe } from './cloudStt';
import { devanagariToRoman, hasDevanagari, splitForSpeech } from './text';
import type { Lang } from './types';

/**
 * Speech in and out.
 * - Listening: Sarvam Saaras v4 via our server proxy when configured (best for Indian
 *   languages and Hinglish), otherwise the browser's built-in Web Speech API.
 * - Speaking: Sarvam Bulbul (natural Indian voices) via our server proxy when configured,
 *   otherwise the device's most natural installed voice. Always sentence by sentence.
 */

export const SPEECH_LANG: Record<Lang, string> = { hi: 'hi-IN', en: 'en-IN' };

export type ListenResult =
  | { ok: true; transcript: string; confidence: number; engine: SpeechEngine }
  | { ok: false; error: 'no-speech' | 'not-supported' | 'denied' | 'aborted' | 'network' | 'error' };

export type SpeechEngine = 'sarvam' | 'browser';

type RecognitionCtor = new () => SpeechRecognition;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** True if some way of listening exists (cloud recording or the browser recogniser). */
export function canListen(): boolean {
  if (typeof window === 'undefined') return false;
  return getRecognitionCtor() !== null || ('MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia));
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Which engine will be used: Sarvam (if the server has a key) or the browser's own. */
export async function currentEngine(): Promise<SpeechEngine | 'none'> {
  if (await cloudAvailable()) return 'sarvam';
  return getRecognitionCtor() ? 'browser' : 'none';
}

let active: SpeechRecognition | null = null;

/** Cancel listening and discard what was heard. */
export function stopListening(): void {
  cloudAbort();
  try {
    active?.abort();
  } catch {
    /* ignore */
  }
  active = null;
}

/** Stop listening now and use what was heard so far (the doctor's "Done" button). */
export function finishListening(): void {
  cloudFinish();
  try {
    active?.stop();
  } catch {
    /* ignore */
  }
}

export interface ListenOptions {
  lang: Lang;
  /** Resolve with 'no-speech' if nothing is heard in this time. */
  timeoutMs?: number;
  /** Live transcript (browser engine) or a status line (cloud engine). */
  onInterim?: (text: string) => void;
  /** Keep listening through pauses until finishListening() (long dictation). */
  continuous?: boolean;
  /** Words to bias recognition towards, e.g. medicine names (cloud engine). */
  keyterms?: string[];
  maxMs?: number;
  /** Language for the browser engine if different (Hinglish dictation reads best as en-IN there). */
  browserLang?: Lang;
}

/**
 * Listen once. Uses Sarvam Saaras v4 through /api/transcribe when the server has a key,
 * otherwise the browser's built-in recogniser.
 */
export async function listen(opts: ListenOptions): Promise<ListenResult> {
  stopListening();
  cancelSpeech();
  if (await cloudAvailable()) {
    const hint = opts.lang === 'hi' ? { listening: 'सुन रहा हूं…', transcribing: 'समझ रहा हूं…' } : { listening: 'Listening…', transcribing: 'Transcribing…' };
    const r = await recordAndTranscribe({
      lang: opts.lang,
      noSpeechMs: opts.timeoutMs ?? 6000,
      manual: opts.continuous,
      maxMs: opts.maxMs ?? (opts.continuous ? 29000 : 12000),
      keyterms: opts.keyterms,
      onState: (s) => opts.onInterim?.(s === 'transcribing' ? hint.transcribing : ''),
    });
    if (r.ok) return { ok: true, transcript: r.transcript, confidence: 0, engine: 'sarvam' };
    if (r.error === 'quota') return { ok: false, error: 'network' };
    return { ok: false, error: r.error };
  }
  return listenBrowser(opts);
}

function listenBrowser(opts: ListenOptions): Promise<ListenResult> {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return Promise.resolve({ ok: false, error: 'not-supported' });

  return new Promise((resolve) => {
    const rec = new Ctor();
    active = rec;
    rec.lang = SPEECH_LANG[opts.browserLang ?? opts.lang];
    rec.interimResults = true;
    // Continuous mode keeps going through the natural pauses in a dictated prescription.
    rec.continuous = Boolean(opts.continuous);
    rec.maxAlternatives = 1;

    let done = false;
    let heardSomething = false;
    let finals = '';
    let lastConfidence = 0;
    const finish = (r: ListenResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(cap);
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      if (active === rec) active = null;
      resolve(r);
    };
    const result = (): ListenResult =>
      finals.trim() ? { ok: true, transcript: finals.trim(), confidence: lastConfidence, engine: 'browser' } : { ok: false, error: 'no-speech' };

    const timer = setTimeout(() => {
      if (!heardSomething) finish({ ok: false, error: 'no-speech' });
    }, opts.timeoutMs ?? 6000);
    const cap = setTimeout(() => finish(result()), opts.maxMs ?? (opts.continuous ? 60000 : 15000));

    rec.onresult = (e: SpeechRecognitionEvent) => {
      heardSomething = true;
      let interim = '';
      finals = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finals += r[0].transcript + ' ';
          lastConfidence = r[0].confidence;
        } else interim += r[0].transcript;
      }
      opts.onInterim?.((finals + interim).trim());
      if (!opts.continuous && e.results[e.results.length - 1]?.isFinal) finish(result());
    };
    rec.onerror = (e: SpeechRecognitionErrorEvent) => {
      if (e.error === 'no-speech' && finals.trim()) return finish(result());
      const map: Record<string, ListenResult> = {
        'no-speech': { ok: false, error: 'no-speech' },
        'not-allowed': { ok: false, error: 'denied' },
        'service-not-allowed': { ok: false, error: 'denied' },
        aborted: { ok: false, error: 'aborted' },
        network: { ok: false, error: 'network' },
      };
      finish(map[e.error] ?? { ok: false, error: 'error' });
    };
    rec.onend = () => finish(result());

    try {
      rec.start();
    } catch {
      finish({ ok: false, error: 'error' });
    }
  });
}

/** Chrome returns confidence 0 when it doesn't report one, so 0 means "unknown", not "bad". */
export function isLowConfidence(confidence: number): boolean {
  return confidence > 0 && confidence < 0.6;
}

/**
 * Pick the most natural voice the device has for this language:
 * Edge's neural "Natural/Online" voices > Google voices > any matching voice.
 */
function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const code = SPEECH_LANG[lang].toLowerCase();
  const score = (v: SpeechSynthesisVoice) => {
    const l = v.lang.toLowerCase().replace('_', '-');
    if (l !== code && !l.startsWith(lang)) return -1;
    let s = l === code ? 10 : 5;
    if (/natural|neural|online/i.test(v.name)) s += 6;
    if (/google/i.test(v.name)) s += 4;
    if (!v.localService) s += 1;
    return s;
  };
  return voices
    .map((v) => [v, score(v)] as const)
    .filter(([, s]) => s >= 0)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** True if a real voice exists for the language (or Sarvam will speak). Also true while voices are loading. */
export function hasVoiceFor(lang: Lang): boolean {
  if (ttsCloud === true) return true;
  if (!canSpeak()) return false;
  if (window.speechSynthesis.getVoices().length === 0) return true;
  return Boolean(pickVoice(lang));
}

// ---- Cloud voice (Sarvam Bulbul via /api/tts) ------------------------------------------

let ttsCloud: boolean | null = null;
let ttsStatus: Promise<boolean> | null = null;
let ttsFailures = 0;

export function cloudVoiceAvailable(): Promise<boolean> {
  if (ttsFailures >= 2 || typeof window === 'undefined' || typeof Audio === 'undefined') return Promise.resolve(false);
  ttsStatus ??= fetch('/api/tts')
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((j: { enabled?: boolean }) => (ttsCloud = Boolean(j.enabled)))
    .catch(() => (ttsCloud = false));
  return ttsStatus;
}

const audioCache = new Map<string, Promise<string | null>>();

function fetchSpeech(text: string, lang: Lang): Promise<string | null> {
  const key = `${lang}|${text}`;
  let p = audioCache.get(key);
  if (!p) {
    p = fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang: SPEECH_LANG[lang] }) })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        ttsFailures = 0;
        return URL.createObjectURL(await r.blob());
      })
      .catch(() => {
        ttsFailures++;
        audioCache.delete(key);
        return null;
      });
    audioCache.set(key, p);
  }
  return p;
}

let speakToken = 0;
let currentAudio: HTMLAudioElement | null = null;

function playUrl(url: string, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (token !== speakToken) return resolve(true);
    const a = new Audio(url);
    currentAudio = a;
    const done = (ok: boolean) => {
      a.onended = a.onerror = null;
      if (currentAudio === a) currentAudio = null;
      resolve(ok);
    };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.play().catch(() => done(false));
  });
}

/** Voices load late in some browsers (Brave, Edge): wait briefly so we choose correctly. */
function voicesReady(): Promise<void> {
  if (!canSpeak() || window.speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, 1500);
    window.speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); resolve(); }, { once: true });
  });
}

/**
 * If the device has no Hindi voice, an English voice would read only the digits of a
 * Devanagari sentence ("30"). Instead, read it as Roman Hindi with an (Indian) English voice.
 */
export function needsHinglishFallback(lang: Lang): boolean {
  return lang === 'hi' && canSpeak() && window.speechSynthesis.getVoices().length > 0 && !pickVoice('hi');
}

function speakBrowser(rawText: string, rawLang: Lang, rate: number, token: number): Promise<void> {
  if (!canSpeak() || token !== speakToken) return Promise.resolve();
  const fallback = needsHinglishFallback(rawLang) && hasDevanagari(rawText);
  const text = fallback ? devanagariToRoman(rawText) : rawText;
  const lang: Lang = fallback ? 'en' : rawLang;
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang];
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = rate;
    u.pitch = 1;
    let settled = false;
    const end = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve();
    };
    u.onend = end;
    u.onerror = end;
    // Some devices never fire onend (no voice installed): never let the flow hang.
    const guard = setTimeout(end, 6000 + text.length * 160);
    window.speechSynthesis.speak(u);
  });
}

export function cancelSpeech(): void {
  speakToken++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (canSpeak()) window.speechSynthesis.cancel();
}

export interface SpeakOptions {
  rate?: number;
  /** Called as each sentence starts, so the screen can show it as a subtitle. */
  onSentence?: (index: number, sentence: string, all: string[]) => void;
}

/**
 * Speak text sentence by sentence. Uses Sarvam's natural voice when the server has a key
 * (fetching the next sentence while the current one plays), otherwise the device's best voice.
 * Resolves when everything has been spoken, or as soon as cancelSpeech() is called.
 */
export async function speak(text: string, lang: Lang, opts: SpeakOptions = {}): Promise<void> {
  cancelSpeech();
  const token = speakToken;
  const parts = splitForSpeech(text);
  if (!parts.length) return;
  const rate = opts.rate ?? 0.95;

  if (await cloudVoiceAvailable()) {
    let next = fetchSpeech(parts[0], lang);
    for (let i = 0; i < parts.length; i++) {
      const url = await next;
      if (token !== speakToken) return;
      if (i + 1 < parts.length) next = fetchSpeech(parts[i + 1], lang);
      opts.onSentence?.(i, parts[i], parts);
      const ok = url ? await playUrl(url, token) : false;
      if (token !== speakToken) return;
      if (!ok) await speakBrowser(parts[i], lang, rate, token);
    }
    return;
  }

  await voicesReady();
  for (let i = 0; i < parts.length; i++) {
    if (token !== speakToken) return;
    opts.onSentence?.(i, parts[i], parts);
    await speakBrowser(parts[i], lang, rate, token);
  }
}

/** Voices load asynchronously in Chrome; call once on startup. */
export function warmUpVoices(): void {
  void cloudVoiceAvailable();
  if (!canSpeak()) return;
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}
