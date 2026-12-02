/**
 * Text helpers for messy speech transcripts: Hindi (Devanagari), Hinglish (Roman Hindi) and English.
 */

/** Lowercase, unify Devanagari variants, strip punctuation, collapse spaces. */
export function normalize(input: string): string {
  return input
    .normalize('NFC')
    .toLowerCase()
    .replace(/़/g, '') // nukta: ज़ -> ज, फ़ -> फ
    .replace(/ँ/g, 'ं') // chandrabindu -> anusvara: हाँ -> हां
    .replace(/[।॥,.!?;:"'“”‘’()\[\]{}\-–—_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokens(input: string): string[] {
  const n = normalize(input);
  return n ? n.split(' ') : [];
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 1 = identical, 0 = nothing in common. */
export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

const DEV_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n',
  ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n', त: 't', थ: 't', द: 'd', ध: 'd', न: 'n',
  प: 'p', फ: 'f', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 's',
  ष: 's', स: 's', ह: 'h', क़: 'k', ख़: 'k', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'r', फ़: 'f', य़: 'y',
};

/**
 * Consonant "skeleton" of a word, script-independent, so that a Devanagari transcript
 * like "एम्लोडिपिन" can be compared with "amlodipine" (both become "mldpn").
 */
export function skeleton(word: string): string {
  const n = normalize(word);
  let out = '';
  for (const ch of n) {
    if (DEV_CONSONANTS[ch]) out += DEV_CONSONANTS[ch];
    else if (/[a-z]/.test(ch)) out += ch;
  }
  out = out
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/[aeiouy]/g, '')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
  return out;
}

const DEV_DIGITS = '०१२३४५६७८९';

/** Convert Devanagari digits to ASCII digits. */
export function asciiDigits(input: string): string {
  return input.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}

/** True if `text` contains `phrase` as whole words (both normalized). */
export function hasPhrase(text: string, phrase: string): boolean {
  const t = ` ${normalize(text)} `;
  const p = normalize(phrase);
  return p.length > 0 && t.includes(` ${p} `);
}

/** Fuzzy whole-word match: exact for short words, edit distance 1 for words of 5+ characters. */
export function hasFuzzyWord(text: string, word: string): boolean {
  const w = normalize(word);
  return tokens(text).some((t) => t === w || (w.length >= 5 && t.length >= 4 && levenshtein(t, w) <= 1));
}

/**
 * Split text into short sentences for speaking. Short utterances avoid Chrome cutting off
 * long speech, let the screen highlight what is being said, and let cloud audio start sooner.
 */
export function splitForSpeech(text: string, maxLen = 180): string[] {
  const out: string[] = [];
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[।!?]|(?<!\b(?:Dr|Mr|Mrs|Ms|No|St))\.)\s+(?=\S)/);
  for (const s of sentences) {
    if (!s) continue;
    if (s.length <= maxLen) {
      out.push(s);
      continue;
    }
    // Long sentence: break at commas, keeping pieces reasonably sized.
    let cur = '';
    for (const piece of s.split(/(?<=,)\s+/)) {
      if (cur && (cur + ' ' + piece).length > maxLen) {
        out.push(cur);
        cur = piece;
      } else cur = cur ? `${cur} ${piece}` : piece;
    }
    if (cur) out.push(cur);
  }
  return out;
}

// ---- Devanagari → readable Roman Hindi ("Hinglish") -------------------------------------
// Used only when a device has no Hindi voice: an English (ideally en-IN) voice can read
// "namaste ramvati ji" naturally, but reads nothing at all of "नमस्ते रामवती जी".

const R_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o',
};
const R_MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};
const R_CONS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
};
const NUKTA_CONS: Record<string, string> = { क: 'q', ख: 'kh', ग: 'g', ज: 'z', ड: 'r', ढ: 'rh', फ: 'f' };
const VIRAMA = '्';
const NUKTA = '़';

/** Turn one Devanagari word into Roman letters with Hindi-style schwa deletion. */
function romanWord(word: string): string {
  // Build syllables: [consonant(s), vowel] where vowel '' means "inherent a".
  type Syl = { c: string; v: string; inherent: boolean };
  const syls: Syl[] = [];
  const chars = [...word.normalize('NFD')];
  let tail = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (R_CONS[ch]) {
      let c = R_CONS[ch];
      if (chars[i + 1] === NUKTA) {
        c = NUKTA_CONS[ch] ?? c;
        i++;
      }
      if (chars[i + 1] === VIRAMA) {
        // Half consonant: joins the next syllable's onset.
        tail += c;
        i++;
        continue;
      }
      const next = chars[i + 1];
      if (next && R_MATRAS[next]) {
        syls.push({ c: tail + c, v: R_MATRAS[next], inherent: false });
        i++;
      } else syls.push({ c: tail + c, v: 'a', inherent: true });
      tail = '';
    } else if (R_VOWELS[ch]) {
      syls.push({ c: tail, v: R_VOWELS[ch], inherent: false });
      tail = '';
    } else if (ch === 'ं' || ch === 'ँ') {
      if (syls.length) syls[syls.length - 1].v += 'n';
    } else if (ch === 'ः') {
      if (syls.length) syls[syls.length - 1].v += 'h';
    } else if (ch === NUKTA) {
      continue;
    } else {
      if (tail) {
        syls.push({ c: tail, v: '', inherent: false });
        tail = '';
      }
      syls.push({ c: ch, v: '', inherent: false });
    }
  }
  if (tail) syls.push({ c: tail, v: '', inherent: false });

  // Schwa deletion: drop the final inherent "a" (राम → raam), and a medial inherent "a"
  // between two full vowels (समझ → samajh stays, but रामवती → raamvatee).
  const n = syls.length;
  if (n > 1 && syls[n - 1].inherent) syls[n - 1].v = '';
  for (let i = 1; i < n - 1; i++) {
    const prev = syls[i - 1];
    const next = syls[i + 1];
    if (syls[i].inherent && prev.v && !prev.inherent && next.v && next.c) syls[i].v = '';
  }
  return syls.map((s) => s.c + s.v).join('');
}

/** Devanagari → Roman Hindi; Latin letters, digits and punctuation pass through. */
export function devanagariToRoman(text: string): string {
  return text
    .replace(/।/g, '.')
    .replace(/[ऀ-ॿ]+/g, (w) => romanWord(w))
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasDevanagari(text: string): boolean {
  return /[ऀ-ॿ]/.test(text);
}
