import type { AppState, DoseRecord, Prescription, Timing } from './types';
import { TIMINGS } from './types';

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** The demo's "today": the real date plus any simulated day offset. */
export function demoToday(state: Pick<AppState, 'dayOffset'>, now = new Date()): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + state.dayOffset);
  return d;
}

/** Dose times in a day that have at least one medicine, in order. */
export function slotsFor(rx: Prescription): Timing[] {
  return TIMINGS.filter((t) => rx.medicines.some((m) => m.timings.includes(t)));
}

export function slotKey(date: string, timing: Timing): string {
  return `${date}|${timing}`;
}

/** The next dose slot today that has no record yet, or null if the day is done. */
export function nextPendingSlot(state: AppState, now = new Date()): { date: string; timing: Timing } | null {
  const date = dateKey(demoToday(state, now));
  for (const t of slotsFor(state.prescription)) {
    if (!state.doses.some((d) => d.key === slotKey(date, t))) return { date, timing: t };
  }
  return null;
}

/** Number of most recent consecutive missed doses, newest first. */
export function consecutiveMisses(doses: DoseRecord[]): number {
  const order = (d: DoseRecord) => `${d.date}|${TIMINGS.indexOf(d.timing)}`;
  const sorted = [...doses].sort((a, b) => (order(a) < order(b) ? 1 : -1));
  let n = 0;
  for (const d of sorted) {
    if (d.status === 'missed') n++;
    else break;
  }
  return n;
}

export interface DaySummary {
  date: string;
  slots: { timing: Timing; status: 'taken' | 'missed' | 'pending' }[];
}

export function lastNDays(state: AppState, n = 7, now = new Date()): DaySummary[] {
  const today = demoToday(state, now);
  const slots = slotsFor(state.prescription);
  const out: DaySummary[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const date = dateKey(d);
    out.push({
      date,
      slots: slots.map((t) => {
        const rec = state.doses.find((r) => r.key === slotKey(date, t));
        return { timing: t, status: rec ? rec.status : 'pending' };
      }),
    });
  }
  return out;
}

export function adherence(state: AppState, n = 7, now = new Date()): { taken: number; total: number } {
  const days = lastNDays(state, n, now);
  let taken = 0;
  let total = 0;
  for (const d of days) for (const s of d.slots) if (s.status !== 'pending') { total++; if (s.status === 'taken') taken++; }
  return { taken, total };
}
