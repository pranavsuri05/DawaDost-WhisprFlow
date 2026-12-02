import { detectRisk } from './intent';
import { resolveMedReference } from './medMatch';
import { hasPhrase, normalize } from './text';
import type { Lang, Medicine, Prescription } from './types';
import { FOOD_TEXT, PURPOSE_TEXT, countText, medNickname, timingsText } from './speak-text';

export type QaResult =
  | { kind: 'answer'; text: string; meds: Medicine[] }
  | { kind: 'clarify'; med: Medicine }
  | { kind: 'escalate' }
  | { kind: 'urgent'; reason: string };

type Topic = 'duration' | 'timing' | 'food' | 'purpose' | 'count';

const TOPIC_WORDS: Record<Topic, string[]> = {
  duration: ['kitne din', 'kab tak', 'how many days', 'how long', 'kitne dino', 'कितने दिन', 'कब तक', 'कितने दिनों'],
  food: ['khana', 'khane', 'khaana', 'khaane', 'khali pet', 'khaali pet', 'empty stomach', 'food', 'meal', 'nashta', 'pehle ya baad', 'खाना', 'खाने', 'खाली पेट', 'नाश्ता', 'पहले', 'बाद में'],
  count: ['kitni goli', 'kitni tablet', 'how many tablets', 'how many tablet', 'kitni', 'कितनी गोली', 'कितनी'],
  timing: ['kab', 'kis samay', 'kis time', 'kitne baje', 'when', 'what time', 'कब', 'किस समय', 'कितने बजे', 'टाइम'],
  purpose: ['kis liye', 'kisliye', 'kiske liye', 'kya hai', 'what for', 'why', 'kyun', 'kyu', 'kaam', 'किस लिए', 'किसलिए', 'किसके लिए', 'क्या है', 'क्यों', 'काम'],
};

/** Topics we deliberately do NOT answer: they are not in the prescription, so the doctor decides. */
const OUT_OF_SCOPE = ['doodh', 'milk', 'chai', 'tea', 'sharab', 'daaru', 'alcohol', 'bhool', 'forgot', 'miss', 'dusri dawa', 'दूध', 'चाय', 'शराब', 'दारू', 'भूल', 'दूसरी दवा'];

function detectTopic(q: string): Topic | null {
  const order: Topic[] = ['duration', 'food', 'count', 'purpose', 'timing'];
  for (const t of order) if (TOPIC_WORDS[t].some((w) => hasPhrase(q, w))) return t;
  return null;
}

function answerFor(topic: Topic, m: Medicine, q: string, lang: Lang): string {
  const name = medNickname(m, lang);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  switch (topic) {
    case 'duration':
      return lang === 'hi' ? `${name} ${m.days} दिन तक लेनी है।` : `${cap(name)} is for ${m.days} days.`;
    case 'count':
      return lang === 'hi' ? `${name}: हर बार ${countText(m.dosePerTime, 'hi')}।` : `${cap(name)}: ${countText(m.dosePerTime, 'en')} each time.`;
    case 'timing':
      return lang === 'hi'
        ? `${name} रोज़ ${timingsText(m.timings, 'hi')}, ${FOOD_TEXT[m.food].hi} लेनी है।`
        : `${cap(name)} is taken every day in the ${timingsText(m.timings, 'en')}, ${FOOD_TEXT[m.food].en}.`;
    case 'purpose':
      return lang === 'hi' ? `${name} ${PURPOSE_TEXT[m.purpose].hi} है।` : `${cap(name)} is ${PURPOSE_TEXT[m.purpose].en}.`;
    case 'food': {
      const askedEmpty = ['khali pet', 'khaali pet', 'empty stomach', 'pehle', 'before', 'खाली पेट', 'पहले'].some((w) => hasPhrase(q, w));
      const askedAfter = ['baad', 'after', 'बाद'].some((w) => hasPhrase(q, w));
      let prefix = '';
      if (m.food === 'after' && askedEmpty) prefix = lang === 'hi' ? 'नहीं, ' : 'No, ';
      else if (m.food === 'after' && askedAfter) prefix = lang === 'hi' ? 'हां, ' : 'Yes, ';
      else if (m.food === 'before' && askedEmpty) prefix = lang === 'hi' ? 'हां, ' : 'Yes, ';
      else if (m.food === 'before' && askedAfter) prefix = lang === 'hi' ? 'नहीं, ' : 'No, ';
      const body = lang === 'hi' ? `${name} ${FOOD_TEXT[m.food].hi} लेनी है।` : `take ${name} ${FOOD_TEXT[m.food].en}.`;
      return prefix + (lang === 'en' && !prefix ? cap(body) : body);
    }
  }
}

/**
 * Answer a patient's spoken question ONLY from the approved prescription.
 * Risky questions are escalated as urgent; anything outside the prescription goes to the doctor.
 */
export function answerQuestion(question: string, rx: Prescription, lang: Lang): QaResult {
  const risk = detectRisk(question);
  if (risk.risky) return { kind: 'urgent', reason: risk.reason ?? 'risky' };

  const q = normalize(question);
  if (!q) return { kind: 'escalate' };
  if (OUT_OF_SCOPE.some((w) => hasPhrase(q, w))) return { kind: 'escalate' };

  const topic = detectTopic(q);
  if (!topic) return { kind: 'escalate' };

  const ref = resolveMedReference(question, rx.medicines);
  if (ref.kind === 'unsure') return { kind: 'clarify', med: ref.med };
  const meds = ref.kind === 'match' ? ref.meds : rx.medicines;
  if (meds.length === 0) return { kind: 'escalate' };

  const text = meds.map((m) => answerFor(topic, m, q, lang)).join(' ');
  return { kind: 'answer', text, meds };
}

/** After a "yes" to a clarification, answer the original question about that one medicine. */
export function answerForMed(question: string, med: Medicine, lang: Lang): QaResult {
  const topic = detectTopic(normalize(question));
  if (!topic) return { kind: 'escalate' };
  return { kind: 'answer', text: answerFor(topic, med, normalize(question), lang), meds: [med] };
}
