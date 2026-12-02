import { Moon, Pause, Play, Sun, Sunrise, UtensilsCrossed, CalendarDays, AlarmClock } from 'lucide-react';
import type { Colour, Lang, Medicine, Prescription, Purpose, Size, Timing } from '../lib/types';
import { TIMINGS } from '../lib/types';
import { medsAt } from '../lib/speak-text';

const FILL: Record<Colour, { body: string; edge: string }> = {
  white: { body: '#ffffff', edge: '#a9a797' },
  yellow: { body: '#f5d76a', edge: '#c99a16' },
  pink: { body: '#f4c6cf', edge: '#d98a9a' },
  orange: { body: '#f3b27a', edge: '#c9753a' },
  red: { body: '#e08a7a', edge: '#a94c2f' },
  blue: { body: '#a9c6e8', edge: '#5f86b5' },
};

/** A small drawing of the actual tablet: its colour and size are how patients recognise it. */
export function TabletGlyph({ colour, size, className = 'w-12 h-12' }: { colour: Colour; size: Size; className?: string }) {
  const c = FILL[colour];
  const big = size === 'big';
  return (
    <svg viewBox="0 0 56 56" className={`${className} shrink-0`} aria-hidden="true">
      <circle cx="28" cy="28" r="27" fill="#e9e1cb" />
      {big ? (
        <g transform="rotate(-30 28 28)">
          <rect x="11" y="19" width="34" height="18" rx="9" fill={c.body} stroke={c.edge} strokeWidth="1.5" />
          <line x1="28" y1="21" x2="28" y2="35" stroke={c.edge} strokeWidth="1" strokeOpacity="0.6" />
        </g>
      ) : (
        <>
          <circle cx="28" cy="28" r="11" fill={c.body} stroke={c.edge} strokeWidth="1.5" />
          <path d="M22 26.5 A 7 7 0 0 1 31 22" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
        </>
      )}
    </svg>
  );
}

const PURPOSE_LABEL: Record<Purpose, Record<Lang, string>> = {
  bp: { hi: 'बीपी की दवाई', en: 'Blood pressure' },
  sugar: { hi: 'शुगर की दवाई', en: 'Sugar (diabetes)' },
  cholesterol: { hi: 'कोलेस्ट्रॉल की दवाई', en: 'Cholesterol' },
  blood_thinner: { hi: 'खून पतला करने की दवाई', en: 'Blood thinner' },
  pain_fever: { hi: 'दर्द-बुखार की दवाई', en: 'Pain or fever' },
  water: { hi: 'पानी की गोली', en: 'Water tablet' },
  other: { hi: 'दवाई', en: 'Medicine' },
};

const TIME_LABEL: Record<Timing, Record<Lang, string>> = {
  morning: { hi: 'सुबह', en: 'Morning' },
  afternoon: { hi: 'दोपहर', en: 'Afternoon' },
  night: { hi: 'रात', en: 'Night' },
};
const TIME_ICON: Record<Timing, typeof Sun> = { morning: Sunrise, afternoon: Sun, night: Moon };

const FOOD_LABEL: Record<Medicine['food'], Record<Lang, string>> = {
  after: { hi: 'खाने के बाद', en: 'After food' },
  before: { hi: 'खाली पेट', en: 'Empty stomach' },
  any: { hi: 'कभी भी', en: 'Any time' },
};

function dose(n: number, lang: Lang) {
  if (lang === 'hi') return n === 0.5 ? 'आधी गोली' : n === 1 ? '1 गोली' : `${n} गोलियां`;
  return n === 0.5 ? '½ tablet' : n === 1 ? '1 tablet' : `${n} tablets`;
}

