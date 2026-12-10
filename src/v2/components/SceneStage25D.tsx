import React, { useState, useRef, useLayoutEffect, useEffect, useMemo } from 'react';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import type {
  DepthLayerId,
  HotspotStatus,
  InventoryItem,
  RoomDepthPlane,
  RoomHotspot,
  RoomInteractiveContainer,
  StageVisualConfig,
} from '../types';
import { ACT1_STAGE_VISUALS } from '../data/act1Data';
import { EASE_OUT_EXPO } from '../../utils/motion';
import { soundManager } from '../../utils/soundManager';
import {
  clamp,
  computeLayerOffset,
  computeViewportOverscanScale,
} from '../utils/parallaxMath';
import {
  clampTooltipRectToBounds,
  getHotspotTooltipAnchor,
} from '../utils/tooltipPosition';
import { computeFullScreenStageLayout } from '../utils/viewportStageMath';

export type RoomEvolutionStage = number;

const MULTI_PLANE_MAX_SHIFT_X = 28;
const MULTI_PLANE_MAX_SHIFT_Y = 14;

const LAYER_Z_INDEX: Record<DepthLayerId, string> = {
  far: 'z-10',
  mid: 'z-20',
  near: 'z-30',
};

interface SceneStage25DProps {
  alertImageUrl: string;
  stabilizedImageUrl: string;
  parallaxPlanes?: RoomDepthPlane[];
  interactiveContainers?: RoomInteractiveContainer[];
  openContainerIds?: string[];
  onToggleContainer?: (containerId: string) => void;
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
  fullScreen?: boolean;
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

function getPropHoverFilter(
  glowTone: 'cyan' | 'amber',
  isHighlighted: boolean,
  isHovered: boolean
): string {
  if (!isHovered && !isHighlighted) return 'none';
  if (glowTone === 'cyan') {
    return isHovered
      ? 'drop-shadow(0 0 8px rgba(34,211,238,0.92)) drop-shadow(0 0 2px rgba(165,243,252,0.95)) drop-shadow(0 7px 10px rgba(0,0,0,0.5))'
      : 'drop-shadow(0 0 10px rgba(34,211,238,0.85)) drop-shadow(0 0 3px rgba(103,232,249,0.9))';
  }
  return isHovered
    ? 'drop-shadow(0 0 8px rgba(251,191,36,0.9)) drop-shadow(0 0 2px rgba(254,240,138,0.95)) drop-shadow(0 7px 10px rgba(0,0,0,0.5))'
    : 'drop-shadow(0 0 10px rgba(251,191,36,0.8)) drop-shadow(0 0 3px rgba(253,224,71,0.9))';
}

interface HotspotLabelPillProps {
  hotspot: RoomHotspot;
  stageRef: React.RefObject<HTMLDivElement | null>;
  stageLayoutKey: string;
  topCropRatio?: number;
  planeDepth?: number;
  parallaxDisabled?: boolean;
  parallaxX?: MotionValue<number>;
  parallaxY?: MotionValue<number>;
  pillClassName: string;
  subText: string | null;
}

function HotspotLabelPill({
  hotspot,
  stageRef,
  stageLayoutKey,
  topCropRatio = 0,
  planeDepth = 0,
  parallaxDisabled = true,
  parallaxX,
  parallaxY,
  pillClassName,
  subText,
}: HotspotLabelPillProps) {
  const anchor = getHotspotTooltipAnchor(hotspot, { topCropRatio });
  const anchorRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });

  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    const anchorEl = anchorRef.current;
    if (!stageEl || !anchorEl) return;
    const stageRect = stageEl.getBoundingClientRect();
    const rawRect = anchorEl.getBoundingClientRect();
    if (stageRect.width === 0 || rawRect.width === 0) return;

    const scale = anchorEl.offsetWidth > 0 ? rawRect.width / anchorEl.offsetWidth : 1;
    const shiftX = parallaxDisabled || !parallaxX ? 0 : parallaxX.get();
    const shiftY = parallaxDisabled || !parallaxY ? 0 : parallaxY.get();
    const restRect = {
      left: rawRect.left - shiftX,
      right: rawRect.right - shiftX,
      top: rawRect.top - shiftY,
      bottom: rawRect.bottom - shiftY,
      width: rawRect.width,
      height: rawRect.height,
    };

    const visibleLeft = Math.max(stageRect.left, 0);
    const visibleRight = Math.min(stageRect.right, window.innerWidth);
    const visibleTop = Math.max(stageRect.top, 56);
    const visibleBottom = Math.min(stageRect.bottom, window.innerHeight);
    const visibleBounds = {
      left: visibleLeft,
      right: visibleRight,
      top: visibleTop,
      bottom: visibleBottom,
      width: Math.max(0, visibleRight - visibleLeft),
      height: Math.max(0, visibleBottom - visibleTop),
    };

    const maxTravelX = parallaxDisabled ? 0 : 0.5 * MULTI_PLANE_MAX_SHIFT_X * planeDepth;
    const maxTravelY = parallaxDisabled ? 0 : 0.5 * MULTI_PLANE_MAX_SHIFT_Y * planeDepth;
    const padX = 10 + Math.ceil(maxTravelX);
    const padY = 10 + Math.ceil(maxTravelY);

    const next = clampTooltipRectToBounds(restRect, visibleBounds, {
      scale,
      padX,
      padY,
    });
    setOffset((prev) => (prev.dx === next.dx && prev.dy === next.dy ? prev : next));
  }, [
    hotspot.id,
    hotspot.x,
    hotspot.y,
    hotspot.width,
    hotspot.height,
    hotspot.label,
    subText,
    anchor.className,
    stageRef,
    stageLayoutKey,
    planeDepth,
    parallaxDisabled,
    parallaxX,
    parallaxY,
  ]);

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

