export const STAGE_ASPECT_RATIO = 16 / 9;
export const EXACT_RATIO_TOLERANCE = 0.03;

/**
 * Across all 4 rooms, the highest interactive hotspot starts at y >= 21%
 * (S1: 40.8%, S2: 21.0%, S3: 33.5%, S4: 32.0%). Capping top ceiling crop
 * at 20% lets wide viewports (up to ~20:9) fill 100% edge-to-edge with zero
 * side bands while keeping every interactive prop and hotspot fully visible.
 */
export const MAX_SAFE_TOP_CROP_RATIO = 0.2;

export type ViewportFitMode = 'exact' | 'cover-bottom' | 'letterbox' | 'pillarbox';

export interface StageViewportLayout {
  mode: ViewportFitMode;
  stageWidth: number;
  stageHeight: number;
  horizontalMargin: number;
  verticalMargin: number;
  topCropRatio: number;
  verticalAlign: 'center' | 'bottom';
  isCompactViewport: boolean;
}

/**
 * Computes the optimal 16:9 interactive stage geometry for a full-screen viewport:
 * - Exact ~16:9: fills 100% width & height.
 * - Wider than 16:9: fills full width anchored to the bottom edge (trimming only
 *   decorative upper ceiling, strictly capped at MAX_SAFE_TOP_CROP_RATIO = 20%).
 * - Taller than 16:9 (16:10 laptops, tablets, mobile): fits 100% width centered
 *   without cropping any edge hotspot (x in 0..100%).
 */
export function computeFullScreenStageLayout(
  viewportWidth: number,
  viewportHeight: number,
  aspectRatio = STAGE_ASPECT_RATIO
): StageViewportLayout {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 720;
  const safeRatio =
    Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : STAGE_ASPECT_RATIO;

  const viewportRatio = safeW / safeH;
  const ratioDiff = Math.abs(viewportRatio - safeRatio) / safeRatio;

  let stageWidth: number;
  let stageHeight: number;
  let mode: ViewportFitMode;
  let verticalAlign: 'center' | 'bottom' = 'center';
  let topCropRatio = 0;

  if (ratioDiff <= EXACT_RATIO_TOLERANCE) {
    stageWidth = safeW;
    stageHeight = safeH;
    mode = 'exact';
  } else if (viewportRatio > safeRatio) {
    const fullWidthHeight = safeW / safeRatio;
    const maxSafeHeight = safeH / (1 - MAX_SAFE_TOP_CROP_RATIO);
    if (fullWidthHeight <= maxSafeHeight + 0.5) {
      stageWidth = safeW;
      stageHeight = fullWidthHeight;
      mode = 'cover-bottom';
    } else {
      stageHeight = maxSafeHeight;
      stageWidth = maxSafeHeight * safeRatio;
      mode = 'pillarbox';
    }
    verticalAlign = 'bottom';
    topCropRatio = Math.max(0, (stageHeight - safeH) / stageHeight);
  } else {
    stageWidth = safeW;
    stageHeight = safeW / safeRatio;
    mode = 'letterbox';
  }

  return {
    mode,
    stageWidth: Math.round(stageWidth * 100) / 100,
    stageHeight: Math.round(stageHeight * 100) / 100,
    horizontalMargin: Math.max(0, Math.round(((safeW - stageWidth) / 2) * 100) / 100),
    verticalMargin: Math.max(0, Math.round(((safeH - stageHeight) / 2) * 100) / 100),
    topCropRatio: Math.round(topCropRatio * 10000) / 10000,
    verticalAlign,
    isCompactViewport: safeW < 640,
  };
}
