import { describe, expect, it } from 'vitest';
import { SEED_DICTATION } from '../src/data/seed';
import { parseDictation } from '../src/lib/parseDictation';
import { matchDrugWord } from '../src/lib/medMatch';

describe('parseDictation', () => {
  it('parses the demo Hinglish dictation', () => {
    const r = parseDictation(SEED_DICTATION);
    expect(r.patientName).toBe('Ramvati');
    expect(r.age).toBe(62);
    expect(r.diagnosis).toContain('BP');
    expect(r.medicines).toHaveLength(2);
    const [a, m] = r.medicines;
    expect(a).toMatchObject({ drugKey: 'amlodipine', strengthMg: 5, timings: ['morning'], food: 'after', days: 30, dosePerTime: 1 });
    expect(m).toMatchObject({ drugKey: 'metformin', strengthMg: 500, timings: ['morning', 'night'], food: 'after', days: 30 });
  });

  it('handles English shorthand: BD, before food, weeks, brand names', () => {
    const r = parseDictation('Patient Suresh, 55 years. Glycomet 500mg BD before food for 2 weeks. Telma 40 OD after food 1 month');
    expect(r.patientName).toBe('Suresh');
    expect(r.medicines[0]).toMatchObject({ drugKey: 'metformin', strengthMg: 500, timings: ['morning', 'night'], food: 'before', days: 14 });
    expect(r.medicines[1]).toMatchObject({ drugKey: 'telmisartan', strengthMg: 40, timings: ['morning'], food: 'after', days: 30 });
  });

  it('handles half tablets and two tablets', () => {
    const r = parseDictation('Amlodipine 5 mg aadhi goli raat ko 10 din. Paracetamol 500 do goli dopahar 3 din');
    expect(r.medicines[0]).toMatchObject({ dosePerTime: 0.5, timings: ['night'], days: 10 });
    expect(r.medicines[1]).toMatchObject({ drugKey: 'paracetamol', dosePerTime: 2, timings: ['afternoon'], days: 3 });
  });

  it('handles Devanagari digits and Hindi words', () => {
    const r = parseDictation('मेटफॉर्मिन ५०० सुबह रात खाने के बाद ३० दिन');
    expect(r.medicines[0]).toMatchObject({ drugKey: 'metformin', strengthMg: 500, timings: ['morning', 'night'], days: 30 });
  });
});

describe('matchDrugWord: misheard and Devanagari names', () => {
  it.each([
    ['amlodipine', 'amlodipine'], ['amlodipin', 'amlodipine'], ['एम्लोडिपिन', 'amlodipine'], ['metfornin', 'metformin'],
    ['मेटफॉर्मिन', 'metformin'], ['telma', 'telmisartan'], ['dolo', 'paracetamol'], ['ecosprin', 'aspirin'],
  ])('%s -> %s', (word, key) => expect(matchDrugWord(word)?.drug.key).toBe(key));

  it.each(['subah', 'khaane', 'goli', 'baad', 'sugar'])('does not match ordinary word "%s"', (w) => expect(matchDrugWord(w)).toBeNull());
});

describe('parseDictation: Sarvam code-mix output (Hindi in Devanagari, English in Latin)', () => {
  it('parses a code-mixed dictation', () => {
    const r = parseDictation('Ramvati, 62 साल, BP और sugar. Amlodipine 5 mg, सुबह एक, खाने के बाद, 30 दिन. Metformin 500, सुबह शाम खाने के बाद, तीस दिन.');
    expect(r.patientName).toBe('Ramvati');
    expect(r.age).toBe(62);
    expect(r.medicines).toHaveLength(2);
    expect(r.medicines[0]).toMatchObject({ drugKey: 'amlodipine', strengthMg: 5, timings: ['morning'], food: 'after', days: 30 });
    expect(r.medicines[1]).toMatchObject({ drugKey: 'metformin', strengthMg: 500, timings: ['morning', 'night'], food: 'after', days: 30 });
  });
});
