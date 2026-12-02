import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { TabletGlyph } from '../components/MedCards';
import { DRUGS, DRUG_BY_KEY, DRUG_KEYTERMS } from '../data/medicines';
import { SEED_DICTATION } from '../data/seed';
import { newId, parseDictation } from '../lib/parseDictation';
import { canApprove, checkPrescription } from '../lib/rules';
import { canListen, currentEngine, finishListening, listen, type SpeechEngine } from '../lib/speech';
import { prescriptionScript } from '../lib/speak-text';
import { addChat, setState, useAppState } from '../lib/store';
import type { Colour, Food, Lang, Medicine, Prescription, Purpose, Size, Timing } from '../lib/types';
import { TIMINGS } from '../lib/types';

const COLOURS: Colour[] = ['white', 'yellow', 'pink', 'orange', 'red', 'blue'];
const PURPOSES: { v: Purpose; label: string }[] = [
  { v: 'bp', label: 'BP' },
  { v: 'sugar', label: 'Sugar' },
  { v: 'cholesterol', label: 'Cholesterol' },
  { v: 'blood_thinner', label: 'Blood thinner' },
  { v: 'pain_fever', label: 'Pain / fever' },
  { v: 'water', label: 'Water tablet' },
  { v: 'other', label: 'Other' },
];

function emptyMed(): Medicine {
  return { id: newId('med'), drugKey: null, name: '', strengthMg: 0, purpose: 'other', colour: 'white', size: 'small', dosePerTime: 1, timings: ['morning'], food: 'after', days: 0 };
}

const input = 'mt-1 w-full rounded-xl border border-brand-900/10 bg-paper/70 px-3 py-2 text-sm text-brand-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-honey-300 focus:border-honey-400 transition';

