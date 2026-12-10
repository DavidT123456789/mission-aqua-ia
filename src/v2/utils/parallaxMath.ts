/**
 * Clampe une valeur dans l'intervalle [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Calcule le facteur d'échelle minimal (overscan) nécessaire pour qu'un calque
 * décalé en parallaxe (pointeur normalisé dans [-0.5, 0.5], soit +/- 0.5 * maxShiftPx * depth)
 * ne laisse jamais apparaître de bord vide sur un axe de référence minRefAxisPx.
 */
export function computeSafeLayerScale(
  maxShiftPx: number,
  depth: number,
  minRefAxisPx = 720,
  explicitScale?: number
): number {
  const safeAxis = Math.max(1, Math.abs(minRefAxisPx));
  // computeLayerOffset borne le pointeur dans [-0.5, 0.5] : le débattement réel
  // de chaque côté vaut 0.5 * maxShiftPx * depth (course totale = maxShiftPx * depth).
  const maxTravelEachSide = Math.abs(maxShiftPx * depth) * 0.5;
  const computed = clamp(1 + (2 * maxTravelEachSide) / safeAxis + 0.006, 1, 1.25);
  const base = explicitScale !== undefined && Number.isFinite(explicitScale)
    ? clamp(explicitScale, 1, 1.25)
    : 1;
  return Number(Math.max(computed, base).toFixed(4));
}

/**
 * Calcule le facteur d'échelle uniforme minimal couvrant à la fois l'axe X et l'axe Y
 * selon les dimensions réelles de la scène, garantissant zéro bord noir avec un rognage minimal.
 */
export function computeViewportOverscanScale(
  maxShiftX: number,
  maxShiftY: number,
  maxDepth: number,
  stageWidth: number,
  stageHeight: number,
  explicitScale?: number
): number {
  const safeW = Number.isFinite(stageWidth) && stageWidth > 0 ? stageWidth : 1280;
  const safeH = Number.isFinite(stageHeight) && stageHeight > 0 ? stageHeight : 720;
  const scaleX = computeSafeLayerScale(maxShiftX, maxDepth, safeW, explicitScale);
  const scaleY = computeSafeLayerScale(maxShiftY, maxDepth, safeH, explicitScale);
  return Math.max(scaleX, scaleY);
}

/**
 * Calcule le décalage en pixels d'un calque à partir d'une coordonnée pointeur
 * normalisée dans [-0.5, 0.5] et d'un facteur de profondeur.
 */
export function computeLayerOffset(
  normalizedPointer: number,
  maxShiftPx: number,
  depth: number
): number {
  const clampedPointer = clamp(normalizedPointer, -0.5, 0.5);
  const offset = -clampedPointer * maxShiftPx * depth;
  return Object.is(offset, -0) ? 0 : offset;
}

/**
 * Calcule une dérive ambiante douce (courbe organique sin/cos) pour animer
 * subtilement la caméra 2.5D même lorsque le curseur est immobile ou sur mobile.
 */
export function computeAmbientDrift(
  elapsedSec: number,
  amplitudeX = 0.14,
  amplitudeY = 0.09
): { x: number; y: number } {
  const safeTime = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const ax = clamp(Math.abs(amplitudeX), 0, 0.35);
  const ay = clamp(Math.abs(amplitudeY), 0, 0.35);
  const x = Math.sin(safeTime * 0.42) * ax;
  const y = Math.cos(safeTime * 0.31) * ay;
  return {
    x: Object.is(x, -0) ? 0 : x,
    y: Object.is(y, -0) ? 0 : y,
  };
}

/**
 * Fusionne la position normalisée du pointeur et la dérive ambiante en restant
 * strictement dans [-0.5, 0.5] pour garantir l'overscan sans bord visible.
 */
export function combineParallaxInput(
  normalizedPointer: number,
  ambientOffset: number
): number {
  const p = Number.isFinite(normalizedPointer) ? normalizedPointer : 0;
  const a = Number.isFinite(ambientOffset) ? ambientOffset : 0;
  const combined = clamp(p + a, -0.5, 0.5);
  return Object.is(combined, -0) ? 0 : combined;
}

