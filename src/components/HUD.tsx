import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Clock, Pause, Plus, Star, Heart, FastForward, Rewind, Menu, X, Volume2, VolumeX, BookOpen, Layers, ChevronDown, ChevronUp, Eye, EyeOff, FileText, Home, ArrowLeft, Check, Lock, Maximize2, Minimize2 } from 'lucide-react';
import {
  LEVEL_NAMES,
  formatMissionClock,
  HEART_COST_POINTS,
  MISTAKE_SCORE_PENALTY,
  TERM_DISCOVERY_POINTS,
  getActForLevel,
} from '../constants';
import Collapsible from './Collapsible';
import TeacherLevelSelect, { type CinematicPreviewId } from './TeacherLevelSelect';
import { getLevelIcon } from './levelIcons';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';
import { computeViewportClampedTooltip } from '../v2/utils/tooltipPosition';
import { ROOM_CONFIGS, ROOM_ORDER, getRoomForLevel } from '../v2/data/roomRegistry';
import { getRoomAssetUrls, preloadImageUrls } from '../v2/utils/assetPreloader';
import type { RoomId } from '../v2/types';

interface HudTooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  hideOnMobile?: boolean;
}

function HudTooltip({
  content,
  children,
  className,
  contentClassName,
  hideOnMobile = false,
}: HudTooltipProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'bottom' | 'top';
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    arrowLeft: 24,
    placement: 'bottom',
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    const update = () => {
      if (hideOnMobile && window.innerWidth < 768) {
        setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const triggerEl = triggerRef.current;
      const tooltipEl = tooltipRef.current;
      if (!triggerEl || !tooltipEl) return;

      const next = computeViewportClampedTooltip(
        triggerEl.getBoundingClientRect(),
        {
          width: tooltipEl.offsetWidth || 180,
          height: tooltipEl.offsetHeight || 36,
        },
        { width: window.innerWidth, height: window.innerHeight },
        { preferredPlacement: 'bottom', gap: 10, margin: 12 }
      );
      setPos((prev) =>
        prev.ready &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.arrowLeft === next.arrowLeft &&
        prev.placement === next.placement
          ? prev
          : { ...next, ready: true }
      );
    };

    update();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && tooltipRef.current) {
      ro = new ResizeObserver(update);
      ro.observe(tooltipRef.current);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true, capture: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, hideOnMobile]);

  return (
    <div
      ref={triggerRef}
      className={className}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch') setOpen(true);
      }}
      onPointerLeave={() => setOpen(false)}
      onFocus={(e) => {
        try {
          if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
            setOpen(true);
          }
        } catch {
          setOpen(true);
        }
      }}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              zIndex: 110,
              opacity: pos.ready ? 1 : 0,
            }}
            className={`pointer-events-none w-max max-w-[min(24rem,calc(100vw-1.5rem))] bg-slate-900 text-xs text-slate-200 px-2.5 py-1.5 rounded border border-slate-700 shadow-xl font-sans not-italic font-normal tracking-normal transition-opacity duration-150 ${contentClassName ?? ''}`}
          >
            {content}
            {pos.placement === 'bottom' ? (
              <>
                <div
                  style={{ left: `${pos.arrowLeft}px` }}
                  className="hidden md:block absolute bottom-full -translate-x-1/2 border-4 border-transparent border-b-slate-700"
                />
                <div
                  style={{ left: `${pos.arrowLeft}px` }}
                  className="hidden md:block absolute bottom-[calc(100%-1px)] -translate-x-1/2 border-4 border-transparent border-b-slate-900"
                />
              </>
            ) : (
              <>
                <div
                  style={{ left: `${pos.arrowLeft}px` }}
                  className="hidden md:block absolute top-full -translate-x-1/2 border-4 border-transparent border-t-slate-700"
                />
                <div
                  style={{ left: `${pos.arrowLeft}px` }}
                  className="hidden md:block absolute top-[calc(100%-1px)] -translate-x-1/2 border-4 border-transparent border-t-slate-900"
                />
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

interface HUDProps {
  level: number;
  elapsedSeconds: number;
  lives: number;
  score: number;
  isDevMode: boolean;
  devAnswers?: Record<number, string> | null;
  isMuted: boolean;
  discoveredCount: number;
  totalTerms: number;
  setShowGlossary: (show: boolean) => void;
  setLevel: (level: number) => void;
  onPreloadLevel?: (targetLevel: number) => void;
  onPreviewInterlude?: (cinematicId: CinematicPreviewId) => void;
  prevLevelDev: () => void;
  skipLevelDev: () => void;
  buyHeart: () => void;
  onGoHome: () => void;
  onToggleMute: () => void;
  setIsDevMode?: (dev: boolean) => void;
  onOpenTeacherKit?: () => void;
  hideHeader?: boolean;
  immersiveRoom?: boolean;
  roomLabel?: string;
  roomProgressPct?: number;
  completedCountOverride?: number;
  visitingRoom?: RoomId | null;
  onVisitRoom?: (roomId: RoomId) => void;
  onExitVisitMode?: () => void;
}

export default function HUD({
  level, elapsedSeconds, lives, score, isDevMode, devAnswers, isMuted,
  discoveredCount, totalTerms,
  setShowGlossary, setLevel, onPreloadLevel, onPreviewInterlude, prevLevelDev, skipLevelDev, buyHeart, onGoHome, onToggleMute, setIsDevMode, onOpenTeacherKit, hideHeader = false, immersiveRoom = false, roomLabel, completedCountOverride, visitingRoom = null, onVisitRoom, onExitVisitMode
}: HUDProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfCollapsed, setIsProfCollapsed] = useState(false);
  const [showDevAnswer, setShowDevAnswer] = useState(false);
  const [isMissionMapOpen, setIsMissionMapOpen] = useState(false);
  const [glossaryPlusOnes, setGlossaryPlusOnes] = useState<number[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const missionMapRef = useRef<HTMLDivElement>(null);
  
  const [scoreDiffs, setScoreDiffs] = useState<{id: number, diff: number}[]>([]);
  const prevScoreRef = useRef(score);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const supported = Boolean(
      document.fullscreenEnabled && document.documentElement?.requestFullscreen
    );
    setCanFullscreen(supported);
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const handleToggleFullscreen = () => {
    if (typeof document === 'undefined' || !canFullscreen) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    setShowDevAnswer(false);
    setIsMissionMapOpen(false);
  }, [level, visitingRoom]);

  useEffect(() => {
    if (!isMissionMapOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (missionMapRef.current && !missionMapRef.current.contains(e.target as Node)) {
        setIsMissionMapOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMissionMapOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMissionMapOpen]);

  useEffect(() => {
    if (score !== prevScoreRef.current) {
      const diff = score - prevScoreRef.current;
      if (diff !== 0) {
        const id = Date.now();
        setScoreDiffs(prev => [...prev, { id, diff }]);
        setTimeout(() => {
          setScoreDiffs(prev => prev.filter(item => item.id !== id));
        }, 1500);
      }
      prevScoreRef.current = score;
    }
  }, [score]);

  useEffect(() => {
    const handleGlossaryPlusOne = () => {
      const id = Date.now();
      setGlossaryPlusOnes(prev => [...prev, id]);
      setTimeout(() => {
        setGlossaryPlusOnes(prev => prev.filter(p => p !== id));
      }, 2000);
    };
    window.addEventListener('glossaryPlusOne', handleGlossaryPlusOne);
    return () => window.removeEventListener('glossaryPlusOne', handleGlossaryPlusOne);
  }, []);

  const formattedClock = formatMissionClock(elapsedSeconds);

  const completedCount =
    completedCountOverride ?? Math.max(0, Math.min(13, level - 1));
  const isInnovationLab = level === 13;
  const isTimerPaused = isInnovationLab || visitingRoom !== null;
  const currentAct = getActForLevel(level);
  const currentRoom = getRoomForLevel(level);
  const displayedRoom = visitingRoom ? ROOM_CONFIGS[visitingRoom] : currentRoom;
  const LevelIcon = getLevelIcon(level);

  const isActiveMissionHud = level > 0 && level < 14 && lives > 0;
  const floatingClusterClass =
    'bg-slate-950/60 backdrop-blur-xl border border-white/[0.11] shadow-[0_8px_28px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)]';

  return (
    <>
    {/* Subtle edge-feather scrim on full-screen rooms so floating HUD always reads crisply without a hard header bar */}
    {!hideHeader && immersiveRoom && (
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-24 bg-gradient-to-b from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none z-40"
      />
    )}

    {!hideHeader && (
    <header className={`fixed top-0 left-0 right-0 z-50 ${
      level === 0
        ? 'px-3 py-2.5 md:px-5 md:py-3 bg-transparent pointer-events-none'
        : immersiveRoom
        ? 'px-3 pt-3 sm:px-5 sm:pt-3.5 bg-transparent pointer-events-none'
        : 'px-3 py-2.5 md:px-5 md:py-3 bg-slate-950/70 backdrop-blur-xl border-b border-white/[0.06]'
    }`}>

      <div className={`w-full relative z-[70] ${
        isActiveMissionHud
          ? 'flex flex-wrap justify-between items-center gap-2 lg:gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr]'
          : 'flex flex-wrap justify-between items-center gap-2 lg:gap-3'
      }`}>
        
        {/* Left: Minimalist Floating Mission & Room Context Cluster */}
        <div className={`${isActiveMissionHud && !isDevMode ? 'hidden sm:flex' : 'flex'} items-center gap-2 min-w-0 max-w-full xl:justify-self-start pointer-events-auto`}>
          {level > 0 && isActiveMissionHud && immersiveRoom && displayedRoom ? (
            <div ref={missionMapRef} className="relative flex items-center gap-2 min-w-0">
              <div className={`flex items-center h-9 rounded-xl ${floatingClusterClass} min-w-0`}>
                <HudTooltip
                  content="Retour à l'accueil"
                  hideOnMobile
                  className="flex items-center h-full shrink-0"
                  contentClassName="text-center px-2"
                >
                  <button
                    type="button"
                    className="flex items-center justify-center w-9 h-full rounded-l-xl text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                    onClick={onGoHome}
                    aria-label="Retour à l'accueil"
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </HudTooltip>

                <span className="hidden md:block w-px h-4 bg-white/[0.12] shrink-0" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setIsMissionMapOpen((prev) => !prev)}
                  aria-expanded={isMissionMapOpen}
                  aria-label="Ouvrir la Carte de Mission par Salle"
                  title={
                    visitingRoom
                      ? `${displayedRoom.hudLabel} (visite) — Ouvrir la carte de mission`
                      : `Niveau ${level}/13 · ${LEVEL_NAMES[level] ?? ''} — Ouvrir la carte de mission`
                  }
                  className="hidden md:flex items-center gap-2.5 h-full px-3 rounded-r-xl hover:bg-white/[0.06] transition-colors cursor-pointer min-w-0"
                >
                  <span className="font-sans font-semibold text-[13px] text-slate-100 tracking-tight truncate max-w-[230px] lg:max-w-[280px]">
                    {visitingRoom ? displayedRoom.hudLabel : roomLabel ?? displayedRoom.hudLabel}
                  </span>

                  {/* Modern Segmented Step Bars */}
                  <span className="flex items-center gap-1 shrink-0">
                    {Array.from(
                      { length: displayedRoom.endLevel - displayedRoom.startLevel + 1 },
                      (_, idx) => {
                        const stepLevel = displayedRoom.startLevel + idx;
                        const isDone =
                          visitingRoom !== null || stepLevel <= completedCount;
                        const isActive =
                          visitingRoom === null &&
                          stepLevel === level &&
                          stepLevel > completedCount;
                        const dotTitle = isDone
                          ? `${LEVEL_NAMES[stepLevel]} (stabilisé)`
                          : isActive
                          ? `${LEVEL_NAMES[stepLevel]} (en cours)`
                          : 'Étape à débloquer';
                        return (
                          <span
                            key={stepLevel}
                            title={dotTitle}
                            className={`h-[3px] rounded-full transition-all duration-300 ${
                              isActive
                                ? 'w-4 bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.65)]'
                                : isDone
                                ? 'w-2.5 bg-emerald-400'
                                : 'w-2 bg-white/20'
                            }`}
                          />
                        );
                      }
                    )}
                  </span>

                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                      isMissionMapOpen ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </button>
              </div>

              {visitingRoom !== null && onExitVisitMode && (
                <button
                  type="button"
                  onClick={onExitVisitMode}
                  aria-label={`Reprendre la mission (Niveau ${level})`}
                  className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 backdrop-blur-xl border border-cyan-400/45 text-cyan-100 text-[11px] font-mono font-semibold transition-colors shrink-0 whitespace-nowrap cursor-pointer shadow-lg"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Reprendre · N{level}</span>
                </button>
              )}

              {/* Mission Map Dropdown */}
              <AnimatePresence>
                {isMissionMapOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute top-full left-0 mt-2 w-80 sm:w-[350px] rounded-2xl bg-slate-950/92 backdrop-blur-xl border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.85)] p-4 z-[120]"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                      <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                        Carte de Mission
                      </span>
                      <span className="text-[11px] font-mono text-cyan-300 tabular-nums">
                        {completedCount}/13 étapes
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.07]">
                      {ROOM_ORDER.map((rId, rIdx) => {
                        const cfg = ROOM_CONFIGS[rId];
                        const roomCount = cfg.endLevel - cfg.startLevel + 1;
                        const roomDoneCount = Math.max(
                          0,
                          Math.min(roomCount, completedCount - cfg.startLevel + 1)
                        );
                        const isRoomUnlocked = level >= cfg.startLevel || isDevMode;
                        const isRoomCompleted = completedCount >= cfg.endLevel;
                        const isCurrentRoom =
                          visitingRoom !== null
                            ? visitingRoom === cfg.id
                            : currentRoom?.id === cfg.id;
                        const canVisit =
                          Boolean(onVisitRoom) &&
                          visitingRoom !== cfg.id &&
                          (level > cfg.endLevel || (isDevMode && currentRoom?.id !== cfg.id));

                        return (
                          <div key={cfg.id} className="py-2.5 first:pt-2.5 last:pb-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-[10px] font-mono font-bold uppercase tracking-wider shrink-0 ${
                                      isRoomCompleted
                                        ? 'text-emerald-300'
                                        : isRoomUnlocked
                                        ? 'text-cyan-300'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    S{rIdx + 1} · ACTE {cfg.actId === 1 ? 'I' : cfg.actId === 2 ? 'II' : 'III'}
                                  </span>
                                  <span className="text-xs font-semibold text-white truncate">
                                    {cfg.mapTitle}
                                  </span>
                                </div>
                              </div>

                              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0 flex items-center gap-1">
                                {isRoomCompleted ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : !isRoomUnlocked ? (
                                  <Lock className="w-3 h-3 text-slate-600" />
                                ) : null}
                                {roomDoneCount}/{roomCount}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                {Array.from({ length: roomCount }, (_, idx) => {
                                  const stepLevel = cfg.startLevel + idx;
                                  const done = stepLevel <= completedCount;
                                  const active =
                                    stepLevel === level && stepLevel > completedCount;
                                  return (
                                    <span
                                      key={stepLevel}
                                      className={`h-[3px] rounded-full ${
                                        active
                                          ? 'w-4 bg-cyan-300'
                                          : done
                                          ? 'w-2.5 bg-emerald-400'
                                          : 'w-2 bg-white/15'
                                      }`}
                                    />
                                  );
                                })}
                              </div>

                              {canVisit && onVisitRoom && (
                                <button
                                  type="button"
                                  onMouseEnter={() => {
                                    preloadImageUrls(getRoomAssetUrls(cfg, 'stabilized'), 'normal');
                                  }}
                                  onFocus={() => {
                                    preloadImageUrls(getRoomAssetUrls(cfg, 'stabilized'), 'normal');
                                  }}
                                  onClick={() => {
                                    setIsMissionMapOpen(false);
                                    onVisitRoom(cfg.id);
                                  }}
                                  className="text-[11px] font-mono font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-4 cursor-pointer"
                                >
                                  Visiter la salle
                                </button>
                              )}

                              {visitingRoom === cfg.id && onExitVisitMode && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsMissionMapOpen(false);
                                    onExitVisitMode();
                                  }}
                                  className="text-[11px] font-mono font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 cursor-pointer"
                                >
                                  Reprendre (Niv. {level})
                                </button>
                              )}

                              {visitingRoom === null && isCurrentRoom && (
                                <span className="text-[10px] font-mono text-cyan-300/80">
                                  En cours
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <>
              {level > 0 && (
                isActiveMissionHud ? (
                  <HudTooltip
                    content="Retour à l'accueil"
                    hideOnMobile
                    className="hidden sm:flex items-center shrink-0"
                    contentClassName="text-center px-2"
                  >
                    <button
                      type="button"
                      className="flex items-center justify-center w-8 h-8 rounded-xl bg-slate-950/65 hover:bg-white/[0.09] backdrop-blur-md border border-white/10 hover:border-white/20 text-slate-300 hover:text-white transition-colors shadow-lg cursor-pointer relative shrink-0"
                      onClick={onGoHome}
                      aria-label="Retour à l'accueil"
                    >
                      <Home className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </HudTooltip>
                ) : (
                  <HudTooltip
                    content="Retour à l'accueil"
                    className="flex items-center shrink-0"
                    contentClassName="text-[10px] md:text-xs text-center px-2"
                  >
                    <button
                      type="button"
                      className="flex items-center gap-2 group/logo cursor-pointer relative bg-transparent border-0 p-0 rounded shrink-0"
                      onClick={onGoHome}
                      aria-label="Retour à l'accueil"
                    >
                      <span className="font-bold tracking-[0.16em] uppercase text-xs lg:text-[13px] text-slate-100/90 group-hover/logo:text-white transition-colors whitespace-nowrap inline">
                        <span className="text-cyan-400/90">MISSION </span>AQUA IA
                      </span>
                    </button>
                  </HudTooltip>
                )
              )}

              {level > 0 && level < 14 && displayedRoom && (
                <div ref={missionMapRef} className="hidden md:flex items-center gap-2 min-w-0 relative">
                  <span className="w-px h-3.5 bg-white/15 shrink-0" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setIsMissionMapOpen((prev) => !prev)}
                    aria-expanded={isMissionMapOpen}
                    aria-label="Ouvrir la Carte de Mission par Salle"
                    className="flex items-center gap-2.5 h-8 px-2 -mx-1 rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer min-w-0"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <LevelIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          currentAct?.id === 3 || level === 13 ? 'text-emerald-300/90' : 'text-cyan-300/90'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-mono text-cyan-300/90 shrink-0">
                        {displayedRoom.hudLabel}
                      </span>
                      <span className="text-slate-600 text-xs shrink-0" aria-hidden="true">·</span>
                      <span className="font-sans font-semibold text-[13px] lg:text-sm text-slate-100 tracking-tight truncate max-w-[190px] lg:max-w-[260px]">
                        {LEVEL_NAMES[level] || 'Laboratoire'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                        isMissionMapOpen ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  </button>
                </div>
              )}
            </>
          )}

          {isDevMode && (
            <HudTooltip
              content="Désactiver le mode enseignant"
              className="relative cursor-pointer flex items-center"
              contentClassName="text-[10px] md:text-xs text-center"
            >
              <button
                type="button"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider h-9 px-2.5 rounded-xl bg-indigo-950/65 backdrop-blur-xl border border-indigo-400/30 text-indigo-200 hover:border-rose-400/45 hover:text-rose-200 transition-colors cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  if (setIsDevMode) setIsDevMode(false);
                }}
              >
                PROF
              </button>
            </HudTooltip>
          )}
        </div>
        {/* Center: Minimalist Floating Vitals, Clock & Score Cluster */}
        {isActiveMissionHud && (
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 mx-auto sm:mx-0 xl:justify-self-center pointer-events-auto">
            <div className={`flex items-center gap-2 sm:gap-3 h-9 px-3 rounded-xl ${floatingClusterClass}`}>
              {/* Lives */}
              <div className="flex items-center gap-1" aria-label={`${lives} vie${lives > 1 ? 's' : ''} restante${lives > 1 ? 's' : ''}`}>
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="relative w-3.5 h-3.5 md:w-4 md:h-4 flex items-center justify-center">
                    <motion.div
                      initial={{ scale: 1 }}
                      animate={lives === 1 && !isInnovationLab && i < lives ? {
                        scale: [1, 1.2, 1],
                        opacity: 1
                      } : {
                        scale: i < lives ? 1 : 0.65,
                        opacity: i < lives ? 1 : 0.25,
                      }}
                      transition={lives === 1 && !isInnovationLab && i < lives ? {
                        duration: 0.8,
                        repeat: Infinity,
                        ease: "easeInOut"
                      } : { 
                        duration: 0.3,
                        repeat: 0,
                        ease: "easeInOut"
                      }}
                    >
                      <Heart className={`w-full h-full ${i < lives ? 'text-rose-400 fill-rose-400' : 'text-slate-600'}`} />
                    </motion.div>
                  </div>
                ))}
                {lives < 3 && !isInnovationLab && (
                  <HudTooltip
                    content={
                      <div className="flex items-center gap-1.5 justify-center">
                        <span>Acheter une vie :</span>
                        <span className={score >= HEART_COST_POINTS ? "text-amber-300 font-bold" : "text-rose-400 font-bold"}>{HEART_COST_POINTS} pts</span>
                      </div>
                    }
                    className="relative ml-0.5 flex items-center"
                    contentClassName="px-2"
                  >
                    <button 
                      onClick={buyHeart}
                      disabled={score < HEART_COST_POINTS}
                      className={`inline-flex items-center justify-center gap-0.5 h-6 px-1.5 rounded-full transition-colors ${
                        score >= HEART_COST_POINTS 
                          ? 'bg-rose-500/15 text-rose-200 border border-rose-400/35 hover:bg-rose-500/25 cursor-pointer' 
                          : 'bg-white/[0.04] text-slate-500 border border-white/[0.08] cursor-not-allowed'
                      }`}
                      aria-label={`Acheter une vie (${HEART_COST_POINTS} pts)`}
                    >
                      <Plus className="w-2.5 h-2.5 stroke-[2.5]" />
                      <span className="hidden sm:inline text-[10px] font-mono font-semibold tabular-nums">{HEART_COST_POINTS}</span>
                    </button>
                  </HudTooltip>
                )}
              </div>

              <span className="w-px h-3.5 bg-white/12" aria-hidden="true" />

              {/* Indicative Timer */}
              <HudTooltip
                content={
                  isInnovationLab ? (
                    <>
                      Chrono en pause :<br />Prenez le temps de concevoir votre brevet
                    </>
                  ) : (
                    <>
                      Chrono indicatif (N1 à N12, sans pénalité) :<br />Pause auto hors onglet, aux bilans et au Niveau 13
                    </>
                  )
                }
                className="relative flex items-center"
                contentClassName="text-center"
              >
                <div
                  className={`flex items-center gap-1.5 transition-colors duration-300 cursor-help ${
                    isTimerPaused
                      ? 'text-cyan-300'
                      : 'text-slate-100'
                  }`}
                  aria-label={
                    isTimerPaused
                      ? `Chrono en pause : ${formattedClock}`
                      : `Chrono de mission : ${formattedClock}`
                  }
                >
                  {isTimerPaused ? (
                    <Pause className="w-3.5 h-3.5 text-cyan-300" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-cyan-300/85" />
                  )}
                  <span className="font-semibold font-mono text-xs md:text-[13px] tabular-nums">{formattedClock}</span>
                  {isTimerPaused ? (
                    <span className="hidden sm:inline text-[10px] font-mono font-semibold uppercase tracking-wider text-cyan-300/85">
                      Pause
                    </span>
                  ) : null}
                </div>
              </HudTooltip>

              <span className="w-px h-3.5 bg-white/12" aria-hidden="true" />

              {/* Score */}
              <HudTooltip
                content={
                  <div className="flex flex-col gap-1 text-center md:text-left">
                    <span className="font-bold text-amber-300">Score de Mission</span>
                    <span>Missions, glossaire (+{TERM_DISCOVERY_POINTS} pts/terme) et erreurs (-{MISTAKE_SCORE_PENALTY} pts).</span>
                    <span className="text-[10px] text-slate-400 border-t border-slate-800 mt-1 pt-1 italic whitespace-normal md:whitespace-nowrap">Chaque niveau validé sans erreur maximise votre rang final.</span>
                  </div>
                }
                className="relative flex items-center"
                contentClassName="px-3 py-2"
              >
                <div
                  className="flex items-center gap-1 cursor-help relative"
                  aria-label={`Score : ${score}`}
                >
                  <Star className="w-3.5 h-3.5 fill-amber-300/90 text-amber-300/90" />
                  <motion.span
                    key={score}
                    initial={{ scale: 1.18, color: score < prevScoreRef.current ? '#fb7185' : '#6ee7b7' }}
                    animate={{ scale: 1, color: '#f8fafc' }}
                    transition={{ duration: 0.28 }}
                    className="font-semibold font-mono text-white text-xs md:text-[13px] tabular-nums inline-block"
                  >
                    {score}
                  </motion.span>
                  
                  <AnimatePresence>
                    {scoreDiffs.map(item => (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: 0, scale: 0.5, x: '-50%' }}
                        animate={{ opacity: 1, y: item.diff > 0 ? -25 : 25, scale: 1.15, x: '-50%' }}
                        exit={{ opacity: 0, y: item.diff > 0 ? -35 : 35, scale: 0.85, x: '-50%' }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className={`absolute left-1/2 font-bold font-mono text-sm drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] pointer-events-none z-[60] ${item.diff > 0 ? 'text-emerald-300' : 'text-rose-400'}`}
                      >
                        {item.diff > 0 ? `+${item.diff}` : item.diff}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </HudTooltip>
            </div>

            {/* Mobile Level Readout (shown from sm to md; on < sm it's inside the mobile menu to avoid overflow) */}
            <div
              className={`hidden sm:flex md:hidden items-center gap-1 px-2.5 h-9 rounded-xl text-[11px] font-mono font-semibold text-slate-200 tabular-nums ${floatingClusterClass}`}
              aria-label={`Niveau ${level} sur 13`}
            >
              <span>{level}/13</span>
            </div>

            {/* Mobile Mute & Menu Unified Strip */}
            <div className={`md:hidden flex items-center h-9 rounded-xl ${floatingClusterClass}`}>
              <button
                type="button"
                onClick={onToggleMute}
                className={`w-9 h-full flex items-center justify-center rounded-l-xl transition-colors ${
                  isMuted
                    ? 'bg-rose-950/55 text-rose-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
                }`}
                aria-label={isMuted ? "Activer le son" : "Couper le son"}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <span className="w-px h-4 bg-white/[0.12]" aria-hidden="true" />
              <button 
                type="button"
                className="text-slate-200 w-9 h-full flex items-center justify-center rounded-r-xl hover:bg-white/[0.07] transition-colors"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-expanded={isMobileMenuOpen}
                aria-label="Menu"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isMobileMenuOpen ? (
                    <motion.span
                      key="menu-close"
                      initial={{ opacity: 0, rotate: -90, scale: 0.8 }}
                      animate={{ opacity: 1, rotate: 0, scale: 1, transition: { duration: 0.16, ease: EASE_OUT_EXPO } }}
                      exit={{ opacity: 0, rotate: 90, scale: 0.8, transition: { duration: 0.12 } }}
                      className="inline-flex"
                    >
                      <X className="w-4 h-4" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="menu-open"
                      initial={{ opacity: 0, rotate: 90, scale: 0.8 }}
                      animate={{ opacity: 1, rotate: 0, scale: 1, transition: { duration: 0.16, ease: EASE_OUT_EXPO } }}
                      exit={{ opacity: 0, rotate: -90, scale: 0.8, transition: { duration: 0.12 } }}
                      className="inline-flex"
                    >
                      <Menu className="w-4 h-4" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            </div>
          </div>
        )}

        {/* Right: Minimalist Floating Utility Cluster */}
        <div className={`${isActiveMissionHud ? 'hidden md:flex' : 'flex'} items-center gap-1.5 lg:gap-2 xl:justify-self-end pointer-events-auto`}>
          {isActiveMissionHud && immersiveRoom ? (
            <div className={`flex items-center h-9 rounded-xl ${floatingClusterClass}`}>
              <HudTooltip
                content="Ouvrir le glossaire"
                className="relative flex items-center h-full"
                contentClassName="px-2"
              >
                <button 
                  type="button"
                  onClick={() => { setShowGlossary(true); }}
                  className="relative flex items-center gap-1.5 h-full px-3 rounded-l-xl text-slate-200 hover:text-white hover:bg-white/[0.08] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  aria-label={`Ouvrir le glossaire (${discoveredCount} sur ${totalTerms} termes découverts)`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-emerald-300/90 shrink-0" />
                  <span className="hidden lg:inline">Glossaire</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {discoveredCount}/{totalTerms}
                  </span>

                  <AnimatePresence>
                    {glossaryPlusOnes.map(id => (
                      <motion.div
                        key={id}
                        initial={{ opacity: 0, y: 0, scale: 0.5 }}
                        animate={{ opacity: 1, y: -25, scale: 1.15 }}
                        exit={{ opacity: 0, y: -35, scale: 0.85 }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className="absolute top-0 left-1/2 -translate-x-1/2 text-emerald-300 font-bold font-mono text-base drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] pointer-events-none z-50"
                      >
                        +1
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </button>
              </HudTooltip>

              <span className="w-px h-4 bg-white/[0.12] shrink-0" aria-hidden="true" />

              <HudTooltip
                content={isMuted ? "Activer le son" : "Couper le son"}
                hideOnMobile
                className="relative flex items-center h-full"
                contentClassName="px-2"
              >
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`flex items-center justify-center w-9 h-full transition-colors cursor-pointer ${
                    canFullscreen ? '' : 'rounded-r-xl'
                  } ${
                    isMuted
                      ? 'bg-rose-950/55 text-rose-300 hover:bg-rose-900/55'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.08]'
                  }`}
                  aria-label={isMuted ? "Activer le son" : "Couper le son"}
                >
                  {isMuted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
                </button>
              </HudTooltip>

              {canFullscreen && (
                <>
                  <span className="w-px h-4 bg-white/[0.12] shrink-0" aria-hidden="true" />
                  <HudTooltip
                    content={isFullscreen ? "Quitter le plein écran" : "Mode plein écran"}
                    hideOnMobile
                    className="relative flex items-center h-full"
                    contentClassName="px-2"
                  >
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="flex items-center justify-center w-9 h-full rounded-r-xl text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                      aria-label={isFullscreen ? "Quitter le plein écran" : "Passer en plein écran"}
                      aria-pressed={isFullscreen}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>
                  </HudTooltip>
                </>
              )}
            </div>
          ) : (
            <>
              {level > 0 && level < 14 && (
                <div className="hidden md:flex items-center gap-1.5 lg:gap-2">
                  <HudTooltip
                    content="Ouvrir le glossaire"
                    className="relative flex items-center"
                    contentClassName="px-2"
                  >
                    <button 
                      onClick={() => { setShowGlossary(true); }}
                      className="relative flex items-center gap-1.5 bg-slate-950/65 hover:bg-white/[0.09] backdrop-blur-md text-slate-200 hover:text-white h-8 px-3 rounded-xl border border-white/10 hover:border-white/20 text-xs font-medium transition-colors shadow-lg cursor-pointer"
                      aria-label={`Ouvrir le glossaire (${discoveredCount} sur ${totalTerms} termes découverts)`}
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-300/85 shrink-0" />
                      <span className="hidden lg:inline">Glossaire</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {discoveredCount}/{totalTerms}
                      </span>

                      <AnimatePresence>
                        {glossaryPlusOnes.map(id => (
                          <motion.div
                            key={id}
                            initial={{ opacity: 0, y: 0, scale: 0.5 }}
                            animate={{ opacity: 1, y: -25, scale: 1.15 }}
                            exit={{ opacity: 0, y: -35, scale: 0.85 }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                            className="absolute top-0 left-1/2 -translate-x-1/2 text-emerald-300 font-bold font-mono text-base drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] pointer-events-none z-50"
                          >
                            +1
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </button>
                  </HudTooltip>
                </div>
              )}

              {level === 14 && (
                <HudTooltip
                  content="Ouvrir le glossaire"
                  hideOnMobile
                  className="relative flex items-center"
                  contentClassName="px-2"
                >
                  <button
                    onClick={() => setShowGlossary(true)}
                    className="relative flex items-center gap-1.5 bg-slate-950/65 hover:bg-white/[0.09] backdrop-blur-md text-slate-200 hover:text-white h-8 px-3 rounded-xl border border-white/10 hover:border-white/20 text-xs font-medium transition-colors shadow-lg cursor-pointer"
                    aria-label={`Ouvrir le glossaire (${discoveredCount} sur ${totalTerms} termes découverts)`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-300/85 shrink-0" />
                    <span className="hidden sm:inline">Glossaire</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {discoveredCount}/{totalTerms}
                    </span>
                  </button>
                </HudTooltip>
              )}

              {/* Mute Toggle (Always visible on desktop, and visible on mobile when outside active levels) */}
              <motion.div
                initial={level === 0 ? { opacity: 0, y: -8 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: level === 0 ? 0.36 : 0, ease: EASE_OUT_EXPO }}
                className={`relative ${(level > 0 && level < 14 && lives > 0) ? 'hidden md:block' : 'block'}`}
              >
                <HudTooltip
                  content={isMuted ? "Activer le son" : "Couper le son"}
                  hideOnMobile
                  contentClassName="px-2"
                >
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`flex items-center justify-center gap-1.5 h-8 ${level === 0 ? 'px-3 rounded-xl' : 'w-8 rounded-xl'} backdrop-blur-md border transition-colors shadow-lg cursor-pointer ${
                      isMuted
                        ? 'bg-rose-950/60 border-rose-400/35 text-rose-300 hover:bg-rose-900/60'
                        : 'bg-slate-950/65 border-white/10 text-slate-300 hover:text-white hover:border-white/25 hover:bg-white/[0.08]'
                    }`}
                    aria-label={isMuted ? "Activer le son" : "Couper le son"}
                  >
                    {isMuted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
                    {level === 0 && (
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider">
                        {isMuted ? 'Muet' : 'Son'}
                      </span>
                    )}
                  </button>
                </HudTooltip>
              </motion.div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Expanded Menu */}
      <Collapsible
        isOpen={isMobileMenuOpen && level > 0 && level < 14}
        className="md:hidden pointer-events-auto"
        innerClassName="mt-2.5 p-3 rounded-2xl bg-slate-950/92 backdrop-blur-xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex flex-col gap-2.5"
      >
        <div className="flex gap-2">
          <button 
            onClick={() => { setShowGlossary(true); setIsMobileMenuOpen(false); }}
            className="relative flex-1 flex items-center justify-center gap-2 bg-white/[0.05] hover:bg-white/[0.09] text-slate-200 px-3 py-2 rounded-xl border border-white/10 text-xs font-medium transition-colors"
          >
            <BookOpen className="w-4 h-4 text-emerald-300/85" />
            <span>Glossaire</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {discoveredCount}/{totalTerms}
            </span>
            
            <AnimatePresence>
              {glossaryPlusOnes.map(id => (
                <motion.div
                  key={id}
                  initial={{ opacity: 0, y: 0, scale: 0.5 }}
                  animate={{ opacity: 1, y: -25, scale: 1.15 }}
                  exit={{ opacity: 0, y: -35, scale: 0.85 }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="absolute top-0 left-1/2 -translate-x-1/2 text-emerald-300 font-bold font-mono text-base drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] pointer-events-none z-50"
                >
                  +1
                </motion.div>
              ))}
            </AnimatePresence>
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs font-medium bg-slate-950/65 px-3 py-2 rounded-xl border border-white/10 w-full">
          <Layers className="w-3.5 h-3.5 text-cyan-300/85 shrink-0" />
          <span className="text-slate-300">
            {displayedRoom ? `${displayedRoom.hudLabel} · ` : ''}Niveau {level}/13 : <span className="text-white">{LEVEL_NAMES[level]}</span>
          </span>
        </div>

        {visitingRoom !== null && onExitVisitMode && (
          <button
            type="button"
            onClick={() => { setIsMobileMenuOpen(false); onExitVisitMode(); }}
            className="flex items-center justify-center gap-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 px-3 py-2 rounded-xl border border-cyan-400/40 text-xs font-mono font-semibold transition-colors w-full"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Reprendre la mission (Niv. {level})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => { setIsMobileMenuOpen(false); onGoHome(); }}
          className="flex items-center justify-center gap-2 bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white px-3 py-2 rounded-xl border border-white/10 text-xs font-medium transition-colors w-full"
        >
          <Home className="w-3.5 h-3.5 text-slate-400" />
          <span>Retour à l'accueil</span>
        </button>
      </Collapsible>
    </header>
    )}

      {/* Dev Controls Floating Card (outside <header> so backdrop-blur doesn't trap position:fixed) */}
      <AnimatePresence>
      {isDevMode && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: EASE_OUT_EXPO } }}
          exit={{ opacity: 0, y: 12, scale: 0.95, transition: { duration: 0.16, ease: EASE_IN_OUT } }}
          className={`fixed right-4 z-[60] flex flex-col items-end gap-2 font-sans ${
            immersiveRoom ? 'bottom-20' : 'bottom-3'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
          {isProfCollapsed ? (
            <motion.button
              key="prof-collapsed"
              type="button"
              initial={{ opacity: 0, scale: 0.9, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT_EXPO } }}
              exit={{ opacity: 0, scale: 0.92, y: 4, transition: { duration: 0.13, ease: EASE_IN_OUT } }}
              onClick={() => setIsProfCollapsed(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-white/15 text-slate-300 hover:text-white hover:border-white/30 text-[11px] font-semibold tracking-wider uppercase shadow-lg transition-colors origin-bottom-right"
              title="Déplier le menu enseignant"
            >
              <span>MENU ENSEIGNANT</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </motion.button>
          ) : (
            <motion.div
              key="prof-expanded"
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.24, ease: EASE_OUT_EXPO } }}
              exit={{ opacity: 0, scale: 0.94, y: 8, transition: { duration: 0.15, ease: EASE_IN_OUT } }}
              className="flex flex-col items-end gap-2 origin-bottom-right"
            >
              {/* Answer Card (Hidden by default to prevent spoilers on classroom projector) */}
              <AnimatePresence>
                {devAnswers?.[level] && showDevAnswer && (
                  <motion.div
                    key={`dev-answer-${level}`}
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: EASE_OUT_EXPO } }}
                    exit={{ opacity: 0, y: 6, scale: 0.96, transition: { duration: 0.14, ease: EASE_IN_OUT } }}
                    className="p-3 bg-slate-900/90 backdrop-blur-xl border border-indigo-500/40 rounded-xl shadow-[0_0_15px_rgba(99,102,241,0.15)] flex flex-col gap-1.5 w-64 text-center"
                  >
                    <div className="text-xs uppercase font-black text-indigo-300 tracking-wider">Réponse Attendue</div>
                    <div className="text-xs font-mono font-bold text-emerald-300 bg-emerald-950/40 py-2 px-2.5 rounded border border-emerald-500/30 whitespace-pre-line leading-normal">
                      {devAnswers[level]}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Main Card: Menu Enseignant (blurred backdrop as sibling layer so TeacherLevelSelect dropdown keeps its own backdrop-blur) */}
              <div className="relative p-3 rounded-xl shadow-[0_0_20px_rgba(99,102,241,0.2)] flex flex-col gap-2.5 w-64">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-xl bg-slate-900/90 backdrop-blur-xl border border-indigo-500/40 pointer-events-none"
                />
                <div className="flex justify-between items-center border-b border-indigo-500/20 pb-1.5">
                  <span className="text-xs uppercase font-black tracking-widest text-indigo-300">MENU ENSEIGNANT</span>
                  <button
                    type="button"
                    onClick={() => setIsProfCollapsed(true)}
                    className="text-indigo-300/80 hover:text-white p-0.5 rounded transition-colors"
                    title="Réduire le menu enseignant"
                    aria-label="Réduire le menu enseignant"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
                <TeacherLevelSelect
                  level={level}
                  onSelectLevel={setLevel}
                  onPreviewInterlude={onPreviewInterlude}
                  onHoverLevel={onPreloadLevel}
                />
                <div className="flex gap-2">
                  <button 
                    onClick={prevLevelDev}
                    disabled={level <= 0}
                    className={`flex items-center justify-center w-9 h-9 rounded-full border transition-colors shrink-0 ${
                      level <= 0
                        ? 'bg-slate-900/50 text-slate-600 border-slate-800 cursor-not-allowed'
                        : 'bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-300 border-indigo-500/40'
                    }`}
                    title="Niveau précédent"
                    aria-label="Niveau précédent"
                  >
                    <Rewind className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={skipLevelDev}
                    disabled={level >= 14}
                    className={`flex items-center justify-center flex-1 gap-1.5 h-9 rounded-full border text-xs font-bold transition-all ${
                      level >= 14
                        ? 'bg-slate-900/50 text-slate-600 border-slate-800 cursor-not-allowed'
                        : 'bg-indigo-900/70 hover:bg-indigo-800/70 text-indigo-200 border-indigo-500/50 hover:brightness-110'
                    }`}
                    title="Passer le niveau"
                    aria-label="Passer le niveau"
                  >
                    <FastForward className="w-4 h-4" />
                    <span>SKIP</span>
                  </button>
                </div>

                {devAnswers?.[level] && (
                  <button
                    type="button"
                    onClick={() => setShowDevAnswer((prev) => !prev)}
                    className={`flex items-center justify-center gap-1.5 w-full py-2 px-2.5 rounded-lg border text-xs font-bold transition-colors ${
                      showDevAnswer
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/50'
                        : 'bg-slate-950/70 border-indigo-500/30 text-indigo-300 hover:bg-indigo-950/60'
                    }`}
                    aria-expanded={showDevAnswer}
                  >
                    {showDevAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{showDevAnswer ? 'Masquer la réponse' : 'Voir la réponse'}</span>
                  </button>
                )}

                {onOpenTeacherKit && (
                  <button
                    type="button"
                    onClick={onOpenTeacherKit}
                    className="flex items-center justify-center gap-1.5 w-full py-2 px-2.5 rounded-lg border border-indigo-500/25 bg-slate-950/50 hover:bg-indigo-950/60 text-slate-300 hover:text-indigo-200 text-xs font-semibold transition-colors"
                    title="Ouvrir la fiche pédagogique (déroulé, programmes, débat)"
                  >
                    <FileText className="w-4 h-4 text-indigo-400" />
                    <span>Kit Enseignant</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
}
