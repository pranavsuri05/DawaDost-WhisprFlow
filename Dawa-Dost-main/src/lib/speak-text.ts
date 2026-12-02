import type { Colour, Food, Lang, Medicine, Prescription, Purpose, Size, Timing } from './types';
import { TIMINGS } from './types';

/** Everything the app SAYS to the patient, generated from the approved prescription by templates (no AI). */

const ORDINAL_HI = ['पहली', 'दूसरी', 'तीसरी', 'चौथी', 'पांचवीं', 'छठी', 'सातवीं', 'आठवीं'];
const ORDINAL_EN = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

export const PURPOSE_TEXT: Record<Purpose, Record<Lang, string>> = {
  bp: { hi: 'बीपी के लिए', en: 'for blood pressure' },
  sugar: { hi: 'शुगर के लिए', en: 'for sugar (diabetes)' },
  cholesterol: { hi: 'कोलेस्ट्रॉल के लिए', en: 'for cholesterol' },
  blood_thinner: { hi: 'खून पतला रखने के लिए, दिल की हिफ़ाज़त के लिए', en: 'to keep the blood thin and protect the heart' },
  pain_fever: { hi: 'दर्द या बुखार के लिए', en: 'for pain or fever' },
  water: { hi: 'बीपी और सूजन के लिए, यह पानी की गोली है', en: 'a water tablet, for BP and swelling' },
  other: { hi: '', en: '' },
};

export const PURPOSE_SHORT: Record<Purpose, Record<Lang, string>> = {
  bp: { hi: 'बीपी वाली', en: 'BP' },
  sugar: { hi: 'शुगर वाली', en: 'sugar' },
  cholesterol: { hi: 'कोलेस्ट्रॉल वाली', en: 'cholesterol' },
  blood_thinner: { hi: 'खून पतला करने वाली', en: 'blood-thinner' },
  pain_fever: { hi: 'दर्द-बुखार वाली', en: 'pain and fever' },
  water: { hi: 'पानी वाली', en: 'water' },
  other: { hi: '', en: '' },
};

const COLOUR_TEXT: Record<Colour, Record<Lang, string>> = {
  white: { hi: 'सफ़ेद', en: 'white' },
  yellow: { hi: 'पीली', en: 'yellow' },
  pink: { hi: 'गुलाबी', en: 'pink' },
  orange: { hi: 'नारंगी', en: 'orange' },
  red: { hi: 'लाल', en: 'red' },
  blue: { hi: 'नीली', en: 'blue' },
};

const SIZE_TEXT: Record<Size, Record<Lang, string>> = {
  small: { hi: 'छोटी', en: 'small' },
  big: { hi: 'बड़ी', en: 'big' },
};

export const TIMING_TEXT: Record<Timing, Record<Lang, string>> = {
  morning: { hi: 'सुबह', en: 'morning' },
  afternoon: { hi: 'दोपहर', en: 'afternoon' },
  night: { hi: 'रात', en: 'night' },
};

const FOOD_TEXT: Record<Food, Record<Lang, string>> = {
  after: { hi: 'खाने के बाद', en: 'after food' },
  before: { hi: 'खाने से पहले, खाली पेट', en: 'before food, on an empty stomach' },
  any: { hi: 'खाने से पहले या बाद, कभी भी', en: 'with or without food' },
};

function countText(n: number, lang: Lang): string {
  if (lang === 'hi') return n === 0.5 ? 'आधी गोली' : n === 1 ? 'एक गोली' : n === 2 ? 'दो गोली' : `${n} गोली`;
  return n === 0.5 ? 'half a tablet' : n === 1 ? 'one tablet' : `${n} tablets`;
}

function joinList(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join('');
  const and = lang === 'hi' ? 'और' : 'and';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}

export function tabletLabel(m: Medicine, lang: Lang): string {
  if (lang === 'hi') return `${SIZE_TEXT[m.size].hi} ${COLOUR_TEXT[m.colour].hi} गोली`;
  return `${SIZE_TEXT[m.size].en} ${COLOUR_TEXT[m.colour].en} tablet`;
}

