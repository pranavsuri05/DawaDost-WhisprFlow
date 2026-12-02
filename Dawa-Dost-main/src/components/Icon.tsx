import {
  AlertTriangle, Check, Clock, HeartHandshake, Keyboard, Mic, Pill, Play, RefreshCw, Send, Square, Stethoscope, UserRound, X,
  type LucideIcon,
} from 'lucide-react';

type Name = 'mic' | 'play' | 'stop' | 'check' | 'x' | 'alert' | 'pill' | 'send' | 'refresh' | 'clock' | 'user' | 'stethoscope' | 'heart' | 'keyboard';

const ICONS: Record<Name, LucideIcon> = {
  mic: Mic, play: Play, stop: Square, check: Check, x: X, alert: AlertTriangle, pill: Pill, send: Send,
  refresh: RefreshCw, clock: Clock, user: UserRound, stethoscope: Stethoscope, heart: HeartHandshake, keyboard: Keyboard,
};

/** One icon family everywhere (Lucide), one stroke weight. */
export function Icon({ name, className = 'w-5 h-5' }: { name: Name; className?: string }) {
  const C = ICONS[name];
  return <C className={className} strokeWidth={1.75} aria-hidden="true" />;
}
