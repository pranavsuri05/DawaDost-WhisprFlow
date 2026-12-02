import type { Colour, Purpose, Size } from '../lib/types';

/**
 * A small, built-in reference list of 15 commonly prescribed medicines in Indian OPDs.
 * PROTOTYPE DATA ONLY: values are simplified for the demo and are not a clinical reference.
 */
export interface DrugInfo {
  key: string;
  name: string;
  /** Spellings and brand names the doctor might say. Lowercase. */
  aliases: string[];
  purpose: Purpose;
  /** Usual tablet strengths in mg. */
  strengths: number[];
  /** Maximum total mg per day used by the safety check. */
  maxDailyMg: number;
  defaultColour: Colour;
  defaultSize: Size;
  /** Drug class, used for duplicate and interaction checks. */
  drugClass: string;
}

export const DRUGS: DrugInfo[] = [
  { key: 'amlodipine', name: 'Amlodipine', aliases: ['amlodipine', 'amlo', 'amlong', 'stamlo'], purpose: 'bp', strengths: [2.5, 5, 10], maxDailyMg: 10, defaultColour: 'white', defaultSize: 'small', drugClass: 'ccb' },
  { key: 'telmisartan', name: 'Telmisartan', aliases: ['telmisartan', 'telma', 'telmikind'], purpose: 'bp', strengths: [20, 40, 80], maxDailyMg: 80, defaultColour: 'white', defaultSize: 'big', drugClass: 'arb' },
  { key: 'losartan', name: 'Losartan', aliases: ['losartan', 'losar', 'repace'], purpose: 'bp', strengths: [25, 50, 100], maxDailyMg: 100, defaultColour: 'white', defaultSize: 'big', drugClass: 'arb' },
  { key: 'enalapril', name: 'Enalapril', aliases: ['enalapril', 'envas', 'enam'], purpose: 'bp', strengths: [2.5, 5, 10, 20], maxDailyMg: 40, defaultColour: 'white', defaultSize: 'small', drugClass: 'acei' },
  { key: 'metoprolol', name: 'Metoprolol', aliases: ['metoprolol', 'metolar', 'met xl', 'metxl'], purpose: 'bp', strengths: [25, 50, 100], maxDailyMg: 200, defaultColour: 'pink', defaultSize: 'small', drugClass: 'beta_blocker' },
  { key: 'hydrochlorothiazide', name: 'Hydrochlorothiazide', aliases: ['hydrochlorothiazide', 'hctz', 'aquazide'], purpose: 'water', strengths: [12.5, 25], maxDailyMg: 50, defaultColour: 'yellow', defaultSize: 'small', drugClass: 'thiazide' },
  { key: 'spironolactone', name: 'Spironolactone', aliases: ['spironolactone', 'aldactone'], purpose: 'water', strengths: [25, 50], maxDailyMg: 100, defaultColour: 'yellow', defaultSize: 'big', drugClass: 'k_sparing' },
  { key: 'metformin', name: 'Metformin', aliases: ['metformin', 'glycomet', 'gluconorm', 'obimet'], purpose: 'sugar', strengths: [500, 850, 1000], maxDailyMg: 2550, defaultColour: 'white', defaultSize: 'big', drugClass: 'biguanide' },
  { key: 'glimepiride', name: 'Glimepiride', aliases: ['glimepiride', 'amaryl', 'glimy', 'glimestar'], purpose: 'sugar', strengths: [1, 2, 4], maxDailyMg: 8, defaultColour: 'pink', defaultSize: 'small', drugClass: 'sulfonylurea' },
  { key: 'atorvastatin', name: 'Atorvastatin', aliases: ['atorvastatin', 'atorva', 'storvas', 'lipicure'], purpose: 'cholesterol', strengths: [10, 20, 40, 80], maxDailyMg: 80, defaultColour: 'white', defaultSize: 'small', drugClass: 'statin' },
  { key: 'rosuvastatin', name: 'Rosuvastatin', aliases: ['rosuvastatin', 'rosuvas', 'rozavel', 'rozat'], purpose: 'cholesterol', strengths: [5, 10, 20, 40], maxDailyMg: 40, defaultColour: 'pink', defaultSize: 'small', drugClass: 'statin' },
  { key: 'aspirin', name: 'Aspirin (low dose)', aliases: ['aspirin', 'ecosprin', 'disprin'], purpose: 'blood_thinner', strengths: [75, 150], maxDailyMg: 325, defaultColour: 'orange', defaultSize: 'small', drugClass: 'antiplatelet' },
  { key: 'clopidogrel', name: 'Clopidogrel', aliases: ['clopidogrel', 'clopilet', 'deplatt', 'plavix'], purpose: 'blood_thinner', strengths: [75], maxDailyMg: 75, defaultColour: 'pink', defaultSize: 'big', drugClass: 'antiplatelet' },
  { key: 'paracetamol', name: 'Paracetamol', aliases: ['paracetamol', 'dolo', 'crocin', 'calpol', 'pcm'], purpose: 'pain_fever', strengths: [500, 650], maxDailyMg: 4000, defaultColour: 'white', defaultSize: 'big', drugClass: 'analgesic' },
  { key: 'ibuprofen', name: 'Ibuprofen', aliases: ['ibuprofen', 'brufen', 'combiflam'], purpose: 'pain_fever', strengths: [200, 400], maxDailyMg: 2400, defaultColour: 'orange', defaultSize: 'big', drugClass: 'nsaid' },
];

/** Medicine names and common brands, used to bias speech recognition (max 50). */
export const DRUG_KEYTERMS: string[] = Array.from(
  new Set(DRUGS.flatMap((d) => [d.name.split(' ')[0], ...d.aliases.filter((a) => a.length > 3 && !a.includes(' ')).map((a) => a.charAt(0).toUpperCase() + a.slice(1))])),
).slice(0, 50);

export const DRUG_BY_KEY: Record<string, DrugInfo> = Object.fromEntries(DRUGS.map((d) => [d.key, d]));

export interface InteractionRule {
  /** Each side is a set of drug classes. The rule fires if one medicine from each side is present. */
  a: string[];
  b: string[];
  severity: 'error' | 'warning';
  en: string;
}

export const INTERACTIONS: InteractionRule[] = [
  { a: ['arb'], b: ['acei'], severity: 'error', en: 'ARB and ACE inhibitor together: avoid (kidney and potassium risk).' },
  { a: ['k_sparing'], b: ['arb', 'acei'], severity: 'warning', en: 'Potassium may rise: check potassium levels.' },
  { a: ['nsaid'], b: ['arb', 'acei', 'thiazide'], severity: 'warning', en: 'Painkiller (NSAID) can reduce BP control and strain the kidneys.' },
  { a: ['nsaid'], b: ['antiplatelet'], severity: 'warning', en: 'Bleeding risk is higher with a painkiller and a blood thinner together.' },
];
