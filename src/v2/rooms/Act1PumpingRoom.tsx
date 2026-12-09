import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import Level1 from '../../levels/Level1';
import Level2 from '../../levels/Level2';
import Level3 from '../../levels/Level3';
import { FACTS, LEVEL_NAMES } from '../../constants';
import { NaiaAvatar } from '../../components/NaiaDialogue';
import TechTerm from '../../components/TechTerm';
import { soundManager } from '../../utils/soundManager';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_PANEL_MOTION,
} from '../../utils/motion';
import SceneStage25D, { type RoomEvolutionStage } from '../components/SceneStage25D';
import InventoryDock from '../components/InventoryDock';
import DiegeticStationModal from '../components/DiegeticStationModal';
import {
  ACT1_HOTSPOTS,
  ACT1_ITEMS,
  ACT1_STABILIZATION_REPORTS,
} from '../data/act1Data';
import {
  getAct1RoomGuideMessage,
  getAct1StabilizationRatio,
  getHotspotStatus,
} from '../data/act1RoomRules';
import type { RoomHotspot } from '../types';

const HYDRA_MESSAGES_ACT1: Record<1 | 2 | 3, string> = {
  1: 'Génération HD en continu : 1 500 images/session. Pompage prioritaire de 18 L sur le réseau potable.',
  2: 'Charge maximale détectée. Ouverture forcée de toutes les vannes à 100 %.',
  3: 'Chute de pression détectée sur le réseau municipal. Pompage compensatoire maintenu pour sécuriser les serveurs.',
};

interface Act1PumpingRoomProps {
  currentLevel: 1 | 2 | 3;
  act1Done: boolean;
  visitMode?: boolean;
  levelAttemptKey: number;
  collectedItems: string[];
  onCollectItem: (itemId: string) => void;
  onPuzzleScore: (points: number, water: number) => void;
  onPuzzleMistake: () => void;
  onPuzzleComplete: (solvedLevel: 1 | 2 | 3) => void;
  onExitRoomToAct2: () => void;
  onReturnToActiveMission?: () => void;
  isDevMode: boolean;
  isMuted: boolean;
  isTabHidden?: boolean;
}

