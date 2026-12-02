import { describe, expect, it } from 'vitest';
import { seedPrescription } from '../src/data/seed';
import { canApprove, checkPrescription } from '../src/lib/rules';
import type { Medicine } from '../src/lib/types';

const med = (over: Partial<Medicine>): Medicine => ({
  id: 'm' + Math.random(), drugKey: 'amlodipine', name: 'Amlodipine', strengthMg: 5, purpose: 'bp', colour: 'white', size: 'small',
  dosePerTime: 1, timings: ['morning'], food: 'after', days: 30, ...over,
});

describe('checkPrescription', () => {
  it('the demo prescription is clean and approvable', () => {
    const issues = checkPrescription(seedPrescription());
    expect(issues).toEqual([]);
    expect(canApprove(issues, false)).toBe(true);
  });

  it('blocks a dose above the daily maximum', () => {
    const rx = { ...seedPrescription(), medicines: [med({ drugKey: 'metformin', name: 'Metformin', strengthMg: 1000, timings: ['morning', 'afternoon', 'night'] })] };
    const issues = checkPrescription(rx);
    expect(issues.some((i) => i.code === 'max_dose' && i.severity === 'error')).toBe(true);
    expect(canApprove(issues, true)).toBe(false);
  });

  it('blocks missing duration and missing timing', () => {
    const issues = checkPrescription({ ...seedPrescription(), medicines: [med({ days: 0, timings: [] })] });
    expect(issues.map((i) => i.code)).toEqual(expect.arrayContaining(['duration', 'timing']));
  });

  it('blocks ARB + ACE inhibitor together', () => {
    const rx = { ...seedPrescription(), medicines: [med({ drugKey: 'telmisartan', name: 'Telmisartan', strengthMg: 40 }), med({ drugKey: 'enalapril', name: 'Enalapril', strengthMg: 5 })] };
    expect(checkPrescription(rx).some((i) => i.code === 'interaction' && i.severity === 'error')).toBe(true);
  });

  it('warns (not blocks) for painkiller + BP medicine, and needs acknowledgement', () => {
    const rx = { ...seedPrescription(), medicines: [med({ drugKey: 'telmisartan', name: 'Telmisartan', strengthMg: 40 }), med({ drugKey: 'ibuprofen', name: 'Ibuprofen', strengthMg: 400, purpose: 'pain_fever', days: 5 })] };
    const issues = checkPrescription(rx);
    expect(issues.some((i) => i.severity === 'error')).toBe(false);
    expect(canApprove(issues, false)).toBe(false);
    expect(canApprove(issues, true)).toBe(true);
  });

  it('blocks two statins', () => {
    const rx = { ...seedPrescription(), medicines: [med({ drugKey: 'atorvastatin', name: 'Atorvastatin', strengthMg: 10 }), med({ drugKey: 'rosuvastatin', name: 'Rosuvastatin', strengthMg: 10 })] };
    expect(checkPrescription(rx).some((i) => i.code === 'duplicate_class' && i.severity === 'error')).toBe(true);
  });

  it('warns about an unknown medicine instead of guessing', () => {
    const issues = checkPrescription({ ...seedPrescription(), medicines: [med({ drugKey: null, name: 'Xyzol' })] });
    expect(issues.some((i) => i.code === 'unknown_drug')).toBe(true);
  });
});