interface LayerScenePropsProps {
  items: InventoryItem[];
  collectedSet: Set<string>;
  openContainerSet: Set<string>;
  hoveredItemId: string | null;
  highlightedItemId: string | null;
  scannerActive: boolean;
  isStabilized: boolean;
  prefersReducedMotion: boolean;
}

/**
 * Architecture inversée : affiche les sprites RGBA natifs des objets physiques
 * directement soudés à leur plan de profondeur tant qu'ils ne sont pas collectés,
 * avec élévation et halo subtil au survol avant disparition au clic.
 */
function LayerSceneProps({
  items,
  collectedSet,
  openContainerSet,
  hoveredItemId,
  highlightedItemId,
  scannerActive,
  isStabilized,
  prefersReducedMotion,
}: LayerScenePropsProps) {
  return (
    <AnimatePresence initial={false}>
      {items.map((item) => {
        const prop = item.sceneProp;
        if (!prop || collectedSet.has(item.id)) return null;
        if (prop.containedIn && !openContainerSet.has(prop.containedIn)) return null;

        const isHovered = hoveredItemId === item.id;
        const isCueActive = highlightedItemId === item.id || scannerActive;
        const glowTone = prop.hoverGlow ?? (item.kind === 'key' ? 'cyan' : 'amber');
        const filter = getPropHoverFilter(glowTone, isCueActive, isHovered);
        const src = isStabilized && prop.stabilizedSrc ? prop.stabilizedSrc : prop.src;
        const baseRotate = prop.rotateDeg ?? 0;
        const isContained = Boolean(prop.containedIn);

        return (
          <motion.img
            key={`scene-prop-${item.id}`}
            data-scene-prop={item.id}
            data-scene-prop-layer={prop.layer}
            src={src}
            alt=""
            aria-hidden="true"
            draggable={false}
            decoding="async"
            fetchPriority="high"
            initial={
              isContained && !prefersReducedMotion
                ? { opacity: 0, scale: 0.88, y: 4, rotate: baseRotate }
                : false
            }
            animate={{
              opacity: 1,
              y: isHovered && !prefersReducedMotion ? -4 : 0,
              scale: isHovered && !prefersReducedMotion ? 1.055 : 1,
              rotate: baseRotate,
            }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    opacity: 0,
                    scale: 0.88,
                    y: -8,
                    transition: { duration: 0.14, ease: 'easeOut' },
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.18,
              ease: EASE_OUT_EXPO,
            }}
            style={{
              left: `${prop.left}%`,
              top: `${prop.top}%`,
              width: `${prop.width}%`,
              height: `${prop.height}%`,
              filter,
              transition: 'filter 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className={`absolute object-contain pointer-events-none select-none z-[15] ${
              isCueActive && !isHovered && !prefersReducedMotion ? 'animate-pulse' : ''
            }`}
          />
        );
      })}
    </AnimatePresence>
  );
}

interface HotspotButtonListProps {
  hotspots: RoomHotspot[];
  itemsById: Map<string, InventoryItem>;
  openContainerSet: Set<string>;
  getStatus: (hotspot: RoomHotspot) => HotspotStatus;
  onHotspotClick: (hotspot: RoomHotspot, sourceRect?: DOMRect) => void;
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  highlightedHotspotId: string | null;
  scannerActive: boolean;
  zoomOrigin: { x: number; y: number } | null;
  prefersReducedMotion: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  stageLayoutKey?: string;
  topCropRatio?: number;
  renderLabels?: boolean;
}

function HotspotButtonList({
  hotspots,
  itemsById,
  openContainerSet,
  getStatus,
  onHotspotClick,
  hoveredId,
  setHoveredId,
  highlightedHotspotId,
  scannerActive,
  zoomOrigin,
  prefersReducedMotion,
  stageRef,
  stageLayoutKey = '',
  topCropRatio = 0,
  renderLabels = true,
}: HotspotButtonListProps) {
  return (
    <>
      {hotspots.map((hotspot) => {
        if (hotspot.containedIn && !openContainerSet.has(hotspot.containedIn)) {
          return null;
        }
        const status = getStatus(hotspot);
        const itemDef =
          hotspot.kind === 'item' && hotspot.itemId
            ? itemsById.get(hotspot.itemId)
            : undefined;
        const isPhysicalRemovable = Boolean(itemDef?.sceneProp);
        // Physical items removed from the room no longer leave a ghost hitbox in the scene
        if (status === 'collected' && isPhysicalRemovable) {
          return null;
        }

        const hasSceneProp = Boolean(itemDef?.sceneProp);
        const isContained = Boolean(hotspot.containedIn);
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

        // When an uncollected item has a native RGBA sceneProp, the sprite itself lifts & glows
        // instead of painting a rectangular box over the tabletop.
        const zLayer = isContained
          ? 'z-[35]'
          : isHovered
          ? 'z-30'
          : isHighlighted || isScanTarget
          ? 'z-25'
          : 'z-20';
        const boxHighlightClass = hasSceneProp
          ? isHovered
            ? `${zLayer} bg-transparent focus-visible:ring-2 focus-visible:ring-cyan-300/75`
            : `${zLayer} bg-transparent`
          : isHovered
          ? `${zLayer} ${tone.glow}`
          : isHighlighted || isScanTarget
          ? `${zLayer} ${tone.scannerRing} ${prefersReducedMotion ? '' : 'animate-pulse'}`
          : isExitReady
          ? `${zLayer} ring-1 ring-emerald-400/60 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.18)_0%,transparent_72%)]`
          : `${zLayer} bg-transparent`;

        return (
          <button
            key={hotspot.id}
            type="button"
            data-hotspot-id={hotspot.id}
            data-hotspot-layer={hotspot.layer ?? 'far'}
            onClick={(e) => {
              e.stopPropagation();
              onHotspotClick(hotspot, e.currentTarget.getBoundingClientRect());
            }}
            onMouseEnter={() => {
              setHoveredId(hotspot.id);
              if (status !== 'locked') {
                soundManager.playHotspotHover();
              }
            }}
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
            className={`group pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl cursor-pointer transition-[opacity,box-shadow,background-color] duration-200 focus:outline-none ${boxHighlightClass}`}
          >
            {renderLabels && showLabel && (
              <HotspotLabelPill
                hotspot={hotspot}
                stageRef={stageRef}
                stageLayoutKey={stageLayoutKey}
                topCropRatio={topCropRatio}
                pillClassName={tone.pill}
                subText={tone.subText}
              />
            )}
          </button>
        );
      })}
    </>
  );
}

interface DepthPlaneTooltipLayerProps {
  plane: RoomDepthPlane;
  smoothX: MotionValue<number>;
  smoothY: MotionValue<number>;
  uniformScale: number;
  parallaxDisabled: boolean;
  planeHotspots: RoomHotspot[];
  planeContainers: RoomInteractiveContainer[];
  itemsById: Map<string, InventoryItem>;
  collectedSet: Set<string>;
  openContainerSet: Set<string>;
  getStatus: (hotspot: RoomHotspot) => HotspotStatus;
  hoveredId: string | null;
  highlightedHotspotId: string | null;
  scannerActive: boolean;
  zoomOrigin: { x: number; y: number } | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  stageLayoutKey: string;
  topCropRatio: number;
}

interface VisibleContainerEntry {
  container: RoomInteractiveContainer;
  isOpen: boolean;
  hasUncollectedItem: boolean;
  isHovered: boolean;
  isHighlighted: boolean;
}

interface VisibleHotspotEntry {
  hotspot: RoomHotspot;
  status: HotspotStatus;
  isHovered: boolean;
  isHighlighted: boolean;
}

interface DepthPlaneTooltipMotionOverlayProps {
  plane: RoomDepthPlane;
  smoothX: MotionValue<number>;
  smoothY: MotionValue<number>;
  uniformScale: number;
  parallaxDisabled: boolean;
  visibleContainers: VisibleContainerEntry[];
  visibleHotspots: VisibleHotspotEntry[];
  hoveredId: string | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  stageLayoutKey: string;
  topCropRatio: number;
}

function DepthPlaneTooltipMotionOverlay({
  plane,
  smoothX,
  smoothY,
  uniformScale,
  parallaxDisabled,
  visibleContainers,
  visibleHotspots,
  hoveredId,
  stageRef,
  stageLayoutKey,
  topCropRatio,
}: DepthPlaneTooltipMotionOverlayProps) {
  const x = useTransform(smoothX, (nx) =>
    parallaxDisabled ? 0 : computeLayerOffset(nx, MULTI_PLANE_MAX_SHIFT_X, plane.depth)
  );
  const y = useTransform(smoothY, (ny) =>
    parallaxDisabled ? 0 : computeLayerOffset(ny, MULTI_PLANE_MAX_SHIFT_Y, plane.depth)
  );

  const hasHovered =
    hoveredId !== null &&
    (visibleHotspots.some((e) => e.hotspot.id === hoveredId) ||
      visibleContainers.some((e) => e.container.id === hoveredId));
  const activeScale = parallaxDisabled ? 1 : uniformScale;
  const overscanPct = activeScale * 100;
  const offsetPct = -((activeScale - 1) * 50);

  return (
    <motion.div
      data-tooltip-layer={plane.id}
      style={{
        x,
        y,
        width: `${overscanPct}%`,
        height: `${overscanPct}%`,
        left: `${offsetPct}%`,
        top: `${offsetPct}%`,
        willChange: parallaxDisabled ? undefined : 'transform',
      }}
      className={`absolute pointer-events-none ${
        hasHovered ? 'z-[37]' : 'z-[36]'
      }`}
    >
      {visibleContainers.map(
        ({ container, isOpen, hasUncollectedItem, isHovered, isHighlighted }) => {
          const hitbox = !isOpen
            ? container.closedHitbox
            : hasUncollectedItem
            ? container.openWithItemHitbox
            : container.openEmptyHitbox;
          const tone = getZoneTone(
            hasUncollectedItem && !isOpen ? 'active-objective' : 'available'
          );
          const syntheticHotspot: RoomHotspot = {
            id: container.id,
            label: container.label,
            subtitle: isOpen ? container.openSubtitle : container.closedSubtitle,
            kind: 'item',
            layer: container.layer,
            x: hitbox.x,
            y: hitbox.y,
            width: hitbox.width,
            height: hitbox.height,
          };

          return (
            <div
              key={`tooltip-container-${container.id}`}
              style={{
                left: `${hitbox.x}%`,
                top: `${hitbox.y}%`,
                width: `${hitbox.width}%`,
                height: `${hitbox.height}%`,
              }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${
                isHovered ? 'z-30' : isHighlighted ? 'z-20' : 'z-10'
              }`}
            >
              <HotspotLabelPill
                hotspot={syntheticHotspot}
                stageRef={stageRef}
                stageLayoutKey={stageLayoutKey}
                topCropRatio={topCropRatio}
                planeDepth={plane.depth}
                parallaxDisabled={parallaxDisabled}
                parallaxX={x}
                parallaxY={y}
                pillClassName={
                  hasUncollectedItem && !isOpen
                    ? tone.pill
                    : 'bg-slate-950/92 border-slate-500/45 text-slate-100'
                }
                subText={isOpen ? container.openSubtitle : container.closedSubtitle}
              />
            </div>
          );
        }
      )}
      {visibleHotspots.map(({ hotspot, status, isHovered, isHighlighted }) => {
        const tone = getZoneTone(status);

        return (
          <div
            key={`tooltip-${hotspot.id}`}
            style={{
              left: `${hotspot.x}%`,
              top: `${hotspot.y}%`,
              width: `${hotspot.width ?? 10}%`,
              height: `${hotspot.height ?? 12}%`,
            }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${
              isHovered ? 'z-30' : isHighlighted ? 'z-20' : 'z-10'
            }`}
          >
            <HotspotLabelPill
              hotspot={hotspot}
              stageRef={stageRef}
              stageLayoutKey={stageLayoutKey}
              topCropRatio={topCropRatio}
              planeDepth={plane.depth}
              parallaxDisabled={parallaxDisabled}
              parallaxX={x}
              parallaxY={y}
              pillClassName={tone.pill}
              subText={tone.subText}
            />
          </div>
        );
      })}
    </motion.div>
  );
}

/**
 * Renders hotspot label pills in a dedicated top stacking layer (above far/mid/near planes)
 * while mirroring the exact parallax transform of their owning depth plane, so tooltips
 * never clip behind holograms or foreground surfaces. Unmounted completely when idle.
 */
function DepthPlaneTooltipLayer({
  plane,
  smoothX,
  smoothY,
  uniformScale,
  parallaxDisabled,
  planeHotspots,
  planeContainers,
  itemsById,
  collectedSet,
  openContainerSet,
  getStatus,
  hoveredId,
  highlightedHotspotId,
  scannerActive,
  zoomOrigin,
  stageRef,
  stageLayoutKey,
  topCropRatio,
}: DepthPlaneTooltipLayerProps) {
  if ((planeHotspots.length === 0 && planeContainers.length === 0) || zoomOrigin) {
    return null;
  }

  const visibleContainers: VisibleContainerEntry[] = [];
  for (const container of planeContainers) {
    const isOpen = openContainerSet.has(container.id);
    const hasUncollectedItem = container.containedItemIds.some(
      (id) => !collectedSet.has(id)
    );
    const isHovered = hoveredId === container.id;
    const isHighlighted = highlightedHotspotId === container.id;
    const isScanTarget = scannerActive && !isOpen && hasUncollectedItem;
    if (isHovered || isHighlighted || isScanTarget) {
      visibleContainers.push({
        container,
        isOpen,
        hasUncollectedItem,
        isHovered,
        isHighlighted,
      });
    }
  }

  const visibleHotspots: VisibleHotspotEntry[] = [];
  for (const hotspot of planeHotspots) {
    if (hotspot.containedIn && !openContainerSet.has(hotspot.containedIn)) {
      continue;
    }
    const status = getStatus(hotspot);
    const itemDef =
      hotspot.kind === 'item' && hotspot.itemId
        ? itemsById.get(hotspot.itemId)
        : undefined;
    const isPhysicalRemovable = Boolean(itemDef?.sceneProp);
    if (status === 'collected' && isPhysicalRemovable) {
      continue;
    }
    const isHighlighted = highlightedHotspotId === hotspot.id;
    const isHovered = hoveredId === hotspot.id;
    const isExitReady =
      hotspot.kind === 'exit' && status === 'active-objective';
    const isScanTarget =
      scannerActive &&
      status !== 'completed' &&
      status !== 'collected' &&
      status !== 'locked';
    if (isHovered || isHighlighted || isScanTarget || isExitReady) {
      visibleHotspots.push({ hotspot, status, isHovered, isHighlighted });
    }
  }

  if (visibleContainers.length === 0 && visibleHotspots.length === 0) {
    return null;
  }

  return (
    <DepthPlaneTooltipMotionOverlay
      plane={plane}
      smoothX={smoothX}
      smoothY={smoothY}
      uniformScale={uniformScale}
      parallaxDisabled={parallaxDisabled}
      visibleContainers={visibleContainers}
      visibleHotspots={visibleHotspots}
      hoveredId={hoveredId}
      stageRef={stageRef}
      stageLayoutKey={stageLayoutKey}
      topCropRatio={topCropRatio}
    />
  );
}

interface DepthPlaneContainerProps {
  plane: RoomDepthPlane;
  smoothX: MotionValue<number>;
  smoothY: MotionValue<number>;
  uniformScale: number;
  parallaxDisabled: boolean;
  prefersReducedMotion: boolean;
  stage: number;
  maxStage: number;
  globalCrossfadeOpacity: number;
  visualConfig: StageVisualConfig;
  planeItems: InventoryItem[];
  planeHotspots: RoomHotspot[];
  planeContainers: RoomInteractiveContainer[];
  itemsById: Map<string, InventoryItem>;
  collectedSet: Set<string>;
  openContainerSet: Set<string>;
  onToggleContainer?: (containerId: string) => void;
  getStatus: (hotspot: RoomHotspot) => HotspotStatus;
  onHotspotClick: (hotspot: RoomHotspot, sourceRect?: DOMRect) => void;
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  hoveredItemId: string | null;
  highlightedHotspotId: string | null;
  highlightedItemId: string | null;
  scannerActive: boolean;
  zoomOrigin: { x: number; y: number } | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
}

function DepthPlaneContainer({
  plane,
  smoothX,
  smoothY,
  uniformScale,
  parallaxDisabled,
  prefersReducedMotion,
  stage,
  maxStage,
  globalCrossfadeOpacity,
  visualConfig,
  planeItems,
  planeHotspots,
  planeContainers,
  itemsById,
  collectedSet,
  openContainerSet,
  onToggleContainer,
  getStatus,
  onHotspotClick,
  hoveredId,
  setHoveredId,
  hoveredItemId,
  highlightedHotspotId,
  highlightedItemId,
  scannerActive,
  zoomOrigin,
  stageRef,
}: DepthPlaneContainerProps) {
  const x = useTransform(smoothX, (nx) =>
    parallaxDisabled ? 0 : computeLayerOffset(nx, MULTI_PLANE_MAX_SHIFT_X, plane.depth)
  );
  const y = useTransform(smoothY, (ny) =>
    parallaxDisabled ? 0 : computeLayerOffset(ny, MULTI_PLANE_MAX_SHIFT_Y, plane.depth)
  );

  const planeRevealMasks = useMemo(
    () =>
      visualConfig.revealMasks.filter(
        (m) => !m.layers || m.layers.includes(plane.id)
      ),
    [visualConfig.revealMasks, plane.id]
  );
  const planeEffects = useMemo(
    () =>
      visualConfig.ambientEffects.filter((e) => (e.layer ?? 'far') === plane.id),
    [visualConfig.ambientEffects, plane.id]
  );
  const planeBeacons = useMemo(
    () => visualConfig.beacons.filter((b) => (b.layer ?? 'far') === plane.id),
    [visualConfig.beacons, plane.id]
  );
  const planeMaskGlows = useMemo(
    () =>
      visualConfig.revealMasks.filter(
        (m) => m.glow && (m.glow.layer ?? 'far') === plane.id
      ),
    [visualConfig.revealMasks, plane.id]
  );

  const activeScale = parallaxDisabled ? 1 : uniformScale;
  const overscanPct = activeScale * 100;
  const offsetPct = -((activeScale - 1) * 50);
  const isFullyStabilized = globalCrossfadeOpacity >= 0.99;
  const shouldMountGlobalStabilized = globalCrossfadeOpacity > 0 || stage > 0;
  const activeRevealMasks = isFullyStabilized
    ? []
    : planeRevealMasks.filter((mask) => stage >= mask.minStage);

  return (
    <motion.div
      data-parallax-layer={plane.id}
      data-depth={plane.depth}
      style={{
        x,
        y,
        width: `${overscanPct}%`,
        height: `${overscanPct}%`,
        left: `${offsetPct}%`,
        top: `${offsetPct}%`,
        willChange: parallaxDisabled ? undefined : 'transform',
      }}
      className={`absolute pointer-events-none ${LAYER_Z_INDEX[plane.id]}`}
    >
      {/* Base Alert Plane Image (prioritized when room is in alert; deprioritized when fully stabilized) */}
      <img
        src={plane.alertSrc}
        alt={plane.id === 'far' ? visualConfig.altText : ''}
        aria-hidden={plane.id === 'far' ? undefined : true}
        decoding="async"
        fetchPriority={isFullyStabilized ? 'low' : 'high'}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
        draggable={false}
      />

      {/* Global Atmosphere Crossfade on this Depth Plane (mounted only once needed so alert planes load with zero contention) */}
      <AnimatePresence initial={false}>
        {shouldMountGlobalStabilized && (
          <motion.div
            key={`global-stab-${plane.id}`}
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: globalCrossfadeOpacity }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 1, ease: 'easeOut' }}
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <img
              src={plane.stabilizedSrc}
              alt=""
              decoding="async"
              fetchPriority={isFullyStabilized ? 'high' : 'auto'}
              className="absolute inset-0 w-full h-full object-cover select-none"
              draggable={false}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progressive Localized Zone Reveals (only mounted while active & before 100% global crossfade covers them) */}
      <AnimatePresence initial={false}>
        {activeRevealMasks.map((mask) => (
          <motion.div
            key={`mask-${plane.id}-${mask.minStage}-${mask.maskImage}`}
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 1, ease: 'easeOut' }}
            style={{
              maskImage: mask.maskImage,
              WebkitMaskImage: mask.maskImage,
            }}
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <img
              src={plane.stabilizedSrc}
              alt=""
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover select-none"
              draggable={false}
            />
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Reveal Glows Welded to this Depth Plane (Pseudo-HDR additive bloom) */}
      {planeMaskGlows.map((mask, idx) =>
        mask.glow ? (
          <div
            key={`glow-${plane.id}-${idx}`}
            style={{
              left: mask.glow.left,
              top: mask.glow.top,
              opacity: stage >= mask.minStage ? 1 : 0,
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 ${mask.glow.sizeClass} rounded-full ${mask.glow.colorClass} blur-2xl mix-blend-screen transition-opacity duration-1000 pointer-events-none`}
          />
        ) : null
      )}

      {/* Ambient Steam / Sunray Effects Welded to this Depth Plane */}
      {!prefersReducedMotion && planeEffects.length > 0 && (
        <div className="absolute inset-0 pointer-events-none">
          {planeEffects.map((effect, idx) => {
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
                key={`fx-${plane.id}-${idx}`}
                style={{
                  left: effect.left,
                  top: effect.top,
                  opacity: effectOpacity,
                  animationDelay: effect.delay,
                  animationDuration: effect.duration,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${effect.sizeClass} rounded-full transition-opacity duration-1000 ${
                  effect.kind === 'sunray'
                    ? 'bg-[radial-gradient(circle,rgba(253,224,71,0.28)_0%,rgba(52,211,153,0.14)_45%,transparent_72%)] blur-2xl mix-blend-screen animate-pulse'
                    : 'bg-[radial-gradient(circle,rgba(241,245,249,0.34)_0%,rgba(226,232,240,0.14)_45%,transparent_72%)] blur-md animate-steam-rise'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Dynamic Status Beacons Welded to this Depth Plane (Additive Bloom) */}
      {planeBeacons.map((beacon, idx) => {
        const isResolved = stage >= beacon.resolveAtStage;
        const resolvedClass = beacon.resolvedClass ?? 'bg-emerald-400/50';
        const alertBase = beacon.alertClass ?? 'bg-rose-500/55';
        const alertAnim =
          !isResolved && beacon.pulseOnAlert !== false && !prefersReducedMotion
            ? 'animate-pulse'
            : '';
        return (
          <div
            key={`beacon-${plane.id}-${idx}`}
            style={{ left: beacon.left, top: beacon.top }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 ${beacon.sizeClass} rounded-full blur-xl mix-blend-screen pointer-events-none transition-colors duration-1000 ${
              isResolved ? resolvedClass : `${alertBase} ${alertAnim}`
            }`}
          />
        );
      })}

      {/* Interactive Openable Scene Containers (e.g., Desk Drawer) Welded to this Depth Plane */}
      {planeContainers.map((container) => {
        const isOpen = openContainerSet.has(container.id);
        const hasUncollectedItem = container.containedItemIds.some(
          (id) => !collectedSet.has(id)
        );
        const isHovered = hoveredId === container.id;
        const isCueActive =
          !isOpen &&
          hasUncollectedItem &&
          (highlightedHotspotId === container.id || scannerActive);
        const isPeeking = !isOpen && (isHovered || isCueActive);
        const glowTone = container.hoverGlow ?? 'cyan';
        const frontFilter =
          !isOpen && (isHovered || isCueActive)
            ? getPropHoverFilter(glowTone, isCueActive, isHovered)
            : 'none';
        const hitbox = !isOpen
          ? container.closedHitbox
          : hasUncollectedItem
          ? container.openWithItemHitbox
          : container.openEmptyHitbox;

        return (
          <React.Fragment key={`container-${container.id}`}>
            {/* Dark interior recess revealed behind the sliding drawer front on hover-peek */}
            <div
              aria-hidden="true"
              style={{
                clipPath: container.recessClipPath,
                WebkitClipPath: container.recessClipPath,
                opacity: isPeeking ? 1 : 0,
                transition: prefersReducedMotion
                  ? 'none'
                  : 'opacity 160ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="absolute inset-0 pointer-events-none select-none z-[11] bg-gradient-to-br from-slate-950 via-slate-900/95 to-slate-950"
            >
              {hasUncollectedItem && (
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_33%_92%,rgba(34,211,238,0.28)_0%,transparent_18%)]" />
              )}
            </div>

            {/* Full Open Container Plane Visual */}
            <motion.img
              data-container-open-visual={container.id}
              src={container.openPlaneSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              initial={false}
              animate={{ opacity: isOpen ? 1 : 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.2,
                ease: EASE_OUT_EXPO,
              }}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none z-[12]"
            />

            {/* Sliding Closed Front Face (slides outward on hover-peek along perspective rail) */}
            <motion.img
              data-container-front-visual={container.id}
              src={container.closedFrontSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              initial={false}
              animate={
                isOpen
                  ? {
                      x: `${container.peekShiftPct.x * 2.15}%`,
                      y: `${container.peekShiftPct.y * 2.15}%`,
                      opacity: 0,
                    }
                  : isPeeking
                  ? {
                      x: prefersReducedMotion ? '0%' : `${container.peekShiftPct.x}%`,
                      y: prefersReducedMotion ? '0%' : `${container.peekShiftPct.y}%`,
                      opacity: 1,
                    }
                  : {
                      x: '0%',
                      y: '0%',
                      opacity: 0,
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : isOpen
                  ? { duration: 0.18, ease: EASE_OUT_EXPO }
                  : isPeeking
                  ? {
                      x: { duration: 0.18, ease: EASE_OUT_EXPO },
                      y: { duration: 0.18, ease: EASE_OUT_EXPO },
                      opacity: { duration: 0.05, ease: 'easeOut' },
                    }
                  : {
                      x: { duration: 0.16, ease: EASE_OUT_EXPO },
                      y: { duration: 0.16, ease: EASE_OUT_EXPO },
                      opacity: { duration: 0.08, delay: 0.1, ease: 'easeIn' },
                    }
              }
              style={{
                filter: frontFilter,
                transition: 'filter 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none z-[13] ${
                isCueActive && !isHovered && !prefersReducedMotion ? 'animate-pulse' : ''
              }`}
            />

            {/* Interactive Toggle Button for Drawer Open / Close */}
            <button
              type="button"
              data-container-id={container.id}
              data-container-open={isOpen ? 'true' : 'false'}
              aria-expanded={isOpen}
              aria-label={`${container.label} (${
                isOpen ? container.openSubtitle : container.closedSubtitle
              })`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleContainer?.(container.id);
              }}
              onMouseEnter={() => {
                setHoveredId(container.id);
                soundManager.playHotspotHover();
              }}
              onMouseLeave={() => {
                setHoveredId(null);
              }}
              onFocus={() => setHoveredId(container.id)}
              onBlur={() => setHoveredId(null)}
              style={{
                left: `${hitbox.x}%`,
                top: `${hitbox.y}%`,
                width: `${hitbox.width}%`,
                height: `${hitbox.height}%`,
              }}
              className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-xl cursor-pointer z-20 transition-[box-shadow,background-color] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80 ${
                isOpen && isHovered
                  ? 'bg-cyan-400/[0.08] ring-1 ring-cyan-300/45'
                  : 'bg-transparent'
              }`}
            />
          </React.Fragment>
        );
      })}

      {/* Inverted Collectible Scene Props Welded to this Depth Plane */}
      <LayerSceneProps
        items={planeItems}
        collectedSet={collectedSet}
        openContainerSet={openContainerSet}
        hoveredItemId={hoveredItemId}
        highlightedItemId={highlightedItemId}
        scannerActive={scannerActive}
        isStabilized={stage >= maxStage}
        prefersReducedMotion={prefersReducedMotion}
      />

      {/* Interactive Hotspots Welded to this Depth Plane */}
      <HotspotButtonList
        hotspots={planeHotspots}
        itemsById={itemsById}
        openContainerSet={openContainerSet}
        getStatus={getStatus}
        onHotspotClick={onHotspotClick}
        hoveredId={hoveredId}
        setHoveredId={setHoveredId}
        highlightedHotspotId={highlightedHotspotId}
        scannerActive={scannerActive}
        zoomOrigin={zoomOrigin}
        prefersReducedMotion={prefersReducedMotion}
        stageRef={stageRef}
        renderLabels={false}
      />
    </motion.div>
  );
}

export default function SceneStage25D({
  alertImageUrl,
  stabilizedImageUrl,
  parallaxPlanes,
  interactiveContainers = [],
  openContainerIds = [],
  onToggleContainer,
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
  fullScreen = true,
}: SceneStage25DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [fallbackStageSize, setFallbackStageSize] = useState({ width: 0, height: 0 });
  const [viewportLayout, setViewportLayout] = useState(() =>
    typeof window !== 'undefined'
      ? computeFullScreenStageLayout(window.innerWidth, window.innerHeight)
      : computeFullScreenStageLayout(1440, 900)
  );

  useEffect(() => {
    if (!fullScreen || typeof window === 'undefined') return;
    const handleResize = () => {
      setViewportLayout(
        computeFullScreenStageLayout(window.innerWidth, window.innerHeight)
      );
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [fullScreen]);

  useEffect(() => {
    if (fullScreen || typeof window === 'undefined') return;
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setFallbackStageSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    };
    updateSize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [fullScreen]);

  const stageLayoutKey = fullScreen
    ? `${viewportLayout.stageWidth}x${viewportLayout.stageHeight}`
    : `${fallbackStageSize.width}x${fallbackStageSize.height}`;
  const topCropRatio = fullScreen ? viewportLayout.topCropRatio : 0;

  // Smooth spring normalized pointer [-0.5, 0.5] driving all depth planes at 60fps without React re-renders
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 24, mass: 0.65 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 24, mass: 0.65 });

  const hasMultiPlane = Boolean(parallaxPlanes && parallaxPlanes.length > 0);
  const parallaxDisabled = prefersReducedMotion || Boolean(zoomOrigin);

  useEffect(() => {
    if (parallaxDisabled) {
      pointerX.set(0);
      pointerY.set(0);
    }
  }, [parallaxDisabled, pointerX, pointerY]);

  useEffect(() => {
    const resetPointer = () => {
      pointerX.set(0);
      pointerY.set(0);
    };
    window.addEventListener('blur', resetPointer);
    return () => window.removeEventListener('blur', resetPointer);
  }, [pointerX, pointerY]);

  const uniformOverscanScale = useMemo(() => {
    if (!parallaxPlanes || parallaxPlanes.length === 0) return 1.02;
    const maxDepth = Math.max(...parallaxPlanes.map((p) => p.depth), 0.25);
    const explicitMax = Math.max(...parallaxPlanes.map((p) => p.scale ?? 1));
    const refW = fullScreen ? viewportLayout.stageWidth : 1280;
    const refH = fullScreen ? viewportLayout.stageHeight : 720;
    return computeViewportOverscanScale(
      MULTI_PLANE_MAX_SHIFT_X,
      MULTI_PLANE_MAX_SHIFT_Y,
      maxDepth,
      refW,
      refH,
      explicitMax > 1 ? explicitMax : undefined
    );
  }, [parallaxPlanes, fullScreen, viewportLayout.stageWidth, viewportLayout.stageHeight]);

  const collectedSet = useMemo(() => new Set(collectedItems), [collectedItems]);
  const openContainerSet = useMemo(() => new Set(openContainerIds), [openContainerIds]);
  const itemsById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const it of items) map.set(it.id, it);
    return map;
  }, [items]);

  const itemsByLayer = useMemo(() => {
    const grouped: Record<DepthLayerId, InventoryItem[]> = {
      far: [],
      mid: [],
      near: [],
    };
    for (const it of items) {
      if (it.sceneProp) {
        grouped[it.sceneProp.layer].push(it);
      }
    }
    return grouped;
  }, [items]);

  const hotspotsByLayer = useMemo(() => {
    const grouped: Record<DepthLayerId, RoomHotspot[]> = {
      far: [],
      mid: [],
      near: [],
    };
    for (const h of hotspots) {
      grouped[h.layer ?? 'far'].push(h);
    }
    return grouped;
  }, [hotspots]);

  const containersByLayer = useMemo(() => {
    const grouped: Record<DepthLayerId, RoomInteractiveContainer[]> = {
      far: [],
      mid: [],
      near: [],
    };
    for (const c of interactiveContainers) {
      grouped[c.layer].push(c);
    }
    return grouped;
  }, [interactiveContainers]);

  const hoveredItemId = useMemo(() => {
    if (!hoveredId) return null;
    const hs = hotspots.find((h) => h.id === hoveredId);
    return hs?.kind === 'item' && hs.itemId ? hs.itemId : null;
  }, [hoveredId, hotspots]);

  const highlightedItemId = useMemo(() => {
    if (!highlightedHotspotId) return null;
    const hs = hotspots.find((h) => h.id === highlightedHotspotId);
    return hs?.kind === 'item' && hs.itemId ? hs.itemId : null;
  }, [highlightedHotspotId, hotspots]);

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
    if (parallaxDisabled || e.pointerType === 'touch') return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = clamp((e.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
    const ny = clamp((e.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const pulseTarget =
    visualConfig.pulseTargets[stage] ??
    visualConfig.pulseTargets[1] ?? { x: '50%', y: '50%' };
  const isEmeraldPulse = visualConfig.pulseTone === 'emerald';

  const stageContent = (
    <div
      ref={stageRef}
      data-stage-mode={hasMultiPlane ? 'multi-plane-25d' : 'single-plane'}
      data-viewport-fit={fullScreen ? viewportLayout.mode : 'framed'}
      onClick={() => onStageBackdropClick?.()}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        fullScreen
          ? {
              width: `${viewportLayout.stageWidth}px`,
              height: `${viewportLayout.stageHeight}px`,
            }
          : undefined
      }
      className={
        fullScreen
          ? 'relative shrink-0 overflow-hidden bg-slate-950 select-none z-10'
          : 'relative w-full aspect-video mx-auto rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-slate-950 shadow-[0_28px_80px_rgba(0,0,0,0.82)] select-none'
      }
    >
      {/* Outer Camera Zoom Rig (zooms smoothly into clicked station; neutral at rest) */}
      <motion.div
        animate={
          zoomOrigin
            ? {
                scale: 1.24,
                x: `${(50 - zoomOrigin.x) * 0.22}%`,
                y: `${(50 - zoomOrigin.y) * 0.22}%`,
              }
            : { scale: 1, x: 0, y: 0 }
        }
        transition={{ duration: prefersReducedMotion ? 0 : 0.36, ease: EASE_OUT_EXPO }}
        className="absolute inset-0 w-full h-full"
      >
        {hasMultiPlane && parallaxPlanes ? (
          <>
            {parallaxPlanes.map((plane) => (
              <DepthPlaneContainer
                key={plane.id}
                plane={plane}
                smoothX={smoothX}
                smoothY={smoothY}
                uniformScale={uniformOverscanScale}
                parallaxDisabled={parallaxDisabled}
                prefersReducedMotion={prefersReducedMotion}
                stage={stage}
                maxStage={maxStage}
                globalCrossfadeOpacity={globalCrossfadeOpacity}
                visualConfig={visualConfig}
                planeItems={itemsByLayer[plane.id]}
                planeHotspots={hotspotsByLayer[plane.id]}
                planeContainers={containersByLayer[plane.id]}
                itemsById={itemsById}
                collectedSet={collectedSet}
                openContainerSet={openContainerSet}
                onToggleContainer={onToggleContainer}
                getStatus={getStatus}
                onHotspotClick={onHotspotClick}
                hoveredId={hoveredId}
                setHoveredId={setHoveredId}
                hoveredItemId={hoveredItemId}
                highlightedHotspotId={highlightedHotspotId}
                highlightedItemId={highlightedItemId}
                scannerActive={scannerActive}
                zoomOrigin={zoomOrigin}
                stageRef={stageRef}
              />
            ))}
            {parallaxPlanes.map((plane) => (
              <DepthPlaneTooltipLayer
                key={`tooltips-${plane.id}`}
                plane={plane}
                smoothX={smoothX}
                smoothY={smoothY}
                uniformScale={uniformOverscanScale}
                parallaxDisabled={parallaxDisabled}
                planeHotspots={hotspotsByLayer[plane.id]}
                planeContainers={containersByLayer[plane.id]}
                itemsById={itemsById}
                collectedSet={collectedSet}
                openContainerSet={openContainerSet}
                getStatus={getStatus}
                hoveredId={hoveredId}
                highlightedHotspotId={highlightedHotspotId}
                scannerActive={scannerActive}
                zoomOrigin={zoomOrigin}
                stageRef={stageRef}
                stageLayoutKey={stageLayoutKey}
                topCropRatio={topCropRatio}
              />
            ))}
          </>
        ) : (
          /* Minimal resilient fallback when a room has no depth planes */
          <div className="absolute inset-0 w-full h-full">
            <img
              src={stage >= maxStage ? stabilizedImageUrl : alertImageUrl}
              alt={visualConfig.altText}
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />
            <HotspotButtonList
              hotspots={hotspots}
              itemsById={itemsById}
              openContainerSet={openContainerSet}
              getStatus={getStatus}
              onHotspotClick={onHotspotClick}
              hoveredId={hoveredId}
              setHoveredId={setHoveredId}
              highlightedHotspotId={highlightedHotspotId}
              scannerActive={scannerActive}
              zoomOrigin={zoomOrigin}
              prefersReducedMotion={prefersReducedMotion}
              stageRef={stageRef}
              stageLayoutKey={stageLayoutKey}
              topCropRatio={topCropRatio}
            />
          </div>
        )}

        {/* Live Stabilization Pulse Wave when returning to room after solving */}
        <AnimatePresence>
          {evolutionPulseKey > 0 && !prefersReducedMotion && (
            <motion.div
              key={`pulse-${evolutionPulseKey}`}
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.05, ease: 'easeOut' }}
              className="absolute inset-0 pointer-events-none z-[35] overflow-hidden"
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
      </motion.div>

      {/* Subtle Inner Frame Edge (only in non-fullscreen fallback mode) */}
      {!fullScreen && (
        <div className="absolute inset-0 rounded-2xl sm:rounded-3xl ring-1 ring-inset ring-white/10 pointer-events-none z-[38]" />
      )}

      {/* Diegetic Overlay Slot (Companion, HUD controls) */}
      {overlay && !zoomOrigin && (
        <div className="absolute inset-0 z-40 pointer-events-none">
          {overlay}
        </div>
      )}
    </div>
  );

  if (!fullScreen) {
    return stageContent;
  }

  const needsAmbientCanvas =
    viewportLayout.horizontalMargin > 0 || viewportLayout.verticalMargin > 0;

  return (
    <div
      onClick={() => onStageBackdropClick?.()}
      className={`fixed inset-0 w-screen h-[100dvh] overflow-hidden bg-slate-950 flex justify-center select-none ${
        viewportLayout.verticalAlign === 'bottom' ? 'items-end' : 'items-center'
      }`}
    >
      {/* Subtle Deep Ambient Canvas (only mounted on tall/extreme-ultrawide viewports where margins exist) */}
      {needsAmbientCanvas && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-hidden z-0"
        >
          <img
            src={alertImageUrl}
            alt=""
            draggable={false}
            decoding="async"
            fetchPriority="low"
            className="absolute inset-0 w-full h-full object-cover object-center scale-105 blur-xl brightness-[0.26] saturate-[1.05]"
          />
          {globalCrossfadeOpacity > 0 && (
            <div
              style={{ opacity: globalCrossfadeOpacity }}
              className="absolute inset-0 w-full h-full transition-opacity duration-1000 ease-out"
            >
              <img
                src={stabilizedImageUrl}
                alt=""
                draggable={false}
                decoding="async"
                fetchPriority="low"
                className="absolute inset-0 w-full h-full object-cover object-center scale-105 blur-xl brightness-[0.28] saturate-[1.05]"
              />
            </div>
          )}
          <div className="absolute inset-0 bg-slate-950/45" />
        </div>
      )}

      {stageContent}
    </div>
  );
}
