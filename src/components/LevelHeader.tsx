import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { LEVEL_NAMES, getActForLevel, type ActId } from '../constants';

interface LevelHeaderProps {
  level: number;
  icon: LucideIcon;
  rightSlot?: React.ReactNode;
  compact?: boolean;
}

const ACT_THEMES: Record<ActId, { iconClass: string; kickerClass: string }> = {
  1: {
    iconClass: 'text-cyan-300/90',
    kickerClass: 'text-cyan-300/90',
  },
  2: {
    iconClass: 'text-cyan-300/90',
    kickerClass: 'text-cyan-300/90',
  },
  3: {
    iconClass: 'text-cyan-300/90',
    kickerClass: 'text-cyan-300/90',
  },
  4: {
    iconClass: 'text-emerald-300/90',
    kickerClass: 'text-emerald-300/90',
  },
};

export default function LevelHeader({
  level,
  icon: Icon,
  rightSlot,
  compact = false,
}: LevelHeaderProps) {
  const act = getActForLevel(level);
  const isFinalLab = level === 13;
  const theme = isFinalLab
    ? {
        iconClass: 'text-emerald-300',
        kickerClass: 'text-emerald-300',
      }
    : ACT_THEMES[act?.id ?? 2];

  const title = LEVEL_NAMES[level] || `Mission ${level}`;

  return (
    <div
      className={`${
        rightSlot ? 'flex' : 'flex md:hidden'
      } flex-wrap items-center justify-between md:justify-end gap-x-3 gap-y-1 px-0.5 ${
        compact ? 'mb-2 sm:mb-2.5' : 'mb-2.5 sm:mb-3'
      }`}
    >
      <div className="flex md:hidden items-center gap-2 min-w-0">
        <Icon
          className={`w-4 h-4 shrink-0 ${theme.iconClass}`}
          aria-hidden="true"
        />
        <h2 className="font-sans font-bold text-lg text-white tracking-tight leading-tight">
          {title}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 shrink-0 ml-auto">
        {act && (
          <div className="flex md:hidden items-center gap-1.5 font-mono text-[10px] text-slate-400/85">
            <span className={`sm:hidden font-bold ${theme.kickerClass}`}>
              N{level}
            </span>
            <span className="sm:hidden text-slate-600" aria-hidden="true">·</span>
            <span className={`font-semibold uppercase tracking-[0.14em] ${theme.kickerClass}`}>
              {act.label}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="tracking-normal">
              {isFinalLab ? 'Final' : act.title}
            </span>
          </div>
        )}

        {rightSlot && (
          <div className="flex items-center gap-2 shrink-0">
            {rightSlot}
          </div>
        )}
      </div>
    </div>
  );
}
