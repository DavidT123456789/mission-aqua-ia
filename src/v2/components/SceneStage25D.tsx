import React, { useState, useRef, useLayoutEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { HotspotStatus, RoomHotspot } from '../types';
import { EASE_OUT_EXPO } from '../../utils/motion';
import {
  clampTooltipRectToBounds,
  getHotspotTooltipAnchor,
} from '../utils/tooltipPosition';

export type RoomEvolutionStage = 0 | 1 | 2 | 3;

interface SceneStage25DProps {
  alertImageUrl: string;
  stabilizedImageUrl: string;
  stabilizationRatio: number;
  evolutionStage?: RoomEvolutionStage;
  evolutionPulseKey?: number;
  hotspots: RoomHotspot[];
  getStatus: (hotspot: RoomHotspot) => HotspotStatus;
  onHotspotClick: (hotspot: RoomHotspot) => void;
  highlightedHotspotId?: string | null;
  scannerActive?: boolean;
  zoomOrigin?: { x: number; y: number } | null;
  overlay?: React.ReactNode;
  onStageBackdropClick?: () => void;
}

const STEAM_VENTS = [
  { left: '20.5%', top: '39%', size: 'w-16 h-16', delay: '0s', duration: '3.2s' },
  { left: '34.5%', top: '34%', size: 'w-20 h-20', delay: '0.9s', duration: '3.8s' },
  { left: '40.5%', top: '43%', size: 'w-14 h-14', delay: '1.7s', duration: '3.0s' },
  { left: '45.5%', top: '53%', size: 'w-16 h-16', delay: '0.4s', duration: '3.5s' },
];

const PULSE_TARGETS: Record<1 | 2 | 3, { x: string; y: string }> = {
  1: { x: '14%', y: '82%' },
  2: { x: '31.5%', y: '55%' },
  3: { x: '74%', y: '54%' },
};

function resolveStageFromRatio(ratio: number): RoomEvolutionStage {
  if (ratio >= 0.99) return 3;
  if (ratio >= 0.6) return 2;
  if (ratio >= 0.3) return 1;
  return 0;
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

export default function SceneStage25D({
  alertImageUrl,
  stabilizedImageUrl,
  stabilizationRatio,
  evolutionStage,
  evolutionPulseKey = 0,
  hotspots,
  getStatus,
  onHotspotClick,
  highlightedHotspotId = null,
  scannerActive = false,
  zoomOrigin = null,
  overlay,
  onStageBackdropClick,
}: SceneStage25DProps) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const stage: RoomEvolutionStage =
    evolutionStage ?? resolveStageFromRatio(stabilizationRatio);

  const globalCrossfadeOpacity =
    stage === 0 ? 0 : stage === 1 ? 0.2 : stage === 2 ? 0.48 : 1;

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
    stage >= 1 ? PULSE_TARGETS[stage as 1 | 2 | 3] : PULSE_TARGETS[1];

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
        {/* Base Alert Layer */}
        <img
          src={alertImageUrl}
          alt="Station de pompage et de contrôle HYDRA"
          className="absolute inset-0 w-full h-full object-cover"
          draggable={false}
        />

        {/* Subtle Global Atmosphere Crossfade */}
        <img
          src={stabilizedImageUrl}
          alt=""
          aria-hidden="true"
          style={{ opacity: globalCrossfadeOpacity }}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-out pointer-events-none"
          draggable={false}
        />

        {/* Localized Zone 1 Reveal (Desk + Tablet after N1) */}
        <img
          src={stabilizedImageUrl}
          alt=""
          aria-hidden="true"
          style={{
            opacity: stage >= 1 ? 1 : 0,
            maskImage:
              'radial-gradient(ellipse 36% 42% at 15% 84%, black 42%, transparent 82%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 36% 42% at 15% 84%, black 42%, transparent 82%)',
          }}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-out pointer-events-none"
          draggable={false}
        />

        {/* Localized Zone 2 Reveal (Entire Left Half: Desk + 5-Valve Manifold + Left Ceiling after N2) */}
        <img
          src={stabilizedImageUrl}
          alt=""
          aria-hidden="true"
          style={{
            opacity: stage >= 2 ? 1 : 0,
            maskImage:
              'linear-gradient(to right, black 0%, black 49%, transparent 66%)',
            WebkitMaskImage:
              'linear-gradient(to right, black 0%, black 49%, transparent 66%)',
          }}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-out pointer-events-none"
          draggable={false}
        />

        {/* Active Tablet Calm Cyan Glow (Stage >= 1) */}
        <div
          style={{ opacity: stage >= 1 ? 1 : 0 }}
          className="absolute left-[10.5%] top-[80.5%] -translate-x-1/2 -translate-y-1/2 w-24 h-16 rounded-full bg-cyan-400/20 blur-xl transition-opacity duration-1000 pointer-events-none"
        />

        {/* Animated Steam Plumes over Copper Manifold (Stages 0 & 1 -> shut off at Stage 2+) */}
        {!prefersReducedMotion && (
          <div
            style={{ opacity: stage >= 2 ? 0 : stage === 1 ? 0.85 : 1 }}
            className="absolute inset-0 pointer-events-none transition-opacity duration-1000"
          >
            {STEAM_VENTS.map((vent, idx) => (
              <div
                key={idx}
                style={{
                  left: vent.left,
                  top: vent.top,
                  animationDelay: vent.delay,
                  animationDuration: vent.duration,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${vent.size} rounded-full bg-[radial-gradient(circle,rgba(241,245,249,0.34)_0%,rgba(226,232,240,0.14)_45%,transparent_72%)] blur-md animate-steam-rise`}
              />
            ))}
          </div>
        )}

        {/* Left Ceiling Alert Beacon (Red in Stages 0-1 -> Calm Emerald/Cyan in Stage 2+) */}
        <div
          className={`absolute left-[31%] top-[11%] -translate-x-1/2 -translate-y-1/2 w-20 h-10 rounded-full blur-xl pointer-events-none transition-colors duration-1000 ${
            stage >= 2
              ? 'bg-emerald-400/35'
              : prefersReducedMotion
              ? 'bg-rose-500/45'
              : 'bg-rose-500/50 animate-pulse'
          }`}
        />

        {/* Central Corridor Beacon (Red in Stages 0-2 -> Emerald in Stage 3) */}
        <div
          className={`absolute left-[52%] top-[51%] -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full blur-xl pointer-events-none transition-colors duration-1000 ${
            stage >= 3
              ? 'bg-emerald-400/40'
              : prefersReducedMotion
              ? 'bg-rose-500/40'
              : 'bg-rose-500/45 animate-pulse'
          }`}
        />

        {/* Holographic Table Glow (Alert tint in Stages 0-2 -> Calm Turquoise in Stage 3) */}
        <div
          className={`absolute left-[68.5%] top-[52%] -translate-x-1/2 -translate-y-1/2 w-40 h-28 rounded-full blur-2xl pointer-events-none transition-colors duration-1000 ${
            stage >= 3 ? 'bg-cyan-400/25' : 'bg-rose-500/15'
          }`}
        />

        {/* Far-Right Blast Door Beacon (Red Locked in Stages 0-2 -> Emerald Unlocked in Stage 3) */}
        <div
          className={`absolute left-[96.5%] top-[44%] -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full blur-xl pointer-events-none transition-colors duration-1000 ${
            stage >= 3
              ? 'bg-emerald-400/65'
              : prefersReducedMotion
              ? 'bg-rose-500/45'
              : 'bg-rose-500/55 animate-pulse'
          }`}
        />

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
                className="absolute -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border-2 border-cyan-300/75 bg-[radial-gradient(circle,rgba(34,211,238,0.35)_0%,transparent_70%)]"
              />
              <motion.div
                initial={{ x: '-35%' }}
                animate={{ x: '135%' }}
                transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
                className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-300/18 to-transparent skew-x-[-18deg]"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Invisible-at-rest Point & Click Interactive Zones */}
        {hotspots.map((hotspot) => {
          const status = getStatus(hotspot);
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
                onHotspotClick(hotspot);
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
