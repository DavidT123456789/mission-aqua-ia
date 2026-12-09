import React, { useState, useRef, useLayoutEffect, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { HotspotStatus, InventoryItem, RoomHotspot, StageVisualConfig } from '../types';
import { ACT1_STAGE_VISUALS } from '../data/act1Data';
import { EASE_OUT_EXPO } from '../../utils/motion';
import {
  clampTooltipRectToBounds,
  getHotspotTooltipAnchor,
} from '../utils/tooltipPosition';

export type RoomEvolutionStage = number;

interface SceneStage25DProps {
  alertImageUrl: string;
  stabilizedImageUrl: string;
  stabilizationRatio: number;
  evolutionStage?: RoomEvolutionStage;
  evolutionPulseKey?: number;
  visualConfig?: StageVisualConfig;
  hotspots: RoomHotspot[];
  items?: InventoryItem[];
  collectedItems?: string[];
  getStatus: (hotspot: RoomHotspot) => HotspotStatus;
  onHotspotClick: (hotspot: RoomHotspot, sourceRect?: DOMRect) => void;
  highlightedHotspotId?: string | null;
  scannerActive?: boolean;
  zoomOrigin?: { x: number; y: number } | null;
  overlay?: React.ReactNode;
  onStageBackdropClick?: () => void;
}

function resolveStageFromRatio(ratio: number, maxStage: number): number {
  if (ratio >= 0.99) return maxStage;
  if (ratio <= 0) return 0;
  return Math.max(0, Math.min(maxStage, Math.round(ratio * maxStage)));
}

function getZoneTone(status: HotspotStatus) {
  switch (status) {
    case 'active-objective':
      return {
        glow: 'bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.28)_0%,transparent_72%)] ring-1 ring-cyan-300/70 shadow-[0_0_24px_rgba(34,211,238,0.35)]',
        scannerRing: 'ring-2 ring-cyan-300/80 bg-cyan-400/15',
        pill: 'bg-slate-950/95 border-cyan-400/50 text-cyan-100',
        subText: null as string | null,
      };
    case 'completed':
      return {
        glow: 'bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.22)_0%,transparent_72%)] ring-1 ring-emerald-400/55',
        scannerRing: '',
        pill: 'bg-slate-950/90 border-emerald-500/40 text-emerald-200',
        subText: 'Stabilisé',
      };
    case 'collected':
      return {
        glow: 'bg-emerald-400/[0.06] ring-1 ring-emerald-400/35',
        scannerRing: '',
        pill: 'bg-slate-950/90 border-emerald-500/35 text-emerald-200',
        subText: 'Archivé',
      };
    case 'locked':
      return {
        glow: 'bg-[radial-gradient(ellipse_at_center,rgba(148,163,184,0.16)_0%,transparent_72%)] ring-1 ring-white/30',
        scannerRing: 'ring-1 ring-white/25 bg-slate-900/20',
        pill: 'bg-slate-950/90 border-white/15 text-slate-300',
        subText: 'Verrouillé',
      };
    default:
      return {
        glow: 'bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.24)_0%,transparent_72%)] ring-1 ring-amber-300/65 shadow-[0_0_20px_rgba(251,191,36,0.28)]',
        scannerRing: 'ring-2 ring-amber-300/75 bg-amber-400/12',
        pill: 'bg-slate-950/95 border-amber-400/45 text-amber-100',
        subText: null as string | null,
      };
  }
}

interface HotspotLabelPillProps {
  hotspot: RoomHotspot;
  stageRef: React.RefObject<HTMLDivElement | null>;
  pillClassName: string;
  subText: string | null;
}

function HotspotLabelPill({
  hotspot,
  stageRef,
  pillClassName,
  subText,
}: HotspotLabelPillProps) {
  const anchor = getHotspotTooltipAnchor(hotspot);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const stageEl = stageRef.current;
      const anchorEl = anchorRef.current;
      if (!stageEl || !anchorEl) return;
      const stageRect = stageEl.getBoundingClientRect();
      const rawRect = anchorEl.getBoundingClientRect();
      if (stageRect.width === 0 || rawRect.width === 0) return;
      const scale = anchorEl.offsetWidth > 0 ? rawRect.width / anchorEl.offsetWidth : 1;
      const next = clampTooltipRectToBounds(rawRect, stageRect, {
        scale,
        padX: 16,
        padY: 12,
      });
      setOffset((prev) => (prev.dx === next.dx && prev.dy === next.dy ? prev : next));
    };

    measure();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(stageRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [hotspot.id, hotspot.x, hotspot.y, hotspot.width, hotspot.height, hotspot.label, subText, anchor.className, stageRef]);

  return (
    <div
      ref={anchorRef}
      className={`pointer-events-none absolute ${anchor.className}`}
    >
      <div
        style={
          offset.dx !== 0 || offset.dy !== 0
            ? { transform: `translate3d(${offset.dx}px, ${offset.dy}px, 0)` }
            : undefined
        }
        className={`w-max max-w-[min(220px,80vw)] sm:whitespace-nowrap px-2.5 py-1 rounded-lg border backdrop-blur-md shadow-xl text-center transition-opacity duration-150 ${pillClassName}`}
      >
        <span className="block text-[11px] font-semibold leading-tight">
          {hotspot.label}
        </span>
        {subText && (
          <span className="block text-[9.5px] font-mono opacity-80 leading-tight">
            {subText}
          </span>
        )}
      </div>
    </div>
  );
}

