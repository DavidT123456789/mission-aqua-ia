import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, CheckCircle2, Lightbulb, ShieldAlert, Sparkles } from 'lucide-react';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../utils/motion';
import { soundManager } from '../../utils/soundManager';
import type { HydraTone, StationThemeVariant } from '../types';

export type { StationThemeVariant };

interface DiegeticStationModalProps {
  variant: StationThemeVariant;
  title: string;
  onClose: () => void;
  hydraMessage?: string | null;
  hydraStatus?: HydraTone;
  clueTip?: string | null;
  isSolved?: boolean;
  children: React.ReactNode;
}

const VARIANT_STYLES: Record<
  StationThemeVariant,
  {
    frame: string;
    headerBar: string;
    accentDot: string;
    maxWidth: string;
  }
> = {
  tablet: {
    frame:
      'border-cyan-400/25 bg-slate-950/95 shadow-[0_0_0_1px_rgba(34,211,238,0.08),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-cyan-400',
    maxWidth: 'max-w-[860px]',
  },
  valves: {
    frame:
      'border-amber-500/25 bg-slate-950/95 shadow-[0_0_0_1px_rgba(245,158,11,0.08),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-400',
    maxWidth: 'max-w-5xl',
  },
  holotable: {
    frame:
      'border-sky-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(56,189,248,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-sky-400',
    maxWidth: 'max-w-5xl',
  },
  datacenter: {
    frame:
      'border-cyan-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(6,182,212,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-cyan-400',
    maxWidth: 'max-w-5xl',
  },
  workbench: {
    frame:
      'border-amber-400/25 bg-slate-950/95 shadow-[0_0_45px_rgba(245,158,11,0.10),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-400',
    maxWidth: 'max-w-5xl',
  },
  thermal: {
    frame:
      'border-orange-400/25 bg-slate-950/95 shadow-[0_0_45px_rgba(251,146,60,0.10),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-orange-400',
    maxWidth: 'max-w-5xl',
  },
  governance: {
    frame:
      'border-indigo-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(129,140,248,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-indigo-400',
    maxWidth: 'max-w-5xl',
  },
  charter: {
    frame:
      'border-emerald-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-emerald-400',
    maxWidth: 'max-w-5xl',
  },
  agritech: {
    frame:
      'border-emerald-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-emerald-400',
    maxWidth: 'max-w-6xl',
  },
  symbiose: {
    frame:
      'border-teal-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(45,212,191,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-teal-400',
    maxWidth: 'max-w-5xl',
  },
  lab: {
    frame:
      'border-emerald-400/35 bg-slate-950/95 shadow-[0_0_55px_rgba(16,185,129,0.14),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-300',
    maxWidth: 'max-w-6xl',
  },
};