function Chip({ children, tone = 'sage' }: { children: React.ReactNode; tone?: 'sage' | 'honey' | 'plain' }) {
  const cls = tone === 'honey' ? 'bg-honey-50 text-honey-800 ring-honey-200' : tone === 'plain' ? 'bg-paper text-slate-600 ring-brand-900/10' : 'bg-brand-50 text-brand-700 ring-brand-200/60';
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] ring-1 ${cls}`}>{children}</span>;
}

function MedRow({ m, lang }: { m: Medicine; lang: Lang }) {
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <TabletGlyph colour={m.colour} size={m.size} />
      <div className="min-w-0">
        <p className={`text-[16.5px] leading-tight text-brand-900 ${lang === 'hi' ? 'font-[Mukta] font-medium' : 'font-medium'}`}>{PURPOSE_LABEL[m.purpose][lang]}</p>
        <p className="text-xs text-slate-500 mt-0.5">{m.name} {m.strengthMg} mg · {dose(m.dosePerTime, lang)}</p>
        <div className={`flex flex-wrap gap-1.5 mt-2 ${lang === 'hi' ? 'font-[Mukta]' : ''}`}>
          {TIMINGS.filter((t) => m.timings.includes(t)).map((t) => {
            const I = TIME_ICON[t];
            return <Chip key={t}><I className="w-3.5 h-3.5" strokeWidth={1.75} />{TIME_LABEL[t][lang]}</Chip>;
          })}
          {m.food !== 'any' && <Chip tone="honey"><UtensilsCrossed className="w-3.5 h-3.5" strokeWidth={1.75} />{FOOD_LABEL[m.food][lang]}</Chip>}
          <Chip tone="plain"><CalendarDays className="w-3.5 h-3.5" strokeWidth={1.75} />{m.days} {lang === 'hi' ? 'दिन' : 'days'}</Chip>
        </div>
      </div>
    </li>
  );
}

function PlayButton({ playing, onClick, label }: { playing: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3.5 py-1.5 text-sm transition ${playing ? 'bg-honey-400 text-honey-900' : 'bg-brand-700 text-honey-100 hover:bg-brand-800'}`}
      aria-label={label}
    >
      {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      {label}
    </button>
  );
}

/** The prescription as the patient sees it: one card per tablet, recognisable by colour and size. */
export function PrescriptionCard({ rx, lang, playing, onPlay }: { rx: Prescription; lang: Lang; playing: boolean; onPlay: () => void }) {
  return (
    <div className="w-[92%] rounded-[22px] rounded-bl-md bg-card shadow-[0_1px_0_rgba(15,31,23,0.06)] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-brand-900/[0.06]">
        <div className="leading-tight">
          <p className={`text-[15px] text-brand-800 ${lang === 'hi' ? 'font-[Mukta] font-medium' : 'font-medium'}`}>{lang === 'hi' ? 'डॉक्टर साहब का पर्चा' : "Your doctor's prescription"}</p>
          <p className="text-xs text-slate-500">{rx.doctorName} · {rx.medicines.length} {lang === 'hi' ? 'दवाइयां' : 'medicines'}</p>
        </div>
        <PlayButton playing={playing} onClick={onPlay} label={playing ? (lang === 'hi' ? 'रोकें' : 'Stop') : lang === 'hi' ? 'सुनिए' : 'Listen'} />
      </div>
      <ul className="px-4 py-3.5 divide-y divide-brand-900/[0.06]">
        {rx.medicines.map((m) => <MedRow key={m.id} m={m} lang={lang} />)}
      </ul>
    </div>
  );
}

