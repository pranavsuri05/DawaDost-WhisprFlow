import { describe, expect, it } from 'vitest';
import { classifyYesNo, detectRisk } from '../src/lib/intent';

describe('classifyYesNo: accents, scripts and mixed language', () => {
  it.each([
    'haan, le li', 'Haan ji', 'hanji', 'haa le liya', 'kha li', 'ho gaya', 'yes', 'ok done',
    'हाँ, ले ली', 'हां जी', 'ले ली', 'खा लिया', 'हो गया', 'ठीक है', 'samajh gaye',
  ])('confirm: %s', (s) => expect(classifyYesNo(s)).toBe('confirm'));

  it.each(['nahi', 'nahin abhi', 'abhi nahi', 'baad mein', 'no', 'नहीं', 'अभी नहीं', 'बाद में', 'नहीं ली'])(
    'deny: %s', (s) => expect(classifyYesNo(s)).toBe('deny'),
  );

  it.each(['phir se', 'fir se boliye', 'dobara', 'again please', 'फिर से', 'दोबारा सुनाओ'])(
    'repeat: %s', (s) => expect(classifyYesNo(s)).toBe('repeat'),
  );

  it.each(['', 'टीवी की आवाज़', 'kal bazaar jaana hai'])('unknown: "%s"', (s) => expect(classifyYesNo(s)).toBe('unknown'));

  it('"abhi nahi" is a deny, never a confirm', () => expect(classifyYesNo('haan abhi nahi')).toBe('deny'));
});

describe('detectRisk', () => {
  it.each([
    'kya main BP ki goli band kar doon',
    'sugar wali goli chhod doon?',
    'seene mein dard ho raha hai',
    'mujhe chakkar aa rahe hain',
    'क्या मैं दवाई बंद कर दूं',
    'सांस लेने में तकलीफ है',
    'kya do goli le sakti hoon',
  ])('urgent: %s', (s) => expect(detectRisk(s).risky).toBe(true));

  it.each(['BP wali goli kab leni hai', 'blood pressure ki goli kis liye hai', 'multivitamin kab lena hai', 'कितने दिन लेनी है'])(
    'not urgent: %s', (s) => expect(detectRisk(s).risky).toBe(false),
  );
});
