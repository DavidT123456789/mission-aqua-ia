import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Check, Film, Home, Flag } from 'lucide-react';
import { LEVEL_NAMES } from '../constants';
import { ROOM_CONFIGS, ROOM_ORDER } from '../v2/data/roomRegistry';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';

export type CinematicPreviewId = 'act1-to-2' | 'act2a-to-2b' | 'act2-to-3';

interface SelectOption {
  value: string;
  label: string;
  group?: string;
  kind?: 'home' | 'interlude' | 'level' | 'outro';
  targetLevel?: number;
  cinematicId?: CinematicPreviewId;
}

interface TeacherLevelSelectProps {
  level: number;
  onSelectLevel: (level: number) => void;
  onPreviewInterlude?: (cinematicId: CinematicPreviewId) => void;
  onHoverLevel?: (targetLevel: number) => void;
}

const CINEMATIC_BY_ROOM: Partial<
  Record<string, { id: CinematicPreviewId; label: string }>
> = {
  salle2: { id: 'act1-to-2', label: 'Cinématique Acte I → II' },
  salle3: { id: 'act2a-to-2b', label: 'Transition Cœur → Gouvernance' },
  salle4: { id: 'act2-to-3', label: 'Cinématique Acte II → III' },
};

export default function TeacherLevelSelect({
  level,
  onSelectLevel,
  onPreviewInterlude,
  onHoverLevel,
}: TeacherLevelSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const hasInterludePreview = Boolean(onPreviewInterlude);

  const options = useMemo<SelectOption[]>(() => {
    const items: SelectOption[] = [
      { value: '0', label: 'Accueil (Intro & Briefing)', kind: 'home', targetLevel: 0 },
    ];
    for (const roomId of ROOM_ORDER) {
      const room = ROOM_CONFIGS[roomId];
      const group = room.hudLabel;
      const cin = CINEMATIC_BY_ROOM[roomId];
      if (cin && hasInterludePreview) {
        items.push({
          value: `cinematic-${cin.id}`,
          label: cin.label,
          group,
          kind: 'interlude',
          targetLevel: room.startLevel,
          cinematicId: cin.id,
        });
      }
      for (let lvl = room.startLevel; lvl <= room.endLevel; lvl++) {
        items.push({
          value: String(lvl),
          label: `${lvl}. ${LEVEL_NAMES[lvl] || `Niveau ${lvl}`}`,
          group,
          kind: 'level',
          targetLevel: lvl,
        });
      }
    }
    items.push({ value: '14', label: 'Fin (Bilan & Dossier)', kind: 'outro', targetLevel: 14 });
    return items;
  }, [hasInterludePreview]);

  const currentOption = useMemo(
    () => options.find((o) => o.value === String(level)) ?? options[0],
    [options, level]
  );

  const scrollOptionIntoList = (index: number, mode: 'center' | 'nearest' = 'nearest') => {
    const listEl = listRef.current;
    if (!listEl || index < 0) return;
    const itemEl = listEl.querySelector<HTMLElement>(`[data-option-index="${index}"]`);
    if (!itemEl) return;
    const itemTop = itemEl.offsetTop;
    const itemHeight = itemEl.offsetHeight;
    const itemBottom = itemTop + itemHeight;
    const clientHeight = listEl.clientHeight;

    if (mode === 'center') {
      const targetScroll = itemTop - clientHeight / 2 + itemHeight / 2;
      listEl.scrollTop = Math.max(0, targetScroll);
      return;
    }

    const viewTop = listEl.scrollTop;
    const viewBottom = viewTop + clientHeight;
    const padding = 8;
    if (itemTop - padding < viewTop) {
      listEl.scrollTop = Math.max(0, itemTop - padding);
    } else if (itemBottom + padding > viewBottom) {
      listEl.scrollTop = itemBottom + padding - clientHeight;
    }
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Center active item in view when opening or when level actually changes
  useEffect(() => {
    if (!isOpen) return;
    const idx = options.findIndex((o) => o.value === String(level));
    setHighlightedIndex(idx);
    const frameId = requestAnimationFrame(() => {
      scrollOptionIntoList(idx, 'center');
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, level, options]);

  const handleChoose = (opt: SelectOption) => {
    setIsOpen(false);
    if (opt.cinematicId && onPreviewInterlude) {
      onPreviewInterlude(opt.cinematicId);
      return;
    }
    onSelectLevel(parseInt(opt.value, 10));
  };

  const handleButtonKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setHighlightedIndex((prev) => {
        const next = e.key === 'ArrowDown' ? prev + 1 : prev - 1;
        const wrapped = next < 0 ? options.length - 1 : next >= options.length ? 0 : next;
        requestAnimationFrame(() => scrollOptionIntoList(wrapped, 'nearest'));
        return wrapped;
      });
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (isOpen && highlightedIndex >= 0 && highlightedIndex < options.length) {
        e.preventDefault();
        handleChoose(options[highlightedIndex]);
      }
    }
  };

  let lastGroup: string | undefined;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={handleButtonKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Sélectionner un acte ou un niveau"
        title="Sauter vers un acte ou un niveau"
        className={`w-full flex items-center justify-between gap-2 bg-indigo-950/65 hover:bg-indigo-900/60 text-indigo-100 text-xs font-semibold px-3 h-9 rounded-lg border transition-all cursor-pointer ${
          isOpen
            ? 'border-indigo-400 ring-1 ring-indigo-400/50 bg-indigo-900/60'
            : 'border-indigo-500/40'
        }`}
      >
        <span className="truncate text-left">{currentOption.label}</span>
        <ChevronDown
          className={`w-4 h-4 text-indigo-300 shrink-0 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={listRef}
            role="listbox"
            aria-label="Liste des niveaux"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.2, ease: EASE_OUT_EXPO },
            }}
            exit={{
              opacity: 0,
              y: 4,
              scale: 0.97,
              transition: { duration: 0.13, ease: EASE_IN_OUT },
            }}
            className="teacher-select-scroll absolute bottom-full right-0 mb-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] max-h-[min(28rem,62vh)] overflow-y-auto overscroll-contain rounded-xl bg-slate-900/98 backdrop-blur-xl border border-indigo-500/40 shadow-[0_16px_40px_rgba(0,0,0,0.65),0_0_20px_rgba(99,102,241,0.18)] p-2 z-[80] origin-bottom-right"
          >
            {options.map((opt, idx) => {
              const showGroupHeader = opt.group && opt.group !== lastGroup;
              lastGroup = opt.group;
              const isSelected = opt.value === String(level);
              const isHighlighted = idx === highlightedIndex;

              return (
                <React.Fragment key={opt.value}>
                  {showGroupHeader && (
                    <div className="px-2.5 pt-2.5 pb-1 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300/85 border-t border-white/[0.06] first:border-t-0 mt-1.5 first:mt-0 select-none">
                      {opt.group}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-active={isSelected ? 'true' : undefined}
                    data-option-index={idx}
                    onMouseEnter={() => {
                      setHighlightedIndex(idx);
                      if (opt.targetLevel && opt.targetLevel >= 1 && opt.targetLevel <= 14) {
                        onHoverLevel?.(opt.targetLevel);
                      }
                    }}
                    onClick={() => handleChoose(opt)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-500/25 text-white font-bold border border-indigo-400/40'
                        : isHighlighted
                        ? 'bg-slate-800/90 text-white'
                        : opt.kind === 'interlude'
                        ? 'text-emerald-300 hover:bg-emerald-950/50 font-semibold'
                        : 'text-slate-200 hover:bg-slate-800/75'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {opt.kind === 'home' && <Home className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      {opt.kind === 'interlude' && <Film className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      {opt.kind === 'outro' && <Flag className="w-3.5 h-3.5 text-yellow-400 shrink-0" />}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-300 shrink-0" />}
                  </button>
                </React.Fragment>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
