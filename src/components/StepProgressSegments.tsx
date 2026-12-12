import React from 'react';
import { LEVEL_NAMES } from '../constants';

interface StepProgressSegmentsProps {
  startLevel: number;
  endLevel: number;
  completedCount: number;
  activeLevel: number;
  /** True when revisiting an already stabilized room (all steps render completed) */
  forceAllDone?: boolean;
  /** 'compact' for the top HUD trigger bar, 'uniform' for fixed-width Mission Map rows */
  variant?: 'compact' | 'uniform';
}

/**
 * Shared segmented step progress indicator.
 * Distinguishes completed steps (solid emerald), active in-progress step (half-filled cyan track),
 * and upcoming steps (muted track) with identical visual grammar across HUD and Mission Map.
 */
export default function StepProgressSegments({
  startLevel,
  endLevel,
  completedCount,
  activeLevel,
  forceAllDone = false,
  variant = 'uniform',
}: StepProgressSegmentsProps) {
  const count = endLevel - startLevel + 1;
  const isCompact = variant === 'compact';

  return (
    <span
      className={
        isCompact
          ? 'flex items-center gap-1 shrink-0'
          : 'flex items-center gap-1 w-24 shrink-0'
      }
      aria-hidden={isCompact ? undefined : true}
    >
      {Array.from({ length: count }, (_, idx) => {
        const stepLevel = startLevel + idx;
        const isDone = forceAllDone || stepLevel <= completedCount;
        const isActive =
          !forceAllDone && stepLevel === activeLevel && stepLevel > completedCount;

        const title = isCompact
          ? isDone
            ? `${LEVEL_NAMES[stepLevel]} (stabilisé)`
            : isActive
            ? `${LEVEL_NAMES[stepLevel]} (en cours)`
            : 'Étape à débloquer'
          : undefined;

        const sizeClass = isCompact
          ? isActive
            ? 'w-3.5'
            : isDone
            ? 'w-2.5'
            : 'w-2'
          : 'flex-1';

        const stateClass = isActive
          ? 'bg-cyan-400/25'
          : isDone
          ? 'bg-emerald-400/80'
          : isCompact
          ? 'bg-white/15'
          : 'bg-white/[0.11]';

        return (
          <span
            key={stepLevel}
            title={title}
            className={`relative h-[3px] rounded-full overflow-hidden transition-all duration-300 ${sizeClass} ${stateClass}`}
          >
            {isActive && (
              <span className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-cyan-300" />
            )}
          </span>
        );
      })}
    </span>
  );
}
