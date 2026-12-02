import { useEffect, useState } from 'react';
import { ArrowLeft, HeartHandshake, RotateCcw, Stethoscope, UserRound } from 'lucide-react';
import { Logo } from './components/Logo';
import { resetDemo, useAppState } from './lib/store';
import { cancelSpeech, stopListening } from './lib/speech';
import { CaregiverScreen } from './screens/CaregiverScreen';
import { DoctorScreen } from './screens/DoctorScreen';
import { Landing } from './screens/Landing';
import { PatientScreen } from './screens/PatientScreen';

type Route = 'home' | 'doctor' | 'patient' | 'caregiver';
const TABS = [
  { id: 'doctor', label: 'Doctor', sub: 'डॉक्टर', icon: Stethoscope },
  { id: 'patient', label: 'Patient', sub: 'मरीज़', icon: UserRound },
  { id: 'caregiver', label: 'Family', sub: 'परिवार', icon: HeartHandshake },
] as const;

function routeFromHash(): Route {
  const h = window.location.hash.replace('#', '');
  return h === 'doctor' || h === 'patient' || h === 'caregiver' ? h : 'home';
}

export default function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  const state = useAppState();
  const pendingQs = state.queries.filter((q) => !q.reply).length;
  const alerts = state.alerts.length;

  useEffect(() => {
    const onHash = () => {
      stopListening();
      cancelSpeech();
      setRoute(routeFromHash());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route === 'home') return <Landing />;

  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-paper/80 border-b border-brand-900/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 py-3 flex flex-wrap items-center gap-3">
          <a href="#home" className="mr-auto flex items-center gap-2 group" aria-label="Back to home">
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-brand-700 transition" />
            <Logo />
          </a>
          <nav className="flex gap-1 rounded-full bg-brand-900/[0.05] p-1" aria-label="Screens">
            {TABS.map((t) => {
              const active = route === t.id;
              const badge = t.id === 'doctor' ? pendingQs : t.id === 'caregiver' ? alerts : 0;
              return (
                <a
                  key={t.id}
                  href={`#${t.id}`}
                  className={`relative px-3.5 sm:px-4 py-2 rounded-full text-sm flex items-center gap-2 transition ${
                    active ? 'bg-brand-700 text-[#fffdf7] shadow-sm' : 'text-slate-600 hover:text-brand-900'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <t.icon className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t.label}</span>
                  <span className={`hidden sm:inline hi text-xs ${active ? 'text-honey-200' : 'text-slate-400'}`}>{t.sub}</span>
                  {badge > 0 && (
                    <span className={`absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full text-[11px] grid place-items-center ring-2 ring-paper ${t.id === 'doctor' ? 'bg-red-500 text-white' : 'bg-honey-400 text-honey-900'}`}>
                      {badge}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>
          <button
            onClick={() => {
              if (confirm('Reset the demo to its starting state?')) resetDemo();
            }}
            className="text-sm text-slate-500 hover:text-brand-900 flex items-center gap-1.5 px-2"
            title="Reset demo data"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} /> <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </header>
      <main className="flex-1">
        {route === 'doctor' && <DoctorScreen />}
        {route === 'patient' && <PatientScreen />}
        {route === 'caregiver' && <CaregiverScreen />}
      </main>
      <footer className="text-center text-xs text-slate-400 py-5 px-4">
        Prototype for Build for Bharat · not a medical device · open #doctor, #patient and #caregiver in three tabs, they stay in sync.
      </footer>
    </div>
  );
}
