import { useState } from 'react';
import {
  ArrowRight, AudioLines, BellRing, Check, CircleAlert, Ear, HeartHandshake, Languages, MessageCircleQuestion, Mic, Phone,
  ShieldCheck, Smartphone, Stethoscope, Volume2, WifiOff,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { seedPrescription } from '../data/seed';
import { cancelSpeech, speak } from '../lib/speech';
import { prescriptionScript } from '../lib/speak-text';

const go = (hash: string) => () => {
  window.location.hash = hash;
  window.scrollTo({ top: 0 });
};

function Bubble({ from, children, delay = '' }: { from: 'app' | 'me'; children: React.ReactNode; delay?: string }) {
  return (
    <div className={`flex ${from === 'me' ? 'justify-end' : 'justify-start'} ${delay}`}>
      <div
        className={`max-w-[86%] px-3.5 py-2.5 text-[13.5px] leading-snug shadow-[0_1px_0_rgba(0,0,0,0.04)] ${
          from === 'me' ? 'bg-brand-100 text-brand-900 rounded-2xl rounded-br-md' : 'bg-card text-brand-900 rounded-2xl rounded-bl-md'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function PhoneMock() {
  return (
    <div className="relative mx-auto w-[300px] sm:w-[320px]">
      <div className="rounded-[44px] bg-brand-900 p-2.5 shadow-[0_40px_80px_-30px_rgba(15,31,23,0.55)]">
        <div className="rounded-[36px] overflow-hidden chat-wall">
          <div className="bg-brand-700 text-[#fffdf7] px-4 pt-5 pb-3 flex items-center gap-2.5">
            <Logo light compact />
            <div className="leading-tight">
              <div className="hi text-[15px]">दवा दोस्त</div>
              <div className="text-[11px] text-brand-200">बोल रहा हूं…</div>
            </div>
            <span className="ml-auto wave text-honey-300 scale-75"><span /><span /><span /><span /><span /></span>
          </div>
          <div className="px-3 py-4 space-y-2.5 h-[372px]">
            <Bubble from="app">
              <span className="font-[Mukta]">नमस्ते Ramvati जी। <b className="font-normal text-brand-600">छोटी सफ़ेद गोली</b>, बीपी के लिए। रोज़ सुबह, खाने के बाद, 30 दिन तक।</span>
            </Bubble>
            <Bubble from="me" delay="rise-2"><span className="font-[Mukta]">हाँ, समझ गई</span></Bubble>
            <Bubble from="app" delay="rise-2">
              <span className="font-[Mukta]">सुबह की दवाई का समय हो गया है। ले ली?</span>
            </Bubble>
            <Bubble from="me" delay="rise-3">
              <span className="inline-flex items-center gap-1.5"><AudioLines className="w-3.5 h-3.5 text-brand-500" /> <span className="font-[Mukta]">हाँ, ले ली</span></span>
            </Bubble>
            <Bubble from="app" delay="rise-3">
              <span className="font-[Mukta]">बहुत अच्छा, मैंने लिख लिया।</span>
            </Bubble>
          </div>
          <div className="bg-card/90 px-4 py-3 flex items-center gap-3">
            <div className="flex-1 h-10 rounded-full bg-slate-100 text-slate-500 text-xs grid place-items-center hi">सवाल पूछने के लिए दबाइए</div>
            <div className="w-12 h-12 rounded-full bg-brand-700 text-honey-200 grid place-items-center listening"><Mic className="w-5 h-5" /></div>
          </div>
        </div>
      </div>
      {/* floating chips */}
      <div className="hidden sm:flex absolute -left-24 top-[282px] float card !rounded-2xl px-3.5 py-2.5 items-center gap-2 text-sm">
        <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 grid place-items-center"><Check className="w-4 h-4" /></span>
        <span>Dose recorded<span className="block text-xs text-slate-500">by voice · 8:42 am</span></span>
      </div>
      <div className="hidden sm:flex absolute -right-32 bottom-24 float-delay card !rounded-2xl px-3.5 py-2.5 items-center gap-2 text-sm">
        <span className="w-7 h-7 rounded-full bg-red-100 text-red-700 grid place-items-center"><CircleAlert className="w-4 h-4" /></span>
        <span>Chest pain mentioned<span className="block text-xs text-slate-500">Doctor and son notified</span></span>
      </div>
    </div>
  );
}

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs tracking-wide uppercase ${dark ? 'bg-white/10 text-honey-200' : 'bg-brand-700/[0.06] text-brand-600'}`}>
      {children}
    </span>
  );
}

export function Landing() {
  const [playing, setPlaying] = useState(false);

  const hear = async () => {
    if (playing) {
      cancelSpeech();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await speak(prescriptionScript({ ...seedPrescription(), status: 'approved' }, 'hi'), 'hi');
    setPlaying(false);
  };

  return (
    <div className="text-brand-900">
      {/* Nav */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-paper/75 border-b border-brand-900/5">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center gap-6">
          <a href="#home" aria-label="Dawa Dost home"><Logo /></a>
          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-600 ml-4">
            <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }} className="hover:text-brand-900">How it works</a>
            <a href="#voice" onClick={(e) => { e.preventDefault(); document.getElementById('voice')?.scrollIntoView({ behavior: 'smooth' }); }} className="hover:text-brand-900">Voice</a>
            <a href="#safety" onClick={(e) => { e.preventDefault(); document.getElementById('safety')?.scrollIntoView({ behavior: 'smooth' }); }} className="hover:text-brand-900">Safety</a>
          </nav>
          <button onClick={go('doctor')} className="ml-auto inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-brand-700 text-[#fffdf7] pl-4 pr-3 py-2 text-sm hover:bg-brand-800 transition">
            <span className="sm:hidden">Demo</span><span className="hidden sm:inline">Open the demo</span> <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero */}
      <section className="px-3 sm:px-5 pt-4">
        <div className="grainient max-w-7xl mx-auto rounded-[36px] overflow-hidden">
          <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-14 sm:pt-20 pb-16 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
            <div>
              <div className="rise"><Eyebrow><Stethoscope className="w-3.5 h-3.5" /> Built for Bharat · Healthcare access</Eyebrow></div>
              <h1 className="rise font-display text-[56px] leading-[0.98] sm:text-[84px] mt-6">
                Every dose,<br /><em className="text-brand-500">understood.</em>
              </h1>
              <p className="rise-2 hi text-2xl sm:text-3xl text-honey-700 mt-3">हर खुराक, समझ में।</p>
              <p className="rise-2 mt-6 text-lg text-slate-700 max-w-xl leading-relaxed">
                Dawa Dost reads the doctor's prescription aloud in the patient's own language, reminds them at every dose,
                and listens when they answer. No app to learn. Nothing to read. Just a voice they trust.
              </p>
              <div className="rise-3 mt-8 flex flex-wrap gap-3">
                <button onClick={hear} className="inline-flex items-center gap-2.5 rounded-full bg-brand-900 text-[#fffdf7] px-5 py-3 hover:bg-brand-700 transition">
                  {playing ? <span className="wave text-honey-300"><span /><span /><span /><span /></span> : <Volume2 className="w-5 h-5 text-honey-300" />}
                  {playing ? 'Playing… tap to stop' : 'Hear it in Hindi'}
                </button>
                <button onClick={go('doctor')} className="inline-flex items-center gap-2 rounded-full bg-card/80 border border-brand-900/10 px-5 py-3 hover:bg-card transition">
                  Try the live demo <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <ul className="rise-3 mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                {[
                  [Languages, 'Hindi · Hinglish · English'],
                  [Smartphone, 'Any phone, no app'],
                  [ShieldCheck, 'Doctor-approved only'],
                ].map(([I, t]) => {
                  const Ico = I as typeof Languages;
                  return <li key={t as string} className="inline-flex items-center gap-2"><Ico className="w-4 h-4 text-brand-400" />{t as string}</li>;
                })}
              </ul>
            </div>
            <PhoneMock />
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="max-w-6xl mx-auto px-5 py-24">
        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-12 items-end">
          <div>
            <Eyebrow>The problem</Eyebrow>
            <h2 className="font-display text-4xl sm:text-5xl leading-[1.05] mt-5">
              A prescription only works <em className="text-brand-500">if it's understood.</em>
            </h2>
          </div>
          <p className="text-lg text-slate-600 leading-relaxed">
            Patients leave the clinic with a slip they can't read: the handwriting, the English, or because they never learned to read.
            So they guess. They mix up tablets, skip doses when they feel fine, and stop early. AI scribes now help doctors write faster.
            Nobody helps the patient once they walk out of the door.
          </p>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 mt-12">
          {[
            { n: '220M', l: 'Indians live with high blood pressure', s: 'WHO India' },
            { n: '12%', l: 'of them have it under control', s: 'WHO India' },
            { n: '18 crore', l: 'Indians struggle to read even in their own language', s: 'ThePrint, 2026' },
          ].map((s) => (
            <div key={s.n} className="card p-7">
              <div className="font-display text-6xl text-brand-700">{s.n}</div>
              <p className="mt-3 text-slate-700">{s.l}</p>
              <p className="mt-4 text-xs text-slate-400">Source: {s.s}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="max-w-6xl mx-auto px-5 pb-24 scroll-mt-20">
        <Eyebrow>How it works</Eyebrow>
        <h2 className="font-display text-4xl sm:text-5xl leading-[1.05] mt-5 max-w-2xl">Three people, one clear prescription.</h2>
        <div className="grid md:grid-cols-3 gap-4 mt-12">
          {[
            {
              i: Stethoscope, k: '01', t: 'The doctor approves', who: 'Doctor',
              d: 'Dictate or type as usual. Fixed safety rules check doses and combinations. Nothing reaches the patient until the doctor approves.',
            },
            {
              i: Ear, k: '02', t: 'The patient listens', who: 'Patient',
              d: 'A warm voice explains each tablet by colour, purpose and time, in their own language. A reminder at every dose: "haan, le li" is all it takes.',
            },
            {
              i: HeartHandshake, k: '03', t: 'The family knows', who: 'Caregiver',
              d: 'A son in another city sees which doses were taken, which were missed, and gets an alert if something sounds wrong.',
            },
          ].map((s) => (
            <div key={s.k} className="card p-7 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="w-11 h-11 rounded-2xl bg-honey-100 text-honey-700 grid place-items-center"><s.i className="w-5 h-5" /></span>
                <span className="font-display text-3xl text-slate-300">{s.k}</span>
              </div>
              <h3 className="font-display text-3xl mt-6">{s.t}</h3>
              <p className="text-slate-600 mt-3 leading-relaxed flex-1">{s.d}</p>
              <button onClick={go(s.who.toLowerCase())} className="mt-6 self-start text-sm text-brand-600 inline-flex items-center gap-1.5 hover:gap-2.5 transition-all">
                Open the {s.who.toLowerCase()} view <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Voice that forgives */}
      <section id="voice" className="px-3 sm:px-5 scroll-mt-20">
        <div className="max-w-7xl mx-auto rounded-[36px] bg-honey-50 border border-honey-200/60 px-6 sm:px-10 py-20">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-[1fr_1.1fr] gap-14 items-center">
            <div>
              <Eyebrow>A voice that forgives</Eyebrow>
              <h2 className="font-display text-4xl sm:text-5xl leading-[1.05] mt-5">
                Built for real homes, <em className="text-honey-700">not quiet labs.</em>
              </h2>
              <p className="text-lg text-slate-600 mt-5 leading-relaxed">
                A TV in the background. A Bhojpuri accent. Hindi and English in one breath. Dawa Dost is patient with all of it,
                and never guesses when it isn't sure.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { i: WifiOff, t: 'Noise or silence', d: 'Asks once more, gently. Then shows three big buttons.' },
                { i: Languages, t: 'Mixed languages', d: '"haan", "हाँ जी", "ok", "le li": all mean yes, in either script.' },
                { i: MessageCircleQuestion, t: 'Misheard names', d: 'Only matches this patient\'s medicines, and asks back when unsure.' },
                { i: BellRing, t: 'Risky questions', d: 'Stopping a medicine or chest pain? Never answered. Doctor alerted.' },
              ].map((c) => (
                <div key={c.t} className="rounded-3xl bg-card p-5 border border-honey-200/70">
                  <c.i className="w-5 h-5 text-honey-600" />
                  <p className="font-medium mt-3">{c.t}</p>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{c.d}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Safety */}
      <section id="safety" className="px-3 sm:px-5 py-24 scroll-mt-20">
        <div className="grainient-dark max-w-7xl mx-auto rounded-[36px] overflow-hidden text-[#fffdf7] px-6 sm:px-10 py-20">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-14">
            <div>
              <Eyebrow dark><ShieldCheck className="w-3.5 h-3.5" /> Safety</Eyebrow>
              <h2 className="font-display text-4xl sm:text-6xl leading-[1.02] mt-5">
                Rules, <em className="text-honey-300">not guesses.</em>
              </h2>
              <p className="text-lg text-brand-100/80 mt-5 leading-relaxed max-w-lg">
                In medicine, a confident wrong answer is worse than no answer. So the AI only listens. Everything Dawa Dost says
                comes from the prescription the doctor approved, through fixed rules we test on every change.
              </p>
            </div>
            <ul className="space-y-3 self-center">
              {[
                'Nothing reaches the patient until the doctor approves it',
                'Dose limits, missing fields and risky combinations block approval',
                'Answers only what is in the prescription: when, how long, how many, before or after food',
                'Anything else goes to the doctor; symptoms are flagged urgent',
                'Every spoken sentence comes from a fixed template, so nothing is invented',
              ].map((t) => (
                <li key={t} className="flex gap-3 rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5">
                  <Check className="w-5 h-5 text-honey-300 shrink-0 mt-0.5" />
                  <span className="text-brand-50/90">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="max-w-4xl mx-auto px-5 pb-24 text-center">
        <p className="hi text-honey-700 text-xl">"अगर आप सुन सकते हैं, तो आप सही दवाई ले सकते हैं।"</p>
        <h2 className="font-display text-5xl sm:text-6xl leading-[1.02] mt-4">If you can listen to a voice note, you can take your medicine right.</h2>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <button onClick={go('patient')} className="inline-flex items-center gap-2 rounded-full bg-brand-700 text-[#fffdf7] px-6 py-3.5 hover:bg-brand-800 transition">
            <Phone className="w-4 h-4 text-honey-300" /> See the patient's phone
          </button>
          <button onClick={go('doctor')} className="inline-flex items-center gap-2 rounded-full border border-brand-900/15 px-6 py-3.5 hover:bg-card transition">
            Start as the doctor <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <footer className="border-t border-brand-900/5">
        <div className="max-w-6xl mx-auto px-5 py-10 flex flex-col sm:flex-row gap-6 sm:items-center justify-between text-sm text-slate-500">
          <Logo />
          <p className="max-w-xl">
            A prototype for Build for Bharat. Not a medical device: medicine data is simplified for the demo.
            Stats: WHO India (hypertension); ThePrint (low literacy).
          </p>
        </div>
      </footer>
    </div>
  );
}
