import React, { Fragment, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X, AudioLines, Square, Info, CheckCircle2 } from 'lucide-react';
import { FACTS, LEVEL_NAMES, SCANNER_EXTRA_COST_POINTS } from '../../constants';
import { NaiaAvatar } from '../../components/NaiaDialogue';
import TechTerm from '../../components/TechTerm';
import { soundManager } from '../../utils/soundManager';
import { naiaSpeech } from '../../utils/naiaSpeech';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_PANEL_MOTION,
} from '../../utils/motion';
import SceneStage25D from './SceneStage25D';
import InventoryDock from './InventoryDock';
import DiegeticStationModal from './DiegeticStationModal';
import ItemInspectionShowcase, {
  type ShowcaseMode,
} from './ItemInspectionShowcase';
import FlyingCollectibleOverlay, {
  type FlyingCollectible,
  type OriginPickupRipple,
} from './FlyingCollectibleOverlay';
import type { RoomConfig } from '../data/roomRegistry';
import {
  getRoomHotspotStatus,
  getRoomStabilizationRatio,
  getRoomVisualStage,
} from '../data/roomRules';
import {
  computePickupOrigin,
  computeStowEndScale,
  computeStowStartScale,
  computeStowTrajectory,
  getWorldHiddenItemIds,
  resolveDiscoveryCloseAction,
  type Point2D,
  type RectBounds,
} from '../utils/pickupChoreography';
import {
  getEffectiveUsedItemIds,
  resolveKeyScanRitual,
  resolveRoomScannerCost,
  resolveStationDocumentContext,
} from '../utils/stationItemUsage';
import type {
  InventoryItem,
  NaiaPortraitEmotion,
  PlayableLevel,
  RoomHotspot,
  RoomState,
} from '../types';

export interface PointAndClickRoomProps {
  room: RoomConfig;
  currentLevel: PlayableLevel;
  roomDone: boolean;
  visitMode?: boolean;
  levelAttemptKey: number;
  collectedItems: string[];
  usedItemIds?: string[];
  roomScanCount?: number;
  midActHealCueKey?: number;
  onCollectItem: (itemId: string) => void;
  onUseItem?: (itemId: string) => void;
  onRoomScan?: (costPoints: number) => void;
  onPuzzleComplete: (solvedLevel: PlayableLevel) => void;
  onExitRoom: () => void;
  onReturnToActiveMission?: () => void;
  isDevMode: boolean;
  isMuted: boolean;
  isTabHidden?: boolean;
  renderPuzzle: (args: {
    level: PlayableLevel;
    onSolvedStateChange: (solved: boolean) => void;
    onComplete: () => void;
  }) => React.ReactNode;
}

