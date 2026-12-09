import React, { Fragment, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ScanSearch,
  KeyRound,
  FileText,
  Compass,
  X,
} from 'lucide-react';
import type { InventoryItem } from '../types';
import TechTerm from '../../components/TechTerm';
import { soundManager } from '../../utils/soundManager';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../utils/motion';
import { computeViewportClampedTooltip } from '../utils/tooltipPosition';

interface CluePortalTooltipProps {
  item: InventoryItem | null;
  slotButtonRefs: React.RefObject<Record<string, HTMLButtonElement | null>>;
}

function CluePortalTooltip({
  item,
  slotButtonRefs,
}: CluePortalTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!item) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    const update = () => {
      const triggerEl = slotButtonRefs.current[item.id];
      if (!triggerEl) return;

      const tooltipEl = tooltipRef.current;
      const width = tooltipEl?.offsetWidth || 224;
      const height = tooltipEl?.offsetHeight || 72;

      const next = computeViewportClampedTooltip(
        triggerEl.getBoundingClientRect(),
        { width, height },
        { width: window.innerWidth, height: window.innerHeight },
        {
          preferredPlacement: 'top',
          gap: 10,
          margin: 12,
        }
      );

      setPos({ top: next.top, left: next.left, ready: true });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, { capture: true });
    };
  }, [item, slotButtonRefs]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {item && (
        <motion.div
          key={item.id}
          ref={tooltipRef}
          role="tooltip"
          initial={{ opacity: 0, y: 4, scale: 0.96 }}
          animate={{ opacity: pos.ready ? 1 : 0, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.96 }}
          transition={{ duration: 0.14 }}
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            zIndex: 90,
          }}
          className="pointer-events-none w-56 max-w-[calc(100vw-1.5rem)] px-3 py-2 rounded-xl bg-slate-950 border border-amber-400/40 shadow-2xl text-left"
        >
          <span className="block text-[9.5px] font-mono uppercase tracking-[0.14em] text-amber-300/90 mb-0.5">
            À repérer dans la salle
          </span>
          <span className="block text-xs text-slate-200 leading-snug">
            {item.searchClue}
          </span>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface InventoryDockProps {
  items: InventoryItem[];
  collectedItems: string[];
  scannerActive: boolean;
  onTriggerScanner: () => void;
  newlyCollectedId?: string | null;
  onInspectCollected?: (itemId: string) => void;
  externalInspectItemId?: string | null;
  onClearExternalInspect?: () => void;
}

