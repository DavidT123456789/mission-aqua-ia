import React, { Fragment, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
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
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION, SPRING_SNAPPY } from '../../utils/motion';
import { computeViewportClampedTooltip } from '../utils/tooltipPosition';

interface SlotPortalTooltipProps {
  item: InventoryItem | null;
  isCollected: boolean;
  slotButtonRefs: React.RefObject<Record<string, HTMLButtonElement | null>>;
  preferredPlacement?: 'top' | 'bottom';
}

function SlotPortalTooltip({
  item,
  isCollected,
  slotButtonRefs,
  preferredPlacement = 'top',
}: SlotPortalTooltipProps) {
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
          preferredPlacement,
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
  }, [item, isCollected, slotButtonRefs, preferredPlacement]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {item && (
        <motion.div
          key={`${item.id}-${isCollected ? 'found' : 'clue'}`}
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
          className={`pointer-events-none w-56 max-w-[calc(100vw-1.5rem)] px-3 py-2 rounded-xl bg-slate-950/95 backdrop-blur-md border shadow-2xl text-left ${
            isCollected
              ? item.kind === 'key'
                ? 'border-amber-400/45'
                : 'border-cyan-400/40'
              : 'border-amber-400/40'
          }`}
        >
          {isCollected ? (
            <>
              <span
                className={`block text-[9.5px] font-mono uppercase tracking-[0.14em] mb-0.5 ${
                  item.kind === 'key' ? 'text-amber-300/95' : 'text-cyan-300/95'
                }`}
              >
                {item.kind === 'key'
                  ? 'Objet Clé · Cliquer'
                  : item.kind === 'lore'
                  ? 'Archive · Cliquer'
                  : 'Indice · Cliquer'}
              </span>
              <span className="block text-xs font-semibold text-white leading-snug">
                {item.name}
              </span>
            </>
          ) : (
            <>
              <span className="block text-[9.5px] font-mono uppercase tracking-[0.14em] text-amber-300/90 mb-0.5">
                À repérer dans la salle
              </span>
              <span className="block text-xs text-slate-200 leading-snug">
                {item.searchClue}
              </span>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface InventoryDockProps {
  items: InventoryItem[];
  collectedItems: string[];
  /** Items actuellement en vol vers le HUD (gardent leur silhouette jusqu'à l'atterrissage) */
  inFlightItemIds?: string[];
  /** ID de l'item qui vient tout juste d'atterrir (déclenche le rebond + halo) */
  justLandedId?: string | null;
  scannerActive: boolean;
  onTriggerScanner: () => void;
  newlyCollectedId?: string | null;
  onInspectCollected?: (itemId: string) => void;
  externalInspectItemId?: string | null;
  onClearExternalInspect?: () => void;
  /** Permet au parent de récupérer la position exacte d'un slot pour l'animation d'envol */
  slotRefsMap?: React.RefObject<Record<string, HTMLButtonElement | null>>;
  tooltipPlacement?: 'top' | 'bottom';
}

export default function InventoryDock({
  items,
  collectedItems,
  inFlightItemIds = [],
  justLandedId = null,
  scannerActive,
  onTriggerScanner,
  newlyCollectedId = null,
  onInspectCollected,
  externalInspectItemId = null,
  onClearExternalInspect,
  slotRefsMap,
  tooltipPlacement = 'top',
}: InventoryDockProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [inspectedItem, setInspectedItem] = useState<InventoryItem | null>(null);
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [pinnedClueId, setPinnedClueId] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const localSlotButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeTooltipId = hoveredSlotId ?? pinnedClueId;
  const activeTooltipItem = activeTooltipId
    ? items.find((i) => i.id === activeTooltipId) ?? null
    : null;
  const activeTooltipCollected = activeTooltipItem
    ? collectedItems.includes(activeTooltipItem.id) &&
      !inFlightItemIds.includes(activeTooltipItem.id)
    : false;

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
    if (!inspectedItem) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedItem(null);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [inspectedItem]);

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

  const registerSlotRef = (id: string, el: HTMLButtonElement | null) => {
    localSlotButtonRefs.current[id] = el;
    if (slotRefsMap?.current) {
      slotRefsMap.current[id] = el;
    }
  };

  return (
    <>
      <div
        ref={dockRef}
        onClick={(e) => e.stopPropagation()}
        role="region"
        aria-label={`Inventaire d'exploration (${collectedItems.length} sur ${items.length}) et scanner`}
        className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-2xl bg-slate-950/84 backdrop-blur-md border border-white/14 shadow-[0_14px_38px_rgba(0,0,0,0.75)] max-w-full"
      >
        <div className="flex items-center gap-1.5">
          {items.map((item) => {
            const isInFlight = inFlightItemIds.includes(item.id);
            const isCollected = collectedItems.includes(item.id) && !isInFlight;
            const isJustLanded = justLandedId === item.id;
            const isNew = newlyCollectedId === item.id && isCollected;
            const isKey = item.kind === 'key';
            const ItemIcon =
              item.kind === 'key'
                ? KeyRound
                : item.kind === 'lore'
                ? Compass
                : FileText;

            return (
              <motion.button
                key={item.id}
                ref={(el) => registerSlotRef(item.id, el)}
                type="button"
                animate={
                  isJustLanded && !prefersReducedMotion
                    ? { scale: [1, 1.2, 0.96, 1] }
                    : { scale: 1 }
                }
                transition={
                  isJustLanded
                    ? { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
                    : SPRING_SNAPPY
                }
                onMouseEnter={() => setHoveredSlotId(item.id)}
                onMouseLeave={() => {
                  if (hoveredSlotId === item.id) setHoveredSlotId(null);
                }}
                onFocus={() => setHoveredSlotId(item.id)}
                onBlur={() => {
                  if (hoveredSlotId === item.id) setHoveredSlotId(null);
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
                className={`group relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 overflow-visible ${
                  isCollected
                    ? isKey
                      ? 'bg-gradient-to-b from-amber-400/18 to-amber-950/35 hover:from-amber-400/28 hover:to-amber-900/40 border-amber-400/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_14px_rgba(251,191,36,0.18)]'
                      : 'bg-gradient-to-b from-cyan-400/14 to-slate-900/60 hover:from-cyan-400/24 hover:to-slate-800/70 border-cyan-300/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_4px_14px_rgba(34,211,238,0.14)]'
                    : 'bg-white/[0.025] hover:bg-white/[0.07] border-dashed border-white/15 hover:border-amber-400/45'
                }`}
              >
                {/* Radial Arrival Burst Ring on Landing */}
                <AnimatePresence>
                  {isJustLanded && !prefersReducedMotion && (
                    <motion.span
                      key={`burst-${item.id}`}
                      initial={{ scale: 0.7, opacity: 0.95 }}
                      animate={{ scale: 1.75, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.55, ease: 'easeOut' }}
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-xl border-2 ${
                        isKey
                          ? 'border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.8)]'
                          : 'border-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.8)]'
                      }`}
                    />
                  )}
                </AnimatePresence>

                {/* Unread Ping Badge */}
                {isNew && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full z-10 ${
                      isKey ? 'bg-amber-400' : 'bg-cyan-400'
                    }`}
                  >
                    <span
                      className={`absolute inset-0 rounded-full animate-ping opacity-75 ${
                        isKey ? 'bg-amber-300' : 'bg-cyan-300'
                      }`}
                    />
                  </span>
                )}

                {/* Sprite Thumbnail (Silhouette before pickup -> Full-Color Illustrated after landing) */}
                {item.spriteUrl ? (
                  isCollected ? (
                    <motion.img
                      key={`sprite-${item.id}`}
                      src={item.spriteUrl}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      initial={prefersReducedMotion ? false : { scale: 0.72, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="w-8 h-8 sm:w-9 sm:h-9 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)] transition-transform duration-200 group-hover:scale-110 select-none pointer-events-none"
                    />
                  ) : (
                    <img
                      src={item.spriteUrl}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-8 h-8 sm:w-9 sm:h-9 object-contain brightness-0 invert opacity-[0.22] group-hover:opacity-[0.42] transition-opacity duration-200 select-none pointer-events-none"
                    />
                  )
                ) : (
                  <ItemIcon
                    className={`w-4 h-4 shrink-0 ${
                      isCollected
                        ? isKey
                          ? 'text-amber-300'
                          : 'text-cyan-300'
                        : 'text-slate-600'
                    }`}
                  />
                )}
              </motion.button>
            );
          })}
        </div>

        <SlotPortalTooltip
          item={activeTooltipItem}
          isCollected={activeTooltipCollected}
          slotButtonRefs={localSlotButtonRefs}
          preferredPlacement={tooltipPlacement}
        />

        <span className="w-px h-6 bg-white/12 mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundManager.playInspect();
            onTriggerScanner();
          }}
          title="Surligner brièvement les zones interactives"
          aria-label="Scanner la salle"
          className={`h-11 sm:h-12 px-3 rounded-xl border font-mono text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            scannerActive
              ? 'bg-cyan-500 text-slate-950 border-cyan-300'
              : 'bg-white/[0.05] hover:bg-white/[0.11] text-cyan-300/95 border-white/12'
          }`}
        >
          <ScanSearch className="w-4 h-4" />
          <span className="hidden xs:inline sm:inline">
            {scannerActive ? 'Scan…' : 'Scanner'}
          </span>
        </button>
      </div>

      {/* Clean Single-Surface Item Inspection Modal with Illustrated Object Showcase */}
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
              <div className="flex items-start gap-4">
                {inspectedItem.spriteUrl && (
                  <div
                    className={`w-20 h-20 rounded-2xl shrink-0 border flex items-center justify-center p-2 ${
                      inspectedItem.kind === 'key'
                        ? 'bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.22)_0%,rgba(15,23,42,0.85)_75%)] border-amber-400/35'
                        : 'bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.2)_0%,rgba(15,23,42,0.85)_75%)] border-cyan-400/30'
                    }`}
                  >
                    <img
                      src={inspectedItem.spriteUrl}
                      alt={inspectedItem.name}
                      draggable={false}
                      className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono uppercase tracking-[0.16em] ${
                        inspectedItem.kind === 'key'
                          ? 'text-amber-300/95'
                          : 'text-cyan-300/90'
                      }`}
                    >
                      {inspectedItem.kind === 'key'
                        ? 'Objet Clé'
                        : inspectedItem.kind === 'clue'
                        ? 'Indice Technique'
                        : 'Archive Bassin'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInspectedItem(null)}
                      aria-label="Fermer"
                      className="p-1 -mt-1 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <h3 className="text-lg font-bold text-white mt-0.5 leading-snug">
                    {inspectedItem.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {inspectedItem.summary}
                  </p>
                </div>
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
