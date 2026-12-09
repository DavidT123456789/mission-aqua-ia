/**
 * Clampe une valeur dans l'intervalle [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Calcule le facteur d'échelle minimal (overscan) nécessaire pour qu'un calque
 * décalé en parallaxe jusqu'à +/- maxShiftPx * depth ne laisse jamais apparaître
 * de bord vide sur un axe de référence minRefAxisPx.
 */
export function computeSafeLayerScale(
  maxShiftPx: number,
  depth: number,
  minRefAxisPx = 720,
  explicitScale?: number
): number {
  const safeAxis = Math.max(1, Math.abs(minRefAxisPx));
  const maxTravel = Math.abs(maxShiftPx * depth);
  const computed = clamp(1 + (2 * maxTravel) / safeAxis + 0.015, 1, 1.25);
  const base = explicitScale !== undefined && Number.isFinite(explicitScale)
    ? clamp(explicitScale, 1, 1.25)
    : 1;
  return Number(Math.max(computed, base).toFixed(4));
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