interface CollectedEmptyPatchesProps {
  items: InventoryItem[];
  collectedSet: Set<string>;
  variant: 'alert' | 'stabilized';
  prefersReducedMotion: boolean;
}

function CollectedEmptyPatches({
  items,
  collectedSet,
  variant,
  prefersReducedMotion,
}: CollectedEmptyPatchesProps) {
  return (
    <AnimatePresence initial={false}>
      {items.map((item) => {
        const patch = item.emptyPatch;
        if (!patch || !collectedSet.has(item.id)) return null;
        return (
          <motion.img
            key={`${item.id}-${variant}`}
            src={variant === 'alert' ? patch.alertSrc : patch.stabilizedSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: 'easeOut' }}
            style={{
              left: `${patch.left}%`,
              top: `${patch.top}%`,
              width: `${patch.width}%`,
              height: `${patch.height}%`,
            }}
            className="absolute pointer-events-none select-none"
          />
        );
      })}
    </AnimatePresence>
  );
}

export default function SceneStage25D({
  alertImageUrl,
  stabilizedImageUrl,
  stabilizationRatio,
  evolutionStage,
  evolutionPulseKey = 0,
  visualConfig = ACT1_STAGE_VISUALS,
  hotspots,
  items = [],
  collectedItems = [],
  getStatus,
  onHotspotClick,
  highlightedHotspotId = null,
  scannerActive = false,
  zoomOrigin = null,
  overlay,
  onStageBackdropClick,
}: SceneStage25DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const collectedSet = useMemo(() => new Set(collectedItems), [collectedItems]);
  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const it of items) map.set(it.id, it);
    return map;
  }, [items]);

  const maxStage = visualConfig.maxStage;
  const stage = Math.max(
    0,
    Math.min(
      maxStage,
      evolutionStage ?? resolveStageFromRatio(stabilizationRatio, maxStage)
    )
  );

  const crossfades = visualConfig.globalCrossfadeByStage;
  const globalCrossfadeOpacity =
    crossfades[Math.min(stage, crossfades.length - 1)] ?? (stage >= maxStage ? 1 : 0);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType === 'touch' || zoomOrigin) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({
      x: Number((-nx * 10).toFixed(2)),
      y: Number((-ny * 7).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const pulseTarget =
    visualConfig.pulseTargets[stage] ??
    visualConfig.pulseTargets[1] ?? { x: '50%', y: '50%' };
  const isEmeraldPulse = visualConfig.pulseTone === 'emerald';

  return (
    <div
      ref={stageRef}
      onClick={() => onStageBackdropClick?.()}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full aspect-video mx-auto rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-slate-950 shadow-[0_28px_80px_rgba(0,0,0,0.82)] select-none"
    >
      {/* 2.5D Camera & Parallax Layer */}
      <motion.div
        animate={
          zoomOrigin
            ? {
                scale: 1.24,
                x: `${(50 - zoomOrigin.x) * 0.22}%`,
                y: `${(50 - zoomOrigin.y) * 0.22}%`,
              }
            : prefersReducedMotion
            ? { scale: 1, x: 0, y: 0 }
            : {
                scale: 1.025,
                x: parallax.x,
                y: parallax.y,
              }
        }
        transition={
          zoomOrigin
            ? { duration: 0.36, ease: EASE_OUT_EXPO }
            : { type: 'spring', stiffness: 120, damping: 24, mass: 0.6 }
        }
        className="absolute inset-0 w-full h-full"
      >
        {/* Base Alert Layer + Empty Patches for Collected Physical Items */}
        <img
          src={alertImageUrl}
          alt={visualConfig.altText}
          className="absolute inset-0 w-full h-full object-cover"
          draggable={false}
        />
        <CollectedEmptyPatches
          items={items}
          collectedSet={collectedSet}
          variant="alert"
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Subtle Global Atmosphere Crossfade */}
        <div
          aria-hidden="true"
          style={{ opacity: globalCrossfadeOpacity }}
          className="absolute inset-0 w-full h-full transition-opacity duration-1000 ease-out pointer-events-none"
        >
          <img
            src={stabilizedImageUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            draggable={false}
          />
          <CollectedEmptyPatches
            items={items}
            collectedSet={collectedSet}
            variant="stabilized"
            prefersReducedMotion={prefersReducedMotion}
          />
        </div>

        {/* Progressive Localized Zone Reveals */}
        {visualConfig.revealMasks.map((mask, idx) => (
          <React.Fragment key={idx}>
            <div
              aria-hidden="true"
              style={{
                opacity: stage >= mask.minStage ? 1 : 0,
                maskImage: mask.maskImage,
                WebkitMaskImage: mask.maskImage,
              }}
              className="absolute inset-0 w-full h-full transition-opacity duration-1000 ease-out pointer-events-none"
            >
              <img
                src={stabilizedImageUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
                draggable={false}
              />
              <CollectedEmptyPatches
                items={items}
                collectedSet={collectedSet}
                variant="stabilized"
                prefersReducedMotion={prefersReducedMotion}
              />
            </div>
            {mask.glow && (
              <div
                style={{
                  left: mask.glow.left,
                  top: mask.glow.top,
                  opacity: stage >= mask.minStage ? 1 : 0,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${mask.glow.sizeClass} rounded-full ${mask.glow.colorClass} blur-xl transition-opacity duration-1000 pointer-events-none`}
              />
            )}
          </React.Fragment>
        ))}

        {/* Ambient Steam / Sunray Effects */}
        {!prefersReducedMotion && visualConfig.ambientEffects.length > 0 && (
          <div className="absolute inset-0 pointer-events-none">
            {visualConfig.ambientEffects.map((effect, idx) => {
              let effectOpacity = 1;
              if (effect.fadeOutAtStage !== undefined) {
                if (stage >= effect.fadeOutAtStage) effectOpacity = 0;
                else if (stage === effect.fadeOutAtStage - 1) effectOpacity = 0.8;
              }
              if (effect.fadeInAtStage !== undefined) {
                effectOpacity = stage >= effect.fadeInAtStage ? 0.9 : 0;
              }

              return (
                <div
                  key={idx}
                  style={{
                    left: effect.left,
                    top: effect.top,
                    opacity: effectOpacity,
                    animationDelay: effect.delay,
                    animationDuration: effect.duration,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 ${effect.sizeClass} rounded-full transition-opacity duration-1000 ${
                    effect.kind === 'sunray'
                      ? 'bg-[radial-gradient(circle,rgba(253,224,71,0.22)_0%,rgba(52,211,153,0.10)_45%,transparent_72%)] blur-2xl animate-pulse'
                      : 'bg-[radial-gradient(circle,rgba(241,245,249,0.34)_0%,rgba(226,232,240,0.14)_45%,transparent_72%)] blur-md animate-steam-rise'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Dynamic Status Beacons */}
        {visualConfig.beacons.map((beacon, idx) => {
          const isResolved = stage >= beacon.resolveAtStage;
          const resolvedClass = beacon.resolvedClass ?? 'bg-emerald-400/40';
          const alertBase = beacon.alertClass ?? 'bg-rose-500/45';
          const alertAnim =
            !isResolved && beacon.pulseOnAlert !== false && !prefersReducedMotion
              ? 'animate-pulse'
              : '';
          return (
            <div
              key={idx}
              style={{ left: beacon.left, top: beacon.top }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${beacon.sizeClass} rounded-full blur-xl pointer-events-none transition-colors duration-1000 ${
                isResolved ? resolvedClass : `${alertBase} ${alertAnim}`
              }`}
            />
          );
        })}

        {/* Live Stabilization Pulse Wave when returning to room after solving */}
        <AnimatePresence>
          {evolutionPulseKey > 0 && !prefersReducedMotion && (
            <motion.div
              key={`pulse-${evolutionPulseKey}`}
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.05, ease: 'easeOut' }}
              className="absolute inset-0 pointer-events-none z-20 overflow-hidden"
            >
              <motion.div
                initial={{ scale: 0.25, opacity: 0.9 }}
                animate={{ scale: 2.3, opacity: 0 }}
                transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
                style={{ left: pulseTarget.x, top: pulseTarget.y }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border-2 ${
                  isEmeraldPulse
                    ? 'border-emerald-300/75 bg-[radial-gradient(circle,rgba(52,211,153,0.35)_0%,transparent_70%)]'
                    : 'border-cyan-300/75 bg-[radial-gradient(circle,rgba(34,211,238,0.35)_0%,transparent_70%)]'
                }`}
              />
              <motion.div
                initial={{ x: '-35%' }}
                animate={{ x: '135%' }}
                transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
                className={`absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent ${
                  isEmeraldPulse ? 'via-emerald-300/18' : 'via-cyan-300/18'
                } to-transparent skew-x-[-18deg]`}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Invisible-at-rest Point & Click Interactive Zones */}
        {hotspots.map((hotspot) => {
          const status = getStatus(hotspot);
          const itemDef =
            hotspot.kind === 'item' && hotspot.itemId
              ? itemsById.get(hotspot.itemId)
              : undefined;
          // Physical items removed from the room no longer leave a ghost hitbox in the scene
          if (status === 'collected' && itemDef?.emptyPatch) {
            return null;
          }

          const tone = getZoneTone(status);
          const isHighlighted = highlightedHotspotId === hotspot.id;
          const isHovered = hoveredId === hotspot.id;
          const isExitReady =
            hotspot.kind === 'exit' && status === 'active-objective';
          const isScanTarget =
            scannerActive &&
            status !== 'completed' &&
            status !== 'collected' &&
            status !== 'locked';
          const showLabel =
            !zoomOrigin &&
            (isHovered || isHighlighted || isScanTarget || isExitReady);

          return (
            <button
              key={hotspot.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHotspotClick(hotspot, e.currentTarget.getBoundingClientRect());
              }}
              onMouseEnter={() => setHoveredId(hotspot.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(hotspot.id)}
              onBlur={() => setHoveredId(null)}
              aria-label={`${hotspot.label}${tone.subText ? ` (${tone.subText})` : ''}`}
              style={{
                left: `${hotspot.x}%`,
                top: `${hotspot.y}%`,
                width: `${hotspot.width ?? 10}%`,
                height: `${hotspot.height ?? 12}%`,
              }}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl cursor-pointer transition-all duration-200 focus:outline-none ${
                isHovered
                  ? `z-30 ${tone.glow}`
                  : isHighlighted || isScanTarget
                  ? `z-25 ${tone.scannerRing} ${prefersReducedMotion ? '' : 'animate-pulse'}`
                  : isExitReady
                  ? 'z-20 ring-1 ring-emerald-400/60 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.18)_0%,transparent_72%)]'
                  : 'z-10 bg-transparent'
              }`}
            >
              {/* Subtle Floating Label Pill (only on hover/focus, scan, ping, or open exit) */}
              {showLabel && (
                <HotspotLabelPill
                  hotspot={hotspot}
                  stageRef={stageRef}
                  pillClassName={tone.pill}
                  subText={tone.subText}
                />
              )}
            </button>
          );
        })}
      </motion.div>

      {/* Subtle Inner Frame Edge */}
      <div className="absolute inset-0 rounded-2xl sm:rounded-3xl ring-1 ring-inset ring-white/10 pointer-events-none" />

      {/* Diegetic Overlay Slot (Companion, HUD controls) */}
      {overlay && !zoomOrigin && (
        <div className="absolute inset-0 z-40 pointer-events-none">
          {overlay}
        </div>
      )}
    </div>
  );
}
