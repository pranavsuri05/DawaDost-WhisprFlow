import type { AppState, DoseRecord, Prescription } from '../lib/types';
import { dateKey } from '../lib/schedule';

export const SEED_DICTATION =
  'Ramvati, 62 saal, BP aur sugar. Amlodipine 5 mg, subah ek, khaane ke baad, 30 din. Metformin 500, subah shaam khaane ke baad, 30 din.';

export function seedPrescription(): Prescription {
  return {
    id: 'rx_demo',
    patientName: 'Ramvati',
    patientNameLocal: 'रामवती',
    age: 62,
    phone: '+91 98XXX XXXXX',
    language: 'hi',
    diagnosis: 'Hypertension (BP), Type 2 diabetes (sugar)',
    doctorName: 'Dr. Mehra',
    status: 'draft',
    medicines: [
      { id: 'med_amlo', drugKey: 'amlodipine', name: 'Amlodipine', strengthMg: 5, purpose: 'bp', colour: 'white', size: 'small', dosePerTime: 1, timings: ['morning'], food: 'after', days: 30 },
      { id: 'med_metf', drugKey: 'metformin', name: 'Metformin', strengthMg: 500, purpose: 'sugar', colour: 'white', size: 'big', dosePerTime: 1, timings: ['morning', 'night'], food: 'after', days: 30 },
    ],
  };
}

/** Six days of earlier history so the caregiver chart is not empty in the demo. */
function seedHistory(today: Date): DoseRecord[] {
  // 1 = taken, 0 = missed; [morning, night] per day, oldest first.
  const pattern: [number, number][] = [
    [1, 1], [1, 0], [1, 1], [1, 1], [0, 1], [1, 1],
  ];
  const out: DoseRecord[] = [];
  pattern.forEach((p, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (pattern.length - i));
    const date = dateKey(d);
    (['morning', 'night'] as const).forEach((timing, j) => {
      out.push({ key: `${date}|${timing}`, date, timing, status: p[j] ? 'taken' : 'missed', at: d.toISOString(), via: 'voice' });
    });
  });
  return out;
}

export const STATE_VERSION = 4;

export function seedState(now = new Date()): AppState {
  return {
    version: STATE_VERSION,
    prescription: seedPrescription(),
    doses: seedHistory(now),
    snoozes: {},
    chat: [],
    queries: [],
    alerts: [],
    understood: false,
    dayOffset: 0,
    uiLang: 'en',
  };
}
