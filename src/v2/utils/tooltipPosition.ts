import type { RoomHotspot } from '../types';

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export type HotspotTooltipPlacement = 'top' | 'bottom';

export function getHotspotTooltipAnchor(
  hotspot: Pick<RoomHotspot, 'x' | 'y' | 'width' | 'height'>,
  options?: { topCropRatio?: number }
): { placement: HotspotTooltipPlacement; className: string } {
  const halfH = (hotspot.height ?? 12) / 2;
  const topEdge = hotspot.y - halfH;
  const visibleTopPct = Math.max(0, Math.min(0.4, options?.topCropRatio ?? 0)) * 100;

  const placeBelow = topEdge - visibleTopPct < 14 || hotspot.y - visibleTopPct < 24;
  const verticalClass = placeBelow ? 'top-full mt-2' : 'bottom-full mb-2';
  const placement: HotspotTooltipPlacement = placeBelow ? 'bottom' : 'top';

  let horizontalClass = 'left-1/2 -translate-x-1/2';
  if (hotspot.x < 18) {
    horizontalClass = 'left-0';
  } else if (hotspot.x > 82) {
    horizontalClass = 'right-0';
  }

  return {
    placement,
    className: `${horizontalClass} ${verticalClass}`,
  };
}

function roundOffset(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function clampTooltipRectToBounds(
  rawRect: RectLike,
  boundsRect: RectLike,
  options?: { scale?: number; padX?: number; padY?: number }
): { dx: number; dy: number } {
  const scale = options?.scale && options.scale > 0 ? options.scale : 1;
  const padX = options?.padX ?? 16;
  const padY = options?.padY ?? 12;

  let dx = 0;
  if (rawRect.width >= boundsRect.width - 2 * padX) {
    const boundsCenterX = boundsRect.left + boundsRect.width / 2;
    const rawCenterX = rawRect.left + rawRect.width / 2;
    dx = (boundsCenterX - rawCenterX) / scale;
  } else if (rawRect.left < boundsRect.left + padX) {
    dx = (boundsRect.left + padX - rawRect.left) / scale;
  } else if (rawRect.right > boundsRect.right - padX) {
    dx = (boundsRect.right - padX - rawRect.right) / scale;
  }

  let dy = 0;
  if (rawRect.height >= boundsRect.height - 2 * padY) {
    const boundsCenterY = boundsRect.top + boundsRect.height / 2;
    const rawCenterY = rawRect.top + rawRect.height / 2;
    dy = (boundsCenterY - rawCenterY) / scale;
  } else if (rawRect.top < boundsRect.top + padY) {
    dy = (boundsRect.top + padY - rawRect.top) / scale;
  } else if (rawRect.bottom > boundsRect.bottom - padY) {
    dy = (boundsRect.bottom - padY - rawRect.bottom) / scale;
  }

  return {
    dx: roundOffset(dx),
    dy: roundOffset(dy),
  };
}

export function computeViewportClampedTooltip(
  triggerRect: RectLike,
  tooltipSize: { width: number; height: number },
  viewport: { width: number; height: number },
  options?: {
    preferredPlacement?: 'bottom' | 'top';
    gap?: number;
    margin?: number;
  }
): {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'bottom' | 'top';
} {
  const verticalPreference: 'bottom' | 'top' =
    options?.preferredPlacement === 'top' ? 'top' : 'bottom';
  const gap = options?.gap ?? 8;
  const margin = options?.margin ?? 12;

  const triggerCenterX = triggerRect.left + triggerRect.width / 2;
  const maxArrowX = Math.max(14, tooltipSize.width - 14);

  const spaceTop = triggerRect.top - margin;
  const spaceBottom = viewport.height - triggerRect.bottom - margin;

  let placement: 'bottom' | 'top' = verticalPreference;
  if (
    verticalPreference === 'top' &&
    triggerRect.top - gap - tooltipSize.height < margin &&
    spaceBottom > spaceTop
  ) {
    placement = 'bottom';
  } else if (
    verticalPreference === 'bottom' &&
    triggerRect.bottom + gap + tooltipSize.height > viewport.height - margin &&
    spaceTop > spaceBottom
  ) {
    placement = 'top';
  }

  const maxTop = Math.max(margin, viewport.height - tooltipSize.height - margin);
  const rawTop =
    placement === 'bottom'
      ? triggerRect.bottom + gap
      : triggerRect.top - gap - tooltipSize.height;
  const top = Math.max(margin, Math.min(maxTop, rawTop));

  const maxLeft = Math.max(margin, viewport.width - tooltipSize.width - margin);
  const rawLeft = triggerCenterX - tooltipSize.width / 2;
  const left = Math.max(margin, Math.min(maxLeft, rawLeft));

  const arrowLeft = Math.max(14, Math.min(maxArrowX, triggerCenterX - left));

  return {
    top: roundOffset(top),
    left: roundOffset(left),
    arrowLeft: roundOffset(arrowLeft),
    placement,
  };
}
