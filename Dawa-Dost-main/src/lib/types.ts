export type Lang = 'hi' | 'en';

export type Timing = 'morning' | 'afternoon' | 'night';
export const TIMINGS: Timing[] = ['morning', 'afternoon', 'night'];

export type Food = 'after' | 'before' | 'any';
export type Colour = 'white' | 'yellow' | 'pink' | 'orange' | 'red' | 'blue';
export type Size = 'small' | 'big';

export interface Medicine {
  id: string;
  /** Key into the built-in medicine list, or null if the doctor typed an unknown name. */
  drugKey: string | null;
  name: string;
  strengthMg: number;
  /** Plain-word purpose shown/spoken to the patient, e.g. "BP" or "sugar". */
  purpose: Purpose;
  colour: Colour;
  size: Size;
  /** Tablets per dose time (0.5, 1 or 2). */
  dosePerTime: number;
  timings: Timing[];
  food: Food;
  days: number;
}

export type Purpose = 'bp' | 'sugar' | 'cholesterol' | 'blood_thinner' | 'pain_fever' | 'water' | 'other';

export interface Prescription {
  id: string;
  patientName: string;
  /** Name in the patient's script (e.g. रामवती), used when speaking Hindi. */
  patientNameLocal?: string;
  age: number;
  phone: string;
  language: Lang;
  diagnosis: string;
  doctorName: string;
  medicines: Medicine[];
  status: 'draft' | 'approved';
  approvedAt?: string;
}

export type DoseStatus = 'taken' | 'missed';

export interface DoseRecord {
  /** `${YYYY-MM-DD}|${timing}` */
  key: string;
  date: string;
  timing: Timing;
  status: DoseStatus;
  at: string;
  via: 'voice' | 'tap' | 'auto';
}

export interface ChatMessage {
  id: string;
  from: 'app' | 'patient';
  text: string;
  /** Language the message should be spoken in. */
  lang: Lang;
  at: string;
  kind?: 'prescription' | 'reminder' | 'answer' | 'escalation' | 'doctor_reply' | 'info';
  /** For reminders: which dose time. */
  timing?: Timing;
}

export interface PatientQuery {
  id: string;
  text: string;
  at: string;
  urgent: boolean;
  reason?: string;
  reply?: string;
  repliedAt?: string;
}

export interface Alert {
  id: string;
  at: string;
  kind: 'missed_doses' | 'urgent_question';
  text: string;
}

export interface AppState {
  version: number;
  prescription: Prescription;
  doses: DoseRecord[];
  /** Snooze count per dose slot key. */
  snoozes: Record<string, number>;
  chat: ChatMessage[];
  queries: PatientQuery[];
  alerts: Alert[];
  understood: boolean;
  /** Days added to the real date, so the demo can move to "tomorrow". */
  dayOffset: number;
  uiLang: Lang;
}