export default function InventoryDock({
  items,
  collectedItems,
  scannerActive,
  onTriggerScanner,
  newlyCollectedId = null,
  onInspectCollected,
  externalInspectItemId = null,
  onClearExternalInspect,
}: InventoryDockProps) {
  const [inspectedItem, setInspectedItem] = useState<InventoryItem | null>(null);
  const [hoveredClueId, setHoveredClueId] = useState<string | null>(null);
  const [pinnedClueId, setPinnedClueId] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const slotButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeClueId = hoveredClueId ?? pinnedClueId;
  const activeClueItem = activeClueId
    ? items.find((i) => i.id === activeClueId && !collectedItems.includes(i.id)) ?? null
    : null;

  useEffect(() => {
    if (!externalInspectItemId) return;
    const target = items.find((i) => i.id === externalInspectItemId);
    if (target) {
      setPinnedClueId(null);
      setInspectedItem(target);
      onInspectCollected?.(target.id);
    }
    onClearExternalInspect?.();
  }, [externalInspectItemId, items, onInspectCollected, onClearExternalInspect]);

  useEffect(() => {
    if (!pinnedClueId) return;
    const handleOutside = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setPinnedClueId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedClueId(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pinnedClueId]);

  return (
    <>
      <div
        ref={dockRef}
        onClick={(e) => e.stopPropagation()}
        role="region"
        aria-label={`Carnet d'exploration (${collectedItems.length} sur ${items.length}) et scanner`}
        className="inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1.5 rounded-2xl bg-slate-950/82 backdrop-blur-md border border-white/12 shadow-[0_14px_36px_rgba(0,0,0,0.72)] max-w-full"
      >
        <div className="flex items-center gap-1 sm:gap-1.5">
          {items.map((item) => {
            const isCollected = collectedItems.includes(item.id);
            const isNew = newlyCollectedId === item.id;
            const ItemIcon =
              item.kind === 'key'
                ? KeyRound
                : item.kind === 'lore'
                ? Compass
                : FileText;

            return (
              <button
                key={item.id}
                ref={(el) => {
                  slotButtonRefs.current[item.id] = el;
                }}
                type="button"
                onMouseEnter={() => {
                  if (!isCollected) setHoveredClueId(item.id);
                }}
                onMouseLeave={() => {
                  if (hoveredClueId === item.id) setHoveredClueId(null);
                }}
                onFocus={() => {
                  if (!isCollected) setHoveredClueId(item.id);
                }}
                onBlur={() => {
                  if (hoveredClueId === item.id) setHoveredClueId(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  soundManager.playClick();
                  if (isCollected) {
                    setPinnedClueId(null);
                    setInspectedItem(item);
                    onInspectCollected?.(item.id);
                  } else {
                    setPinnedClueId((prev) =>
                      prev === item.id ? null : item.id
                    );
                  }
                }}
                aria-label={
                  isCollected
                    ? item.name
                    : `Objet à chercher : ${item.searchClue}`
                }
                className={`relative h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isCollected
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-100'
                    : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.08] hover:border-amber-400/35 text-slate-500 hover:text-amber-200/85'
                }`}
              >
                {isNew && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                )}
                <ItemIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCollected
                      ? item.kind === 'key'
                        ? 'text-amber-300'
                        : 'text-cyan-300'
                      : 'text-slate-600'
                  }`}
                />
                <span className="text-[11px] font-mono whitespace-nowrap">
                  {isCollected ? item.shortLabel : '???'}
                </span>
              </button>
            );
          })}
        </div>

        <CluePortalTooltip
          item={activeClueItem}
          slotButtonRefs={slotButtonRefs}
        />

        <span className="w-px h-5 bg-white/12 mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundManager.playInspect();
            onTriggerScanner();
          }}
          title="Surligner brièvement les zones interactives"
          aria-label="Scanner la salle"
          className={`h-8 sm:h-9 px-2.5 rounded-xl border font-mono text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            scannerActive
              ? 'bg-cyan-500 text-slate-950 border-cyan-300'
              : 'bg-white/[0.05] hover:bg-white/[0.11] text-cyan-300/95 border-white/12'
          }`}
        >
          <ScanSearch className="w-3.5 h-3.5" />
          <span className="hidden xs:inline sm:inline">
            {scannerActive ? 'Scan…' : 'Scanner'}
          </span>
        </button>
      </div>

      {/* Clean Single-Surface Item Inspection Modal (Zero Box-in-Box) */}
      <AnimatePresence>
        {inspectedItem && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            onClick={() => setInspectedItem(null)}
            role="dialog"
            aria-modal="true"
            aria-label={inspectedItem.name}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-950/95 border border-white/12 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-cyan-300/90">
                    {inspectedItem.kind === 'key'
                      ? 'Objet Clé'
                      : inspectedItem.kind === 'clue'
                      ? 'Indice Technique'
                      : 'Archive Bassin'}
                  </span>
                  <h3 className="text-lg font-bold text-white mt-1">
                    {inspectedItem.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {inspectedItem.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">
                {inspectedItem.detail}
              </p>

              {inspectedItem.hintTip && (
                <p className="border-l-2 border-amber-400/60 pl-3 text-xs text-amber-200/90 leading-relaxed">
                  {inspectedItem.hintTip}
                </p>
              )}

              {inspectedItem.glossaryTerms && inspectedItem.glossaryTerms.length > 0 && (
                <div className="pt-3.5 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400 mr-1">
                    Glossaire :
                  </span>
                  {inspectedItem.glossaryTerms.map((term, i) => (
                    <Fragment key={term}>
                      {i > 0 && <span className="text-slate-600">·</span>}
                      <TechTerm term={term} />
                    </Fragment>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors"
              >
                Fermer
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