export default function Act1PumpingRoom({
  currentLevel,
  act1Done,
  visitMode = false,
  levelAttemptKey,
  collectedItems,
  onCollectItem,
  onPuzzleScore,
  onPuzzleMistake,
  onPuzzleComplete,
  onExitRoomToAct2,
  onReturnToActiveMission,
  isDevMode,
  isMuted,
  isTabHidden = false,
}: Act1PumpingRoomProps) {
  const [activePuzzleLevel, setActivePuzzleLevel] = useState<1 | 2 | 3 | null>(null);
  const [isActivePuzzleSolved, setIsActivePuzzleSolved] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [scannerActive, setScannerActive] = useState(false);
  const [highlightedHotspotId, setHighlightedHotspotId] = useState<string | null>(null);
  const [newlyCollectedId, setNewlyCollectedId] = useState<string | null>(null);
  const [externalInspectItemId, setExternalInspectItemId] = useState<string | null>(null);
  const [naiaOverride, setNaiaOverride] = useState<{
    emotion: 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad';
    message: string;
  } | null>(null);
  const [isNaiaOpen, setIsNaiaOpen] = useState(false);
  const [hasUnreadNaia, setHasUnreadNaia] = useState(true);
  const [inspectedReportLevel, setInspectedReportLevel] = useState<1 | 2 | 3 | null>(null);
  const [visualStage, setVisualStage] = useState<RoomEvolutionStage>(() =>
    act1Done ? 3 : ((currentLevel - 1) as RoomEvolutionStage)
  );
  const [evolutionPulseKey, setEvolutionPulseKey] = useState(0);

  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingChoreographyRef = useRef(false);
  const activePuzzleSolvedRef = useRef(false);
  const isNaiaOpenRef = useRef(isNaiaOpen);
  isNaiaOpenRef.current = isNaiaOpen;

  useEffect(() => {
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (scannerTimerRef.current) clearTimeout(scannerTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
      if (stageRevealTimerRef.current) clearTimeout(stageRevealTimerRef.current);
    };
  }, []);

  // Close open puzzle/report if level jumps externally (e.g. Teacher level select)
  useEffect(() => {
    setActivePuzzleLevel(null);
    setIsActivePuzzleSolved(false);
    setInspectedReportLevel(null);
    setZoomOrigin(null);
    activePuzzleSolvedRef.current = false;
    if (!pendingChoreographyRef.current) {
      setVisualStage(act1Done ? 3 : ((currentLevel - 1) as RoomEvolutionStage));
    }
  }, [currentLevel, act1Done, levelAttemptKey]);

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
    () => getAct1StabilizationRatio(currentLevel, act1Done),
    [currentLevel, act1Done]
  );

  // Room ambience lifecycle
  useEffect(() => {
    if (isMuted || isTabHidden) {
      soundManager.stopAmbience();
      return;
    }
    soundManager.startAmbience(act1Done ? 'calm' : 'pumping');
    soundManager.setAmbienceStabilization(stabilizationRatio);
  }, [isMuted, isTabHidden, act1Done, stabilizationRatio]);

  useEffect(() => {
    return () => {
      soundManager.stopAmbience();
    };
  }, []);

  const roomState = useMemo(
    () => ({
      currentLevel,
      act1Completed: act1Done,
      collectedItems,
      isDevMode,
    }),
    [currentLevel, act1Done, collectedItems, isDevMode]
  );

  const baseGuide = useMemo(() => {
    if (visitMode) {
      return {
        emotion: 'happy' as const,
        message:
          "Vous revisitez la Station de Pompage (100 % stabilisée). Consultez vos rapports ou cliquez sur le sas blindé pour reprendre votre mission.",
      };
    }
    return getAct1RoomGuideMessage(roomState);
  }, [visitMode, roomState]);

  const baseGuideKey = `${baseGuide.emotion}:${baseGuide.message}`;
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

  const guide = naiaOverride ?? baseGuide;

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
    emotion: 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad',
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

  const handleHotspotClick = (hotspot: RoomHotspot) => {
    const status = getHotspotStatus(hotspot, roomState);

    if (hotspot.kind === 'item' && hotspot.itemId) {
      const item = ACT1_ITEMS.find((i) => i.id === hotspot.itemId);
      if (!collectedItems.includes(hotspot.itemId)) {
        soundManager.playInspect();
        onCollectItem(hotspot.itemId);
        setNewlyCollectedId(hotspot.itemId);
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
        showTemporaryGuide(
          'alert',
          "Le sas blindé vers HYDRA reste verrouillé tant que les 3 systèmes de la station ne sont pas stabilisés."
        );
        return;
      }
      closeNaiaBubble();
      soundManager.playClick();
      if (visitMode && onReturnToActiveMission) {
        onReturnToActiveMission();
      } else {
        onExitRoomToAct2();
      }
      return;
    }

    if (hotspot.kind === 'puzzle' && hotspot.puzzleLevel) {
      if (status === 'locked') {
        if (hotspot.puzzleLevel === 1 && hotspot.requiresItemId === 'badge-clara') {
          soundManager.playClick();
          pingHotspot('badge-clara');
          showTemporaryGuide(
            'alert',
            "La tablette est verrouillée ! Récupérez d'abord le badge d'accès posé juste à côté sur le bureau."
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

  const handleSolvedInsideRoom = (solvedLevel: 1 | 2 | 3) => {
    activePuzzleSolvedRef.current = false;
    setIsActivePuzzleSolved(false);
    pendingChoreographyRef.current = true;
    setActivePuzzleLevel(null);
    setZoomOrigin(null);
    onPuzzleComplete(solvedLevel);

    if (stageRevealTimerRef.current) clearTimeout(stageRevealTimerRef.current);
    stageRevealTimerRef.current = setTimeout(() => {
      pendingChoreographyRef.current = false;
      setVisualStage(solvedLevel as RoomEvolutionStage);
      setEvolutionPulseKey((k) => k + 1);

      if (solvedLevel === 3) {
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
    const related = ACT1_ITEMS.find(
      (i) =>
        i.kind === 'clue' &&
        i.relatedLevel === activePuzzleLevel &&
        collectedItems.includes(i.id)
    );
    return related?.hintTip ?? null;
  }, [activePuzzleLevel, collectedItems]);

  const activeHotspot = useMemo(
    () =>
      activePuzzleLevel
        ? ACT1_HOTSPOTS.find((h) => h.puzzleLevel === activePuzzleLevel) ?? null
        : null,
    [activePuzzleLevel]
  );

  const inspectedReport =
    inspectedReportLevel !== null
      ? ACT1_STABILIZATION_REPORTS[inspectedReportLevel]
      : null;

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

  return (
    <div className="w-full max-w-[1360px] mx-auto px-2 sm:px-4 flex flex-col items-center justify-center min-h-[calc(100dvh-8.5rem)] relative">
      {/* Full-Frame 16:9 Stage Wrapper + Floating Companion & Micro Inventory */}
      <div className="v2-room-stage relative mx-auto">
        <SceneStage25D
          alertImageUrl="/v2/rooms/salle1-alert.jpg"
          stabilizedImageUrl="/v2/rooms/salle1-stabilized.jpg"
          stabilizationRatio={stabilizationRatio}
          evolutionStage={visualStage}
          evolutionPulseKey={evolutionPulseKey}
          hotspots={ACT1_HOTSPOTS}
          getStatus={(h) => getHotspotStatus(h, roomState)}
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

        {/* Single Responsive Floating Micro-Bar (bottom-right inside stage on >= sm, centered below on mobile) */}
        {!zoomOrigin && (
          <div className="mt-2.5 flex justify-center sm:mt-0 sm:block sm:absolute sm:bottom-3.5 sm:right-4 sm:z-40">
            <InventoryDock
              items={ACT1_ITEMS}
              collectedItems={collectedItems}
              scannerActive={scannerActive}
              onTriggerScanner={triggerScanner}
              newlyCollectedId={newlyCollectedId}
              onInspectCollected={(id) => {
                if (newlyCollectedId === id) setNewlyCollectedId(null);
              }}
              externalInspectItemId={externalInspectItemId}
              onClearExternalInspect={() => setExternalInspectItemId(null)}
            />
          </div>
        )}
      </div>

      {/* Diegetic Station Overlay for Active Puzzle */}
      <AnimatePresence>
        {activePuzzleLevel !== null && activeHotspot && (
          <DiegeticStationModal
            key={`station-${activePuzzleLevel}`}
            variant={activeHotspot.stationVariant ?? 'tablet'}
            title={LEVEL_NAMES[activePuzzleLevel]}
            hydraMessage={HYDRA_MESSAGES_ACT1[activePuzzleLevel]}
            clueTip={activeClueTip}
            isSolved={isActivePuzzleSolved}
            onClose={handleCloseStation}
          >
            {activePuzzleLevel === 1 && (
              <Level1
                key={`diegetic-l1-${levelAttemptKey}`}
                diegeticMode
                onSolvedStateChange={(solved) => {
                  activePuzzleSolvedRef.current = solved;
                  setIsActivePuzzleSolved(solved);
                }}
                onComplete={() => handleSolvedInsideRoom(1)}
                onScoreUpdate={onPuzzleScore}
                onMistake={onPuzzleMistake}
              />
            )}
            {activePuzzleLevel === 2 && (
              <Level2
                key={`diegetic-l2-${levelAttemptKey}`}
                diegeticMode
                onSolvedStateChange={(solved) => {
                  activePuzzleSolvedRef.current = solved;
                  setIsActivePuzzleSolved(solved);
                }}
                onComplete={() => handleSolvedInsideRoom(2)}
                onScoreUpdate={onPuzzleScore}
                onMistake={onPuzzleMistake}
              />
            )}
            {activePuzzleLevel === 3 && (
              <Level3
                key={`diegetic-l3-${levelAttemptKey}`}
                diegeticMode
                onSolvedStateChange={(solved) => {
                  activePuzzleSolvedRef.current = solved;
                  setIsActivePuzzleSolved(solved);
                }}
                onComplete={() => handleSolvedInsideRoom(3)}
                onScoreUpdate={onPuzzleScore}
                onMistake={onPuzzleMistake}
              />
            )}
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