/** e.g. "बीपी वाली छोटी सफ़ेद गोली" / "the small white BP tablet" */
export function medNickname(m: Medicine, lang: Lang): string {
  const p = PURPOSE_SHORT[m.purpose][lang];
  if (lang === 'hi') return `${p ? p + ' ' : ''}${tabletLabel(m, 'hi')}`;
  return `the ${SIZE_TEXT[m.size].en} ${COLOUR_TEXT[m.colour].en} ${p ? p + ' ' : ''}tablet`;
}

export function timingsText(timings: Timing[], lang: Lang): string {
  const ordered = TIMINGS.filter((t) => timings.includes(t));
  return joinList(ordered.map((t) => TIMING_TEXT[t][lang]), lang);
}

/** The patient's name as it should be spoken: Hindi script for Hindi, if the doctor entered it. */
export function spokenName(rx: Prescription, lang: Lang): string {
  return lang === 'hi' && rx.patientNameLocal?.trim() ? rx.patientNameLocal.trim() : rx.patientName;
}

function countWords(n: number, lang: Lang): string {
  if (lang === 'hi') return n === 0.5 ? 'आधी गोली' : n === 1 ? 'एक गोली' : n === 2 ? 'दो गोलियां' : `${n} गोलियां`;
  return n === 0.5 ? 'half a tablet' : n === 1 ? 'one tablet' : `${n} tablets`;
}

/** "रोज़ सुबह नाश्ते के बाद" / "twice a day, morning and night, after food" */
function whenText(m: Medicine, lang: Lang): string {
  const t = TIMINGS.filter((x) => m.timings.includes(x));
  const only = (x: Timing) => t.length === 1 && t[0] === x;
  if (lang === 'hi') {
    const times =
      t.length === 3 ? 'दिन में तीन बार, सुबह, दोपहर और रात को' :
      t.length === 2 ? `दिन में दो बार, ${timingsText(t, 'hi')} को` :
      only('morning') ? 'रोज़ सुबह' : only('night') ? 'रोज़ रात को' : 'रोज़ दोपहर को';
    const food =
      m.food === 'any' ? '' :
      m.food === 'before' ? ' खाने से पहले, खाली पेट' :
      only('morning') ? ' नाश्ते के बाद' : only('night') ? ' रात के खाने के बाद' : ' खाने के बाद';
    return `${times}${food}`;
  }
  const times =
    t.length === 3 ? 'three times a day: morning, afternoon and night' :
    t.length === 2 ? `twice a day, ${timingsText(t, 'en')}` :
    only('morning') ? 'every morning' : only('night') ? 'every night' : 'every afternoon';
  const food =
    m.food === 'any' ? '' :
    m.food === 'before' ? ', before food, on an empty stomach' :
    only('morning') ? ', after breakfast' : only('night') ? ', after dinner' : ', after food';
  return `${times}${food}`;
}

const PURPOSE_SENTENCE: Record<Purpose, Record<Lang, string>> = {
  bp: { hi: 'यह आपके बीपी के लिए है।', en: "It's for your blood pressure." },
  sugar: { hi: 'यह आपकी शुगर के लिए है।', en: "It's for your sugar." },
  cholesterol: { hi: 'यह कोलेस्ट्रॉल कम रखने के लिए है।', en: 'It keeps your cholesterol in check.' },
  blood_thinner: { hi: 'यह खून को पतला रखती है, ताकि दिल सुरक्षित रहे।', en: 'It keeps your blood thin, to protect your heart.' },
  pain_fever: { hi: 'यह दर्द या बुखार के लिए है।', en: "It's for pain or fever." },
  water: { hi: 'यह पानी की गोली है, बीपी और सूजन के लिए।', en: "It's a water tablet, for blood pressure and swelling." },
  other: { hi: '', en: '' },
};