export default function PointAndClickRoom({
  room,
  currentLevel,
  roomDone,
  visitMode = false,
  levelAttemptKey,
  collectedItems,
  usedItemIds = [],
  roomScanCount = 0,
  midActHealCueKey = 0,
  onCollectItem,
  onUseItem,
  onRoomScan,
  onPuzzleComplete,
  onExitRoom,
  onReturnToActiveMission,
  isDevMode,
  isMuted,
  isTabHidden = false,
  renderPuzzle,
}: PointAndClickRoomProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activePuzzleLevel, setActivePuzzleLevel] = useState<PlayableLevel | null>(null);
  const [isActivePuzzleSolved, setIsActivePuzzleSolved] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [highlightedHotspotId, setHighlightedHotspotId] = useState<string | null>(null);
  const [newlyCollectedId, setNewlyCollectedId] = useState<string | null>(null);
  const [flyingCollectibles, setFlyingCollectibles] = useState<FlyingCollectible[]>([]);
  const [originRipples, setOriginRipples] = useState<OriginPickupRipple[]>([]);
  const [justLandedId, setJustLandedId] = useState<string | null>(null);
  const [openContainerIds, setOpenContainerIds] = useState<string[]>([]);
  const [localUsedItemIds, setLocalUsedItemIds] = useState<string[]>([]);
  const [acknowledgedDocIds, setAcknowledgedDocIds] = useState<string[]>([]);
  const [requireKeyScanOnOpen, setRequireKeyScanOnOpen] = useState(false);
  const [showcaseSession, setShowcaseSession] = useState<{
    item: InventoryItem;
    mode: ShowcaseMode;
    origin: Point2D | null;
  } | null>(null);
  const [naiaOverride, setNaiaOverride] = useState<{
    emotion: NaiaPortraitEmotion;
    message: string;
  } | null>(null);
  const [isNaiaOpen, setIsNaiaOpen] = useState(true);
  const [hasUnreadNaia, setHasUnreadNaia] = useState(false);
  const [isSpeakingNaia, setIsSpeakingNaia] = useState(false);
  const speechAvailable =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [inspectedReportLevel, setInspectedReportLevel] = useState<PlayableLevel | null>(null);
  const [visualStage, setVisualStage] = useState<number>(() =>
    getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
  );
  const [evolutionPulseKey, setEvolutionPulseKey] = useState(0);

  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scannerActiveRef = useRef(false);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoCollapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const landedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightCounterRef = useRef(0);
  const rippleCounterRef = useRef(0);
  const pendingCommitIdsRef = useRef<Set<string>>(new Set());
  const onCollectItemRef = useRef(onCollectItem);
  onCollectItemRef.current = onCollectItem;
  const slotRefsMap = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingChoreographyRef = useRef(false);
  const activePuzzleSolvedRef = useRef(false);
  const isNaiaOpenRef = useRef(isNaiaOpen);
  isNaiaOpenRef.current = isNaiaOpen;
  const naiaOverrideRef = useRef(naiaOverride);
  naiaOverrideRef.current = naiaOverride;
  const pendingUnreadAfterOverrideRef = useRef(false);
  const lastHealKeyRef = useRef(midActHealCueKey);

  const flushPendingItemCommits = useCallback(() => {
    if (pendingCommitIdsRef.current.size === 0) return;
    for (const id of pendingCommitIdsRef.current) {
      onCollectItemRef.current(id);
    }
    pendingCommitIdsRef.current.clear();
  }, []);

  const clearAutoCollapseTimer = useCallback(() => {
    if (autoCollapseTimerRef.current) {
      clearTimeout(autoCollapseTimerRef.current);
      autoCollapseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingItemCommits();
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (scannerTimerRef.current) clearTimeout(scannerTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
      if (autoCollapseTimerRef.current) clearTimeout(autoCollapseTimerRef.current);
      if (stageRevealTimerRef.current) clearTimeout(stageRevealTimerRef.current);
      if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    };
  }, [flushPendingItemCommits]);

  // Reset transient UI state when changing room or external level jump
  useEffect(() => {
    flushPendingItemCommits();
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setInspectedReportLevel(null);
    setZoomOrigin(null);
    scannerActiveRef.current = false;
    setScannerActive(false);
    setHighlightedHotspotId(null);
    setNewlyCollectedId(null);
    setFlyingCollectibles([]);
    setOriginRipples([]);
    setJustLandedId(null);
    setOpenContainerIds([]);
    setRequireKeyScanOnOpen(false);
    setShowcaseSession(null);
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    clearAutoCollapseTimer();
    pendingUnreadAfterOverrideRef.current = false;
    setNaiaOverride(null);
    activePuzzleSolvedRef.current = false;
    pendingChoreographyRef.current = false;
    setVisualStage(
      getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
    );
  }, [room.id, clearAutoCollapseTimer, flushPendingItemCommits]);

  // Close open puzzle/report if level jumps externally (e.g. Teacher level select)
  useEffect(() => {
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setInspectedReportLevel(null);
    setZoomOrigin(null);
    setRequireKeyScanOnOpen(false);
    activePuzzleSolvedRef.current = false;
    if (!pendingChoreographyRef.current) {
      setVisualStage(
        getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
      );
    }
  }, [currentLevel, room.startLevel, room.endLevel, roomDone, levelAttemptKey]);

  const reportCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (inspectedReportLevel === null) return;
    const rafId = window.requestAnimationFrame(() => {
      reportCloseBtnRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedReportLevel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [inspectedReportLevel]);

  useEffect(() => {
    if (
      !isNaiaOpen ||
      activePuzzleLevel !== null ||
      inspectedReportLevel !== null ||
      showcaseSession !== null
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
        clearAutoCollapseTimer();
        pendingUnreadAfterOverrideRef.current = false;
        setIsNaiaOpen(false);
        setNaiaOverride(null);
        setHasUnreadNaia(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNaiaOpen, activePuzzleLevel, inspectedReportLevel, showcaseSession, clearAutoCollapseTimer]);

  const stabilizationRatio = useMemo(
    () =>
      getRoomStabilizationRatio(
        currentLevel,
        room.startLevel,
        room.endLevel,
        roomDone
      ),
    [currentLevel, room.startLevel, room.endLevel, roomDone]
  );

  // Room ambience lifecycle (smoothly fades to zen silence once the room is stabilized)
  useEffect(() => {
    if (isMuted || isTabHidden) {
      soundManager.stopAmbience(320);
      return;
    }
    if (roomDone) {
      soundManager.stopAmbience(1800);
      return;
    }
    soundManager.startAmbience(room.ambienceMode);
    soundManager.setAmbienceStabilization(stabilizationRatio);
  }, [isMuted, isTabHidden, roomDone, room.ambienceMode, stabilizationRatio]);

  useEffect(() => {
    return () => {
      soundManager.stopAmbience();
    };
  }, []);

  const roomState: RoomState = useMemo(
    () => ({
      currentLevel,
      roomCompleted: roomDone,
      collectedItems,
      isDevMode,
    }),
    [currentLevel, roomDone, collectedItems, isDevMode]
  );

  const baseGuide = useMemo(() => {
    if (visitMode) {
      return {
        emotion: 'happy' as const,
        message: room.visitMessage,
      };
    }
    return room.getGuideMessage(roomState);
  }, [visitMode, room, roomState]);

  const baseGuideKey = `${room.id}:${baseGuide.emotion}:${baseGuide.message}`;

  // Auto-open NAÏA whenever a new room/step guidance arrives, then gently fold into `•••` after 7s if untouched
  useEffect(() => {
    if (naiaOverrideRef.current !== null) {
      pendingUnreadAfterOverrideRef.current = true;
      return;
    }
    clearAutoCollapseTimer();
    setIsNaiaOpen(true);
    setHasUnreadNaia(false);
    autoCollapseTimerRef.current = setTimeout(() => {
      autoCollapseTimerRef.current = null;
      if (naiaOverrideRef.current === null) {
        setIsNaiaOpen(false);
        setHasUnreadNaia(true);
      }
    }, 7000);
  }, [baseGuideKey, clearAutoCollapseTimer]);

  const closeNaiaBubble = () => {
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    clearAutoCollapseTimer();
    pendingUnreadAfterOverrideRef.current = false;
    setIsNaiaOpen(false);
    setNaiaOverride(null);
    setHasUnreadNaia(false);
  };

  const handleToggleNaia = () => {
    soundManager.playClick();
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    clearAutoCollapseTimer();
    pendingUnreadAfterOverrideRef.current = false;
    if (isNaiaOpen) {
      setIsNaiaOpen(false);
      setNaiaOverride(null);
      setHasUnreadNaia(false);
    } else {
      setIsNaiaOpen(true);
      setHasUnreadNaia(false);
    }
  };

  const showTemporaryGuide = (
    emotion: NaiaPortraitEmotion,
    message: string,
    durationMs = 4500
  ) => {
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    clearAutoCollapseTimer();
    naiaOverrideRef.current = { emotion, message };
    setNaiaOverride({ emotion, message });
    setIsNaiaOpen(true);
    setHasUnreadNaia(false);
    overrideTimerRef.current = setTimeout(() => {
      naiaOverrideRef.current = null;
      setIsNaiaOpen(false);
      setNaiaOverride(null);
      if (pendingUnreadAfterOverrideRef.current) {
        pendingUnreadAfterOverrideRef.current = false;
        setHasUnreadNaia(true);
      }
    }, durationMs);
  };

  // Surface a celebratory NAÏA cue when the mid-Act II heal triggers (N7 -> N8)
  useEffect(() => {
    if (midActHealCueKey > lastHealKeyRef.current) {
      lastHealKeyRef.current = midActHealCueKey;
      showTemporaryGuide(
        'happy',
        'Maintenance circulaire réussie (+1 vie restaurée) ! Dernier poste ici : raccordez l’échangeur thermique en boucle fermée.',
        5500
      );
    }
  }, [midActHealCueKey]);

  const pingHotspot = useCallback(
    (hotspotId: string) => {
      // If the targeted item/hotspot is hidden inside a closed container (e.g. desk drawer),
      // redirect the highlight pulse to that container so the player sees what to open.
      const targetHotspot = room.hotspots.find(
        (h) => h.id === hotspotId || h.itemId === hotspotId
      );
      const resolvedId =
        targetHotspot?.containedIn &&
        !openContainerIds.includes(targetHotspot.containedIn)
          ? targetHotspot.containedIn
          : hotspotId;

      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      setHighlightedHotspotId(resolvedId);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedHotspotId(null);
      }, 3500);
    },
    [room.hotspots, openContainerIds]
  );

  const handleToggleContainer = useCallback((containerId: string) => {
    setOpenContainerIds((prev) => {
      const isCurrentlyOpen = prev.includes(containerId);
      soundManager.playDrawerSlide(!isCurrentlyOpen);
      return isCurrentlyOpen
        ? prev.filter((id) => id !== containerId)
        : [...prev, containerId];
    });
    setHighlightedHotspotId((curr) => (curr === containerId ? null : curr));
  }, []);

  const remainingCluesCount = useMemo(
    () =>
      room.items.filter((item) => !collectedItems.includes(item.id)).length,
    [room.items, collectedItems]
  );

  const nextScanCost = useMemo(
    () =>
      resolveRoomScannerCost({
        scanCountInRoom: roomScanCount,
        roomCompleted: roomDone,
        remainingCluesCount,
        visitMode,
        isDevMode,
        extraCostPoints: SCANNER_EXTRA_COST_POINTS,
      }),
    [roomScanCount, roomDone, remainingCluesCount, visitMode, isDevMode]
  );

  const isFirstFreeScan =
    nextScanCost === 0 &&
    roomScanCount === 0 &&
    !roomDone &&
    !visitMode &&
    !isDevMode &&
    remainingCluesCount > 0;

  const triggerScanner = useCallback(() => {
    if (scannerActiveRef.current) return;
    scannerActiveRef.current = true;
    soundManager.playInspect();
    onRoomScan?.(nextScanCost);
    if (scannerTimerRef.current) clearTimeout(scannerTimerRef.current);
    setScannerActive(true);
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    scannerTimerRef.current = setTimeout(() => {
      scannerActiveRef.current = false;
      setScannerActive(false);
    }, isCoarsePointer ? 5000 : 3500);
  }, [nextScanCost, onRoomScan]);

  // Discreet keyboard shortcuts in 2.5D room: S = Scanner, N = NAÏA guide
  useEffect(() => {
    if (
      activePuzzleLevel !== null ||
      inspectedReportLevel !== null ||
      zoomOrigin !== null ||
      showcaseSession !== null
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        triggerScanner();
      } else if (key === 'n') {
        e.preventDefault();
        soundManager.playClick();
        if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
        clearAutoCollapseTimer();
        pendingUnreadAfterOverrideRef.current = false;
        if (isNaiaOpenRef.current) {
          setIsNaiaOpen(false);
          setNaiaOverride(null);
          setHasUnreadNaia(false);
        } else {
          setIsNaiaOpen(true);
          setHasUnreadNaia(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePuzzleLevel,
    inspectedReportLevel,
    zoomOrigin,
    showcaseSession,
    triggerScanner,
    clearAutoCollapseTimer,
  ]);

  const statusOptions = useMemo(
    () => ({ keyItemForLevel: room.keyItemForLevel }),
    [room.keyItemForLevel]
  );

  const inFlightItemIds = useMemo(
    () => flyingCollectibles.map((f) => f.itemId),
    [flyingCollectibles]
  );

  const activeDiscoveryItemId =
    showcaseSession?.mode === 'discovery' ? showcaseSession.item.id : null;

  const worldHiddenItemIds = useMemo(
    () => getWorldHiddenItemIds(collectedItems, activeDiscoveryItemId, inFlightItemIds),
    [collectedItems, activeDiscoveryItemId, inFlightItemIds]
  );

  const worldRoomState: RoomState = useMemo(
    () => ({
      currentLevel,
      roomCompleted: roomDone,
      collectedItems: worldHiddenItemIds,
      isDevMode,
    }),
    [currentLevel, roomDone, worldHiddenItemIds, isDevMode]
  );

  const handleRippleDone = useCallback((rippleKey: number) => {
    setOriginRipples((prev) => prev.filter((r) => r.rippleKey !== rippleKey));
  }, []);

  const triggerSlotLandPulse = useCallback((itemId: string) => {
    setJustLandedId(itemId);
    if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    landedTimerRef.current = setTimeout(() => {
      setJustLandedId((curr) => (curr === itemId ? null : curr));
    }, 650);
  }, []);

  const handleFlightLand = useCallback(
    (flightKey: number, itemId: string) => {
      setFlyingCollectibles((prev) => prev.filter((f) => f.flightKey !== flightKey));
      pendingCommitIdsRef.current.delete(itemId);
      soundManager.playItemStow();
      onCollectItem(itemId);
      triggerSlotLandPulse(itemId);
    },
    [onCollectItem, triggerSlotLandPulse]
  );

  const handleCloseShowcase = useCallback(
    (heroSpriteRect?: RectBounds) => {
      const current = showcaseSession;
      if (!current) return;
      setShowcaseSession(null);

      if (current.mode !== 'discovery') {
        soundManager.playClick();
        return;
      }

      const item = current.item;
      const targetEl = slotRefsMap.current[item.id];
      const rawTargetRect = targetEl?.getBoundingClientRect();
      const hasTargetSlotRect = Boolean(
        rawTargetRect && rawTargetRect.width > 0 && rawTargetRect.height > 0
      );

      const outcome = resolveDiscoveryCloseAction({
        hasSpriteUrl: Boolean(item.spriteUrl),
        prefersReducedMotion,
        hasTargetSlotRect,
      });

      if (outcome === 'stow-flight' && item.spriteUrl && rawTargetRect) {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
        const startRect: RectBounds = heroSpriteRect ?? {
          left: vw / 2 - 72,
          top: vh * 0.28 - 72,
          width: 144,
          height: 144,
        };
        const targetRect: RectBounds = {
          left: rawTargetRect.left,
          top: rawTargetRect.top,
          width: rawTargetRect.width,
          height: rawTargetRect.height,
        };
        const arc = computeStowTrajectory(startRect, targetRect);
        const startScale = computeStowStartScale(startRect, 128);
        const endScale = computeStowEndScale(targetRect, 128);

        soundManager.playClick();
        pendingCommitIdsRef.current.add(item.id);
        flightCounterRef.current += 1;
        setFlyingCollectibles((prev) => [
          ...prev,
          {
            flightKey: flightCounterRef.current,
            itemId: item.id,
            spriteUrl: item.spriteUrl!,
            kind: item.kind,
            ...arc,
            startScale,
            endScale,
          },
        ]);
      } else {
        pendingCommitIdsRef.current.delete(item.id);
        soundManager.playItemStow();
        onCollectItem(item.id);
        triggerSlotLandPulse(item.id);
      }
    },
    [showcaseSession, prefersReducedMotion, onCollectItem, triggerSlotLandPulse]
  );

  const handleHotspotClick = (hotspot: RoomHotspot, sourceRect?: DOMRect) => {
    const status = getRoomHotspotStatus(hotspot, worldRoomState, statusOptions);

    if (hotspot.kind === 'item' && hotspot.itemId) {
      const item = room.items.find((i) => i.id === hotspot.itemId);
      if (!item) return;

      const isAlreadyCollected = collectedItems.includes(item.id);
      const isBusy =
        activeDiscoveryItemId === item.id || inFlightItemIds.includes(item.id);
      if (isBusy) return;

      closeNaiaBubble();

      if (!isAlreadyCollected) {
        soundManager.playInspect();
        const origin = computePickupOrigin(sourceRect, {
          width: typeof window !== 'undefined' ? window.innerWidth : 1440,
          height: typeof window !== 'undefined' ? window.innerHeight : 900,
        });

        if (!prefersReducedMotion) {
          rippleCounterRef.current += 1;
          const rippleKey = rippleCounterRef.current;
          setOriginRipples((prev) => [
            ...prev,
            { rippleKey, x: origin.x, y: origin.y, kind: item.kind },
          ]);
        }

        setShowcaseSession({
          item,
          mode: 'discovery',
          origin,
        });
      } else {
        soundManager.playClick();
        if (newlyCollectedId === item.id) setNewlyCollectedId(null);
        setShowcaseSession({
          item,
          mode: 'inspect',
          origin: null,
        });
      }
      return;
    }

    if (hotspot.kind === 'exit') {
      if (status === 'locked') {
        soundManager.playLocked();
        showTemporaryGuide('alert', room.exitLockedMessage);
        return;
      }
      closeNaiaBubble();
      soundManager.playClick();
      if (visitMode && onReturnToActiveMission) {
        onReturnToActiveMission();
      } else {
        onExitRoom();
      }
      return;
    }

    if (hotspot.kind === 'puzzle' && hotspot.puzzleLevel) {
      if (status === 'locked') {
        if (hotspot.requiresItemId) {
          const reqItem = room.items.find((i) => i.id === hotspot.requiresItemId);
          const reqHotspot = room.hotspots.find(
            (h) => h.id === hotspot.requiresItemId || h.itemId === hotspot.requiresItemId
          );
          const isInsideClosedContainer = Boolean(
            reqHotspot?.containedIn &&
              !openContainerIds.includes(reqHotspot.containedIn)
          );
          soundManager.playLocked();
          pingHotspot(hotspot.requiresItemId);
          showTemporaryGuide(
            'alert',
            reqItem
              ? isInsideClosedContainer
                ? `Ce poste est verrouillé ! Ouvrez le tiroir du bureau pour récupérer « ${reqItem.shortLabel} ».`
                : `Ce poste est verrouillé ! Récupérez d'abord « ${reqItem.shortLabel} » dans la salle.`
              : "Ce poste est verrouillé : récupérez d'abord la clé d'accès correspondante."
          );
          return;
        }
        soundManager.playLocked();
        showTemporaryGuide(
          'alert',
          `Résolvez d'abord l'étape précédente (${LEVEL_NAMES[currentLevel]}) pour débloquer ce poste.`
        );
        return;
      }

      if (status === 'completed') {
        closeNaiaBubble();
        soundManager.playClick();
        setInspectedReportLevel(hotspot.puzzleLevel);
        return;
      }

      closeNaiaBubble();
      activePuzzleSolvedRef.current = false;
      setIsActivePuzzleSolved(false);
      setZoomOrigin({ x: hotspot.x, y: hotspot.y });
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      const targetLevel = hotspot.puzzleLevel;

      const scanDecision = resolveKeyScanRitual({
        hotspot,
        roomItems: room.items,
        collectedItems,
        usedItemIds: effectiveUsedItemIds,
        currentLevel,
        roomCompleted: roomDone,
      });

      setRequireKeyScanOnOpen(scanDecision.shouldPlayRitual);
      soundManager.playClick();
      openTimerRef.current = setTimeout(() => {
        setActivePuzzleLevel(targetLevel);
      }, 220);
    }
  };

  const handleSolvedInsideRoom = (solvedLevel: PlayableLevel) => {
    activePuzzleSolvedRef.current = false;
    setIsActivePuzzleSolved(false);
    pendingChoreographyRef.current = true;
    setActivePuzzleLevel(null);
    setRequireKeyScanOnOpen(false);
    setZoomOrigin(null);
    onPuzzleComplete(solvedLevel);

    const nextStage = Math.min(
      room.stageVisuals.maxStage,
      solvedLevel - room.startLevel + 1
    );

    if (stageRevealTimerRef.current) clearTimeout(stageRevealTimerRef.current);
    stageRevealTimerRef.current = setTimeout(() => {
      pendingChoreographyRef.current = false;
      setVisualStage(nextStage);
      setEvolutionPulseKey((k) => k + 1);

      if (solvedLevel === room.endLevel) {
        soundManager.playDoorUnlock();
      } else {
        soundManager.playStep();
      }
    }, 350);
  };

  const handleCloseStation = () => {
    if (activePuzzleSolvedRef.current && activePuzzleLevel !== null) {
      handleSolvedInsideRoom(activePuzzleLevel);
      return;
    }
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setRequireKeyScanOnOpen(false);
    setZoomOrigin(null);
  };

  const mergedExplicitUsedIds = useMemo(
    () => Array.from(new Set([...usedItemIds, ...localUsedItemIds])),
    [usedItemIds, localUsedItemIds]
  );

  const effectiveUsedItemIds = useMemo(
    () =>
      getEffectiveUsedItemIds({
        roomItems: room.items,
        roomHotspots: room.hotspots,
        collectedItems,
        explicitUsedIds: mergedExplicitUsedIds,
        currentLevel,
        roomCompleted: roomDone,
      }),
    [room.items, room.hotspots, collectedItems, mergedExplicitUsedIds, currentLevel, roomDone]
  );

  const activeStationDocContext = useMemo(
    () =>
      activePuzzleLevel
        ? resolveStationDocumentContext(
            activePuzzleLevel,
            room.items,
            room.hotspots,
            collectedItems
          )
        : null,
    [activePuzzleLevel, room.items, room.hotspots, collectedItems]
  );

  const activeClueTip = useMemo(() => {
    if (!activeStationDocContext) return null;
    const tips = activeStationDocContext.collectedLinkedItems
      .filter((i) => Boolean(i.hintTip))
      .map((i) => i.hintTip as string);
    return tips.length > 0 ? tips.join(' • ') : null;
  }, [activeStationDocContext]);

  const handleLocateMissingDocument = useCallback(
    (itemId: string) => {
      const missingItem = room.items.find((i) => i.id === itemId);
      setActivePuzzleLevel(null);
      setIsActivePuzzleSolved(false);
      setZoomOrigin(null);
      pingHotspot(itemId);
      if (missingItem) {
        showTemporaryGuide('thinking', missingItem.searchClue);
      }
    },
    [room.items, pingHotspot, showTemporaryGuide]
  );

  const activeHotspot = useMemo(
    () =>
      activePuzzleLevel
        ? room.hotspots.find((h) => h.puzzleLevel === activePuzzleLevel) ?? null
        : null,
    [activePuzzleLevel, room.hotspots]
  );

  const activeHydraInfo =
    activePuzzleLevel !== null ? room.hydraMessages[activePuzzleLevel] : undefined;

  const inspectedReport =
    inspectedReportLevel !== null ? room.reports[inspectedReportLevel] ?? null : null;

  const guide = naiaOverride ?? baseGuide;

  const stopNaiaSpeech = useCallback(() => {
    naiaSpeech.stop(false);
    setIsSpeakingNaia(false);
  }, []);

  useEffect(() => {
    stopNaiaSpeech();
  }, [guide.message, stopNaiaSpeech]);

  useEffect(() => {
    if (!isNaiaOpen || isMuted || activePuzzleLevel !== null) {
      stopNaiaSpeech();
    }
  }, [isNaiaOpen, isMuted, activePuzzleLevel, stopNaiaSpeech]);

  useEffect(() => {
    const onExternalStop = () => setIsSpeakingNaia(false);
    window.addEventListener('naiaStopSpeech', onExternalStop);
    return () => {
      window.removeEventListener('naiaStopSpeech', onExternalStop);
      stopNaiaSpeech();
    };
  }, [stopNaiaSpeech]);

  const handleToggleRoomSpeech = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!speechAvailable) return;
    if (isMuted || soundManager.isMuted) {
      stopNaiaSpeech();
      return;
    }
    if (isSpeakingNaia) {
      stopNaiaSpeech();
      return;
    }
    clearAutoCollapseTimer();
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    naiaSpeech.speak({
      blocks: [guide.message],
      emotion: guide.emotion,
      onStart: () => setIsSpeakingNaia(true),
      onEnd: () => setIsSpeakingNaia(false),
    });
  };

  const naiaBubbleBorder =
    guide.emotion === 'alert'
      ? 'border-amber-400/45'
      : guide.emotion === 'sad'
      ? 'border-sky-400/40'
      : guide.emotion === 'happy'
      ? 'border-emerald-400/40'
      : 'border-cyan-400/35';

  const naiaUnreadCueBorder =
    guide.emotion === 'alert'
      ? 'border-amber-400/50 text-amber-200'
      : guide.emotion === 'sad'
      ? 'border-sky-400/50 text-sky-200'
      : guide.emotion === 'happy'
      ? 'border-emerald-400/45 text-emerald-200'
      : 'border-cyan-400/50 text-cyan-200';

  const dockDesktopPosClass =
    room.dockPosition === 'top-right'
      ? 'sm:top-[64px] sm:right-5 sm:bottom-auto sm:left-auto'
      : 'sm:bottom-5 sm:right-5 sm:top-auto sm:left-auto';

  return (
    <div className="fixed inset-0 w-screen h-[100dvh] overflow-hidden bg-slate-950">
      {/* Full-Screen 2.5D Room Stage */}
      <SceneStage25D
        fullScreen
        alertImageUrl={room.alertImageUrl}
        stabilizedImageUrl={room.stabilizedImageUrl}
        parallaxPlanes={room.parallaxPlanes}
        interactiveContainers={room.interactiveContainers}
        openContainerIds={openContainerIds}
        onToggleContainer={handleToggleContainer}
        stabilizationRatio={stabilizationRatio}
        evolutionStage={visualStage}
        evolutionPulseKey={evolutionPulseKey}
        visualConfig={room.stageVisuals}
        hotspots={room.hotspots}
        items={room.items}
        collectedItems={worldHiddenItemIds}
        getStatus={(h) => getRoomHotspotStatus(h, worldRoomState, statusOptions)}
        onHotspotClick={handleHotspotClick}
        highlightedHotspotId={highlightedHotspotId}
        scannerActive={scannerActive}
        zoomOrigin={zoomOrigin}
        onStageBackdropClick={() => {
          if (isNaiaOpen) closeNaiaBubble();
        }}
      />

      {/* Subtle Bottom Edge Scrim for Dock & Credit Contrast */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 inset-x-0 h-20 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent pointer-events-none z-30"
      />

      {/* Floating NAÏA Companion & Dialogue (aligned cleanly below Top-Left HUD Cluster) */}
      {!zoomOrigin && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed top-[60px] left-3 sm:top-[64px] sm:left-5 z-40 pointer-events-auto flex items-start gap-2.5 max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-2.5rem)]"
        >
          <div className="relative shrink-0">
            <NaiaAvatar
              emotion={guide.emotion}
              size="lg"
              disableTooltip
              isSpeaking={isSpeakingNaia}
              hasUnread={hasUnreadNaia && !isNaiaOpen}
              onActivate={handleToggleNaia}
              ariaExpanded={isNaiaOpen}
              ariaLabel={
                isNaiaOpen
                  ? 'Fermer le message de NAÏA (touche N)'
                  : hasUnreadNaia
                  ? 'NAÏA a un nouveau message — cliquer pour lire (touche N)'
                  : 'Parler à NAÏA (touche N)'
              }
            />
          </div>

          <AnimatePresence mode="wait">
            {isNaiaOpen ? (
              <motion.div
                key="naia-bubble-open"
                initial={{ opacity: 0, x: -8, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                onMouseEnter={clearAutoCollapseTimer}
                className={`mt-0.5 w-[min(22rem,calc(100vw-5.75rem))] sm:w-[356px] rounded-2xl bg-slate-950/76 backdrop-blur-xl border ${naiaBubbleBorder} shadow-[0_16px_44px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)] px-3.5 py-2.5 sm:px-4 sm:py-3`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.18em] text-cyan-300/95 leading-none">
                    NAÏA
                  </span>
                  <div className="flex items-center gap-1 -mr-1">
                    {speechAvailable && (
                      <button
                        type="button"
                        onClick={handleToggleRoomSpeech}
                        aria-pressed={isSpeakingNaia}
                        aria-label={
                          isMuted
                            ? 'Son coupé : activez le son pour écouter NAÏA'
                            : isSpeakingNaia
                            ? 'Arrêter la lecture vocale'
                            : 'Écouter le message de NAÏA'
                        }
                        title={
                          isMuted
                            ? 'Activez le son pour écouter NAÏA'
                            : isSpeakingNaia
                            ? 'Arrêter la lecture'
                            : 'Écouter NAÏA'
                        }
                        className={`p-1 rounded-md transition-colors cursor-pointer ${
                          isMuted
                            ? 'text-slate-600 hover:text-slate-400'
                            : isSpeakingNaia
                            ? 'text-cyan-300 bg-cyan-500/15'
                            : 'text-slate-400 hover:text-cyan-200 hover:bg-white/10'
                        }`}
                      >
                        {isSpeakingNaia ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <AudioLines className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        soundManager.playClick();
                        closeNaiaBubble();
                      }}
                      aria-label="Fermer la bulle de NAÏA"
                      className="p-0.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-100/95 leading-relaxed">
                  {guide.message}
                </p>
              </motion.div>
            ) : hasUnreadNaia ? (
              <motion.button
                key="naia-unread-cue"
                type="button"
                initial={{ opacity: 0, x: -6, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -4, scale: 0.9 }}
                transition={{ duration: 0.16 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleNaia();
                }}
                aria-label="Lire le message de NAÏA (touche N)"
                title="Lire le message de NAÏA (touche N)"
                className={`mt-2.5 inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-2xl rounded-bl-sm bg-slate-950/76 backdrop-blur-xl border ${naiaUnreadCueBorder} shadow-[0_10px_28px_rgba(0,0,0,0.58)] hover:bg-slate-900/90 hover:scale-105 active:scale-95 transition-[background-color,transform] cursor-pointer`}
              >
                {[0, 1, 2].map((dotIdx) => (
                  <motion.span
                    key={dotIdx}
                    aria-hidden="true"
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : { y: [0, -2.5, 0], opacity: [0.45, 1, 0.45] }
                    }
                    transition={
                      prefersReducedMotion
                        ? undefined
                        : {
                            duration: 1.2,
                            repeat: Infinity,
                            delay: dotIdx * 0.18,
                            ease: 'easeInOut',
                          }
                    }
                    className="w-1.5 h-1.5 rounded-full bg-current"
                  />
                ))}
              </motion.button>
            ) : null}
          </AnimatePresence>
        </div>
      )}

      {/* Minimalist Floating Inventory & Scanner Dock (viewport corner on >= sm, centered bottom on mobile) */}
      {!zoomOrigin && (
        <div
          className={`fixed bottom-4 inset-x-0 flex justify-center sm:inset-x-auto sm:block ${dockDesktopPosClass} z-40 pointer-events-none px-3 sm:px-0`}
        >
          <div className="pointer-events-auto">
            <InventoryDock
              items={room.items}
              collectedItems={collectedItems}
              usedItemIds={effectiveUsedItemIds}
              currentLevel={currentLevel}
              roomCompleted={roomDone}
              inFlightItemIds={inFlightItemIds}
              justLandedId={justLandedId}
              slotRefsMap={slotRefsMap}
              scannerActive={scannerActive}
              scannerCostPoints={nextScanCost}
              isFirstFreeScan={isFirstFreeScan}
              onTriggerScanner={triggerScanner}
              newlyCollectedId={newlyCollectedId}
              onInspectCollected={(id) => {
                if (newlyCollectedId === id) setNewlyCollectedId(null);
              }}
              onInspectItem={(item) => {
                closeNaiaBubble();
                setShowcaseSession({
                  item,
                  mode: 'inspect',
                  origin: null,
                });
              }}
              tooltipPlacement={room.dockPosition === 'top-right' ? 'bottom' : 'top'}
            />
          </div>
        </div>
      )}

      {/* Modern Frameless Floating Object Discovery & Inspection Showcase */}
      <ItemInspectionShowcase
        item={showcaseSession?.item ?? null}
        mode={showcaseSession?.mode ?? 'inspect'}
        origin={showcaseSession?.origin ?? null}
        onClose={handleCloseShowcase}
      />

      {/* Origin Pickup Ripples + Curved Stow-to-HUD Collectible Animation Overlay */}
      <FlyingCollectibleOverlay
        ripples={originRipples}
        flights={flyingCollectibles}
        onRippleDone={handleRippleDone}
        onLand={handleFlightLand}
      />

      {/* Diegetic Station Overlay for Active Puzzle */}
      <AnimatePresence>
        {activePuzzleLevel !== null && activeHotspot && (
          <DiegeticStationModal
            key={`station-${activePuzzleLevel}`}
            variant={activeHotspot.stationVariant ?? 'tablet'}
            title={LEVEL_NAMES[activePuzzleLevel]}
            hydraMessage={activeHydraInfo?.message ?? null}
            hydraStatus={activeHydraInfo?.tone ?? 'hostile'}
            clueTip={activeClueTip}
            collectedDocuments={activeStationDocContext?.collectedLinkedItems ?? []}
            missingDocuments={activeStationDocContext?.missingLinkedItems ?? []}
            autoExpandDocuments={Boolean(
              activeStationDocContext?.collectedLinkedItems.some(
                (doc) => !acknowledgedDocIds.includes(doc.id)
              )
            )}
            onDocumentsAcknowledged={(docIds) => {
              setAcknowledgedDocIds((prev) =>
                Array.from(new Set([...prev, ...docIds]))
              );
            }}
            requiredKeyItem={
              activeStationDocContext?.requiredKeyItem &&
              collectedItems.includes(activeStationDocContext.requiredKeyItem.id)
                ? activeStationDocContext.requiredKeyItem
                : null
            }
            requireKeyScanUnlock={requireKeyScanOnOpen}
            onCompleteKeyScan={(keyItemId) => {
              setLocalUsedItemIds((prev) =>
                prev.includes(keyItemId) ? prev : [...prev, keyItemId]
              );
              onUseItem?.(keyItemId);
              setRequireKeyScanOnOpen(false);
            }}
            onLocateMissingDocument={handleLocateMissingDocument}
            onInspectDocument={(item) => {
              setShowcaseSession({
                item,
                mode: 'inspect',
                origin: null,
              });
            }}
            isSolved={isActivePuzzleSolved}
            onClose={handleCloseStation}
          >
            {renderPuzzle({
              level: activePuzzleLevel,
              onSolvedStateChange: (solved) => {
                activePuzzleSolvedRef.current = solved;
                setIsActivePuzzleSolved(solved);
              },
              onComplete: () => handleSolvedInsideRoom(activePuzzleLevel),
            })}
          </DiegeticStationModal>
        )}
      </AnimatePresence>

      {/* Read-Only Stabilization Report Modal (Harmonized Obsidian Glass Surface) */}
      <AnimatePresence>
        {inspectedReport && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            onClick={() => setInspectedReportLevel(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Rapport de stabilisation — ${inspectedReport.title}`}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6 bg-slate-950/78 backdrop-blur-md"
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="relative bg-slate-950/90 border border-white/[0.10] rounded-3xl max-w-[480px] w-full p-6 sm:p-7 shadow-[0_28px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden"
            >
              {/* Luminous emerald top rim light catch */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-emerald-400/55 to-transparent"
              />

              <button
                type="button"
                onClick={() => setInspectedReportLevel(null)}
                aria-label="Fermer le rapport"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="pr-10 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Système stabilisé</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-300">{inspectedReport.stationLabel}</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug text-balance">
                  {inspectedReport.title}
                </h3>
              </div>

              <div
                aria-hidden="true"
                className="my-4 h-px bg-gradient-to-r from-transparent via-white/[0.1] to-transparent"
              />

              <div className="space-y-3.5">
                <p className="text-sm sm:text-[15px] text-slate-200/95 leading-relaxed">
                  {inspectedReport.summary}
                </p>

                {FACTS[inspectedReport.level + 1] && (
                  <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-[13px] text-cyan-100/95 leading-relaxed">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-300" />
                    <span>{FACTS[inspectedReport.level + 1]}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-slate-400 mr-1">
                    Glossaire :
                  </span>
                  {inspectedReport.glossaryTerms.map((term, i) => (
                    <Fragment key={term}>
                      {i > 0 && (
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                      )}
                      <TechTerm term={term} />
                    </Fragment>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <button
                  ref={reportCloseBtnRef}
                  type="button"
                  onClick={() => setInspectedReportLevel(null)}
                  className="w-full py-3 px-5 rounded-xl bg-white/[0.10] hover:bg-white/[0.16] active:bg-white/[0.20] text-white border border-white/[0.14] font-semibold text-sm transition-colors cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
