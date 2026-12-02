import { DRUGS, type DrugInfo } from '../data/medicines';
import type { Medicine, Purpose } from './types';
import { hasPhrase, normalize, similarity, skeleton, tokens } from './text';

/** Find a drug from the built-in list that a single spoken word refers to. */
export function matchDrugWord(word: string): { drug: DrugInfo; score: number } | null {
  const w = normalize(word);
  if (w.length < 3) return null;
  const sk = skeleton(w);
  let best: { drug: DrugInfo; score: number } | null = null;
  for (const d of DRUGS) {
    for (const alias of d.aliases) {
      if (alias.includes(' ')) continue;
      let score = w === alias ? 1 : similarity(w, alias);
      const ask = skeleton(alias);
      if (sk.length >= 4 && ask.length >= 4) score = Math.max(score, similarity(sk, ask) * 0.95);
      if (!best || score > best.score) best = { drug: d, score };
    }
  }
  return best && best.score >= 0.75 ? best : null;
}

const PURPOSE_WORDS: Record<Purpose, string[]> = {
  bp: ['bp', 'b p', 'blood pressure', 'pressure', 'बीपी', 'बी पी', 'ब्लड प्रेशर', 'प्रेशर'],
  sugar: ['sugar', 'diabetes', 'shugar', 'madhumeh', 'शुगर', 'सुगर', 'शक्कर', 'डायबिटीज', 'मधुमेह'],
  cholesterol: ['cholesterol', 'कोलेस्ट्रॉल', 'कोलेस्ट्रोल', 'चर्बी'],
  blood_thinner: ['blood thinner', 'khoon patla', 'खून पतला', 'heart', 'dil', 'दिल'],
  pain_fever: ['dard', 'bukhar', 'fever', 'pain', 'दर्द', 'बुखार'],
  water: ['pani ki goli', 'pani wali', 'sujan', 'पानी की गोली', 'पानी वाली', 'सूजन'],
  other: [],
};

const COLOUR_WORDS: Record<string, string[]> = {
  white: ['safed', 'white', 'सफेद', 'सफ़ेद'],
  yellow: ['peeli', 'pili', 'yellow', 'पीली'],
  pink: ['gulabi', 'pink', 'गुलाबी'],
  orange: ['narangi', 'orange', 'नारंगी', 'संतरी'],
  red: ['laal', 'lal', 'red', 'लाल'],
  blue: ['neeli', 'nili', 'blue', 'नीली'],
};

const SIZE_WORDS: Record<string, string[]> = {
  small: ['chhoti', 'choti', 'small', 'छोटी'],
  big: ['badi', 'bari', 'big', 'large', 'बड़ी', 'बडी'],
};

export type MedReference =
  | { kind: 'none' }
  | { kind: 'match'; meds: Medicine[] }
  | { kind: 'unsure'; med: Medicine };

/**
 * Work out which of THIS patient's medicines a question refers to. Only the prescribed
 * medicines are candidates (a closed list), which makes misheard names much easier to handle.
 */
export function resolveMedReference(transcript: string, meds: Medicine[]): MedReference {
  const has = (words: string[]) => words.some((w) => hasPhrase(transcript, w));

  // 1) By name (fuzzy, script-independent).
  let bestName: { med: Medicine; score: number } | null = null;
  for (const t of tokens(transcript)) {
    if (t.length < 4) continue;
    for (const m of meds) {
      const candidates = [m.name.toLowerCase().split(' ')[0]];
      const drug = DRUGS.find((d) => d.key === m.drugKey);
      if (drug) candidates.push(...drug.aliases.filter((a) => !a.includes(' ')));
      for (const c of candidates) {
        const st = skeleton(t);
        const sc = skeleton(c);
        const skScore = st.length >= 4 && sc.length >= 4 ? similarity(st, sc) * 0.95 : 0;
        const score = Math.max(c.length >= 4 ? similarity(t, c) : 0, skScore);
        if (!bestName || score > bestName.score) bestName = { med: m, score };
      }
    }
  }
  if (bestName && bestName.score >= 0.8) return { kind: 'match', meds: [bestName.med] };

  // 2) By plain-word description: purpose, colour, size ("BP wali chhoti safed goli").
  let pool = meds;
  const purposeHits = (Object.keys(PURPOSE_WORDS) as Purpose[]).filter((p) => has(PURPOSE_WORDS[p]));
  if (purposeHits.length) pool = pool.filter((m) => purposeHits.includes(m.purpose));
  const colourHits = Object.keys(COLOUR_WORDS).filter((c) => has(COLOUR_WORDS[c]));
  if (colourHits.length) pool = pool.filter((m) => colourHits.includes(m.colour));
  const sizeHits = Object.keys(SIZE_WORDS).filter((s) => has(SIZE_WORDS[s]));
  if (sizeHits.length) pool = pool.filter((m) => sizeHits.includes(m.size));
  const described = purposeHits.length + colourHits.length + sizeHits.length > 0;
  if (described && pool.length > 0 && pool.length < meds.length) return { kind: 'match', meds: pool };
  if (described && pool.length === meds.length && meds.length > 0) return { kind: 'match', meds: pool };

  // 3) A name that sounds close but not close enough: ask back instead of guessing.
  if (bestName && bestName.score >= 0.55) return { kind: 'unsure', med: bestName.med };

  return { kind: 'none' };
}