/** One medicine in plain words, e.g. for the family view. */
export function medicineSentence(m: Medicine, lang: Lang): string {
  const purpose = PURPOSE_SENTENCE[m.purpose][lang];
  if (lang === 'hi') {
    return `${tabletLabel(m, 'hi')}। ${purpose} ${whenText(m, 'hi')} ${countWords(m.dosePerTime, 'hi')} लेनी है, ${m.days} दिन तक।`.replace(/\s+/g, ' ');
  }
  return `A ${tabletLabel(m, 'en')}. ${purpose} Take ${countWords(m.dosePerTime, 'en')} ${whenText(m, 'en')}, for ${m.days} days.`.replace(/\s+/g, ' ');
}

/** The full prescription, spoken like a person explaining it, one tablet at a time. */
export function prescriptionScript(rx: Prescription, lang: Lang): string {
  const n = rx.medicines.length;
  const name = spokenName(rx, lang);
  if (lang === 'hi') {
    const nWord = n === 1 ? 'एक दवाई' : n === 2 ? 'दो दवाइयां' : n === 3 ? 'तीन दवाइयां' : `${n} दवाइयां`;
    const lines = [`नमस्ते ${name} जी, मैं आपका दवा दोस्त हूं।`, `डॉक्टर साहब ने आपके लिए ${nWord} लिखी हैं।`];
    if (n > 1) lines.push('मैं एक-एक करके बताता हूं।');
    rx.medicines.forEach((m, i) => {
      const lead = n === 1 ? 'यह है' : i === n - 1 && n > 2 ? 'और आख़िरी दवाई है' : `${ORDINAL_HI[i] ?? `${i + 1}वीं`} दवाई है`;
      lines.push(`${lead} ${tabletLabel(m, 'hi')}।`);
      if (PURPOSE_SENTENCE[m.purpose].hi) lines.push(PURPOSE_SENTENCE[m.purpose].hi);
      lines.push(`इसे ${whenText(m, 'hi')} ${countWords(m.dosePerTime, 'hi')} लेनी है।`);
      lines.push(`डॉक्टर साहब ने यह ${m.days} दिन के लिए लिखी है।`);
    });
    lines.push('बस इतना ही। कोई भी बात समझ न आए, तो मुझसे पूछ लीजिए।');
    lines.push(understoodPrompt('hi'));
    return lines.join(' ').replace(/\s+/g, ' ');
  }
  const nWord = n === 1 ? 'one medicine' : n === 2 ? 'two medicines' : n === 3 ? 'three medicines' : `${n} medicines`;
  const lines = [`Hello ${name}, I'm your Dawa Dost.`, `The doctor has prescribed ${nWord} for you.`];
  if (n > 1) lines.push('Let me take you through them, one at a time.');
  rx.medicines.forEach((m, i) => {
    const lead = n === 1 ? "It's" : i === n - 1 && n > 2 ? 'And the last one is' : `The ${ORDINAL_EN[i]?.toLowerCase() ?? `number ${i + 1}`} one is`;
    lines.push(`${lead} a ${tabletLabel(m, 'en')}.`);
    if (PURPOSE_SENTENCE[m.purpose].en) lines.push(PURPOSE_SENTENCE[m.purpose].en);
    lines.push(`Take ${countWords(m.dosePerTime, 'en')} ${whenText(m, 'en')}.`);
    lines.push(`The doctor has prescribed it for ${m.days} days.`);
  });
  lines.push("That's everything. If anything isn't clear, just ask me.");
  lines.push(understoodPrompt('en'));
  return lines.join(' ').replace(/\s+/g, ' ');
}

export function understoodPrompt(lang: Lang): string {
  return lang === 'hi'
    ? 'क्या सब समझ आ गया? हां बोलिए, या दोबारा सुनने के लिए "फिर से" बोलिए।'
    : 'Did that all make sense? Say "yes", or say "again" to hear it once more.';
}

export function medsAt(rx: Prescription, timing: Timing): Medicine[] {
  return rx.medicines.filter((m) => m.timings.includes(timing));
}

const MEAL_AFTER: Record<Timing, Record<Lang, string>> = {
  morning: { hi: 'नाश्ते के बाद', en: 'after breakfast' },
  afternoon: { hi: 'दोपहर के खाने के बाद', en: 'after lunch' },
  night: { hi: 'रात के खाने के बाद', en: 'after dinner' },
};

