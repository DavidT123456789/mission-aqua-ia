export interface Point2D {
  x: number;
  y: number;
}

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface ArcTrajectory {
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
}

/**
 * Returns the center point of a clicked hotspot/prop in viewport pixels,
 * falling back to an upper-center stage anchor if the rect is unavailable.
 */
export function computePickupOrigin(
  sourceRect: RectBounds | null | undefined,
  viewport: ViewportSize
): Point2D {
  if (sourceRect && sourceRect.width > 0 && sourceRect.height > 0) {
    return {
      x: sourceRect.left + sourceRect.width / 2,
      y: sourceRect.top + sourceRect.height / 2,
    };
  }
  return {
    x: viewport.width / 2,
    y: viewport.height * 0.44,
  };
}

/**
 * Computes the initial transform translation (dx, dy) needed so a floating
 * hero showcase sprite starts visually at the clicked world origin before
 * gliding smoothly to its resting showcase position (0, 0).
 */
export function computeLiftOffset(
  origin: Point2D,
  heroRestingRect: RectBounds
): Point2D {
  const heroCenterX = heroRestingRect.left + heroRestingRect.width / 2;
  const heroCenterY = heroRestingRect.top + heroRestingRect.height / 2;
  return {
    x: origin.x - heroCenterX,
    y: origin.y - heroCenterY,
  };
}

/**
 * Computes a smooth elevated Bezier arc from the floating hero showcase
 * position into the target inventory dock slot.
 * Works cleanly for both bottom-right docks and top-right docks.
 */
export function computeStowTrajectory(
  startRect: RectBounds,
  targetSlotRect: RectBounds
): ArcTrajectory {
  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const endX = targetSlotRect.left + targetSlotRect.width / 2;
  const endY = targetSlotRect.top + targetSlotRect.height / 2;

  const dx = endX - startX;
  const dy = endY - startY;
  const dist = Math.hypot(dx, dy);

  // Lift gently upward along the path so the sprite arcs gracefully into the bag
  const lift = Math.max(48, Math.min(130, dist * 0.24));
  const midX = startX + dx * 0.46;
  const midY = Math.min(startY, endY) - lift;

  return {
    startX,
    startY,
    midX,
    midY,
    endX,
    endY,
  };
}

/**
 * Computes the starting scale of the FlyingCollectibleOverlay sprite container
 * so handoff from the showcase hero sprite happens with zero visual size jump.
 */
export function computeStowStartScale(
  startRect: RectBounds,
  flightContainerSize = 128
): number {
  if (flightContainerSize <= 0) return 1;
  const referenceSize = Math.max(startRect.width, startRect.height);
  if (referenceSize <= 0) return 1;
  return Math.max(0.45, Math.min(1.8, referenceSize / flightContainerSize));
}

/**
 * Computes the end scale so the flying sprite shrinks accurately into the
 * target inventory slot's inner thumbnail (~36px).
 */
export function computeStowEndScale(
  targetSlotRect: RectBounds,
  flightContainerSize = 128
): number {
  if (flightContainerSize <= 0) return 0.3;
  const innerThumb = Math.max(24, Math.min(targetSlotRect.width, targetSlotRect.height) * 0.72);
  return Math.max(0.2, Math.min(0.55, innerThumb / flightContainerSize));
}

/**
 * Items that should already be treated as lifted/removed from the 2.5D room stage:
 * already collected items, the item currently being inspected on first discovery,
 * and any items currently flying toward the inventory dock.
 */
export function getWorldHiddenItemIds(
  collectedItems: string[],
  activeDiscoveryItemId: string | null,
  inFlightItemIds: string[]
): string[] {
  const set = new Set<string>(collectedItems);
  if (activeDiscoveryItemId) {
    set.add(activeDiscoveryItemId);
  }
  for (const id of inFlightItemIds) {
    set.add(id);
  }
  return Array.from(set);
}

export type DiscoveryCloseOutcome = 'stow-flight' | 'commit-immediately';

/**
 * Decides whether closing a first-time discovery showcase should launch a
 * visual stow-to-slot flight or commit the item immediately to inventory.
 */
export function resolveDiscoveryCloseAction(params: {
  hasSpriteUrl: boolean;
  prefersReducedMotion: boolean;
  hasTargetSlotRect: boolean;
}): DiscoveryCloseOutcome {
  if (
    params.hasSpriteUrl &&
    !params.prefersReducedMotion &&
    params.hasTargetSlotRect
  ) {
    return 'stow-flight';
  }
  return 'commit-immediately';
}
