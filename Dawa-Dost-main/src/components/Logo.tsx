/** Wordmark: a soft two-tone capsule + serif name. */
export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill={light ? '#fff3c2' : '#1e3a26'} />
        <g transform="rotate(-35 20 20)">
          <rect x="8" y="14.5" width="24" height="11" rx="5.5" fill={light ? '#1e3a26' : '#fffdf7'} />
          <rect x="20" y="14.5" width="12" height="11" rx="5.5" fill="#f5d76a" />
        </g>
      </svg>
      {!compact && (
        <span className="leading-none whitespace-nowrap">
          <span className={`font-display text-[26px] ${light ? 'text-[#fffdf7]' : 'text-brand-900'}`}>Dawa Dost</span>
          <span className={`hi ml-1.5 text-sm hidden sm:inline ${light ? 'text-honey-200' : 'text-brand-400'}`}>दवा दोस्त</span>
        </span>
      )}
    </span>
  );
}
