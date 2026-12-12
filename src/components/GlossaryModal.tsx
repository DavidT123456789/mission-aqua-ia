import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Lock, X } from 'lucide-react';
import { TERM_DISCOVERY_POINTS, TOTAL_PLAYABLE_LEVELS } from '../constants';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motion';
import { UI_SURFACES } from '../utils/uiTheme';
import { TERMS_DICTIONARY } from './TechTerm';

type GlossaryFilter = 'all' | 'discovered' | 'locked';

interface GlossaryModalProps {
  discoveredTerms: string[];
  isDevMode: boolean;
  level: number;
  onClose: () => void;
}

export default function GlossaryModal({
  discoveredTerms,
  isDevMode,
  level,
  onClose,
}: GlossaryModalProps) {
  const [filter, setFilter] = useState<GlossaryFilter>('all');

  const { allEntries, discoveredCount, lockedCount, filteredEntries } = useMemo(() => {
    const entries = Object.entries(TERMS_DICTIONARY).map(([term, item]) => ({
      term,
      item,
      isDiscovered: discoveredTerms.includes(term) || isDevMode,
    }));
    const discovered = entries.filter((entry) => entry.isDiscovered).length;
    const locked = entries.length - discovered;
    const visible = entries
      .filter((entry) => {
        if (filter === 'discovered') return entry.isDiscovered;
        if (filter === 'locked') return !entry.isDiscovered;
        return true;
      })
      .sort((a, b) => Number(b.isDiscovered) - Number(a.isDiscovered));

    return {
      allEntries: entries,
      discoveredCount: discovered,
      lockedCount: locked,
      filteredEntries: visible,
    };
  }, [discoveredTerms, isDevMode, filter]);

  return (
    <motion.div
      {...MODAL_BACKDROP_MOTION}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-modal-title"
      className={`fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 ${UI_SURFACES.modalBackdrop}`}
    >
      <motion.div
        {...MODAL_PANEL_MOTION}
        onClick={(e) => e.stopPropagation()}
        className={`${UI_SURFACES.modal} rounded-2xl max-w-3xl w-full max-h-[84vh] flex flex-col overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-400/[0.10] ring-1 ring-inset ring-emerald-400/20 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="glossary-modal-title"
                className="text-base font-semibold text-white leading-tight truncate"
              >
                Glossaire technique
              </h2>
              <p className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                <span className="text-slate-100 font-semibold">{discoveredCount}</span>/
                {allEntries.length} découverts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le glossaire"
            className={`${UI_SURFACES.iconCloseButton} shrink-0`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Single Discovery Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5 border-b border-white/[0.06] bg-white/[0.015] shrink-0">
          <div
            className={UI_SURFACES.segmentedTrack}
            role="group"
            aria-label="Filtrer les termes du glossaire"
          >
            {(
              [
                { id: 'all', label: `Tous (${allEntries.length})` },
                { id: 'discovered', label: `Découverts (${discoveredCount})` },
                { id: 'locked', label: `À trouver (${lockedCount})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-white/[0.11] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {lockedCount > 0 && (
            <span className="text-xs text-slate-400">
              {level <= TOTAL_PLAYABLE_LEVELS
                ? `Survolez un terme en mission pour le débloquer (+${TERM_DISCOVERY_POINTS} pts)`
                : 'Survolez un terme en mission pour débloquer sa définition'}
            </span>
          )}
        </div>

        {/* Term Grid */}
        <div className="overflow-y-auto overscroll-contain flex-1 p-5">
          {filteredEntries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              {filter === 'discovered'
                ? 'Aucun terme découvert pour le moment. Survolez les mots soulignés dans la mission.'
                : 'Tous les termes techniques ont été découverts.'}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2.5">
              {filteredEntries.map(({ term, item, isDiscovered }) =>
                isDiscovered ? (
                  <div
                    key={term}
                    className={`p-3.5 rounded-xl ${UI_SURFACES.card} flex flex-col gap-1.5`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[13px] font-semibold text-white leading-snug">
                        {item.title}
                      </h3>
                      <span className="font-mono text-[11px] text-emerald-300/85 shrink-0">
                        {term}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.definition}</p>
                  </div>
                ) : (
                  <div
                    key={term}
                    className={`px-3.5 py-3 rounded-xl ${UI_SURFACES.cardMuted} flex items-center justify-between gap-3`}
                  >
                    <span className="font-mono text-xs text-slate-400 truncate">{term}</span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>À découvrir</span>
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 border-t border-white/[0.08] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${UI_SURFACES.secondaryButton}`}
          >
            Fermer
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