export default function DiegeticStationModal({
  variant,
  title,
  onClose,
  hydraMessage = null,
  hydraStatus = 'hostile',
  clueTip = null,
  isSolved = false,
  children,
}: DiegeticStationModalProps) {
  const style = VARIANT_STYLES[variant];
  const [openPopover, setOpenPopover] = useState<'hydra' | 'clue' | null>(null);
  const [hoveredPopover, setHoveredPopover] = useState<'hydra' | 'clue' | null>(null);
  const popoverAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openPopover) {
          setOpenPopover(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, openPopover]);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        popoverAreaRef.current &&
        !popoverAreaRef.current.contains(e.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [openPopover]);

  const showHydra = openPopover === 'hydra' || hoveredPopover === 'hydra';
  const showClue = openPopover === 'clue' || hoveredPopover === 'clue';

  return (
    <motion.div
      {...MODAL_BACKDROP_MOTION}
      onClick={() => {
        if (openPopover) {
          setOpenPopover(null);
        } else {
          soundManager.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-x-0 bottom-0 top-[53px] md:top-[57px] z-[45] flex items-center justify-center p-2 sm:p-2.5 md:p-3 bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,0.74)_0%,rgba(2,6,23,0.52)_100%)] backdrop-blur-[3px]"
    >
      <motion.div
        {...MODAL_PANEL_MOTION}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${style.maxWidth} max-h-full flex flex-col rounded-2xl sm:rounded-3xl border overflow-visible transition-colors duration-300 ${
          isSolved
            ? 'border-emerald-400/35 bg-slate-950/95 shadow-[0_0_45px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]'
            : style.frame
        }`}
      >
        {/* Minimalist Single-Line Header */}
        <div
          className={`shrink-0 px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-t-2xl sm:rounded-t-3xl flex items-center justify-between gap-3 ${style.headerBar}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-white/12 px-2.5 py-1 rounded-xl transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Salle</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                  isSolved ? 'bg-emerald-400' : style.accentDot
                }`}
              />
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {title}
              </h2>
              {isSolved && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-400/35 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  Stabilisé
                </span>
              )}
            </div>
          </div>

          {/* Discreet Utility Popover Icons */}
          {(hydraMessage || clueTip) && (
            <div ref={popoverAreaRef} className="flex items-center gap-2 shrink-0 relative">
              {hydraMessage && (
                <div className="relative">
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredPopover('hydra')}
                    onMouseLeave={() => setHoveredPopover((p) => (p === 'hydra' ? null : p))}
                    onClick={() => {
                      soundManager.playClick();
                      setOpenPopover((p) => (p === 'hydra' ? null : 'hydra'));
                    }}
                    aria-label={hydraStatus === 'synced' ? 'Télémétrie HYDRA Symbiose' : 'Journal HYDRA'}
                    aria-expanded={showHydra}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono transition-colors ${
                      hydraStatus === 'synced'
                        ? showHydra
                          ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200'
                          : 'bg-slate-900/75 hover:bg-emerald-950/50 border-white/10 hover:border-emerald-400/35 text-emerald-300/90'
                        : hydraStatus === 'warning'
                        ? showHydra
                          ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                          : 'bg-slate-900/75 hover:bg-amber-950/50 border-white/10 hover:border-amber-400/35 text-amber-300/90'
                        : showHydra
                        ? 'bg-rose-950/80 border-rose-400/50 text-rose-200'
                        : 'bg-slate-900/75 hover:bg-rose-950/50 border-white/10 hover:border-rose-400/35 text-rose-300/90'
                    }`}
                  >
                    {hydraStatus === 'synced' ? (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="hidden sm:inline">HYDRA</span>
                  </button>

                  <AnimatePresence>
                    {showHydra && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className={`absolute right-0 top-full mt-2 z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-950 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)] border ${
                          hydraStatus === 'synced'
                            ? 'border-emerald-400/40'
                            : hydraStatus === 'warning'
                            ? 'border-amber-400/40'
                            : 'border-rose-400/40'
                        }`}
                      >
                        <span
                          className={`block text-[10px] font-mono uppercase tracking-[0.14em] mb-1 ${
                            hydraStatus === 'synced'
                              ? 'text-emerald-300'
                              : hydraStatus === 'warning'
                              ? 'text-amber-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {hydraStatus === 'synced'
                            ? 'Télémétrie HYDRA · Symbiose'
                            : 'Télémétrie HYDRA interceptée'}
                        </span>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {hydraMessage}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {clueTip && (
                <div className="relative">
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredPopover('clue')}
                    onMouseLeave={() => setHoveredPopover((p) => (p === 'clue' ? null : p))}
                    onClick={() => {
                      soundManager.playClick();
                      setOpenPopover((p) => (p === 'clue' ? null : 'clue'));
                    }}
                    aria-label="Note du carnet"
                    aria-expanded={showClue}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono transition-colors ${
                      showClue
                        ? 'bg-amber-950/80 border-amber-400/50 text-amber-100'
                        : 'bg-slate-900/75 hover:bg-amber-950/50 border-white/10 hover:border-amber-400/35 text-amber-300/90'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Note</span>
                  </button>

                  <AnimatePresence>
                    {showClue && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 top-full mt-2 z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-950 border border-amber-400/40 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)]"
                      >
                        <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-amber-300 mb-1">
                          Note relevée dans la salle
                        </span>
                        <p className="text-xs text-amber-100/95 leading-relaxed">
                          {clueTip}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Puzzle Workspace */}
        <div className="flex-1 min-h-0 p-3 sm:p-3.5 md:p-4 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}
