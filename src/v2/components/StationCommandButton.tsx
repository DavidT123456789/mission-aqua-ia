import React, { useEffect, useRef } from 'react';

export type StationCommandTone = 'cyan' | 'amber' | 'sky' | 'emerald';

interface StationCommandButtonProps {
  label: string;
  sublabel?: string;
  metaBadge?: string;
  tone: StationCommandTone;
  icon?: React.ReactNode;
  disabled?: boolean;
  isError?: boolean;
  showEnterKey?: boolean;
  hotkeyEnter?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  StationCommandTone,
  {
    button: string;
    led: string;
    badge: string;
  }
> = {
  cyan: {
    button:
      'bg-cyan-500/18 hover:bg-cyan-500/26 border-cyan-400/45 hover:border-cyan-300/70 text-cyan-50 active:scale-[0.99]',
    led: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]',
    badge: 'bg-slate-950/60 border-white/12 text-cyan-200',
  },
  amber: {
    button:
      'bg-amber-500/18 hover:bg-amber-500/26 border-amber-400/45 hover:border-amber-300/70 text-amber-50 active:scale-[0.99]',
    led: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]',
    badge: 'bg-slate-950/60 border-white/12 text-amber-200',
  },
  sky: {
    button:
      'bg-sky-500/18 hover:bg-sky-500/26 border-sky-400/45 hover:border-sky-300/70 text-sky-50 active:scale-[0.99]',
    led: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]',
    badge: 'bg-slate-950/60 border-white/12 text-sky-200',
  },
  emerald: {
    button:
      'bg-emerald-500/22 hover:bg-emerald-500/32 border-emerald-400/55 hover:border-emerald-300/80 text-emerald-50 shadow-[0_0_20px_rgba(16,185,129,0.16)] active:scale-[0.99]',
    led: 'bg-emerald-400 shadow-[0_0_9px_rgba(52,211,153,0.9)] animate-pulse',
    badge: 'bg-slate-950/60 border-white/12 text-emerald-200',
  },
};

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);

export default function StationCommandButton({
  label,
  sublabel,
  metaBadge,
  tone,
  icon,
  disabled = false,
  isError = false,
  showEnterKey = false,
  hotkeyEnter = false,
  type = 'button',
  onClick,
  className = '',
}: StationCommandButtonProps) {
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  const isActive = !disabled && !isError;

  useEffect(() => {
    if (!hotkeyEnter || !isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== 'Enter' ||
        e.repeat ||
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (INTERACTIVE_TAGS.has(activeEl.tagName) || activeEl.isContentEditable)
      ) {
        return;
      }

      const openModals = document.querySelectorAll('[role="dialog"][aria-modal="true"]').length;
      if (openModals > 1) {
        return;
      }

      e.preventDefault();
      onClickRef.current?.();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hotkeyEnter, isActive]);

  const toneStyle = TONE_STYLES[tone];

  const surfaceClass = isError
    ? 'bg-rose-950/70 border-rose-400/60 text-rose-100 animate-shake'
    : disabled
    ? 'bg-slate-900/60 border-white/[0.08] text-slate-500 cursor-not-allowed'
    : toneStyle.button;

  const ledClass = isError
    ? 'bg-rose-400'
    : disabled
    ? 'bg-slate-600'
    : toneStyle.led;

  const badgeClass = isError
    ? 'bg-rose-950/80 border-rose-400/35 text-rose-200'
    : disabled
    ? 'bg-slate-950/50 border-white/[0.06] text-slate-500'
    : toneStyle.badge;

  return (
    <button
      type={type}
      disabled={disabled || isError}
      onClick={onClick}
      className={`w-full rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 border font-mono text-left flex items-center justify-between gap-3 transition-all duration-150 relative overflow-hidden ${surfaceClass} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />

      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`w-2 h-2 rounded-full shrink-0 transition-colors ${ledClass}`} aria-hidden="true" />
        <div className="min-w-0 flex flex-col">
          <span className="text-xs sm:text-[13px] font-bold uppercase tracking-[0.07em] truncate leading-tight">
            {label}
          </span>
          {sublabel && (
            <span className="text-[11px] font-sans font-medium opacity-80 truncate leading-snug mt-0.5">
              {sublabel}
            </span>
          )}
        </div>
      </div>

      {(metaBadge || icon || (showEnterKey && isActive)) && (
        <div className="flex items-center gap-2 shrink-0">
          {metaBadge && (
            <span
              className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums shrink-0 ${badgeClass}`}
            >
              {metaBadge}
            </span>
          )}
          {icon}
          {showEnterKey && isActive && (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-slate-950/60 border border-white/15 text-[10px] font-mono text-white/75 shrink-0"
            >
              ↵
            </kbd>
          )}
        </div>
      )}
    </button>
  );
}
