import { DRUG_BY_KEY } from '../data/medicines';
import { matchDrugWord } from './medMatch';
import { asciiDigits, hasPhrase, normalize } from './text';
import type { Food, Medicine, Timing } from './types';
import { TIMINGS } from './types';

export interface ParsedDictation {
  patientName?: string;
  age?: number;
  diagnosis?: string;
  medicines: Medicine[];
  /** Words that looked like medicine names but did not match the built-in list. */
  unmatched: string[];
}

const DAY_WORDS = ['din', 'dino', 'days', 'day', 'दिन'];
const WEEK_WORDS = ['hafte', 'hafta', 'week', 'weeks', 'हफ्ते', 'हफ़्ते', 'सप्ताह'];
const MONTH_WORDS = ['mahina', 'mahine', 'month', 'months', 'महीना', 'महीने'];
const AGE_WORDS = ['saal', 'sal', 'years', 'year', 'yrs', 'yr', 'साल', 'वर्ष'];
const MG_WORDS = ['mg', 'milligram', 'मिलीग्राम', 'एमजी'];
const TAB_WORDS = ['goli', 'tablet', 'tablets', 'tab', 'tabs', 'गोली', 'टैबलेट'];
const NUMBER_WORDS: Record<string, number> = {
  ek: 1, one: 1, एक: 1, do: 2, two: 2, दो: 2, teen: 3, three: 3, तीन: 3, aadhi: 0.5, adhi: 0.5, half: 0.5, आधी: 0.5,
  tees: 30, thirty: 30, तीस: 30, pandrah: 15, fifteen: 15, पंद्रह: 15, saat: 7, seven: 7, सात: 7, paanch: 5, five: 5, पांच: 5, das: 10, ten: 10, दस: 10,
};

const TIMING_WORDS: Record<Timing, string[]> = {
  morning: ['subah', 'morning', 'सुबह', 'नाश्ते'],
  afternoon: ['dopahar', 'afternoon', 'lunch', 'दोपहर'],
  night: ['shaam', 'sham', 'evening', 'raat', 'night', 'bedtime', 'dinner', 'शाम', 'रात'],
};

const FREQ_RULES: { words: string[]; timings: Timing[] }[] = [
  { words: ['tds', 'tid', 'thrice', 'teen baar', 'three times', 'तीन बार'], timings: ['morning', 'afternoon', 'night'] },
  { words: ['bd', 'bid', 'twice', 'do baar', 'two times', 'दो बार'], timings: ['morning', 'night'] },
  { words: ['hs', 'at bedtime'], timings: ['night'] },
  { words: ['od', 'once', 'once daily', 'ek baar', 'daily', 'एक बार'], timings: ['morning'] },
];

const AFTER_FOOD = ['khaane ke baad', 'khane ke baad', 'khana ke baad', 'after food', 'after meal', 'after meals', 'खाने के बाद', 'baad'];
const BEFORE_FOOD = ['khaane se pehle', 'khane se pehle', 'khali pet', 'khaali pet', 'before food', 'before meal', 'before meals', 'empty stomach', 'खाने से पहले', 'खाली पेट', 'pehle'];

const DIAGNOSIS_WORDS: { label: string; words: string[] }[] = [
  { label: 'Hypertension (BP)', words: ['bp', 'blood pressure', 'hypertension', 'बीपी'] },
  { label: 'Type 2 diabetes (sugar)', words: ['sugar', 'diabetes', 'शुगर', 'डायबिटीज'] },
  { label: 'High cholesterol', words: ['cholesterol', 'कोलेस्ट्रॉल'] },
  { label: 'Fever', words: ['bukhar', 'fever', 'बुखार'] },
];

function toNumber(tok: string): number | null {
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  const m = tok.match(/^(\d+(?:\.\d+)?)(mg|din|days?)$/);
  if (m) return Number(m[1]);
  return NUMBER_WORDS[tok] ?? null;
}

