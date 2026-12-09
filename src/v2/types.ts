export type PlayableLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type RoomId = 'salle1' | 'salle2' | 'salle3' | 'salle4';
export type StationThemeVariant =
  | 'tablet'
  | 'valves'
  | 'holotable'
  | 'datacenter'
  | 'workbench'
  | 'thermal'
  | 'governance'
  | 'charter'
  | 'agritech'
  | 'symbiose'
  | 'lab';
export type HydraTone = 'hostile' | 'warning' | 'synced';
export type RoomAmbienceMode = 'pumping' | 'datacenter' | 'governance' | 'symbiose' | 'calm';

export type CinematicSpeaker = 'naia' | 'hydra' | 'narrator';
export type CinematicCameraMotion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
export type NaiaPortraitEmotion = 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad';

export interface ParallaxLayer {
  id: string;
  src: string;
  depth: number;
  scale?: number;
  opacity?: number;
  className?: string;
}

export interface CinematicSlide {
  id: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  layers?: ParallaxLayer[];
  speaker: CinematicSpeaker;
  hydraTone?: 'hostile' | 'synced';
  emotion?: NaiaPortraitEmotion;
  speakerLabel: string;
  text: string;
  camera: CinematicCameraMotion;
}

export type InventoryItemKind = 'key' | 'clue' | 'lore';

export interface ItemEmptyPatch {
  /** Position horizontale du coin haut-gauche en % dans le conteneur 16:9 */
  left: number;
  /** Position verticale du coin haut-gauche en % dans le conteneur 16:9 */
  top: number;
  /** Largeur du patch en % */
  width: number;
  /** Hauteur du patch en % */
  height: number;
  /** Patch de décor vide (fond sans l'objet) pour l'état alerte */
  alertSrc: string;
  /** Patch de décor vide (fond sans l'objet) pour l'état stabilisé */
  stabilizedSrc: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  shortLabel: string;
  kind: InventoryItemKind;
  /** Sprite transparent fidèle au décor (HUD, animation d'envol, modale d'inspection) */
  spriteUrl?: string;
  /** Patch de décor vide affiché une fois l'objet physiquement ramassé dans la salle */
  emptyPatch?: ItemEmptyPatch;
  searchClue: string;
  summary: string;
  detail: string;
  relatedLevel?: PlayableLevel;
  hintTip?: string;
  glossaryTerms?: string[];
}

export interface StabilizationReport {
  level: PlayableLevel;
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
  puzzleLevel?: PlayableLevel;
  /** Variante diégétique du poste si kind === 'puzzle' */
  stationVariant?: StationThemeVariant;
  /** ID d'objet éventuellement requis (hors mode enseignant) */
  requiresItemId?: string;
  /** Niveau minimum requis pour afficher/activer l'objectif */
  unlockAtLevel?: PlayableLevel;
}

export type HotspotStatus =
  | 'active-objective'
  | 'available'
  | 'locked'
  | 'completed'
  | 'collected';

export interface RoomState {
  currentLevel: PlayableLevel;
  roomCompleted: boolean;
  collectedItems: string[];
  isDevMode: boolean;
}

export interface Act1RoomState {
  currentLevel: 1 | 2 | 3;
  act1Completed: boolean;
  collectedItems: string[];
  isDevMode: boolean;
}

export interface StageRevealMask {
  minStage: number;
  maskImage: string;
  glow?: {
    left: string;
    top: string;
    sizeClass: string;
    colorClass: string;
  };
}

export interface StageAmbientEffect {
  left: string;
  top: string;
  sizeClass: string;
  delay: string;
  duration: string;
  kind: 'steam' | 'sunray';
  /** Si défini, l'effet disparaît dès que stage >= fadeOutAtStage */
  fadeOutAtStage?: number;
  /** Si défini, l'effet apparaît dès que stage >= fadeInAtStage */
  fadeInAtStage?: number;
}

export interface StageBeacon {
  left: string;
  top: string;
  sizeClass: string;
  resolveAtStage: number;
  alertClass?: string;
  resolvedClass?: string;
  pulseOnAlert?: boolean;
}

export interface StageVisualConfig {
  altText: string;
  maxStage: number;
  globalCrossfadeByStage: number[];
  revealMasks: StageRevealMask[];
  ambientEffects: StageAmbientEffect[];
  beacons: StageBeacon[];
  pulseTargets: Record<number, { x: string; y: string }>;
  pulseTone?: 'cyan' | 'emerald';
}
