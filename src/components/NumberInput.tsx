import React, { useState, useEffect } from 'react';
import { Plus, Minus } from 'lucide-react';
import { soundManager } from '../utils/soundManager';

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

export default function NumberInput({ value, onChange, min = 0, max = 9999, step = 1, unit }: NumberInputProps) {
  const [draft, setDraft] = useState<string>(String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const increment = () => {
    if (value + step <= max) {
      soundManager.playClick();
      const next = value + step;
      setDraft(String(next));
      onChange(next);
    }
  };

  const decrement = () => {
    if (value - step >= min) {
      soundManager.playClick();
      const next = value - step;
      setDraft(String(next));
      onChange(next);
    }
  };

  const handleDirectInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^\d]/g, '');
    if (raw === '') {
      setDraft('');
      onChange(min);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      setDraft(String(clamped));
      onChange(clamped);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className={`relative flex items-center bg-slate-900/80 border rounded-2xl p-2 transition-all duration-200 ${
          isFocused
            ? 'border-cyan-400/60 ring-2 ring-cyan-400/20 shadow-[0_0_20px_rgba(34,211,238,0.14)]'
            : 'border-emerald-500/30 hover:border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_18px_rgba(16,185,129,0.08)]'
        }`}
      >
        <button
          type="button"
          onClick={decrement}
          disabled={value <= min}
          className="w-12 h-12 flex items-center justify-center rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/[0.06] text-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 enabled:hover:border-emerald-400/30 enabled:hover:shadow-[0_0_12px_rgba(16,185,129,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
          aria-label="Diminuer"
        >
          <Minus className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center px-4 min-w-[120px]">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={draft}
            placeholder="0"
            onFocus={(e) => {
              setIsFocused(true);
              if (value === min) {
                e.currentTarget.select();
              }
            }}
            onBlur={() => {
              setIsFocused(false);
              setDraft(String(value));
            }}
            onChange={handleDirectInput}
            aria-label={unit ? `Valeur en ${unit}` : 'Valeur numérique'}
            className="w-24 bg-transparent text-center text-4xl font-bold text-emerald-100 placeholder:text-slate-600 tabular-nums focus:outline-none"
          />
          {unit && <span className="text-xs text-emerald-400/90 font-bold tracking-widest">{unit}</span>}
        </div>

        <button
          type="button"
          onClick={increment}
          disabled={value >= max}
          className="w-12 h-12 flex items-center justify-center rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/[0.06] text-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95 enabled:hover:border-emerald-400/30 enabled:hover:shadow-[0_0_12px_rgba(16,185,129,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
          aria-label="Augmenter"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
