import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ScanSearch,
  KeyRound,
  FileText,
  Compass,
} from 'lucide-react';
import type { InventoryItem, PlayableLevel } from '../types';
import { soundManager } from '../../utils/soundManager';
import { SPRING_SNAPPY } from '../../utils/motion';
import { computeViewportClampedTooltip } from '../utils/tooltipPosition';
import {
  resolveInventoryItemStatus,
  type InventoryItemLifecycleStatus,
} from '../utils/stationItemUsage';
import ItemInspectionShowcase from './ItemInspectionShowcase';

interface SlotPortalTooltipProps {
  item: InventoryItem | null;
  status: InventoryItemLifecycleStatus;
  slotButtonRefs: React.RefObject<Record<string, HTMLButtonElement | null>>;
  preferredPlacement?: 'top' | 'bottom';
}

function SlotPortalTooltip({
  item,
  status,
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

      setPos((prev) =>
        prev.ready && prev.top === next.top && prev.left === next.left
          ? prev
          : { top: next.top, left: next.left, ready: true }
      );
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, { capture: true });
    };
  }, [item, status, slotButtonRefs, preferredPlacement]);

  if (typeof document === 'undefined') return null;

  const isCollected = status !== 'uncollected';
  const isKeyReady = status === 'key-ready';
  const isClueActive = status === 'clue-active';

  const kickerLabel = isKeyReady
    ? 'Objet clé · Prêt'
    : isClueActive
    ? 'Utile pour ce poste'
    : item?.kind === 'key'
    ? 'Objet clé'
    : item?.kind === 'lore'
    ? 'Archive'
    : 'Indice technique';

  return createPortal(
    <AnimatePresence>
      {item && (
        <motion.div
          key="slot-portal-tooltip"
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
              ? isKeyReady
                ? 'border-amber-400/45'
                : isClueActive
                ? 'border-cyan-300/60'
                : 'border-white/15'
              : 'border-amber-400/40'
          }`}
        >
          {isCollected ? (
            <>
              <span
                className={`block text-[9.5px] font-mono uppercase tracking-[0.14em] mb-0.5 ${
                  isKeyReady
                    ? 'text-amber-300/95'
                    : isClueActive
                    ? 'text-cyan-200'
                    : 'text-slate-400'
                }`}
              >
                {kickerLabel}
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
  /** IDs des objets clés déjà utilisés pour déverrouiller un poste */
  usedItemIds?: string[];
  /** Niveau actif dans la salle pour distinguer indices actifs vs exploités */
  currentLevel?: PlayableLevel;
  /** True lorsque la salle est entièrement stabilisée */
  roomCompleted?: boolean;
  /** Items actuellement en vol vers le HUD (gardent leur silhouette jusqu'à l'atterrissage) */
  inFlightItemIds?: string[];
  /** ID de l'item qui vient tout juste d'atterrir (déclenche le rebond + halo) */
  justLandedId?: string | null;
  scannerActive: boolean;
  /** Coût en points du prochain scan (0 pour le 1er scan gratuit par salle, 15 ensuite) */
  scannerCostPoints?: number;
  /** True uniquement lorsque le prochain scan est le 1er scan gratuit offert dans la salle */
  isFirstFreeScan?: boolean;
  onTriggerScanner: () => void;
  newlyCollectedId?: string | null;
  onInspectCollected?: (itemId: string) => void;
  /** Ouvre la modale unifiée d'inspection flottante côté parent */
  onInspectItem?: (item: InventoryItem) => void;
  /** Permet au parent de récupérer la position exacte d'un slot pour l'animation d'envol */
  slotRefsMap?: React.RefObject<Record<string, HTMLButtonElement | null>>;
  tooltipPlacement?: 'top' | 'bottom';
}

export default function InventoryDock({
  items,
  collectedItems,
  usedItemIds = [],
  currentLevel = 1,
  roomCompleted = false,
  inFlightItemIds = [],
  justLandedId = null,
  scannerActive,
  scannerCostPoints = 0,
  isFirstFreeScan = false,
  onTriggerScanner,
  newlyCollectedId = null,
  onInspectCollected,
  onInspectItem,
  slotRefsMap,
  tooltipPlacement = 'top',
}: InventoryDockProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [localInspectedItem, setLocalInspectedItem] = useState<InventoryItem | null>(null);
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
  const activeTooltipStatus: InventoryItemLifecycleStatus = activeTooltipItem
    ? resolveInventoryItemStatus({
        item: activeTooltipItem,
        isCollected: activeTooltipCollected,
        usedItemIds,
        currentLevel,
        roomCompleted,
      })
    : 'uncollected';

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
        className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-2xl bg-slate-950/60 backdrop-blur-xl border border-white/[0.11] shadow-[0_12px_36px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.08)] max-w-full"
      >
        <div className="flex items-center gap-1.5">
          {items.map((item) => {
            const isInFlight = inFlightItemIds.includes(item.id);
            const isCollected = collectedItems.includes(item.id) && !isInFlight;
            const status = resolveInventoryItemStatus({
              item,
              isCollected,
              usedItemIds,
              currentLevel,
              roomCompleted,
            });
            const isUsedOrResolved =
              status === 'key-used' || status === 'clue-resolved';
            const isClueActive = status === 'clue-active';
            const isJustLanded = justLandedId === item.id;
            const isNew =
              newlyCollectedId === item.id && isCollected && !isUsedOrResolved;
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
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') setHoveredSlotId(item.id);
                }}
                onPointerLeave={() => {
                  if (hoveredSlotId === item.id) setHoveredSlotId(null);
                }}
                onFocus={(e) => {
                  try {
                    if (e.currentTarget.matches(':focus-visible')) {
                      setHoveredSlotId(item.id);
                    }
                  } catch {
                    setHoveredSlotId(item.id);
                  }
                }}
                onBlur={() => {
                  if (hoveredSlotId === item.id) setHoveredSlotId(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  soundManager.playClick();
                  if (isCollected) {
                    setPinnedClueId(null);
                    setHoveredSlotId(null);
                    onInspectCollected?.(item.id);
                    if (onInspectItem) {
                      onInspectItem(item);
                    } else {
                      setLocalInspectedItem(item);
                    }
                  } else {
                    setPinnedClueId((prev) =>
                      prev === item.id ? null : item.id
                    );
                  }
                }}
                data-item-status={status}
                aria-label={
                  isCollected
                    ? status === 'key-used'
                      ? `${item.name} (Accès déverrouillé)`
                      : status === 'clue-active'
                      ? `${item.name} (Utile pour l'étape en cours)`
                      : status === 'clue-resolved'
                      ? `${item.name} (Exploité)`
                      : item.name
                    : `Objet à chercher : ${item.searchClue}`
                }
                className={`group relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 overflow-visible ${
                  isCollected
                    ? status === 'key-ready'
                      ? 'bg-gradient-to-b from-amber-400/18 to-amber-950/35 hover:from-amber-400/28 hover:to-amber-900/40 border-amber-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_14px_rgba(251,191,36,0.18)]'
                      : isClueActive
                      ? 'bg-gradient-to-b from-cyan-400/20 to-slate-900/60 hover:from-cyan-400/30 hover:to-slate-800/70 border-cyan-300/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_0_16px_rgba(34,211,238,0.2)]'
                      : 'bg-gradient-to-b from-white/[0.08] to-slate-900/65 hover:from-white/[0.14] hover:to-slate-800/75 border-white/[0.16] hover:border-cyan-300/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_14px_rgba(0,0,0,0.3)]'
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
          status={activeTooltipStatus}
          slotButtonRefs={localSlotButtonRefs}
          preferredPlacement={tooltipPlacement}
        />

        <span className="w-px h-6 bg-white/12 mx-0.5 shrink-0" aria-hidden="true" />

        {(() => {
          const remainingClues = items.filter(
            (it) => !collectedItems.includes(it.id) || inFlightItemIds.includes(it.id)
          ).length;
          const isPaidScan = scannerCostPoints > 0;
          const clueSuffix =
            remainingClues > 0
              ? ` — ${remainingClues} indice${remainingClues > 1 ? 's' : ''} à repérer`
              : ' — Surligner les zones interactives';
          const costSuffix = isPaidScan
            ? ` · -${scannerCostPoints} pts`
            : isFirstFreeScan
            ? ' · 1er scan gratuit'
            : ' · Gratuit';

          return (
            <button
              type="button"
              disabled={scannerActive}
              onClick={(e) => {
                e.stopPropagation();
                if (scannerActive) return;
                onTriggerScanner();
              }}
              data-testid="room-scanner-btn"
              data-scanner-cost={scannerCostPoints}
              title={`Scanner la salle (touche S)${costSuffix}${clueSuffix}`}
              aria-label={
                isPaidScan
                  ? `Scanner la salle (coût ${scannerCostPoints} points${
                      remainingClues > 0
                        ? `, ${remainingClues} indice${remainingClues > 1 ? 's' : ''} restant${remainingClues > 1 ? 's' : ''}`
                        : ''
                    })`
                  : isFirstFreeScan
                  ? `Scanner la salle (1er scan gratuit, ${remainingClues} indice${remainingClues > 1 ? 's' : ''} restant${remainingClues > 1 ? 's' : ''})`
                  : 'Scanner la salle (gratuit)'
              }
              className={`relative h-11 sm:h-12 px-3 rounded-xl border font-mono text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                scannerActive
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300 cursor-default'
                  : isPaidScan
                  ? 'bg-white/[0.05] hover:bg-white/[0.11] text-cyan-200 border-amber-400/25 hover:border-amber-300/45 cursor-pointer'
                  : remainingClues > 0
                  ? 'bg-white/[0.06] hover:bg-white/[0.12] text-cyan-200 border-cyan-400/25 shadow-[0_0_16px_rgba(34,211,238,0.12)] cursor-pointer'
                  : 'bg-white/[0.05] hover:bg-white/[0.11] text-cyan-300/95 border-white/12 cursor-pointer'
              }`}
            >
              <ScanSearch className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">
                {scannerActive ? 'Scan…' : 'Scanner'}
              </span>
              {!scannerActive && isPaidScan ? (
                <span
                  aria-hidden="true"
                  className="text-[10px] font-mono tabular-nums text-amber-300/95"
                >
                  · -{scannerCostPoints} pts
                </span>
              ) : remainingClues > 0 && !scannerActive ? (
                <span
                  aria-hidden="true"
                  className="text-[10px] font-mono tabular-nums text-amber-300/95"
                >
                  · {remainingClues}
                </span>
              ) : null}
            </button>
          );
        })()}
      </div>

      {/* Standalone fallback showcase if parent does not supply onInspectItem */}
      {!onInspectItem && (
        <ItemInspectionShowcase
          item={localInspectedItem}
          mode="inspect"
          onClose={() => setLocalInspectedItem(null)}
        />
      )}
    </>
  );
}