/** A dose reminder: which time, which tablets. */
export function ReminderCard({ rx, timing, lang, playing, onPlay }: { rx: Prescription; timing: Timing; lang: Lang; playing: boolean; onPlay: () => void }) {
  const I = TIME_ICON[timing];
  const meds = medsAt(rx, timing);
  return (
    <div className="w-[88%] rounded-[22px] rounded-bl-md bg-card shadow-[0_1px_0_rgba(15,31,23,0.06)] overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 bg-honey-50 border-b border-honey-200/70">
        <span className="w-10 h-10 rounded-full bg-honey-100 text-honey-700 grid place-items-center"><AlarmClock className="w-5 h-5" strokeWidth={1.75} /></span>
        <div className="mr-auto leading-tight">
          <p className={`text-[15px] text-honey-900 ${lang === 'hi' ? 'font-[Mukta] font-medium' : 'font-medium'}`}>
            {lang === 'hi' ? `${TIME_LABEL[timing].hi} की दवाई का समय` : `${TIME_LABEL[timing].en} medicine time`}
          </p>
          <p className="text-xs text-honey-700 flex items-center gap-1"><I className="w-3.5 h-3.5" /> {meds.length} {lang === 'hi' ? (meds.length === 1 ? 'गोली' : 'गोलियां') : meds.length === 1 ? 'tablet' : 'tablets'}</p>
        </div>
        <PlayButton playing={playing} onClick={onPlay} label={playing ? (lang === 'hi' ? 'रोकें' : 'Stop') : lang === 'hi' ? 'सुनिए' : 'Listen'} />
      </div>
      <ul className="px-4 py-3 space-y-2.5">
        {meds.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <TabletGlyph colour={m.colour} size={m.size} />
            <div className="leading-tight">
              <p className={`text-[15.5px] text-brand-900 ${lang === 'hi' ? 'font-[Mukta] font-medium' : 'font-medium'}`}>{PURPOSE_LABEL[m.purpose][lang]}</p>
              <p className={`text-xs text-slate-500 ${lang === 'hi' ? 'font-[Mukta]' : ''}`}>{dose(m.dosePerTime, lang)} · {FOOD_LABEL[m.food][lang]}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Today's doses in one compact row: time, and whether each was taken. */
export function TodayStrip({ slots, lang }: { slots: { timing: Timing; count: number; status: 'taken' | 'missed' | 'pending' }[]; lang: Lang }) {
  return (
    <div className="flex items-center gap-2 px-3.5 py-2 bg-card/85 backdrop-blur border-b border-brand-900/5">
      <span className={`text-xs text-slate-500 mr-0.5 ${lang === 'hi' ? 'font-[Mukta]' : ''}`}>{lang === 'hi' ? 'आज' : 'Today'}</span>
      {slots.map((s) => {
        const I = TIME_ICON[s.timing];
        const tone =
          s.status === 'taken' ? 'bg-brand-100 text-brand-700 ring-brand-200' : s.status === 'missed' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-honey-50 text-honey-800 ring-honey-200';
        const mark = s.status === 'taken' ? '✓' : s.status === 'missed' ? '✕' : `${s.count}`;
        return (
          <span key={s.timing} className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[13px] ring-1 ${tone} ${lang === 'hi' ? 'font-[Mukta]' : ''}`}>
            <I className="w-3.5 h-3.5" strokeWidth={1.75} />
            {TIME_LABEL[s.timing][lang]}
            <span className={`ml-0.5 min-w-5 h-5 px-1 rounded-full grid place-items-center text-[11px] ${s.status === 'pending' ? 'bg-honey-200/70' : 'bg-white/70'}`}>{mark}</span>
          </span>
        );
      })}
    </div>
  );
}

/** Live subtitles: the sentence being spoken, large, with progress through the message. */
export function Caption({ parts, index, lang, onStop }: { parts: string[]; index: number; lang: Lang; onStop: () => void }) {
  return (
    <div className="rounded-[22px] bg-brand-800 text-[#fffdf7] px-4 py-3.5 shadow-[0_18px_40px_-20px_rgba(15,31,23,0.7)]" role="status" aria-live="polite">
      <div className="flex items-center gap-2 text-[11px] text-brand-200 uppercase tracking-wide">
        <span className="wave text-honey-300 scale-75 -ml-1"><span /><span /><span /><span /></span>
        <span>{lang === 'hi' ? 'बोल रहा हूं' : 'Speaking'}</span>
        <span className="ml-auto normal-case tracking-normal">{index + 1} / {parts.length}</span>
        <button onClick={onStop} className="ml-1 rounded-full bg-white/10 hover:bg-white/20 px-2.5 py-0.5 normal-case tracking-normal text-xs">{lang === 'hi' ? 'रोकें' : 'Stop'}</button>
      </div>
      <p className={`mt-2 text-[19px] leading-snug ${lang === 'hi' ? 'font-[Mukta]' : ''}`}>{parts[index]}</p>
      <div className="flex gap-1 mt-3" aria-hidden="true">
        {parts.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < index ? 'bg-honey-300/70' : i === index ? 'bg-honey-300' : 'bg-white/15'}`} />
        ))}
      </div>
    </div>
  );
}
