import React, { useEffect, useRef } from 'react';

export type StationCommandTone = 'cyan' | 'amber' | 'sky' | 'emerald';

interface StationCommandButtonProps {
  label: string;
  tone: StationCommandTone;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  isError?: boolean;
  hotkeyEnter?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
  className?: string;
  /** @deprecated Conservé pour compatibilité ; les badges/sous-libellés/raccourcis visuels sont volontairement masqués. */
  sublabel?: string;
  /** @deprecated Conservé pour compatibilité ; volontairement masqué pour éviter la redondance visuelle. */
  metaBadge?: string;
  /** @deprecated Conservé pour compatibilité ; la touche Entrée reste gérée silencieusement via hotkeyEnter. */
  showEnterKey?: boolean;
}

const TONE_STYLES: Record<StationCommandTone, string> = {
  cyan:
    'bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white border-cyan-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_rgba(6,182,212,0.24)] active:scale-[0.985]',
  sky:
    'bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white border-sky-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_rgba(56,189,248,0.24)] active:scale-[0.985]',
  amber:
    'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white border-amber-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_rgba(245,158,11,0.24)] active:scale-[0.985]',
  emerald:
    'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_6px_20px_rgba(16,185,129,0.28)] active:scale-[0.985]',
};

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);

export default function StationCommandButton({
  label,
  tone,
  icon,
  iconPosition,
  disabled = false,
  isError = false,
  hotkeyEnter = false,
  type = 'button',
  onClick,
  className = '',
}: StationCommandButtonProps) {
  const resolvedIconPosition = iconPosition ?? (tone === 'emerald' ? 'right' : 'left');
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

  const surfaceClass = isError
    ? 'bg-rose-600 text-white border-rose-300/50 animate-shake'
    : disabled
    ? 'bg-slate-900/75 text-slate-500 border-white/[0.08] cursor-not-allowed'
    : TONE_STYLES[tone];

  return (
    <button
      type={type}
      disabled={disabled || isError}
      onClick={onClick}
      className={`w-full rounded-xl px-4 py-2.5 border font-sans text-sm font-bold tracking-wide flex items-center justify-center gap-2 transition-all duration-150 relative overflow-hidden [&_svg]:shrink-0 ${surfaceClass} ${className}`.trim()}
    >
      {icon && resolvedIconPosition === 'left' && icon}
      <span className="truncate">{label}</span>
      {icon && resolvedIconPosition === 'right' && icon}
    </button>
  );
}
