import type { InventoryItem, PlayableLevel, RoomHotspot } from '../types';

export interface StationDocumentContext {
  /** All items in the room linked to this puzzle level (excluding key items that unlock access) */
  linkedItems: InventoryItem[];
  /** Items linked to this puzzle level that the player has already collected */
  collectedLinkedItems: InventoryItem[];
  /** Items linked to this puzzle level that are still uncollected in the room */
  missingLinkedItems: InventoryItem[];
  /** Key item required to unlock this station, if any */
  requiredKeyItem: InventoryItem | null;
}

/**
 * Resolves the documents/clues and key items associated with a puzzle station.
 */
export function resolveStationDocumentContext(
  puzzleLevel: PlayableLevel,
  roomItems: InventoryItem[],
  roomHotspots: RoomHotspot[],
  collectedItems: string[]
): StationDocumentContext {
  const collectedSet = new Set(collectedItems);
  const hotspot = roomHotspots.find((h) => h.puzzleLevel === puzzleLevel) ?? null;

  const requiredKeyItem =
    hotspot?.requiresItemId
      ? roomItems.find((item) => item.id === hotspot.requiresItemId) ?? null
      : null;

  const linkedItems = roomItems.filter(
    (item) => item.relatedLevel === puzzleLevel && item.kind !== 'key'
  );

  const collectedLinkedItems = linkedItems.filter((item) =>
    collectedSet.has(item.id)
  );
  const missingLinkedItems = linkedItems.filter(
    (item) => !collectedSet.has(item.id)
  );

  return {
    linkedItems,
    collectedLinkedItems,
    missingLinkedItems,
    requiredKeyItem,
  };
}

export interface KeyScanRitualDecision {
  /** Whether clicking this puzzle station should trigger the first-time key scan ritual */
  shouldPlayRitual: boolean;
  /** The key item being scanned, if any */
  keyItem: InventoryItem | null;
}

/**
 * Determines whether opening a puzzle station should play the contextual key-card scan ritual.
 * Triggers once when:
 * - The station requires a key item (`requiresItemId`),
 * - The player has collected that key item (or is in teacher mode with the item collected),
 * - The key item hasn't been marked as used yet,
 * - The station is not already completed.
 */
export function resolveKeyScanRitual(args: {
  hotspot: RoomHotspot;
  roomItems: InventoryItem[];
  collectedItems: string[];
  usedItemIds: string[];
  currentLevel: PlayableLevel;
  roomCompleted: boolean;
}): KeyScanRitualDecision {
  const {
    hotspot,
    roomItems,
    collectedItems,
    usedItemIds,
    currentLevel,
    roomCompleted,
  } = args;

  if (
    hotspot.kind !== 'puzzle' ||
    !hotspot.puzzleLevel ||
    !hotspot.requiresItemId
  ) {
    return { shouldPlayRitual: false, keyItem: null };
  }

  const isAlreadySolved =
    roomCompleted || hotspot.puzzleLevel < currentLevel;
  if (isAlreadySolved) {
    return { shouldPlayRitual: false, keyItem: null };
  }

  const keyItemId = hotspot.requiresItemId;
  if (!collectedItems.includes(keyItemId) || usedItemIds.includes(keyItemId)) {
    return { shouldPlayRitual: false, keyItem: null };
  }

  const keyItem = roomItems.find((i) => i.id === keyItemId) ?? null;
  if (!keyItem) {
    return { shouldPlayRitual: false, keyItem: null };
  }

  return {
    shouldPlayRitual: true,
    keyItem,
  };
}

/**
 * Computes the complete set of "used" key item IDs based on explicit usage history
 * and current level progression (e.g., if level > 1 or roomCompleted, badge-clara was already used).
 */
export function getEffectiveUsedItemIds(args: {
  roomItems: InventoryItem[];
  roomHotspots: RoomHotspot[];
  collectedItems: string[];
  explicitUsedIds: string[];
  currentLevel: PlayableLevel;
  roomCompleted: boolean;
}): string[] {
  const {
    roomHotspots,
    collectedItems,
    explicitUsedIds,
    currentLevel,
    roomCompleted,
  } = args;
  const used = new Set<string>(explicitUsedIds);

  for (const h of roomHotspots) {
    if (h.kind === 'puzzle' && h.requiresItemId && h.puzzleLevel) {
      const levelPassed = roomCompleted || currentLevel > h.puzzleLevel;
      if (levelPassed && collectedItems.includes(h.requiresItemId)) {
        used.add(h.requiresItemId);
      }
    }
  }

  return Array.from(used);
}

export type InventoryItemLifecycleStatus =
  | 'uncollected'
  | 'key-ready'
  | 'key-used'
  | 'clue-active'
  | 'clue-resolved'
  | 'lore';

/**
 * Resolves the pedagogical & visual lifecycle status of an inventory item in the room dock:
 * - uncollected: not yet picked up (or still flying to the dock)
 * - key-ready: physical access key collected and waiting to unlock its station
 * - key-used: physical access key already used to unlock its station
 * - clue-active: collected clue/lore directly linked to the current or upcoming puzzle level
 * - clue-resolved: collected clue/lore whose linked puzzle level has already been completed
 * - lore: collected general context archive without a specific level binding
 */
export function resolveInventoryItemStatus(args: {
  item: InventoryItem;
  isCollected: boolean;
  usedItemIds: string[];
  currentLevel: PlayableLevel;
  roomCompleted: boolean;
}): InventoryItemLifecycleStatus {
  const { item, isCollected, usedItemIds, currentLevel, roomCompleted } = args;

  if (!isCollected) {
    return 'uncollected';
  }

  if (item.kind === 'key') {
    const levelPassed =
      roomCompleted ||
      (item.relatedLevel !== undefined && currentLevel > item.relatedLevel);
    if (usedItemIds.includes(item.id) || levelPassed) {
      return 'key-used';
    }
    return 'key-ready';
  }

  if (item.relatedLevel !== undefined) {
    const levelPassed = roomCompleted || currentLevel > item.relatedLevel;
    if (levelPassed) {
      return 'clue-resolved';
    }
    if (currentLevel === item.relatedLevel) {
      return 'clue-active';
    }
    return 'lore';
  }

  return 'lore';
}

/**
 * Resolves the point cost of the next room scanner pulse:
 * - First scan in a room is always free (0 pts) for classroom accessibility and Level 1 (0 score start).
 * - Visit mode, teacher/dev mode, stabilized rooms, and rooms with no hidden items left are always free (0 pts).
 * - Subsequent scans in an active room with hidden items left cost `extraCostPoints` (default 15 pts, non-blocking at floor 0).
 */
export function resolveRoomScannerCost(args: {
  scanCountInRoom: number;
  roomCompleted?: boolean;
  remainingCluesCount?: number;
  visitMode?: boolean;
  isDevMode?: boolean;
  extraCostPoints?: number;
}): number {
  const {
    scanCountInRoom,
    roomCompleted = false,
    remainingCluesCount = 1,
    visitMode = false,
    isDevMode = false,
    extraCostPoints = 15,
  } = args;

  if (
    visitMode ||
    isDevMode ||
    roomCompleted ||
    remainingCluesCount <= 0 ||
    scanCountInRoom <= 0
  ) {
    return 0;
  }

  return Math.max(0, extraCostPoints);
}


