import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronsRight, Check } from 'lucide-react';

interface HydraulicLeverProps {
  label: string;
  disabled?: boolean;
  isError?: boolean;
  isLocked?: boolean;
  onTrigger: () => void;
  hotkeyEnter?: boolean;
}

const INTERACTIVE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);
const HANDLE_WIDTH_PX = 48;
const TRACK_PADDING_PX = 6;

export default function HydraulicLever({
  label,
  disabled = false,
  isError = false,
  isLocked = false,
  onTrigger,
  hotkeyEnter = false,
}: HydraulicLeverProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const onTriggerRef = useRef(onTrigger);
  onTriggerRef.current = onTrigger;

  const [progress, setProgress] = useState(isLocked ? 1 : 0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartXRef = useRef(0);
  const dragMovedRef = useRef(false);
  const triggeredDuringDragRef = useRef(false);
  const reboundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearReboundTimer = useCallback(() => {
    if (reboundTimerRef.current) {
      clearTimeout(reboundTimerRef.current);
      reboundTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearReboundTimer();
  }, [clearReboundTimer]);

  useEffect(() => {
    if (isLocked) {
      clearReboundTimer();
      setIsDragging(false);
      setProgress(1);
    }
  }, [isLocked, clearReboundTimer]);

  const scheduleReboundIfUnlocked = useCallback(() => {
    clearReboundTimer();
    reboundTimerRef.current = setTimeout(() => {
      reboundTimerRef.current = null;
      setProgress((prev) => (isLocked ? prev : 0));
    }, 460);
  }, [clearReboundTimer, isLocked]);

  useEffect(() => {
    if (isError && !isLocked) {
      scheduleReboundIfUnlocked();
    }
  }, [isError, isLocked, scheduleReboundIfUnlocked]);

  const engage = useCallback(() => {
    if (disabled && !isLocked) return;
    setIsDragging(false);
    setProgress(1);
    onTriggerRef.current();
    if (!isLocked) {
      scheduleReboundIfUnlocked();
    }
  }, [disabled, isLocked, scheduleReboundIfUnlocked]);

  useEffect(() => {
    if (!hotkeyEnter || disabled || isError || isLocked) return;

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
      engage();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hotkeyEnter, disabled, isError, isLocked, engage]);

  const getMaxTravel = () => {
    const trackWidth = trackRef.current?.clientWidth ?? 240;
    return Math.max(1, trackWidth - HANDLE_WIDTH_PX - TRACK_PADDING_PX * 2);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled && !isLocked) return;
    if (isLocked) {
      onTriggerRef.current();
      return;
    }
    if (isError) return;

    clearReboundTimer();
    dragStartXRef.current = e.clientX;
    dragMovedRef.current = false;
    triggeredDuringDragRef.current = false;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || isLocked || triggeredDuringDragRef.current) return;

    const deltaX = e.clientX - dragStartXRef.current;
    if (Math.abs(deltaX) >= 6) {
      dragMovedRef.current = true;
    }
    const maxTravel = getMaxTravel();
    const nextProgress = Math.max(0, Math.min(1, deltaX / maxTravel));
    setProgress(nextProgress);

    if (nextProgress >= 0.9) {
      triggeredDuringDragRef.current = true;
      engage();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    setIsDragging(false);

    if (triggeredDuringDragRef.current) {
      return;
    }

    if (!dragMovedRef.current) {
      // Simple click anywhere on the rail engages immediately
      engage();
      return;
    }

    const deltaX = e.clientX - dragStartXRef.current;
    const ratio = deltaX / getMaxTravel();
    if (ratio >= 0.55) {
      engage();
    } else {
      setProgress(0);
    }
  };

  const handlePointerCancel = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (!isLocked) {
      setProgress(0);
    }
  };

  const handleKeyDownLocal = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled && !isLocked) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (isLocked) {
        onTriggerRef.current();
      } else if (!isError) {
        engage();
      }
    }
  };

  const effectiveProgress = isLocked ? 1 : progress;

  const trackBorder = isLocked
    ? 'border-emerald-400/55 shadow-[inset_0_2px_8px_rgba(0,0,0,0.6),0_0_18px_rgba(16,185,129,0.2)]'
    : isError
    ? 'border-rose-400/60 animate-shake'
    : disabled
    ? 'border-white/[0.08]'
    : 'border-amber-400/35 hover:border-amber-300/60';

  const fillClass = isLocked
    ? 'bg-gradient-to-r from-emerald-600/45 to-emerald-500/35'
    : isError
    ? 'bg-gradient-to-r from-rose-600/45 to-rose-500/35'
    : 'bg-gradient-to-r from-amber-600/40 to-orange-500/35';

  const handleClass = isLocked
    ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-200/70 text-slate-950 shadow-[0_0_16px_rgba(52,211,153,0.55)]'
    : isError
    ? 'bg-gradient-to-b from-rose-400 to-rose-600 border-rose-200/60 text-white shadow-[0_0_14px_rgba(244,63,94,0.5)]'
    : disabled
    ? 'bg-slate-800 border-white/10 text-slate-500'
    : 'bg-gradient-to-b from-amber-400 to-amber-600 border-amber-200/65 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_14px_rgba(245,158,11,0.35)]';

  const labelClass = isLocked
    ? 'text-emerald-200'
    : isError
    ? 'text-rose-200'
    : disabled
    ? 'text-slate-500'
    : 'text-amber-100';

  const maxTravelCalc = `calc((100% - ${HANDLE_WIDTH_PX}px) * ${effectiveProgress})`;

  return (
    <div
      ref={trackRef}
      role="button"
      tabIndex={disabled && !isLocked ? -1 : 0}
      aria-disabled={disabled && !isLocked}
      aria-label={label}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDownLocal}
      className={`relative w-full h-12 rounded-xl bg-slate-950/90 border p-1.5 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)] select-none touch-none overflow-hidden transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${trackBorder} ${
        disabled && !isLocked
          ? 'cursor-not-allowed'
          : isDragging
          ? 'cursor-grabbing'
          : 'cursor-pointer'
      }`}
    >
      {/* Recessed progress rail */}
      <div
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 rounded-lg pointer-events-none ${fillClass} ${
          isDragging ? '' : 'transition-all duration-300 ease-out'
        }`}
        style={{
          width: `calc(${HANDLE_WIDTH_PX}px + (100% - ${HANDLE_WIDTH_PX + 8}px) * ${effectiveProgress})`,
          opacity: disabled && !isLocked ? 0 : Math.max(0.22, effectiveProgress),
        }}
      />

      {/* Centered rail label */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-14">
        <span className={`text-xs sm:text-[13px] font-sans font-bold tracking-wide truncate transition-colors ${labelClass}`}>
          {label}
        </span>
      </div>

      {/* Sliding mechanical handle */}
      <div className="relative w-full h-full pointer-events-none">
        <div
          className={`absolute top-0 bottom-0 left-0 w-12 rounded-lg border flex items-center justify-center gap-0.5 ${handleClass} ${
            isDragging ? '' : 'transition-[left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
          }`}
          style={{ left: maxTravelCalc }}
        >
          {/* Machined grip grooves */}
          <span className="w-[1.5px] h-3.5 rounded-full bg-current opacity-35" />
          <span className="w-[1.5px] h-3.5 rounded-full bg-current opacity-35" />
          {isLocked ? (
            <Check className="w-4 h-4 stroke-[2.75] ml-0.5" />
          ) : (
            <ChevronsRight className="w-4 h-4 stroke-[2.5] ml-0.5" />
          )}
        </div>
      </div>
    </div>
  );
}