let idCounter = 0;
export function newId(prefix = 'id'): string {
  idCounter += 1;
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}_${idCounter}`;
}

/**
 * Turn a doctor's spoken prescription (English, Hinglish or Hindi) into structured fields.
 * Rule-based and deterministic. The doctor always reviews and can edit the result before approving.
 *
 * Example: "Ramvati, 62 saal, BP aur sugar. Amlodipine 5 mg, subah ek, khaane ke baad, 30 din.
 *           Metformin 500, subah shaam khaane ke baad, 30 din."
 */
export function parseDictation(transcript: string): ParsedDictation {
  const raw = asciiDigits(transcript);
  // Split "5mg" -> "5 mg" so numbers and units are separate tokens.
  const spaced = raw.replace(/(\d)(mg|din|days?)\b/gi, '$1 $2');
  const toks = normalize(spaced).split(' ').filter(Boolean);

  // Locate medicine names.
  const drugAt: { index: number; key: string }[] = [];
  toks.forEach((t, i) => {
    if (toNumber(t) !== null || t.length < 4) return;
    const m = matchDrugWord(t);
    if (m) drugAt.push({ index: i, key: m.drug.key });
  });

  const header = toks.slice(0, drugAt.length ? drugAt[0].index : toks.length);
  const headerText = header.join(' ');
  const result: ParsedDictation = { medicines: [], unmatched: [] };

  // Age: a number next to "saal"/"years", or after "age".
  for (let i = 0; i < header.length; i++) {
    const n = toNumber(header[i]);
    if (n !== null && n >= 1 && n < 120 && (AGE_WORDS.includes(header[i + 1] ?? '') || header[i - 1] === 'age')) {
      result.age = n;
      break;
    }
  }

  // Name: the first comma-separated chunk if it has no digits, otherwise the leading words.
  const firstChunk = raw.split(/[,.।]/)[0]?.trim() ?? '';
  const nameCandidate = /\d/.test(firstChunk) ? firstChunk.split(/\s+\d/)[0] : firstChunk;
  const cleanedName = nameCandidate
    .replace(/^(patient|naam|name|मरीज़|मरीज|नाम)\s*(is|hai|:)?\s*/i, '')
    .trim();
  const nameIsDrug = cleanedName.split(/\s+/).some((w) => w.length >= 4 && matchDrugWord(w));
  if (cleanedName && cleanedName.split(/\s+/).length <= 3 && !nameIsDrug && !DIAGNOSIS_WORDS.some((d) => d.words.some((w) => hasPhrase(cleanedName, w)))) {
    result.patientName = cleanedName.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const diag = DIAGNOSIS_WORDS.filter((d) => d.words.some((w) => hasPhrase(headerText, w))).map((d) => d.label);
  if (diag.length) result.diagnosis = diag.join(', ');

  drugAt.forEach((d, k) => {
    const seg = toks.slice(d.index + 1, k + 1 < drugAt.length ? drugAt[k + 1].index : toks.length);
    const segText = seg.join(' ');
    const drug = DRUG_BY_KEY[d.key];

    let strength: number | undefined;
    let days: number | undefined;
    let dose: number | undefined;

    for (let i = 0; i < seg.length; i++) {
      const n = toNumber(seg[i]);
      if (n === null) continue;
      const next = seg[i + 1] ?? '';
      const isWordNumber = !/^\d/.test(seg[i]);
      if (DAY_WORDS.includes(next)) days = n;
      else if (WEEK_WORDS.includes(next)) days = n * 7;
      else if (MONTH_WORDS.includes(next)) days = n * 30;
      else if (MG_WORDS.includes(next)) strength = n;
      else if (TAB_WORDS.includes(next)) dose = n;
      else if (strength === undefined && !isWordNumber && (drug.strengths.includes(n) || n >= 1)) strength = n;
    }
    if (days === undefined && MONTH_WORDS.some((w) => hasPhrase(segText, w))) days = 30;
    if (dose === undefined && ['aadhi', 'adhi', 'half', 'आधी'].some((w) => hasPhrase(segText, w))) dose = 0.5;

    let timings = TIMINGS.filter((t) => TIMING_WORDS[t].some((w) => hasPhrase(segText, w)));
    if (timings.length === 0) {
      const rule = FREQ_RULES.find((r) => r.words.some((w) => hasPhrase(segText, w)));
      timings = rule ? rule.timings : [];
    }

    let food: Food = 'after';
    if (BEFORE_FOOD.some((w) => hasPhrase(segText, w))) food = 'before';
    else if (AFTER_FOOD.some((w) => hasPhrase(segText, w))) food = 'after';

    result.medicines.push({
      id: newId('med'),
      drugKey: drug.key,
      name: drug.name,
      strengthMg: strength ?? 0,
      purpose: drug.purpose,
      colour: drug.defaultColour,
      size: drug.defaultSize,
      dosePerTime: dose ?? 1,
      timings,
      food,
      days: days ?? 0,
    });
  });

  return result;
}