export function DoctorScreen() {
  const state = useAppState();
  const rx = state.prescription;
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [dictationNote, setDictationNote] = useState('');
  const [ack, setAck] = useState(false);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [engine, setEngine] = useState<SpeechEngine | 'none' | null>(null);

  useEffect(() => {
    currentEngine().then(setEngine);
  }, []);

  const issues = useMemo(() => checkPrescription(rx), [rx]);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const approvable = canApprove(issues, ack);

  const update = (patch: Partial<Prescription>) => {
    setAck(false);
    setState((s) => ({ ...s, prescription: { ...s.prescription, ...patch, status: 'draft' } }));
  };
  const updateMed = (id: string, patch: Partial<Medicine>) =>
    update({ medicines: rx.medicines.map((m) => (m.id === id ? { ...m, ...patch } : m)) });

  const applyText = (text: string) => {
    const p = parseDictation(text);
    if (p.medicines.length === 0) {
      setDictationNote('No medicine names recognised. Check the text, or fill the form by hand.');
      return;
    }
    update({
      patientName: p.patientName ?? rx.patientName,
      age: p.age ?? rx.age,
      diagnosis: p.diagnosis ?? rx.diagnosis,
      medicines: p.medicines,
    });
    setDictationNote(`Filled ${p.medicines.length} medicine(s) from dictation. Please review every field before approving.`);
  };

  const dictate = async () => {
    // Second press = "Done": stop and use everything said so far.
    if (listening) {
      finishListening();
      return;
    }
    setListening(true);
    setDictationNote('Speak the whole prescription. Pauses are fine. Press Done when finished.');
    setTranscript('');
    const r = await listen({
      lang: 'hi', // Sarvam: Hindi + English code-mix ("Amlodipine 5 mg, सुबह एक")
      browserLang: 'en', // browser engine: Hinglish reads best as en-IN
      continuous: true,
      timeoutMs: 8000,
      keyterms: DRUG_KEYTERMS,
      onInterim: (t) => t && setTranscript(t),
    });
    setListening(false);
    if (r.ok) {
      setTranscript(r.transcript);
      applyText(r.transcript);
    } else {
      setDictationNote(
        r.error === 'not-supported'
          ? 'Voice input is not supported in this browser (use Chrome). You can type or paste the dictation instead.'
          : r.error === 'denied'
            ? 'Microphone permission was denied. Allow it in the browser, or type the dictation.'
            : "Didn't catch that. Try again, or type the dictation.",
      );
    }
  };

  const approve = () => {
    const approved: Prescription = { ...rx, status: 'approved', approvedAt: new Date().toISOString() };
    setState((s) => ({ ...s, prescription: approved, understood: false }));
    addChat({ from: 'app', lang: approved.language, kind: 'prescription', text: prescriptionScript(approved, approved.language) });
  };

  const sendReply = (qid: string) => {
    const text = (replies[qid] ?? '').trim();
    if (!text) return;
    setState((s) => ({ ...s, queries: s.queries.map((q) => (q.id === qid ? { ...q, reply: text, repliedAt: new Date().toISOString() } : q)) }));
    const prefix = rx.language === 'hi' ? 'डॉक्टर साहब का जवाब: ' : "The doctor's reply: ";
    addChat({ from: 'app', lang: rx.language, kind: 'doctor_reply', text: prefix + text });
    setReplies((r) => ({ ...r, [qid]: '' }));
  };

  const openQueries = state.queries.filter((q) => !q.reply);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-6">
      <div className="mb-6">
        <p className="text-sm text-slate-500">Outpatient · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="font-display text-4xl sm:text-5xl mt-1">Good to see you, {rx.doctorName}.</h1>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {/* Dictation */}
        <section className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="font-display text-2xl"><span className="text-honey-600 mr-2">01</span>Dictate</h2>
            <span className={`text-xs rounded-full px-2.5 py-1 ${engine === 'sarvam' ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500'}`} title="Speech recognition engine">
              {engine === 'sarvam' ? 'Sarvam Saaras v4 · Hindi + English' : engine === 'browser' ? 'Browser speech · en-IN' : engine === 'none' ? 'Voice unavailable' : '…'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              onClick={dictate}
              className={`flex items-center gap-2 pl-4 pr-5 py-2.5 rounded-full text-[#fffdf7] bg-brand-700 hover:bg-brand-800 transition ${listening ? 'listening' : ''}`}
            >
              <Icon name={listening ? 'check' : 'mic'} /> {listening ? 'Done' : 'Dictate'}
            </button>
            <button onClick={() => { setTranscript(SEED_DICTATION); applyText(SEED_DICTATION); }} className="px-4 py-2.5 rounded-full border border-brand-900/10 text-sm hover:bg-paper transition">
              Use sample dictation
            </button>
            {!canListen() && <span className="text-xs text-amber-700 self-center">Voice input needs Chrome. Typing works everywhere.</span>}
          </div>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={3}
            placeholder='Say or type: "Ramvati, 62 saal, BP aur sugar. Amlodipine 5 mg, subah ek, khaane ke baad, 30 din…"'
            className={input}
          />
          <div className="flex items-center justify-between mt-2 gap-2">
            <p className="text-xs text-slate-500">{dictationNote}</p>
            <button onClick={() => applyText(transcript)} className="text-sm px-4 py-2 rounded-full border border-brand-900/10 hover:bg-paper shrink-0 transition">
              Fill form from text
            </button>
          </div>
        </section>

        {/* Form */}
        <section className="card p-5 sm:p-6">
          <h2 className="font-display text-2xl mb-4"><span className="text-honey-600 mr-2">02</span>Review</h2>
          <div className="grid sm:grid-cols-4 gap-3 mb-4">
            <label className="text-sm">Patient name<input className={input} value={rx.patientName} onChange={(e) => update({ patientName: e.target.value })} /></label>
            <label className="text-sm">Name in Hindi <span className="text-slate-400">(for voice)</span><input className={input} value={rx.patientNameLocal ?? ''} placeholder="रामवती" onChange={(e) => update({ patientNameLocal: e.target.value })} /></label>
            <label className="text-sm">Age<input type="number" className={input} value={rx.age || ''} onChange={(e) => update({ age: Number(e.target.value) })} /></label>
            <label className="text-sm">Patient language
              <select className={input} value={rx.language} onChange={(e) => update({ language: e.target.value as Lang })}>
                <option value="hi">Hindi (हिंदी)</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="text-sm sm:col-span-2">Phone (WhatsApp)<input className={input} value={rx.phone} onChange={(e) => update({ phone: e.target.value })} /></label>
            <label className="text-sm sm:col-span-2">Diagnosis<input className={input} value={rx.diagnosis} onChange={(e) => update({ diagnosis: e.target.value })} /></label>
          </div>

          <div className="space-y-3">
            {rx.medicines.map((m, i) => {
              const medIssues = issues.filter((x) => x.medId === m.id);
              return (
                <div key={m.id} className={`rounded-2xl border p-4 ${medIssues.some((x) => x.severity === 'error') ? 'border-red-200 bg-red-50/50' : 'border-brand-900/[0.07] bg-paper/40'}`}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex items-center gap-2.5">
                      <TabletGlyph colour={m.colour} size={m.size} className="w-9 h-9" />
                      <span className="leading-tight">
                        <span className="block text-sm font-medium text-brand-900">{m.name || `Medicine ${i + 1}`}{m.strengthMg ? ` ${m.strengthMg} mg` : ''}</span>
                        <span className="block text-xs text-slate-500">What the patient will see and hear</span>
                      </span>
                    </span>
                    <button onClick={() => update({ medicines: rx.medicines.filter((x) => x.id !== m.id) })} className="text-slate-400 hover:text-red-600" aria-label="Remove medicine">
                      <Icon name="x" className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <label className="text-xs col-span-2">Name
                      <input
                        className={input}
                        list="drug-list"
                        value={m.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          const d = DRUGS.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.aliases.includes(name.toLowerCase()));
                          updateMed(m.id, d ? { name: d.name, drugKey: d.key, purpose: d.purpose, colour: d.defaultColour, size: d.defaultSize } : { name, drugKey: null });
                        }}
                      />
                    </label>
                    <label className="text-xs">mg<input type="number" className={input} value={m.strengthMg || ''} onChange={(e) => updateMed(m.id, { strengthMg: Number(e.target.value) })} /></label>
                    <label className="text-xs">Tablets / time
                      <select className={input} value={m.dosePerTime} onChange={(e) => updateMed(m.id, { dosePerTime: Number(e.target.value) })}>
                        <option value={0.5}>½</option><option value={1}>1</option><option value={2}>2</option>
                      </select>
                    </label>
                    <label className="text-xs">Days<input type="number" className={input} value={m.days || ''} onChange={(e) => updateMed(m.id, { days: Number(e.target.value) })} /></label>
                    <label className="text-xs">Food
                      <select className={input} value={m.food} onChange={(e) => updateMed(m.id, { food: e.target.value as Food })}>
                        <option value="after">After food</option><option value="before">Before food</option><option value="any">Any time</option>
                      </select>
                    </label>
                    <label className="text-xs col-span-2">Purpose (spoken to patient)
                      <select className={input} value={m.purpose} onChange={(e) => updateMed(m.id, { purpose: e.target.value as Purpose })}>
                        {PURPOSES.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}
                      </select>
                    </label>
                    <label className="text-xs">Colour
                      <select className={input} value={m.colour} onChange={(e) => updateMed(m.id, { colour: e.target.value as Colour })}>
                        {COLOURS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="text-xs">Size
                      <select className={input} value={m.size} onChange={(e) => updateMed(m.id, { size: e.target.value as Size })}>
                        <option value="small">small</option><option value="big">big</option>
                      </select>
                    </label>
                    <fieldset className="text-xs col-span-2">
                      <legend>When</legend>
                      <div className="flex gap-1 mt-1">
                        {TIMINGS.map((t: Timing) => {
                          const on = m.timings.includes(t);
                          return (
                            <button
                              key={t}
                              type="button"
                              aria-pressed={on}
                              onClick={() => updateMed(m.id, { timings: on ? m.timings.filter((x) => x !== t) : TIMINGS.filter((x) => x === t || m.timings.includes(x)) })}
                              className={`flex-1 py-2 rounded-full border text-xs capitalize transition ${on ? 'bg-brand-700 text-[#fffdf7] border-brand-700' : 'border-brand-900/10 text-slate-600 hover:bg-card'}`}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>
                  {m.drugKey && <p className="text-xs text-slate-400 mt-2">Max {DRUG_BY_KEY[m.drugKey].maxDailyMg} mg/day · usual {DRUG_BY_KEY[m.drugKey].strengths.join(' / ')} mg</p>}
                </div>
              );
            })}
            <datalist id="drug-list">{DRUGS.map((d) => <option key={d.key} value={d.name} />)}</datalist>
            <button onClick={() => update({ medicines: [...rx.medicines, emptyMed()] })} className="w-full py-3 rounded-2xl border border-dashed border-brand-900/15 text-sm text-slate-600 hover:bg-paper transition">
              + Add medicine
            </button>
          </div>
        </section>

        {/* Safety + approve */}
        <section className="card p-5 sm:p-6">
          <h2 className="font-display text-2xl mb-1"><span className="text-honey-600 mr-2">03</span>Safety check and approve</h2>
          <p className="text-xs text-slate-500 mb-3">Fixed, tested rules (not AI): dose limits, missing fields, duplicates and risky combinations.</p>
          {issues.length === 0 && <p className="text-sm text-emerald-700 flex items-center gap-2 mb-3"><Icon name="check" className="w-4 h-4" /> No problems found.</p>}
          <ul className="space-y-1 mb-3">
            {errors.map((i, k) => <li key={'e' + k} className="text-sm text-red-700 flex gap-2"><Icon name="x" className="w-4 h-4 mt-0.5 shrink-0" />{i.message}</li>)}
            {warnings.map((i, k) => <li key={'w' + k} className="text-sm text-amber-700 flex gap-2"><Icon name="alert" className="w-4 h-4 mt-0.5 shrink-0" />{i.message}</li>)}
          </ul>
          {warnings.length > 0 && errors.length === 0 && (
            <label className="flex items-center gap-2 text-sm mb-3">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I have reviewed these warnings
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={approve}
              disabled={!approvable}
              className="flex items-center gap-2 pl-5 pr-6 py-3 rounded-full bg-brand-700 text-[#fffdf7] hover:bg-brand-800 transition disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
            >
              <Icon name="send" className="w-4 h-4" /> Approve and send to patient
            </button>
            {rx.status === 'approved' && rx.approvedAt && (
              <span className="text-sm text-emerald-700">Sent {new Date(rx.approvedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Open the Patient tab.</span>
            )}
            {!approvable && errors.length > 0 && <span className="text-sm text-red-700">Fix the errors above to approve.</span>}
          </div>
        </section>
      </div>

      {/* Patient questions */}
      <aside className="space-y-4">
        <section className="card p-5 sm:p-6">
          <h2 className="font-display text-2xl mb-1">Patient questions</h2>
          <p className="text-xs text-slate-500 mb-3">Questions the app would not answer on its own.</p>
          {state.queries.length === 0 && <p className="text-sm text-slate-400">No questions yet.</p>}
          <ul className="space-y-3">
            {[...state.queries].sort((a, b) => Number(!a.reply && a.urgent) < Number(!b.reply && b.urgent) ? 1 : -1).map((q) => (
              <li key={q.id} className={`rounded-2xl border p-3.5 ${q.urgent && !q.reply ? 'border-red-200 bg-red-50' : 'border-brand-900/[0.07] bg-paper/50'}`}>
                <div className="flex items-center gap-2 text-xs mb-1">
                  {q.urgent ? <span className="px-2 py-0.5 rounded-full bg-red-500 text-white">Urgent</span> : <span className="px-2 py-0.5 rounded-full bg-honey-100 text-honey-800">Question</span>}
                  <span className="text-slate-400">{new Date(q.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p className="text-sm mb-2">“{q.text}”</p>
                {q.reply ? (
                  <p className="text-sm text-emerald-700">Replied: {q.reply}</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      className={input}
                      placeholder="Reply (sent to patient by voice)"
                      value={replies[q.id] ?? ''}
                      onChange={(e) => setReplies((r) => ({ ...r, [q.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && sendReply(q.id)}
                    />
                    <button onClick={() => sendReply(q.id)} className="px-3.5 mt-1 rounded-xl bg-brand-700 text-[#fffdf7]" aria-label="Send reply"><Icon name="send" className="w-4 h-4" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {openQueries.length > 0 && <p className="text-xs text-slate-400 mt-3">{openQueries.length} waiting for a reply.</p>}
        </section>
      </aside>
      </div>
    </div>
  );
}
