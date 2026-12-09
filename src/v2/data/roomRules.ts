import type {
  HotspotStatus,
  PlayableLevel,
  RoomHotspot,
  RoomState,
} from '../types';

/**
 * Calcule le ratio de stabilisation (0 -> 1) d'une salle multi-niveaux.
 */
export function getRoomStabilizationRatio(
  currentLevel: number,
  startLevel: number,
  endLevel: number,
  roomCompleted: boolean
): number {
  if (roomCompleted || currentLevel > endLevel) return 1;
  const totalSteps = Math.max(1, endLevel - startLevel + 1);
  const doneSteps = Math.max(0, Math.min(totalSteps, currentLevel - startLevel));
  if (doneSteps === 0) return 0;
  return Number((doneSteps / totalSteps).toFixed(2));
}

/**
 * Calcule le palier visuel discret (0..totalSteps) d'une salle.
 */
export function getRoomVisualStage(
  currentLevel: number,
  startLevel: number,
  endLevel: number,
  roomCompleted: boolean
): number {
  const totalSteps = Math.max(1, endLevel - startLevel + 1);
  if (roomCompleted || currentLevel > endLevel) return totalSteps;
  return Math.max(0, Math.min(totalSteps - 1, currentLevel - startLevel));
}

/**
 * Calcule l'état interactif d'un hotspot de salle selon l'avancée, l'inventaire et le mode enseignant.
 */
export function getRoomHotspotStatus(
  hotspot: RoomHotspot,
  state: RoomState,
  options?: {
    keyItemForLevel?: Partial<Record<PlayableLevel, string>>;
  }
): HotspotStatus {
  const { currentLevel, roomCompleted, collectedItems, isDevMode } = state;

  if (hotspot.kind === 'item') {
    if (hotspot.itemId && collectedItems.includes(hotspot.itemId)) {
      return 'collected';
    }
    const keyItem = options?.keyItemForLevel?.[currentLevel];
    if (
      keyItem &&
      hotspot.itemId === keyItem &&
      !roomCompleted &&
      !isDevMode
    ) {
      return 'active-objective';
    }
    return 'available';
  }

  if (hotspot.kind === 'exit') {
    if (roomCompleted || isDevMode) {
      return roomCompleted ? 'active-objective' : 'available';
    }
    return 'locked';
  }

  // hotspot.kind === 'puzzle'
  const targetLevel = hotspot.puzzleLevel;
  if (!targetLevel) return 'available';

  if (roomCompleted || targetLevel < currentLevel) {
    return 'completed';
  }

  if (targetLevel === currentLevel) {
    if (
      hotspot.requiresItemId &&
      !collectedItems.includes(hotspot.requiresItemId) &&
      !isDevMode
    ) {
      return 'locked';
    }
    return 'active-objective';
  }

  if (isDevMode) {
    return 'available';
  }

  return 'locked';
}
