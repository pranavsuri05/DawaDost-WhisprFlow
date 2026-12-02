import { describe, expect, it } from 'vitest';
import { seedPrescription } from '../src/data/seed';
import { answerQuestion } from '../src/lib/qa';
import { prescriptionScript, reminderScript } from '../src/lib/speak-text';

const rx = seedPrescription();

describe('answerQuestion: only from the prescription', () => {
  it('answers food timing for the sugar tablet (empty stomach -> no)', () => {
    const r = answerQuestion('Sugar wali goli khaali pet le loon?', rx, 'hi');
    expect(r.kind).toBe('answer');
    if (r.kind === 'answer') {
      expect(r.meds.map((m) => m.drugKey)).toEqual(['metformin']);
      expect(r.text.startsWith('नहीं')).toBe(true);
      expect(r.text).toContain('खाने के बाद');
    }
  });

  it('answers duration in Devanagari', () => {
    const r = answerQuestion('बीपी वाली गोली कितने दिन लेनी है', rx, 'hi');
    expect(r.kind === 'answer' && r.text.includes('30')).toBe(true);
  });

  it('identifies a tablet by colour and size', () => {
    const r = answerQuestion('chhoti safed goli kis liye hai', rx, 'en');
    expect(r.kind === 'answer' && r.meds.map((m) => m.drugKey)).toEqual(['amlodipine']);
  });

  it('identifies a medicine by a misheard Devanagari name', () => {
    const r = answerQuestion('मेटफोर्मिन कब लेनी है', rx, 'hi');
    expect(r.kind === 'answer' && r.meds.map((m) => m.drugKey)).toEqual(['metformin']);
  });

  it('sends milk / other-food questions to the doctor instead of guessing', () => {
    expect(answerQuestion('Kya yeh dawa doodh ke saath le sakti hoon?', rx, 'hi').kind).toBe('escalate');
  });

  it('flags stop/change and symptoms as urgent', () => {
    expect(answerQuestion('BP ki goli band kar doon kya', rx, 'hi').kind).toBe('urgent');
    expect(answerQuestion('seene mein dard ho raha hai', rx, 'hi').kind).toBe('urgent');
  });

  it('unrelated speech is escalated, not answered', () => {
    expect(answerQuestion('aaj mausam kaisa hai', rx, 'hi').kind).toBe('escalate');
  });
});

describe('spoken scripts', () => {
  it('Hindi prescription script greets by Hindi name, explains each tablet, and ends with the understood prompt', () => {
    const s = prescriptionScript(rx, 'hi');
    expect(s).toContain('नमस्ते रामवती जी');
    expect(s).toContain('पहली दवाई है छोटी सफ़ेद गोली।');
    expect(s).toContain('यह आपके बीपी के लिए है।');
    expect(s).toContain('रोज़ सुबह नाश्ते के बाद एक गोली');
    expect(s).toContain('दिन में दो बार, सुबह और रात को खाने के बाद');
    expect(s).toContain('फिर से');
  });

  it('falls back to the Latin name when no Hindi name is set', () => {
    expect(prescriptionScript({ ...rx, patientNameLocal: undefined }, 'hi')).toContain('नमस्ते Ramvati जी');
  });

  it('night reminder only lists the night medicine, with the right meal', () => {
    const s = reminderScript(rx, 'night', 'en');
    expect(s).toContain('sugar');
    expect(s).not.toContain('BP');
    expect(s).toContain('after dinner');
  });
});

describe('misheard names ask back instead of guessing', () => {
  it('a half-heard name returns a clarification for the closest prescribed medicine', () => {
    const r = answerQuestion('matform kab leni hai', rx, 'hi');
    expect(r.kind).toBe('clarify');
    if (r.kind === 'clarify') expect(r.med.drugKey).toBe('metformin');
  });
});
