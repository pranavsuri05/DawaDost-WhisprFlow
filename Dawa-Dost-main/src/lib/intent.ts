import { hasFuzzyWord, hasPhrase, normalize } from './text';

export type YesNoIntent = 'confirm' | 'deny' | 'repeat' | 'unknown';

/**
 * Accepted variants per intent, in Roman Hindi, Hinglish, English and Devanagari.
 * Chrome's hi-IN recogniser returns Devanagari, en-IN returns Roman script, so both are needed.
 * Order of checks: repeat > deny > confirm ("abhi nahi" must not count as "haan").
 */
export const REPEAT_PHRASES = [
  'phir se', 'fir se', 'phirse', 'firse', 'dobara', 'dubara', 'dobaara', 'again', 'repeat', 'once more', 'sunao', 'phir sunao',
  'फिर से', 'फिरसे', 'दोबारा', 'दुबारा', 'रिपीट', 'फिर सुनाओ', 'सुनाओ', 'एक बार और',
];

export const DENY_PHRASES = [
  'nahi', 'nahin', 'nai', 'nhi', 'na', 'no', 'nope', 'abhi nahi', 'baad mein', 'baad me', 'bad me', 'later', 'not yet', 'nahi li', 'nahi liya',
  'नहीं', 'नही', 'ना', 'नो', 'अभी नहीं', 'बाद में', 'नहीं ली', 'नहीं लिया', 'लेटर',
];

export const CONFIRM_PHRASES = [
  'haan', 'han', 'ha', 'haa', 'haanji', 'hanji', 'haan ji', 'ji haan', 'ji', 'le li', 'leli', 'le liya', 'kha li', 'kha liya', 'ho gaya', 'hogaya',
  'yes', 'yeah', 'yep', 'ok', 'okay', 'done', 'taken', 'theek hai', 'thik hai', 'samajh gaya', 'samajh gayi', 'samajh gaye', 'got it', 'understood',
  'हां', 'हा', 'हांजी', 'हां जी', 'जी हां', 'जी', 'ले ली', 'लेली', 'ले लिया', 'खा ली', 'खा लिया', 'हो गया', 'हो गई', 'ठीक है', 'ओके', 'यस',
  'समझ गया', 'समझ गई', 'समझ गए', 'समझ गये',
];

function matchesAny(text: string, phrases: string[]): boolean {
  return phrases.some((p) => (normalize(p).includes(' ') ? hasPhrase(text, p) : hasFuzzyWord(text, p)));
}

export function classifyYesNo(transcript: string): YesNoIntent {
  const t = normalize(transcript);
  if (!t) return 'unknown';
  if (matchesAny(t, REPEAT_PHRASES)) return 'repeat';
  if (matchesAny(t, DENY_PHRASES)) return 'deny';
  if (matchesAny(t, CONFIRM_PHRASES)) return 'confirm';
  return 'unknown';
}

/**
 * Questions the app must never answer itself: changing or stopping medicines, and new or
 * serious symptoms. These always go to the doctor, flagged urgent.
 */
const RISK_GROUPS: { reason: string; phrases: string[] }[] = [
  {
    reason: 'stop_or_change_medicine',
    phrases: [
      'band kar', 'band karu', 'band karoon', 'chhod', 'chod du', 'chhod doon', 'stop', 'skip', 'kam kar', 'kam kar du', 'zyada', 'jyada', 'double',
      'dose badha', 'dose kam', 'do goli', 'extra goli', 'increase', 'reduce', 'quit',
      'बंद कर', 'बंद करूं', 'छोड़', 'छोड', 'छोड़ दूं', 'कम कर', 'ज्यादा', 'ज़्यादा', 'डबल', 'स्टॉप', 'दो गोली', 'एक्स्ट्रा',
    ],
  },
  {
    reason: 'serious_symptom',
    phrases: [
      'chest pain', 'seene mein dard', 'seene me dard', 'chhati', 'chakkar', 'dizzy', 'dizziness', 'saans', 'breath', 'breathing', 'behosh', 'faint',
      'ulti', 'vomit', 'vomiting', 'khoon', 'bleeding', 'sujan', 'swelling', 'allergy', 'rash', 'kharish', 'pregnant', 'garbh', 'bahut kamzori', 'dhadkan', 'palpitation',
      'सीने में दर्द', 'सीने', 'छाती', 'चक्कर', 'सांस', 'बेहोश', 'उल्टी', 'खून', 'सूजन', 'एलर्जी', 'खुजली', 'गर्भ', 'प्रेगनेंट', 'धड़कन', 'धडकन', 'कमजोरी',
    ],
  },
];

export interface RiskResult {
  risky: boolean;
  reason?: string;
}

export function detectRisk(transcript: string): RiskResult {
  for (const g of RISK_GROUPS) {
    const hit = g.phrases.some((p) =>
      // Devanagari phrases may be glued to suffixes in transcripts, so allow substring there.
      /[\u0900-\u097F]/.test(p) ? normalize(transcript).includes(normalize(p)) : hasPhrase(transcript, p),
    );
    if (hit) {
      return { risky: true, reason: g.reason };
    }
  }
  return { risky: false };
}
