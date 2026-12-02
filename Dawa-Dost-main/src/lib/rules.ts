import { DRUG_BY_KEY, INTERACTIONS } from '../data/medicines';
import type { Prescription } from './types';

export interface SafetyIssue {
  severity: 'error' | 'warning';
  medId?: string;
  code: string;
  message: string;
}

/**
 * Deterministic safety check run before a prescription can be approved.
 * Fixed rules only, no AI: the same prescription always gives the same result.
 * Errors block approval; warnings must be acknowledged by the doctor.
 */
export function checkPrescription(rx: Prescription): SafetyIssue[] {
  const issues: SafetyIssue[] = [];

  if (!rx.patientName.trim()) issues.push({ severity: 'error', code: 'patient_name', message: 'Patient name is missing.' });
  if (!(rx.age > 0 && rx.age < 120)) issues.push({ severity: 'error', code: 'patient_age', message: 'Patient age is missing or invalid.' });
  if (rx.medicines.length === 0) issues.push({ severity: 'error', code: 'no_medicines', message: 'Add at least one medicine.' });

  const seenClasses = new Map<string, string>();

  for (const m of rx.medicines) {
    const label = m.name || 'Unnamed medicine';
    if (!m.name.trim()) issues.push({ severity: 'error', medId: m.id, code: 'name', message: 'A medicine has no name.' });
    if (m.timings.length === 0) issues.push({ severity: 'error', medId: m.id, code: 'timing', message: `${label}: no timing selected (morning/afternoon/night).` });
    if (!(m.days > 0)) issues.push({ severity: 'error', medId: m.id, code: 'duration', message: `${label}: duration missing.` });
    else if (m.days > 90) issues.push({ severity: 'warning', medId: m.id, code: 'long_duration', message: `${label}: ${m.days} days is longer than 90. Confirm, or plan a follow-up.` });
    if (!(m.dosePerTime > 0)) issues.push({ severity: 'error', medId: m.id, code: 'dose', message: `${label}: dose per time missing.` });
    else if (m.dosePerTime > 2) issues.push({ severity: 'warning', medId: m.id, code: 'many_tablets', message: `${label}: more than 2 tablets at once.` });

    const drug = m.drugKey ? DRUG_BY_KEY[m.drugKey] : undefined;
    if (!drug) {
      if (m.name.trim()) issues.push({ severity: 'warning', medId: m.id, code: 'unknown_drug', message: `${label}: not in the built-in medicine list, so dose limits cannot be checked.` });
      continue;
    }

    if (!(m.strengthMg > 0)) {
      issues.push({ severity: 'error', medId: m.id, code: 'strength', message: `${label}: strength (mg) missing.` });
    } else {
      const daily = m.strengthMg * m.dosePerTime * m.timings.length;
      if (daily > drug.maxDailyMg) {
        issues.push({ severity: 'error', medId: m.id, code: 'max_dose', message: `${label}: ${daily} mg/day is above the limit of ${drug.maxDailyMg} mg/day.` });
      }
      if (!drug.strengths.includes(m.strengthMg)) {
        issues.push({ severity: 'warning', medId: m.id, code: 'odd_strength', message: `${label}: ${m.strengthMg} mg is not a usual tablet strength (${drug.strengths.join(', ')} mg).` });
      }
    }

    const prev = seenClasses.get(drug.drugClass);
    if (prev) {
      issues.push({
        severity: drug.drugClass === 'statin' || prev === drug.name ? 'error' : 'warning',
        medId: m.id,
        code: 'duplicate_class',
        message: prev === drug.name ? `${label} is listed twice.` : `${prev} and ${drug.name} are the same type of medicine. Confirm both are intended.`,
      });
    } else {
      seenClasses.set(drug.drugClass, drug.name);
    }
  }

  const classes = new Set(seenClasses.keys());
  for (const rule of INTERACTIONS) {
    if (rule.a.some((c) => classes.has(c)) && rule.b.some((c) => classes.has(c))) {
      issues.push({ severity: rule.severity, code: 'interaction', message: rule.en });
    }
  }

  return issues;
}

export function canApprove(issues: SafetyIssue[], warningsAcknowledged: boolean): boolean {
  if (issues.some((i) => i.severity === 'error')) return false;
  return warningsAcknowledged || !issues.some((i) => i.severity === 'warning');
}