export function reminderScript(rx: Prescription, timing: Timing, lang: Lang): string {
  const meds = medsAt(rx, timing);
  const name = spokenName(rx, lang);
  const list = joinList(
    meds.map((m) => (m.dosePerTime === 1 ? medNickname(m, lang) : `${medNickname(m, lang)} (${countWords(m.dosePerTime, lang)})`)),
    lang,
  );
  const foods = new Set(meds.map((m) => m.food));
  const food = foods.size === 1 ? [...foods][0] : null;
  if (lang === 'hi') {
    const when = food === 'after' ? `, ${MEAL_AFTER[timing].hi}` : food === 'before' ? ', खाने से पहले' : '';
    return `${name} जी, ${TIMING_TEXT[timing].hi} की दवाई का समय हो गया है। अभी ${list} लेनी है${when}। ले ली हो, तो बस "हां, ले ली" बोल दीजिए।`;
  }
  const when = food === 'after' ? `, ${MEAL_AFTER[timing].en}` : food === 'before' ? ', before food' : '';
  return `${name}, it's time for your ${TIMING_TEXT[timing].en} medicine: ${list}${when}. Once you've taken it, just say "yes, taken".`;
}

export const PHRASES = {
  notHeard: { hi: 'माफ़ कीजिए, मैं ठीक से सुन नहीं पाया। क्या आप एक बार फिर बोलेंगे?', en: "Sorry, I didn't quite catch that. Could you say it once more?" },
  useButtons: { hi: 'कोई बात नहीं। आप नीचे वाले बड़े बटन भी दबा सकते हैं।', en: 'No problem. You can also tap one of the big buttons below.' },
  doseTaken: { hi: 'बहुत बढ़िया! मैंने लिख लिया है कि आपने दवाई ले ली।', en: "Wonderful. I've noted that you've taken your medicine." },
  snoozed: { hi: 'ठीक है, कोई बात नहीं। मैं आधे घंटे बाद फिर याद दिला दूंगा।', en: "That's okay. I'll remind you again in half an hour." },
  missedAlert: { hi: 'ठीक है। यह खुराक छूट गई है। मैंने आपके घरवालों को बता दिया है, ताकि वे आपकी मदद कर सकें।', en: "Okay. This dose is marked as missed, and I've let your family know so they can help." },
  understoodThanks: { hi: 'बहुत अच्छा। हर दवाई के समय पर मैं आपको याद दिला दूंगा।', en: "Great. I'll remind you every time a medicine is due." },
  askDoctor: { hi: 'यह अच्छा सवाल है। मैं डॉक्टर साहब से पूछकर आपको बताऊंगा।', en: "That's a good question. I'll ask the doctor and get back to you." },
  urgent: { hi: 'यह ज़रूरी बात है। मैं अभी डॉक्टर साहब को बता रहा हूं। तबीयत ज़्यादा खराब लगे, तो तुरंत 108 पर फ़ोन कीजिए।', en: "This is important. I'm telling the doctor right now. If you feel very unwell, call 108 immediately." },
  allDoneToday: { hi: 'आज की सारी दवाइयां हो गई हैं। अपना ख़याल रखिए।', en: "That's all of today's medicines. Take care of yourself." },
  noPrescription: { hi: 'अभी कोई पर्चा नहीं आया है।', en: 'No prescription has arrived yet.' },
};

export function clarifyScript(m: Medicine, lang: Lang): string {
  return lang === 'hi' ? `क्या आप ${medNickname(m, 'hi')} की बात कर रहे हैं? हां या नहीं बोलिए।` : `Do you mean ${medNickname(m, 'en')}? Say yes or no.`;
}

export function youAskedScript(q: string, lang: Lang): string {
  return lang === 'hi' ? `आपने पूछा: "${q}"` : `You asked: "${q}"`;
}

export { FOOD_TEXT, countText, joinList, countWords };
