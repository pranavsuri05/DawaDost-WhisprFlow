import { useState } from 'react';
import { Icon } from '../components/Icon';
import { TabletGlyph } from '../components/MedCards';
import { adherence, lastNDays, slotsFor } from '../lib/schedule';
import { TIMING_TEXT, medicineSentence } from '../lib/speak-text';
import { setState, useAppState } from '../lib/store';
import type { Lang } from '../lib/types';

const L: Record<Lang, Record<string, string>> = {
  en: {
    title: 'Family view', for: 'Medicines for', adherence: 'Doses taken, last 7 days', week: 'Last 7 days', alerts: 'Alerts', noAlerts: 'No alerts. All good.',
    questions: 'Questions to the doctor', noQuestions: 'No questions yet.', waiting: 'Waiting for reply', replied: 'Doctor replied', urgent: 'Urgent',
    prescription: 'Prescription in plain words', notApproved: 'The doctor has not approved a prescription yet.', taken: 'Taken', missed: 'Missed', pending: 'Not yet', clear: 'Clear',
    understood: 'Patient confirmed they understood the prescription', notUnderstood: 'Patient has not yet confirmed they understood',
  },
  hi: {
    title: 'परिवार के लिए', for: 'दवाइयां:', adherence: 'पिछले 7 दिन में ली गई खुराक', week: 'पिछले 7 दिन', alerts: 'चेतावनी', noAlerts: 'कोई चेतावनी नहीं। सब ठीक है।',
    questions: 'डॉक्टर से सवाल', noQuestions: 'अभी कोई सवाल नहीं।', waiting: 'जवाब का इंतज़ार', replied: 'डॉक्टर ने जवाब दिया', urgent: 'ज़रूरी',
    prescription: 'आसान भाषा में पर्चा', notApproved: 'डॉक्टर ने अभी पर्चा मंज़ूर नहीं किया है।', taken: 'ली', missed: 'छूटी', pending: 'बाकी', clear: 'हटाएं',
    understood: 'मरीज़ ने बताया कि पर्चा समझ आ गया', notUnderstood: 'मरीज़ ने अभी पर्चा समझने की पुष्टि नहीं की',
  },
};

export function CaregiverScreen() {
  const state = useAppState();
  const [lang, setLang] = useState<Lang>('en');
  const t = L[lang];
  const rx = state.prescription;
  const days = lastNDays(state, 7);
  const slots = slotsFor(rx);
  const { taken, total } = adherence(state, 7);
  const pct = total ? Math.round((taken / total) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">{t.title}</h1>
          <p className="text-sm text-slate-500">{t.for} {rx.patientName}, {rx.age}</p>
        </div>
        <div className="flex rounded-full bg-brand-900/[0.05] p-1 text-sm">
          {(['en', 'hi'] as Lang[]).map((l) => (
            <button key={l} onClick={() => setLang(l)} className={`px-3.5 py-1.5 rounded-full transition ${lang === l ? 'bg-brand-700 text-[#fffdf7]' : 'text-slate-600'}`}>{l === 'hi' ? 'हिंदी' : 'English'}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="card p-5 sm:p-6">
          <p className="text-sm text-slate-500">{t.adherence}</p>
          <p className="font-display text-7xl text-brand-700 mt-1 leading-none">{pct}%</p>
          <p className="text-sm text-slate-500">{taken} / {total}</p>
          <div className="h-2 rounded-full bg-slate-100 mt-4 overflow-hidden"><div className="h-full bg-gradient-to-r from-brand-400 to-honey-400 rounded-full" style={{ width: `${pct}%` }} /></div>
          <p className={`text-xs mt-3 flex items-center gap-1 ${state.understood ? 'text-emerald-700' : 'text-amber-700'}`}>
            <Icon name={state.understood ? 'check' : 'clock'} className="w-3.5 h-3.5" /> {state.understood ? t.understood : t.notUnderstood}
          </p>
        </section>

        <section className="card p-5 sm:p-6 md:col-span-2">
          <p className="font-display text-2xl mb-3">{t.week}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left font-normal text-slate-500 pr-2" />
                  {days.map((d) => (
                    <th key={d.date} className="font-normal text-slate-500 text-xs px-1">
                      {new Date(d.date + 'T00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric' })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((s) => (
                  <tr key={s}>
                    <td className="text-slate-600 pr-2 py-1 whitespace-nowrap">{TIMING_TEXT[s][lang]}</td>
                    {days.map((d) => {
                      const st = d.slots.find((x) => x.timing === s)?.status ?? 'pending';
                      const cls = st === 'taken' ? 'bg-brand-400' : st === 'missed' ? 'bg-red-300' : 'bg-slate-200/70';
                      return (
                        <td key={d.date} className="px-1 py-1">
                          <div className={`h-9 rounded-xl ${cls}`} title={st === 'taken' ? t.taken : st === 'missed' ? t.missed : t.pending} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-4 text-xs text-slate-500 mt-2">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-brand-400" />{t.taken}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-300" />{t.missed}</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-200" />{t.pending}</span>
          </div>
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <p className="font-display text-2xl">{t.alerts}</p>
            {state.alerts.length > 0 && <button onClick={() => setState((s) => ({ ...s, alerts: [] }))} className="text-xs text-slate-500 hover:text-slate-800">{t.clear}</button>}
          </div>
          {state.alerts.length === 0 && <p className="text-sm text-emerald-700">{t.noAlerts}</p>}
          <ul className="space-y-2">
            {state.alerts.map((a) => (
              <li key={a.id} className={`rounded-2xl px-3.5 py-2.5 text-sm flex gap-2 ${a.kind === 'urgent_question' ? 'bg-red-50 text-red-800' : 'bg-honey-50 text-honey-800'}`}>
                <Icon name="alert" className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{a.text}<span className="block text-xs opacity-70">{new Date(a.at).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</span></span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5 sm:p-6">
          <p className="font-display text-2xl mb-3">{t.questions}</p>
          {state.queries.length === 0 && <p className="text-sm text-slate-400">{t.noQuestions}</p>}
          <ul className="space-y-2">
            {state.queries.map((q) => (
              <li key={q.id} className="rounded-2xl border border-brand-900/[0.07] bg-paper/50 px-3.5 py-2.5 text-sm">
                <div className="flex gap-2 items-center mb-1">
                  {q.urgent && <span className="text-xs px-2 rounded-full bg-red-500 text-white">{t.urgent}</span>}
                  <span className="text-xs text-slate-500">{q.reply ? t.replied : t.waiting}</span>
                </div>
                <p>“{q.text}”</p>
                {q.reply && <p className="text-emerald-700 mt-1">{q.reply}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-5 sm:p-6">
        <p className="font-display text-2xl mb-3">{t.prescription}</p>
        {rx.status !== 'approved' ? (
          <p className="text-sm text-slate-500">{t.notApproved}</p>
        ) : (
          <ul className="grid sm:grid-cols-2 gap-3">
            {rx.medicines.map((m) => (
              <li key={m.id} className="flex gap-3 rounded-2xl bg-paper/60 border border-brand-900/[0.06] p-3.5">
                <TabletGlyph colour={m.colour} size={m.size} />
                <div className="text-sm leading-relaxed">
                  <p className="font-medium text-brand-900">{m.name} {m.strengthMg} mg</p>
                  <p className={`text-slate-600 ${lang === 'hi' ? 'font-[Mukta] text-[15px]' : ''}`}>{medicineSentence(m, lang)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
