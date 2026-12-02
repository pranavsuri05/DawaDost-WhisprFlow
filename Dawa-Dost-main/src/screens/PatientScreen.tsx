import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';
import { Caption, PrescriptionCard, ReminderCard, TodayStrip } from '../components/MedCards';
import { DRUG_BY_KEY } from '../data/medicines';
import { classifyYesNo, type YesNoIntent } from '../lib/intent';
import { answerForMed, answerQuestion } from '../lib/qa';
import { dateKey, demoToday, nextPendingSlot, slotKey, slotsFor } from '../lib/schedule';
import { canListen, cancelSpeech, hasVoiceFor, isLowConfidence, listen, speak, stopListening, type ListenResult } from '../lib/speech';
import { PHRASES, TIMING_TEXT, clarifyScript, medsAt, medNickname, prescriptionScript, reminderScript } from '../lib/speak-text';
import { addAlert, addChat, addQuery, getState, recordDose, setState, useAppState } from '../lib/store';
import type { ChatMessage, Lang, Timing } from '../lib/types';

type Turn =
  | { purpose: 'understood' }
  | { purpose: 'dose'; date: string; timing: Timing }
  | { purpose: 'question' }
  | { purpose: 'clarify'; question: string; medId: string };

type Busy = 'idle' | 'speaking' | 'listening';

const UI: Record<Lang, Record<string, string>> = {
  hi: {
    title: 'दवा दोस्त', online: 'ऑनलाइन', waiting: 'डॉक्टर साहब का पर्चा आते ही यहां सुनाई देगा।', listen: 'पर्चा सुनिए',
    today: 'आज की दवाइयां', nextDose: 'अगली खुराक का समय (डेमो)', nextDay: 'अगला दिन (डेमो)', ask: 'सवाल पूछने के लिए दबाइए',
    listening: 'सुन रहा हूं…', speaking: 'बोल रहा हूं…', yesTaken: 'हां, ले ली', no: 'नहीं', again: 'फिर से सुनाओ', yes: 'हां', type: 'लिखकर बताइए',
    send: 'भेजें', taken: 'ली', missed: 'छूटी', pending: 'बाकी', later: '30 मिनट बाद (डेमो)', stop: 'रोकें', noMic: 'इस ब्राउज़र में आवाज़ नहीं सुनी जा सकती। Chrome इस्तेमाल करें, या बटन दबाएं / लिखें।',
    noVoice: 'इस डिवाइस पर हिंदी आवाज़ नहीं है, इसलिए रोमन हिंदी में पढ़ा जा रहा है। असली आवाज़ के लिए Sarvam key लगाएं या Microsoft Edge में खोलें।', reminderFor: 'की दवाई',
  },
  en: {
    title: 'Dawa Dost', online: 'online', waiting: "When the doctor approves your prescription, you'll hear it here.", listen: 'Listen to prescription',
    today: "Today's medicines", nextDose: 'Next dose time (demo)', nextDay: 'Next day (demo)', ask: 'Tap to ask a question',
    listening: 'Listening…', speaking: 'Speaking…', yesTaken: 'Yes, taken', no: 'No', again: 'Say again', yes: 'Yes', type: 'Type instead',
    send: 'Send', taken: 'taken', missed: 'missed', pending: 'due', later: '30 minutes later (demo)', stop: 'Stop', noMic: "This browser can't listen. Use Chrome, or use the buttons / typing.",
    noVoice: 'No voice found for this language on this device.', reminderFor: 'medicine',
  },
};

