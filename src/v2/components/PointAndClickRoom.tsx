import React, { Fragment, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { FACTS, LEVEL_NAMES } from '../../constants';
import { NaiaAvatar } from '../../components/NaiaDialogue';
import TechTerm from '../../components/TechTerm';
import { soundManager } from '../../utils/soundManager';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_PANEL_MOTION,
} from '../../utils/motion';
import SceneStage25D from './SceneStage25D';
import InventoryDock from './InventoryDock';
import DiegeticStationModal from './DiegeticStationModal';
import FlyingCollectibleOverlay, {
  type FlyingCollectible,
} from './FlyingCollectibleOverlay';
import type { RoomConfig } from '../data/roomRegistry';
import {
  getRoomHotspotStatus,
  getRoomStabilizationRatio,
  getRoomVisualStage,
} from '../data/roomRules';
import type {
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
  midActHealCueKey?: number;
  onCollectItem: (itemId: string) => void;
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
  midActHealCueKey = 0,
  onCollectItem,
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
  const [justLandedId, setJustLandedId] = useState<string | null>(null);
  const [externalInspectItemId, setExternalInspectItemId] = useState<string | null>(null);
  const [naiaOverride, setNaiaOverride] = useState<{
    emotion: NaiaPortraitEmotion;
    message: string;
  } | null>(null);
  const [isNaiaOpen, setIsNaiaOpen] = useState(false);
  const [hasUnreadNaia, setHasUnreadNaia] = useState(true);
  const [inspectedReportLevel, setInspectedReportLevel] = useState<PlayableLevel | null>(null);
  const [visualStage, setVisualStage] = useState<number>(() =>
    getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
  );
  const [evolutionPulseKey, setEvolutionPulseKey] = useState(0);

  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const landedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightCounterRef = useRef(0);
  const slotRefsMap = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingChoreographyRef = useRef(false);
  const activePuzzleSolvedRef = useRef(false);
  const isNaiaOpenRef = useRef(isNaiaOpen);
  isNaiaOpenRef.current = isNaiaOpen;
  const lastHealKeyRef = useRef(midActHealCueKey);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (scannerTimerRef.current) clearTimeout(scannerTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
      if (stageRevealTimerRef.current) clearTimeout(stageRevealTimerRef.current);
      if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    };
  }, []);

  // Reset transient UI state when changing room or external level jump
  useEffect(() => {
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setInspectedReportLevel(null);
    setZoomOrigin(null);
    setScannerActive(false);
    setHighlightedHotspotId(null);
    setNewlyCollectedId(null);
    setFlyingCollectibles([]);
    setJustLandedId(null);
    setExternalInspectItemId(null);
    setIsNaiaOpen(false);
    setNaiaOverride(null);
    activePuzzleSolvedRef.current = false;
    pendingChoreographyRef.current = false;
    setVisualStage(
      getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
    );
  }, [room.id]);

  // Close open puzzle/report if level jumps externally (e.g. Teacher level select)
  useEffect(() => {
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setInspectedReportLevel(null);
    setZoomOrigin(null);
    activePuzzleSolvedRef.current = false;
    if (!pendingChoreographyRef.current) {
      setVisualStage(
        getRoomVisualStage(currentLevel, room.startLevel, room.endLevel, roomDone)
      );
    }
  }, [currentLevel, room.startLevel, room.endLevel, roomDone, levelAttemptKey]);

  useEffect(() => {
    if (inspectedReportLevel === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedReportLevel(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedReportLevel]);

  useEffect(() => {
    if (!isNaiaOpen || activePuzzleLevel !== null || inspectedReportLevel !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
        setIsNaiaOpen(false);
        setNaiaOverride(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNaiaOpen, activePuzzleLevel, inspectedReportLevel]);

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

  // Room ambience lifecycle
  useEffect(() => {
    if (isMuted || isTabHidden) {
      soundManager.stopAmbience();
      return;
    }
    soundManager.startAmbience(roomDone ? 'calm' : room.ambienceMode);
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
  const isFirstGuideRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstGuideRenderRef.current) {
      isFirstGuideRenderRef.current = false;
      setHasUnreadNaia(true);
      return;
    }
    if (!isNaiaOpenRef.current) {
      setHasUnreadNaia(true);
    }
  }, [baseGuideKey]);

  const closeNaiaBubble = () => {
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    setIsNaiaOpen(false);
    setNaiaOverride(null);
  };

  const handleToggleNaia = () => {
    soundManager.playClick();
    if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    if (isNaiaOpen) {
      setIsNaiaOpen(false);
      setNaiaOverride(null);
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
    setNaiaOverride({ emotion, message });
    setIsNaiaOpen(true);
    setHasUnreadNaia(false);
    overrideTimerRef.current = setTimeout(() => {
      setIsNaiaOpen(false);
      setNaiaOverride(null);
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

  const pingHotspot = (hotspotId: string) => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    setHighlightedHotspotId(hotspotId);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedHotspotId(null);
    }, 3500);
  };

  const triggerScanner = () => {
    if (scannerTimerRef.current) clearTimeout(scannerTimerRef.current);
    setScannerActive(true);
    scannerTimerRef.current = setTimeout(() => {
      setScannerActive(false);
    }, 3500);
  };

  const statusOptions = useMemo(
    () => ({ keyItemForLevel: room.keyItemForLevel }),
    [room.keyItemForLevel]
  );

  const handleFlightLand = useCallback((flightKey: number, itemId: string) => {
    setFlyingCollectibles((prev) => prev.filter((f) => f.flightKey !== flightKey));
    setJustLandedId(itemId);
    if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    landedTimerRef.current = setTimeout(() => {
      setJustLandedId((curr) => (curr === itemId ? null : curr));
    }, 650);
  }, []);

  const inFlightItemIds = useMemo(
    () => flyingCollectibles.map((f) => f.itemId),
    [flyingCollectibles]
  );

  const handleHotspotClick = (hotspot: RoomHotspot, sourceRect?: DOMRect) => {
    const status = getRoomHotspotStatus(hotspot, roomState, statusOptions);

    if (hotspot.kind === 'item' && hotspot.itemId) {
      const item = room.items.find((i) => i.id === hotspot.itemId);
      if (!collectedItems.includes(hotspot.itemId)) {
        soundManager.playInspect();
        onCollectItem(hotspot.itemId);
        setNewlyCollectedId(hotspot.itemId);

        if (item?.spriteUrl && sourceRect && !prefersReducedMotion) {
          const targetEl = slotRefsMap.current[item.id];
          const targetRect = targetEl?.getBoundingClientRect();
          if (targetRect && targetRect.width > 0) {
            const startX = sourceRect.left + sourceRect.width / 2;
            const startY = sourceRect.top + sourceRect.height / 2;
            const endX = targetRect.left + targetRect.width / 2;
            const endY = targetRect.top + targetRect.height / 2;
            const dist = Math.hypot(endX - startX, endY - startY);
            const midX = startX + (endX - startX) * 0.42;
            const midY =
              Math.min(startY, endY) - Math.max(64, Math.min(135, dist * 0.22));
            flightCounterRef.current += 1;
            setFlyingCollectibles((prev) => [
              ...prev,
              {
                flightKey: flightCounterRef.current,
                itemId: item.id,
                spriteUrl: item.spriteUrl!,
                kind: item.kind,
                startX,
                startY,
                midX,
                midY,
                endX,
                endY,
              },
            ]);
          }
        }

        if (item) {
          showTemporaryGuide(
            'happy',
            `Indice archivé — ${item.name} : ${item.hintTip || item.summary}`,
            4500
          );
        }
      } else {
        closeNaiaBubble();
        soundManager.playClick();
        setExternalInspectItemId(hotspot.itemId);
      }
      return;
    }

    if (hotspot.kind === 'exit') {
      if (status === 'locked') {
        soundManager.playClick();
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
          soundManager.playClick();
          pingHotspot(hotspot.requiresItemId);
          showTemporaryGuide(
            'alert',
            reqItem
              ? `Ce poste est verrouillé ! Récupérez d'abord « ${reqItem.shortLabel} » dans la salle.`
              : "Ce poste est verrouillé : récupérez d'abord la clé d'accès correspondante."
          );
          return;
        }
        soundManager.playClick();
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
      soundManager.playClick();
      activePuzzleSolvedRef.current = false;
      setIsActivePuzzleSolved(false);
      setZoomOrigin({ x: hotspot.x, y: hotspot.y });
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      const targetLevel = hotspot.puzzleLevel;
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
    setZoomOrigin(null);
  };

  const activeClueTip = useMemo(() => {
    if (!activePuzzleLevel) return null;
    const tips = room.items
      .filter(
        (i) =>
          i.relatedLevel === activePuzzleLevel &&
          collectedItems.includes(i.id) &&
          Boolean(i.hintTip)
      )
      .map((i) => i.hintTip as string);
    return tips.length > 0 ? tips.join(' • ') : null;
  }, [activePuzzleLevel, collectedItems, room.items]);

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
      ? 'sm:top-3.5 sm:right-4'
      : 'sm:bottom-3.5 sm:right-4';

  return (
    <div className="w-full max-w-[1360px] mx-auto px-2 sm:px-4 flex flex-col items-center justify-center min-h-[calc(100dvh-8.5rem)] relative">
      {/* Full-Frame 16:9 Stage Wrapper + Floating Companion & Micro Inventory */}
      <div className="v2-room-stage relative mx-auto">
        <SceneStage25D
          alertImageUrl={room.alertImageUrl}
          stabilizedImageUrl={room.stabilizedImageUrl}
          stabilizationRatio={stabilizationRatio}
          evolutionStage={visualStage}
          evolutionPulseKey={evolutionPulseKey}
          visualConfig={room.stageVisuals}
          hotspots={room.hotspots}
          items={room.items}
          collectedItems={collectedItems}
          getStatus={(h) => getRoomHotspotStatus(h, roomState, statusOptions)}
          onHotspotClick={handleHotspotClick}
          highlightedHotspotId={highlightedHotspotId}
          scannerActive={scannerActive}
          zoomOrigin={zoomOrigin}
          onStageBackdropClick={() => {
            if (isNaiaOpen) closeNaiaBubble();
          }}
          overlay={
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-4 pointer-events-auto flex items-start gap-2.5 max-w-[calc(100%-1.5rem)]"
            >
              <div className="relative shrink-0">
                <NaiaAvatar
                  emotion={guide.emotion}
                  size="lg"
                  disableTooltip
                  hasUnread={hasUnreadNaia && !isNaiaOpen}
                  onActivate={handleToggleNaia}
                  ariaExpanded={isNaiaOpen}
                  ariaLabel={
                    isNaiaOpen
                      ? 'Fermer le message de NAÏA'
                      : hasUnreadNaia
                      ? 'NAÏA a un nouveau message — cliquer pour lire'
                      : 'Parler à NAÏA'
                  }
                />
              </div>

              <AnimatePresence mode="wait">
                {isNaiaOpen ? (
                  <motion.div
                    key="naia-bubble-open"
                    initial={{ opacity: 0, x: -8, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className={`w-[min(22rem,calc(100vw-6.5rem))] sm:w-[360px] rounded-2xl bg-slate-950/92 backdrop-blur-md border ${naiaBubbleBorder} shadow-[0_18px_45px_rgba(0,0,0,0.78)] px-3.5 py-2.5`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.18em] text-cyan-300/95">
                        NAÏA
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundManager.playClick();
                          closeNaiaBubble();
                        }}
                        aria-label="Fermer la bulle de NAÏA"
                        className="p-0.5 -mr-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs sm:text-[13px] text-slate-100/95 leading-relaxed">
                      {guide.message}
                    </p>
                  </motion.div>
                ) : hasUnreadNaia ? (
                  <motion.button
                    key="naia-unread-cue"
                    type="button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.16 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleNaia();
                    }}
                    className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/88 backdrop-blur-md border ${naiaUnreadCueBorder} shadow-lg text-[10px] font-mono font-semibold tracking-wider hover:bg-slate-900 transition-colors cursor-pointer`}
                  >
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-300" />
                    </span>
                    <span>NAÏA</span>
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </div>
          }
        />

        {/* Single Responsive Floating Micro-Bar (inside stage corner on >= sm, centered below on mobile) */}
        {!zoomOrigin && (
          <div
            className={`mt-2.5 flex justify-center sm:mt-0 sm:block sm:absolute ${dockDesktopPosClass} sm:z-40`}
          >
            <InventoryDock
              items={room.items}
              collectedItems={collectedItems}
              inFlightItemIds={inFlightItemIds}
              justLandedId={justLandedId}
              slotRefsMap={slotRefsMap}
              scannerActive={scannerActive}
              onTriggerScanner={triggerScanner}
              newlyCollectedId={newlyCollectedId}
              onInspectCollected={(id) => {
                if (newlyCollectedId === id) setNewlyCollectedId(null);
              }}
              externalInspectItemId={externalInspectItemId}
              onClearExternalInspect={() => setExternalInspectItemId(null)}
              tooltipPlacement={room.dockPosition === 'top-right' ? 'bottom' : 'top'}
            />
          </div>
        )}
      </div>

      {/* Curved Fly-to-HUD Collectible Animation Overlay */}
      <FlyingCollectibleOverlay
        flights={flyingCollectibles}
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

      {/* Read-Only Stabilization Report Modal (Single Surface, Zero Box-in-Box) */}
      <AnimatePresence>
        {inspectedReport && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            onClick={() => setInspectedReportLevel(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Rapport de stabilisation — ${inspectedReport.title}`}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-950/95 border border-white/12 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-emerald-300/90">
                    Système stabilisé · {inspectedReport.stationLabel}
                  </span>
                  <h3 className="text-lg font-bold text-white mt-1">
                    {inspectedReport.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedReportLevel(null)}
                  aria-label="Fermer le rapport"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">
                {inspectedReport.summary}
              </p>

              {FACTS[inspectedReport.level + 1] && (
                <p className="border-l-2 border-cyan-400/55 pl-3.5 text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  {FACTS[inspectedReport.level + 1]}
                </p>
              )}

              <div className="pt-3.5 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400 mr-1">
                  Glossaire :
                </span>
                {inspectedReport.glossaryTerms.map((term, i) => (
                  <Fragment key={term}>
                    {i > 0 && <span className="text-slate-600">·</span>}
                    <TechTerm term={term} />
                  </Fragment>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setInspectedReportLevel(null)}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors"
              >
                Fermer
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
