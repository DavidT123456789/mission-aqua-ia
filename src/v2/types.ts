export type CinematicSpeaker = 'naia' | 'hydra' | 'narrator';
export type CinematicCameraMotion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
export type NaiaPortraitEmotion = 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad';

export interface CinematicSlide {
  id: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  speaker: CinematicSpeaker;
  emotion?: NaiaPortraitEmotion;
  speakerLabel: string;
  text: string;
  camera: CinematicCameraMotion;
}

export type InventoryItemKind = 'key' | 'clue' | 'lore';

export interface InventoryItem {
  id: string;
  name: string;
  shortLabel: string;
  kind: InventoryItemKind;
  searchClue: string;
  summary: string;
  detail: string;
  relatedLevel?: 1 | 2 | 3;
  hintTip?: string;
  glossaryTerms?: string[];
}

export interface StabilizationReport {
  level: 1 | 2 | 3;
  title: string;
  stationLabel: string;
  summary: string;
  glossaryTerms: string[];
}

export type HotspotKind = 'item' | 'puzzle' | 'exit';

export interface RoomHotspot {
  id: string;
  label: string;
  subtitle: string;
  kind: HotspotKind;
  /** Position horizontale en % dans le conteneur 16:9 verrouillé */
  x: number;
  /** Position verticale en % dans le conteneur 16:9 verrouillé */
  y: number;
  /** Largeur de la zone interactive en % */
  width?: number;
  /** Hauteur de la zone interactive en % */
  height?: number;
  /** ID d'objet collecté si kind === 'item' */
  itemId?: string;
  /** Numéro de niveau si kind === 'puzzle' */
  puzzleLevel?: 1 | 2 | 3;
  /** Variante diégétique du poste si kind === 'puzzle' */
  stationVariant?: 'tablet' | 'valves' | 'holotable';
  /** ID d'objet éventuellement requis (hors mode enseignant) */
  requiresItemId?: string;
  /** Niveau minimum requis pour afficher/activer l'objectif */
  unlockAtLevel?: 1 | 2 | 3;
}

export type HotspotStatus =
  | 'active-objective'
  | 'available'
  | 'locked'
  | 'completed'
  | 'collected';

export interface Act1RoomState {
  currentLevel: 1 | 2 | 3;
  act1Completed: boolean;
  collectedItems: string[];
  isDevMode: boolean;
}