export function PatientScreen() {
  const state = useAppState();
  const rx = state.prescription;
  const lang = rx.language;
  const t = UI[lang];

  const [busy, setBusy] = useState<Busy>('idle');
  const [interim, setInterim] = useState('');
  const [turn, setTurnState] = useState<Turn | null>(null);
  const [bigButtons, setBigButtons] = useState(false);
  const [showType, setShowType] = useState(!canListen());
  const [typed, setTyped] = useState('');
  const [reminder, setReminder] = useState<{ date: string; timing: Timing } | null>(null);
  const [caption, setCaption] = useState<{ parts: string[]; index: number } | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const failures = useRef(0);
  /** Bumped whenever the user interrupts (stop, tap, new action) so stale async chains stop. */
  const epoch = useRef(0);
  const turnRef = useRef<Turn | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  const setTurn = (tr: Turn | null) => {
    turnRef.current = tr;
    setTurnState(tr);
  };

  useEffect(() => {
    // Braces matter: newer Chrome returns a Promise from scrollIntoView, which React would treat as a cleanup.
    chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.chat.length, interim]);
  useEffect(() => () => { stopListening(); cancelSpeech(); }, []);

  const approved = rx.status === 'approved';
  const lastRxMsg = [...state.chat].reverse().find((m) => m.kind === 'prescription');

  // ---- speaking & listening -------------------------------------------------

  /** Speak (and usually post) a message, with live subtitles sentence by sentence. */
  async function say(text: string, kind?: ChatMessage['kind'], addToChat = true, extra: Partial<ChatMessage> = {}, playId?: string) {
    const l = getState().prescription.language;
    const msg = addToChat ? addChat({ from: 'app', lang: l, kind, text, ...extra }) : null;
    setPlayingId(msg?.id ?? playId ?? null);
    setBusy('speaking');
    await speak(text, l, { onSentence: (index, _s, parts) => setCaption({ parts, index }) });
    setCaption(null);
    setPlayingId(null);
    setBusy('idle');
  }

  /** Replay any earlier message (or stop it if it is playing). */
  async function replay(m: ChatMessage) {
    if (playingId === m.id) {
      stopAll();
      return;
    }
    stopAll();
    setPlayingId(m.id);
    setBusy('speaking');
    await speak(m.text, m.lang, { onSentence: (index, _s, parts) => setCaption({ parts, index }) });
    setCaption(null);
    setPlayingId((id) => (id === m.id ? null : id));
    setBusy('idle');
  }

  async function listenTurn(tr: Turn) {
    setTurn(tr);
    setInterim('');
    setBusy('listening');
    const rx = getState().prescription;
    // Bias recognition towards this patient's own medicines (cloud engine).
    const keyterms = rx.medicines.flatMap((m) => [m.name.split(' ')[0], ...(m.drugKey ? DRUG_BY_KEY[m.drugKey].aliases.slice(1, 3) : [])]);
    const r: ListenResult = await listen({ lang: rx.language, timeoutMs: 6000, onInterim: setInterim, keyterms });
    setBusy('idle');
    setInterim('');
    if (turnRef.current !== tr) return; // cancelled or replaced
    await handleListenResult(r, tr);
  }

  async function handleListenResult(r: ListenResult, tr: Turn) {
    if (!r.ok) {
      if (r.error === 'aborted') return;
      if (r.error === 'not-supported' || r.error === 'denied') {
        setBigButtons(true);
        setShowType(true);
        return;
      }
      return onUnclear(tr);
    }
    if (isLowConfidence(r.confidence)) {
      addChat({ from: 'patient', lang, text: `${r.transcript} (?)` });
      return onUnclear(tr);
    }
    addChat({ from: 'patient', lang, text: r.transcript });
    return handleText(r.transcript, tr, 'voice');
  }

  /** Noise, silence or low confidence: ask once more, then fall back to big buttons. */
  async function onUnclear(tr: Turn) {
    failures.current += 1;
    if (failures.current >= 2) {
      setBigButtons(true);
      await say(PHRASES.useButtons[lang]);
      return;
    }
    const e = epoch.current;
    await say(PHRASES.notHeard[lang]);
    if (e !== epoch.current) return;
    await listenTurn(tr);
  }

  async function handleText(text: string, tr: Turn, via: 'voice' | 'tap') {
    if (tr.purpose === 'question') return handleQuestion(text);
    const intent = classifyYesNo(text);
    if (intent === 'unknown') return onUnclear(tr);
    return handleIntent(intent, tr, via);
  }

  async function handleIntent(intent: YesNoIntent, tr: Turn, via: 'voice' | 'tap') {
    failures.current = 0;
    setBigButtons(false);
    const l = getState().prescription.language;

    if (tr.purpose === 'understood') {
      if (intent === 'confirm') {
        setTurn(null);
        setState((s) => ({ ...s, understood: true }));
        await say(PHRASES.understoodThanks[l]);
      } else {
        await playPrescription();
      }
      return;
    }

    if (tr.purpose === 'dose') {
      const key = slotKey(tr.date, tr.timing);
      if (intent === 'confirm') {
        setTurn(null);
        setReminder(null);
        recordDose({ date: tr.date, timing: tr.timing, status: 'taken', via });
        await say(PHRASES.doseTaken[l]);
      } else if (intent === 'deny') {
        const snoozed = getState().snoozes[key] ?? 0;
        setTurn(null);
        if (snoozed >= 1) {
          setReminder(null);
          recordDose({ date: tr.date, timing: tr.timing, status: 'missed', via });
          addAlert('missed_doses', `${getState().prescription.patientName} did not take the ${tr.timing} medicine after two reminders.`);
          await say(PHRASES.missedAlert[l]);
        } else {
          setState((s) => ({ ...s, snoozes: { ...s.snoozes, [key]: snoozed + 1 } }));
          await say(PHRASES.snoozed[l]);
        }
      } else if (intent === 'repeat') {
        await playReminder(tr.date, tr.timing);
      }
      return;
    }

    if (tr.purpose === 'clarify') {
      const med = getState().prescription.medicines.find((m) => m.id === tr.medId);
      setTurn(null);
      if (intent === 'confirm' && med) {
        const r = answerForMed(tr.question, med, l);
        if (r.kind === 'answer') await say(r.text, 'answer');
        else await escalate(tr.question, false);
      } else if (intent === 'repeat' && med) {
        const e = epoch.current;
        await say(clarifyScript(med, l));
        if (e !== epoch.current) return;
        await listenTurn(tr);
      } else {
        await escalate(tr.question, false);
      }
    }
  }

  async function escalate(question: string, urgent: boolean, reason?: string) {
    const l = getState().prescription.language;
    addQuery({ text: question, urgent, reason });
    if (urgent) {
      addAlert('urgent_question', `${getState().prescription.patientName} asked something urgent: “${question}”`);
      await say(PHRASES.urgent[l], 'escalation');
    } else {
      await say(PHRASES.askDoctor[l], 'escalation');
    }
  }

  async function handleQuestion(q: string) {
    setTurn(null);
    failures.current = 0;
    const s = getState();
    const r = answerQuestion(q, s.prescription, s.prescription.language);
    if (r.kind === 'answer') await say(r.text, 'answer');
    else if (r.kind === 'urgent') await escalate(q, true, r.reason);
    else if (r.kind === 'escalate') await escalate(q, false);
    else {
      const tr: Turn = { purpose: 'clarify', question: q, medId: r.med.id };
      const e = epoch.current;
      await say(clarifyScript(r.med, s.prescription.language));
      if (e !== epoch.current) return;
      await listenTurn(tr);
    }
  }

  // ---- flows ----------------------------------------------------------------

  async function playPrescription() {
    const s = getState();
    const text = prescriptionScript(s.prescription, s.prescription.language);
    const e = ++epoch.current;
    const rxMsg = [...s.chat].reverse().find((m) => m.kind === 'prescription');
    await say(text, 'prescription', false, {}, rxMsg?.id);
    if (e !== epoch.current) return;
    await listenTurn({ purpose: 'understood' });
  }

  async function playReminder(date: string, timing: Timing) {
    const s = getState();
    const e = ++epoch.current;
    await say(reminderScript(s.prescription, timing, s.prescription.language), 'reminder', true, { timing });
    if (e !== epoch.current) return;
    await listenTurn({ purpose: 'dose', date, timing });
  }

  async function simulateNextDose() {
    failures.current = 0;
    setBigButtons(false);
    const slot = nextPendingSlot(getState());
    if (!slot) {
      setReminder(null);
      await say(PHRASES.allDoneToday[lang]);
      return;
    }
    setReminder(slot);
    await playReminder(slot.date, slot.timing);
  }

  function stopAll() {
    epoch.current += 1;
    setCaption(null);
    setPlayingId(null);
    setTurn(null);
    stopListening();
    cancelSpeech();
    setBusy('idle');
    setInterim('');
  }

  async function askQuestion() {
    epoch.current += 1;
    failures.current = 0;
    setBigButtons(false);
    await listenTurn({ purpose: 'question' });
  }

  async function submitTyped() {
    const text = typed.trim();
    if (!text) return;
    setTyped('');
    const tr = turnRef.current ?? { purpose: 'question' as const };
    epoch.current += 1;
    stopListening();
    setBusy('idle');
    addChat({ from: 'patient', lang, text });
    await handleText(text, tr, 'tap');
  }

  async function tap(intent: YesNoIntent) {
    const tr = turnRef.current;
    if (!tr) return;
    epoch.current += 1;
    stopListening();
    cancelSpeech();
    setBusy('idle');
    const labels: Record<string, string> = { confirm: tr.purpose === 'dose' ? t.yesTaken : t.yes, deny: t.no, repeat: t.again };
    addChat({ from: 'patient', lang, text: labels[intent] ?? intent });
    await handleIntent(intent, tr, 'tap');
  }

  // ---- render ---------------------------------------------------------------

  const today = dateKey(demoToday(state));
  const slots = slotsFor(rx);
  const yesNoActive = turn && turn.purpose !== 'question';
  const missingVoice = typeof window !== 'undefined' && 'speechSynthesis' in window && !hasVoiceFor(lang);

  return (
    <div className="max-w-6xl mx-auto px-0 sm:px-5 sm:py-4 lg:grid lg:grid-cols-[1fr_400px_1fr] lg:gap-8 items-start">
    <TrySaying lang={lang} />
    <div className="max-w-[400px] mx-auto w-full sm:rounded-[44px] sm:border-[10px] sm:border-brand-900 sm:shadow-[0_40px_80px_-30px_rgba(15,31,23,0.5)] overflow-hidden chat-wall flex flex-col h-[calc(100dvh-128px)] sm:h-[min(760px,calc(100dvh-110px))] min-h-[520px]">
      {/* WhatsApp-style header */}
      <div className="bg-brand-700 text-[#fffdf7] px-4 pt-4 pb-3 flex items-center gap-3">
        <Logo light compact />
        <div className="mr-auto leading-tight">
          <div className={lang === 'hi' ? 'hi text-[17px]' : 'font-display text-xl'}>{t.title}</div>
          <div className="text-xs text-brand-200 flex items-center gap-1.5">
            {busy !== 'idle' && <span className="wave text-honey-300 scale-[0.6] -ml-1"><span /><span /><span /><span /></span>}
            {busy === 'listening' ? t.listening : busy === 'speaking' ? t.speaking : t.online}
          </div>
        </div>
        <div className="flex bg-white/10 rounded-full p-0.5 text-xs" role="group" aria-label="Language">
          {(['hi', 'en'] as Lang[]).map((l) => (
            <button key={l} onClick={() => setState((s) => ({ ...s, prescription: { ...s.prescription, language: l } }))} className={`px-2.5 py-1 rounded-full transition ${lang === l ? 'bg-honey-100 text-brand-800' : 'text-brand-100'}`}>
              {l === 'hi' ? 'हिंदी' : 'EN'}
            </button>
          ))}
        </div>
      </div>

      {/* Today's medicines */}
      {approved && (
        <TodayStrip
          lang={lang}
          slots={slots.map((sl) => {
            const rec = state.doses.find((d) => d.key === slotKey(today, sl));
            return { timing: sl, count: medsAt(rx, sl).length, status: rec ? rec.status : 'pending' };
          })}
        />
      )}

      {/* Chat */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2" aria-live="polite">
        {!approved && <div className="mx-auto max-w-xs text-center text-sm bg-honey-50 text-honey-800 rounded-2xl px-4 py-3 border border-honey-200">{t.waiting}</div>}
        {missingVoice && (
          <div className="mx-auto max-w-xs text-center text-xs bg-honey-50 text-honey-800 ring-1 ring-honey-200 rounded-2xl px-3 py-2">
            {t.noVoice}
            <span className="block mt-1 text-honey-700/80">No Hindi voice on this device: reading Hindi in Roman letters. For a natural voice, add a Sarvam key or use Microsoft Edge.</span>
          </div>
        )}
        {!canListen() && <div className="mx-auto max-w-xs text-center text-xs bg-card/80 text-slate-600 rounded-2xl px-3 py-2">{t.noMic}</div>}
        {state.chat.map((m) => {
          const time = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const playing = playingId === m.id;
          if (m.from === 'app' && m.kind === 'prescription' && approved) {
            return (
              <div key={m.id} className="flex flex-col items-start gap-1">
                <PrescriptionCard rx={rx} lang={m.lang} playing={playing} onPlay={() => (playing ? stopAll() : !state.understood && !turn && busy === 'idle' ? playPrescription() : replay(m))} />
                <span className="text-[10px] text-slate-400 pl-2">{time}</span>
              </div>
            );
          }
          if (m.from === 'app' && m.kind === 'reminder' && m.timing) {
            return (
              <div key={m.id} className="flex flex-col items-start gap-1">
                <ReminderCard rx={rx} timing={m.timing} lang={m.lang} playing={playing} onPlay={() => replay(m)} />
                <span className="text-[10px] text-slate-400 pl-2">{time}</span>
              </div>
            );
          }
          return (
            <div key={m.id} className={`flex ${m.from === 'patient' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-[20px] px-3.5 py-2.5 shadow-[0_1px_0_rgba(15,31,23,0.06)] text-[16px] leading-relaxed ${m.lang === 'hi' ? 'font-[Mukta]' : ''} ${
                  m.from === 'patient'
                    ? 'bg-brand-100 text-brand-900 rounded-br-md'
                    : m.kind === 'escalation'
                      ? 'bg-honey-50 ring-1 ring-honey-200 rounded-bl-md'
                      : 'bg-card rounded-bl-md'
                } ${playing ? 'ring-2 ring-honey-300' : ''}`}
              >
                <div className="flex gap-2.5 items-start">
                  {m.from === 'app' && (
                    <button
                      onClick={() => replay(m)}
                      className={`mt-0.5 w-7 h-7 shrink-0 rounded-full grid place-items-center transition ${playing ? 'bg-honey-400 text-honey-900' : 'bg-brand-700 text-honey-100 hover:bg-brand-800'}`}
                      aria-label={playing ? 'Stop' : 'Play message'}
                    >
                      {playing ? <span className="wave scale-[0.45]"><span /><span /><span /></span> : <Icon name="play" className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <span>{m.text}</span>
                </div>
                <div className="text-[10px] text-slate-400 text-right mt-0.5">{time}</div>
              </div>
            </div>
          );
        })}
        {busy === 'listening' && (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-[20px] px-3.5 py-2.5 bg-brand-100/70 text-brand-600 italic flex items-center gap-2">
              <span className="wave text-honey-500"><span /><span /><span /><span /></span>
              {interim || t.listening}
            </div>
          </div>
        )}
        <div ref={chatEnd} />
      </div>

      {/* Action area */}
      <div className="bg-card/90 backdrop-blur border-t border-brand-900/5 p-3.5 space-y-2.5">
        {caption && <Caption parts={caption.parts} index={caption.index} lang={lang} onStop={stopAll} />}
        {approved && !state.understood && lastRxMsg && !turn && busy === 'idle' && (
          <button onClick={playPrescription} className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-full bg-brand-700 text-[#fffdf7] text-lg hover:bg-brand-800 transition">
            <Icon name="play" /> {t.listen}
          </button>
        )}

        {reminder && turn?.purpose !== 'dose' && busy === 'idle' && (
          <button onClick={() => playReminder(reminder.date, reminder.timing)} className="w-full py-2.5 rounded-full border border-honey-300 bg-honey-50 text-honey-800 text-sm flex items-center justify-center gap-2">
            <Icon name="clock" className="w-4 h-4" /> {t.later} · {TIMING_TEXT[reminder.timing][lang]} {t.reminderFor}
          </button>
        )}

        {yesNoActive && (
          <div className={`grid gap-2 ${bigButtons ? 'grid-cols-1' : 'grid-cols-3'}`}>
            <button onClick={() => tap('confirm')} className={`rounded-full bg-brand-700 text-[#fffdf7] flex items-center justify-center gap-2 transition hover:bg-brand-800 ${bigButtons ? 'py-4 text-xl' : 'py-2.5 text-sm'}`}>
              <Icon name="check" /> {turn?.purpose === 'dose' ? t.yesTaken : t.yes}
            </button>
            <button onClick={() => tap('deny')} className={`rounded-full bg-slate-200/80 text-brand-900 flex items-center justify-center gap-2 transition hover:bg-slate-200 ${bigButtons ? 'py-4 text-xl' : 'py-2.5 text-sm'}`}>
              <Icon name="x" /> {t.no}
            </button>
            <button onClick={() => tap('repeat')} className={`rounded-full bg-card border border-brand-900/10 flex items-center justify-center gap-2 transition hover:bg-paper ${bigButtons ? 'py-4 text-xl' : 'py-2.5 text-sm'}`}>
              <Icon name="refresh" /> {t.again}
            </button>
          </div>
        )}

        {showType && (
          <div className="flex gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitTyped()}
              placeholder={t.type}
              className="flex-1 rounded-full border border-brand-900/10 bg-paper/70 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-honey-300"
            />
            <button onClick={submitTyped} className="px-4 rounded-full bg-brand-700 text-[#fffdf7] text-sm">{t.send}</button>
          </div>
        )}

        <div className="flex items-center gap-2">
          {approved && (
            <button onClick={simulateNextDose} disabled={busy !== 'idle'} className="flex-1 py-2.5 rounded-full border border-brand-900/10 text-xs text-slate-700 hover:bg-paper transition disabled:opacity-50">
              {t.nextDose}
            </button>
          )}
          {approved && !nextPendingSlot(state) && (
            <button onClick={() => setState((s) => ({ ...s, dayOffset: s.dayOffset + 1 }))} className="py-2.5 px-3 rounded-full border border-brand-900/10 text-xs text-slate-700 hover:bg-paper transition">
              {t.nextDay}
            </button>
          )}
          <button onClick={() => setShowType((v) => !v)} className="w-10 h-10 rounded-full border border-brand-900/10 grid place-items-center text-slate-600 hover:bg-paper transition" aria-label={t.type} title={t.type}>
            <Icon name="keyboard" className="w-4 h-4" />
          </button>
          {busy !== 'idle' ? (
            <button onClick={stopAll} className={`w-16 h-16 rounded-full bg-honey-400 text-honey-900 grid place-items-center ${busy === 'listening' ? 'listening' : ''}`} aria-label={t.stop}>
              <Icon name={busy === 'listening' ? 'mic' : 'stop'} className="w-7 h-7" />
            </button>
          ) : (
            <button onClick={askQuestion} disabled={!approved} className="w-16 h-16 rounded-full bg-brand-700 text-honey-200 grid place-items-center hover:bg-brand-800 transition disabled:bg-slate-300 disabled:text-slate-500" aria-label={t.ask} title={t.ask}>
              <Icon name="mic" className="w-7 h-7" />
            </button>
          )}
        </div>
        {approved && busy === 'idle' && !yesNoActive && <p className="text-center text-xs text-slate-500">{t.ask}</p>}
        {approved && turn?.purpose === 'dose' && <p className="text-center text-xs text-slate-500">{medsAt(rx, turn.timing).map((m) => medNickname(m, lang)).join(', ')}</p>}
      </div>
    </div>
    <DemoNotes lang={lang} />
    </div>
  );
}

const TRY: Record<Lang, { when: string; say: string }[]> = {
  hi: [
    { when: 'After the prescription plays', say: 'हाँ, समझ गई  ·  फिर से' },
    { when: 'At a dose reminder', say: 'हाँ, ले ली  ·  अभी नहीं' },
    { when: 'Ask with the mic', say: 'शुगर वाली गोली खाली पेट ले लूं?' },
    { when: 'A misheard name', say: 'matform kab leni hai' },
    { when: 'Something urgent', say: 'सीने में दर्द हो रहा है' },
    { when: 'Not in the prescription', say: 'दूध के साथ ले सकती हूं?' },
  ],
  en: [
    { when: 'After the prescription plays', say: 'yes  ·  again' },
    { when: 'At a dose reminder', say: 'yes, taken  ·  not yet' },
    { when: 'Ask with the mic', say: 'sugar tablet empty stomach?' },
    { when: 'A misheard name', say: 'matform when' },
    { when: 'Something urgent', say: 'I have chest pain' },
    { when: 'Not in the prescription', say: 'can I take it with milk?' },
  ],
};

function TrySaying({ lang }: { lang: Lang }) {
  return (
    <aside className="hidden lg:block sticky top-24 pt-6">
      <p className="text-xs uppercase tracking-wide text-honey-700">Try saying</p>
      <h2 className="font-display text-3xl mt-2 leading-tight">Talk to it like you'd talk to family.</h2>
      <ul className="mt-6 space-y-3">
        {TRY[lang].map((x) => (
          <li key={x.when} className="card !rounded-2xl px-4 py-3">
            <p className="text-xs text-slate-500">{x.when}</p>
            <p className={`mt-0.5 text-brand-800 ${lang === 'hi' ? 'hi text-lg' : ''}`}>"{x.say}"</p>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function DemoNotes({ lang }: { lang: Lang }) {
  return (
    <aside className="hidden lg:block sticky top-24 pt-6">
      <p className="text-xs uppercase tracking-wide text-honey-700">{lang === 'hi' ? 'Demo tips' : 'Demo tips'}</p>
      <h2 className="font-display text-3xl mt-2 leading-tight">Noise is welcome.</h2>
      <p className="text-slate-600 mt-3 leading-relaxed text-sm">
        Turn on a TV or speak softly. If it can't hear you, it asks once more, then shows big buttons. Nothing is saved
        until it repeats back what it understood.
      </p>
      <div className="card !rounded-2xl p-4 mt-5 text-sm space-y-2">
        <p className="flex gap-2"><span className="text-honey-600">●</span> Works best in Chrome, on Android or desktop.</p>
        <p className="flex gap-2"><span className="text-honey-600">●</span> Open the Family tab in another window to watch it update live.</p>
        <p className="flex gap-2"><span className="text-honey-600">●</span> The keyboard button lets you type instead of speaking.</p>
      </div>
    </aside>
  );
}
