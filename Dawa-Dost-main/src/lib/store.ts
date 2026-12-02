import { useSyncExternalStore } from 'react';
import { seedState, STATE_VERSION } from '../data/seed';
import { newId } from './parseDictation';
import { consecutiveMisses } from './schedule';
import type { Alert, AppState, ChatMessage, DoseRecord, PatientQuery } from './types';

/**
 * Tiny app store persisted to localStorage. Tabs stay in sync through the `storage` event,
 * so the Doctor, Patient and Caregiver screens can be open in three tabs or on three devices
 * side by side during a demo.
 */
const KEY = 'dawa-dost-state';
const listeners = new Set<() => void>();
let state: AppState = load();

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed.version === STATE_VERSION) return parsed;
    }
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return seedState();
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode etc. */
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

export function getState(): AppState {
  return state;
}

export function setState(updater: (s: AppState) => AppState): void {
  state = updater(state);
  persist();
  listeners.forEach((l) => l());
}

export function useAppState(): AppState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function resetDemo(): void {
  setState(() => seedState());
}

const now = () => new Date().toISOString();

export function addChat(msg: Omit<ChatMessage, 'id' | 'at'>): ChatMessage {
  const full: ChatMessage = { ...msg, id: newId('msg'), at: now() };
  setState((s) => ({ ...s, chat: [...s.chat, full] }));
  return full;
}

export function addAlert(kind: Alert['kind'], text: string): void {
  setState((s) => ({ ...s, alerts: [{ id: newId('alert'), at: now(), kind, text }, ...s.alerts] }));
}

export function addQuery(q: Omit<PatientQuery, 'id' | 'at'>): PatientQuery {
  const full: PatientQuery = { ...q, id: newId('q'), at: now() };
  setState((s) => ({ ...s, queries: [full, ...s.queries] }));
  return full;
}

/** Record a dose and raise a caregiver alert after two consecutive misses. */
export function recordDose(rec: Omit<DoseRecord, 'key' | 'at'>): void {
  const key = `${rec.date}|${rec.timing}`;
  let alertNeeded = false;
  setState((s) => {
    const doses = [...s.doses.filter((d) => d.key !== key), { ...rec, key, at: now() }];
    alertNeeded = rec.status === 'missed' && consecutiveMisses(doses) >= 2;
    return { ...s, doses };
  });
  if (alertNeeded) addAlert('missed_doses', `${state.prescription.patientName} has missed two doses in a row.`);
}
