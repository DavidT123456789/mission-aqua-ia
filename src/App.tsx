import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react';
import { GraduationCap, BookOpen, X, Lock, FileText } from 'lucide-react';
import confetti from 'canvas-confetti';
import HUD from './components/HUD';
import { NaiaHintContext } from './components/NaiaContext';
import { soundManager } from './utils/soundManager';
import { safeGetItem, safeSetItem, safeRemoveItem } from './utils/safeStorage';
import { EASE_OUT_EXPO, MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from './utils/motion';
import {
  LEVEL_NAMES,
  HEART_COST_POINTS,
  MISTAKE_SCORE_PENALTY,
  TERM_DISCOVERY_POINTS,
  LOCKOUT_RESTORE_LIVES,
  getActForLevel,
  type ActCheckpoint,
  type Evaluation,
} from './constants';
import {
  getLevelTransitionLifeRecovery,
  isActCheckpointEntry,
  resolveActCheckpointResume,
} from './utils/checkpointRules';
import Intro from './levels/Intro';
import MissionRoom25D, { preloadRoomLevel } from './v2/rooms/MissionRoom25D';
import CinematicPlayer from './v2/components/CinematicPlayer';
import { ACT1_TO_ACT2_CINEMATIC } from './v2/data/act1Data';
import { ACT2A_TO_2B_CINEMATIC } from './v2/data/act2CoreData';
import { ACT2_TO_3_CINEMATIC } from './v2/data/act2GovData';
import { ROOM_CONFIGS, getRoomForLevel } from './v2/data/roomRegistry';
import {
  getRoomAssetUrls,
  getStagedRoomPreloadPlan,
  pinActiveImageUrls,
  preloadImageUrls,
} from './v2/utils/assetPreloader';
import type { PlayableLevel, RoomId } from './v2/types';
import type { CinematicPreviewId } from './components/TeacherLevelSelect';
import { TERMS_DICTIONARY } from './components/TechTerm';
import type { BonusMissionId } from './components/BonusMissions';

const preloadOutro = () => import('./levels/Outro');
const Outro = lazy(preloadOutro);
const preloadGameOver = () => import('./levels/GameOver');
const GameOver = lazy(preloadGameOver);
const TeacherKitModal = lazy(() => import('./components/TeacherKitModal'));

function preloadLevel(target: number) {
  if (target === 14) {
    preloadOutro().catch(() => {});
    preloadImageUrls(['/chapters/outro.webp'], 'normal');
    return;
  }
  preloadRoomLevel(target);
  const targetRoom = getRoomForLevel(target);
  if (targetRoom) {
    preloadImageUrls(getRoomAssetUrls(targetRoom, 'alert'), 'normal');
  }
}

function LevelLoadingFallback() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="sm:bg-slate-900/90 border-transparent sm:border-white/10 sm:border px-4 sm:px-6 py-12 sm:rounded-3xl max-w-4xl mx-auto flex flex-col items-center justify-center gap-3 backdrop-blur-xl"
    >
      <div className="w-7 h-7 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" />
      <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
        Chargement…
      </span>
    </motion.div>
  );
}

const FINAL_IMAGE_STORAGE_KEY = 'hydrosave_final_image';
let finalImageSaveGeneration = 0;

// Courbe lissée de stabilisation du réseau hydrique (N1 = diagnostic pur à 0 %, puis paliers réguliers ~7–8 % jusqu'à 86 %)
const NETWORK_WATER_BY_LEVEL: Record<number, number> = {
  1: 0,
  2: 8,
  3: 16,
  4: 24,
  5: 32,
  6: 40,
  7: 48,
  8: 56,
  9: 64,
  10: 71,
  11: 79,
  12: 86,
  13: 86,
};

interface SavedGameInfo {
  level: number;
  score: number;
  elapsedSeconds: number;
  nickname?: string;
  isLockedOut?: boolean;
  isActCheckpointOver?: boolean;
  actCheckpointLabel?: string;
  actCheckpointLevel?: number;
  actCheckpointScore?: number;
}

const LEGACY_MISSION_DURATION_SECONDS = 40 * 60;

function resolveLegacyElapsedSeconds(raw: {
  elapsedSeconds?: unknown;
  timeLeft?: unknown;
  extraTimeBought?: unknown;
}): number {
  if (typeof raw.elapsedSeconds === 'number' && Number.isFinite(raw.elapsedSeconds)) {
    return Math.max(0, Math.floor(raw.elapsedSeconds));
  }
  if (typeof raw.timeLeft === 'number' && Number.isFinite(raw.timeLeft)) {
    const extra = typeof raw.extraTimeBought === 'number' && Number.isFinite(raw.extraTimeBought)
      ? Math.max(0, raw.extraTimeBought)
      : 0;
    return Math.max(0, Math.floor(LEGACY_MISSION_DURATION_SECONDS + extra - raw.timeLeft));
  }
  return 0;
}

function parseActCheckpoint(raw: unknown): ActCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ActCheckpoint> & { timeLeft?: unknown; extraTimeBought?: unknown };
  if (candidate.actId !== 1 && candidate.actId !== 2 && candidate.actId !== 3) return null;
  if (typeof candidate.level !== 'number' || candidate.level < 1 || candidate.level > 13) return null;
  return {
    actId: candidate.actId,
    level: candidate.level,
    score: typeof candidate.score === 'number' ? Math.max(0, candidate.score) : 0,
    baseNetworkWater:
      typeof candidate.baseNetworkWater === 'number'
        ? Math.max(0, Math.min(86, candidate.baseNetworkWater))
        : NETWORK_WATER_BY_LEVEL[candidate.level - 1] ?? 0,
    elapsedSeconds: resolveLegacyElapsedSeconds(candidate),
  };
}

function buildSavedGameInfo(data: {
  level: number;
  score: number;
  elapsedSeconds: number;
  lives: number;
  secondChanceUsed: boolean;
  nickname?: string;
  actCheckpoint?: ActCheckpoint | null;
}): SavedGameInfo {
  const isPermanentFail = data.level < 14 && data.lives <= 0 && data.secondChanceUsed;
  const currentAct = getActForLevel(data.level);
  const isActCheckpointOver = Boolean(isPermanentFail && currentAct && currentAct.id > 1);
  const cp =
    data.actCheckpoint && currentAct && data.actCheckpoint.actId === currentAct.id
      ? data.actCheckpoint
      : null;

  return {
    level: data.level,
    score: data.score,
    elapsedSeconds: data.elapsedSeconds,
    nickname: data.nickname || '',
    isLockedOut: data.level < 14 && data.lives <= 0 && !data.secondChanceUsed,
    isActCheckpointOver,
    actCheckpointLabel: isActCheckpointOver ? currentAct?.label : undefined,
    actCheckpointLevel: isActCheckpointOver ? cp?.level ?? currentAct?.startLevel : undefined,
    actCheckpointScore: isActCheckpointOver ? cp?.score ?? data.score : undefined,
  };
}

function saveFinalImageSafely(imgUrl: string | null) {
  const currentGeneration = ++finalImageSaveGeneration;
  if (!imgUrl) {
    safeRemoveItem(FINAL_IMAGE_STORAGE_KEY);
    return;
  }
  if (safeSetItem(FINAL_IMAGE_STORAGE_KEY, imgUrl)) {
    return;
  }
  // Si l'image Base64 dépasse le quota localStorage, compresser en JPEG sur un canvas hors écran
  if (!imgUrl.startsWith('data:image/')) return;
  const img = new Image();
  img.onload = () => {
    if (currentGeneration !== finalImageSaveGeneration) return;
    try {
      const maxDim = 720;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', 0.8);
      if (currentGeneration !== finalImageSaveGeneration) return;
      safeSetItem(FINAL_IMAGE_STORAGE_KEY, compressed);
    } catch {
      // Ignore si le stockage reste saturé ; l'évaluation texte reste sauvegardée
    }
  };
  img.src = imgUrl;
}

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const [level, setLevel] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );
  const [score, setScore] = useState(0);
  const [baseNetworkWater, setBaseNetworkWater] = useState(0);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [secondChanceUsed, setSecondChanceUsed] = useState(false);
  const [actCheckpoint, setActCheckpoint] = useState<ActCheckpoint | null>(null);
  const [levelAttemptKey, setLevelAttemptKey] = useState(0);
  const [devWaterBonus, setDevWaterBonus] = useState(false);
  const [lives, setLives] = useState(3);
  const [nickname, setNickname] = useState('');
  
  // Glossary State
  const [showGlossary, setShowGlossary] = useState(false);
  const [discoveredTerms, setDiscoveredTerms] = useState<string[]>([]);

  // V2 Point & Click State (Salles 1..4)
  const [collectedItems, setCollectedItems] = useState<string[]>([]);
  const [usedItemIds, setUsedItemIds] = useState<string[]>([]);
  const [roomScanCounts, setRoomScanCounts] = useState<Partial<Record<RoomId, number>>>({});
  const [roomReadyToExit, setRoomReadyToExit] = useState<RoomId | null>(null);
  const [activeCinematic, setActiveCinematic] = useState<CinematicPreviewId | null>(null);
  const [visitingRoom, setVisitingRoom] = useState<RoomId | null>(null);
  const [midActHealCueKey, setMidActHealCueKey] = useState(0);

  // Persistence & Sound State
  const [isMuted, setIsMuted] = useState(() => safeGetItem('hydrosave_muted') === 'true');
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [isTitleSplash, setIsTitleSplash] = useState(true);
  const [hasSavedGame, setHasSavedGame] = useState(false);
  const [savedGameInfo, setSavedGameInfo] = useState<SavedGameInfo | null>(null);

  // Bonus Data for Final Certificate
  const [finalEvaluation, setFinalEvaluation] = useState<Evaluation | null>(null);
  const [finalImageUrl, setFinalImageUrl] = useState<string | null>(null);
  const [finalLabWaterMl, setFinalLabWaterMl] = useState<number | null>(null);
  const [completedBonus, setCompletedBonus] = useState<BonusMissionId[]>([]);
  const [leaderboardRecorded, setLeaderboardRecorded] = useState(false);
  const [leaderboard, setLeaderboard] = useState<{name: string, score: number}[]>([]);

  const waterSaved = useMemo(() => {
    if (baseNetworkWater <= 0) return 0;
    const labBonus = finalEvaluation
      ? Math.round((finalEvaluation.score / 100) * 12)
      : devWaterBonus
      ? 12
      : 0;
    const missionBonus = completedBonus.length; // +1 % par défi bonus validé (max +2 %)
    return Math.min(100, Math.max(0, baseNetworkWater + labBonus + missionBonus));
  }, [baseNetworkWater, finalEvaluation, devWaterBonus, completedBonus.length]);

  // Hint & Active Objective State (indices méthodologiques gratuits débloqués dans NAÏA après une erreur)
  const [showHint, setShowHint] = useState(false);
  const [objectiveEntry, setObjectiveEntry] = useState<{ level: number; text: string }>({
    level: 0,
    text: '',
  });
  const setObjectiveText = useCallback(
    (text: string) => {
      setObjectiveEntry((prev) =>
        prev.level === level && prev.text === text ? prev : { level, text }
      );
    },
    [level]
  );

  useEffect(() => {
    setShowHint(false);
    if (level !== 0) {
      setIsBriefingOpen(false);
      setIsTitleSplash(false);
    }
  }, [level]);

  const [isShaking, setIsShaking] = useState(false);
  const [isSuccessFlash, setIsSuccessFlash] = useState(false);
  const lastMistakeAtRef = useRef(0);
  const scoreRef = useRef(score);
  const baseNetworkWaterRef = useRef(baseNetworkWater);
  const successFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (successFlashTimerRef.current) clearTimeout(successFlashTimerRef.current);
    };
  }, []);

  const triggerCelebration = useCallback((particleCount = 100) => {
    if (successFlashTimerRef.current) clearTimeout(successFlashTimerRef.current);
    setIsSuccessFlash(true);
    successFlashTimerRef.current = setTimeout(() => {
      setIsSuccessFlash(false);
      successFlashTimerRef.current = null;
    }, 800);

    confetti({
      particleCount,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#10b981', '#06b6d4', '#8b5cf6'],
      disableForReducedMotion: true,
    });
  }, []);

  useEffect(() => {
    soundManager.setMuted(isMuted);
    safeSetItem('hydrosave_muted', isMuted.toString());
    if (isMuted) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      window.dispatchEvent(new CustomEvent('naiaStopSpeech'));
    }
  }, [isMuted]);

  // Préchargement silencieux des prochains niveaux (et de GameOver) pour des transitions instantanées sans flash
  useEffect(() => {
    if (level === 0) {
      preloadLevel(1);
      preloadLevel(2);
      if (savedGameInfo?.level && savedGameInfo.level > 0 && savedGameInfo.level <= 14) {
        preloadLevel(savedGameInfo.level);
        preloadLevel(savedGameInfo.level + 1);
      }
      if (
        savedGameInfo?.actCheckpointLevel &&
        savedGameInfo.actCheckpointLevel > 0 &&
        savedGameInfo.actCheckpointLevel <= 14
      ) {
        preloadLevel(savedGameInfo.actCheckpointLevel);
      }
    } else if (level >= 1 && level < 14) {
      preloadLevel(level + 1);
      preloadLevel(level + 2);
      preloadGameOver().catch(() => {});
    }
  }, [level, savedGameInfo?.level, savedGameInfo?.actCheckpointLevel]);

  useEffect(() => {
    if (level === 0) {
      document.title = 'Mission Aqua IA';
    } else if (level === 14) {
      document.title = 'Mission Aqua IA : Mission Réussie !';
    } else {
      document.title = `Mission Aqua IA · Niveau ${level}/13 : ${LEVEL_NAMES[level] || `Mission ${level}`}`;
    }
  }, [level]);

  // Global UI Sounds (hover désactivé pour éviter les bips parasites en salle informatique)
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button');
      if (btn && !btn.disabled) {
        soundManager.playClick();
      }
    };
    
    const initAudio = () => {
       soundManager.init();
       document.removeEventListener('click', initAudio);
       document.removeEventListener('keydown', initAudio);
    };
    
    document.addEventListener('click', initAudio);
    document.addEventListener('keydown', initAudio);
    document.addEventListener('click', handleClick);
    
    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('click', initAudio);
      document.removeEventListener('keydown', initAudio);
    };
  }, []);

  // Sound Utility (Removed, now using soundManager globally)

  // Persistence Logic
  useEffect(() => {
    const saved = safeGetItem('hydrosave_progress');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const parsedLevel =
          typeof parsed?.pendingLevel === 'number' &&
          parsed.pendingLevel > 0 &&
          parsed.pendingLevel <= 14
            ? parsed.pendingLevel
            : parsed?.level;
        const parsedLives = typeof parsed?.lives === 'number' ? parsed.lives : 3;
        const parsedElapsedSeconds = resolveLegacyElapsedSeconds(parsed ?? {});
        const parsedSecondChanceUsed = Boolean(parsed?.secondChanceUsed);
        const parsedCheckpoint = parseActCheckpoint(parsed?.actCheckpoint);
        const isPermanentFail = parsedLives <= 0 && parsedSecondChanceUsed;
        const hasRecoverableActCheckpoint =
          typeof parsedLevel === 'number' &&
          parsedLevel >= 4 &&
          parsedLevel < 14 &&
          isPermanentFail;
        const isValidInProgress =
          typeof parsedLevel === 'number' &&
          parsedLevel > 0 &&
          parsedLevel < 14 &&
          (!isPermanentFail || hasRecoverableActCheckpoint);
        const isValidFinalDossier = parsedLevel === 14;

        if (isValidInProgress || isValidFinalDossier) {
          setHasSavedGame(true);
          setSavedGameInfo(
            buildSavedGameInfo({
              level: parsedLevel,
              score: parsed.score ?? 0,
              elapsedSeconds: parsedElapsedSeconds,
              lives: parsedLives,
              secondChanceUsed: parsedSecondChanceUsed,
              nickname: parsed.nickname || '',
              actCheckpoint: parsedCheckpoint,
            })
          );
        } else {
          safeRemoveItem('hydrosave_progress');
          safeRemoveItem(FINAL_IMAGE_STORAGE_KEY);
        }
      } catch {
        safeRemoveItem('hydrosave_progress');
        safeRemoveItem(FINAL_IMAGE_STORAGE_KEY);
      }
    }
    
    const savedLeaderboard = safeGetItem('hydrosave_leaderboard');
    if (savedLeaderboard) {
      try {
        const parsedBoard = JSON.parse(savedLeaderboard);
        if (Array.isArray(parsedBoard)) {
          setLeaderboard(parsedBoard);
        }
      } catch {
        safeRemoveItem('hydrosave_leaderboard');
      }
    }
  }, []);

  const elapsedSecondsRef = useRef(elapsedSeconds);
  const effectivePersistedLevel = level;

  const progressSnapshotRef = useRef({
    level: effectivePersistedLevel,
    score,
    waterSaved,
    baseNetworkWater,
    mistakeCount,
    secondChanceUsed,
    actCheckpoint,
    devWaterBonus,
    lives,
    elapsedSeconds,
    nickname,
    discoveredTerms,
    collectedItems,
    usedItemIds,
    roomScanCounts,
    roomReadyToExit,
    finalEvaluation,
    finalLabWaterMl,
    completedBonus,
    leaderboardRecorded,
  });

  useEffect(() => {
    elapsedSecondsRef.current = elapsedSeconds;
    scoreRef.current = score;
    baseNetworkWaterRef.current = baseNetworkWater;
    progressSnapshotRef.current = {
      level: effectivePersistedLevel,
      score,
      waterSaved,
      baseNetworkWater,
      mistakeCount,
      secondChanceUsed,
      actCheckpoint,
      devWaterBonus,
      lives,
      elapsedSeconds,
      nickname,
      discoveredTerms,
      collectedItems,
      usedItemIds,
      roomScanCounts,
      roomReadyToExit,
      finalEvaluation,
      finalLabWaterMl,
      completedBonus,
      leaderboardRecorded,
    };
  }, [
    effectivePersistedLevel,
    score,
    waterSaved,
    baseNetworkWater,
    mistakeCount,
    secondChanceUsed,
    actCheckpoint,
    devWaterBonus,
    lives,
    elapsedSeconds,
    nickname,
    discoveredTerms,
    collectedItems,
    usedItemIds,
    roomScanCounts,
    roomReadyToExit,
    finalEvaluation,
    finalLabWaterMl,
    completedBonus,
    leaderboardRecorded,
  ]);

  const persistProgress = useCallback(() => {
    const snap = progressSnapshotRef.current;
    if (snap.level <= 0 || snap.level > 14) return false;
    const snapPermanentFail = snap.lives <= 0 && snap.secondChanceUsed;
    if (snap.level < 4 && snapPermanentFail) {
      safeRemoveItem('hydrosave_progress');
      saveFinalImageSafely(null);
      return false;
    }
    safeSetItem('hydrosave_progress', JSON.stringify(snap));
    return true;
  }, []);

  const isPermanentGameOver = lives <= 0 && secondChanceUsed;

  useEffect(() => {
    if (effectivePersistedLevel <= 0 || effectivePersistedLevel > 14) return;
    if (effectivePersistedLevel < 4 && isPermanentGameOver) {
      safeRemoveItem('hydrosave_progress');
      saveFinalImageSafely(null);
      setHasSavedGame(false);
      setSavedGameInfo(null);
      return;
    }
    if (persistProgress()) {
      setHasSavedGame(true);
      setSavedGameInfo(
        buildSavedGameInfo({
          level: effectivePersistedLevel,
          score,
          elapsedSeconds: elapsedSecondsRef.current,
          lives,
          secondChanceUsed,
          nickname,
          actCheckpoint,
        })
      );
    }
  }, [
    effectivePersistedLevel,
    score,
    waterSaved,
    baseNetworkWater,
    mistakeCount,
    secondChanceUsed,
    actCheckpoint,
    devWaterBonus,
    lives,
    isPermanentGameOver,
    nickname,
    discoveredTerms,
    collectedItems,
    usedItemIds,
    roomScanCounts,
    roomReadyToExit,
    finalEvaluation,
    finalLabWaterMl,
    completedBonus,
    leaderboardRecorded,
    persistProgress,
  ]);

  useEffect(() => {
    const flushSave = () => {
      persistProgress();
    };
    const handleVisibilityChange = () => {
      const hidden = document.visibilityState === 'hidden';
      setIsTabHidden(hidden);
      if (hidden) {
        persistProgress();
      }
    };
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [persistProgress]);

  const leaderboardRecordedRef = useRef(false);

  useEffect(() => {
    if (level < 14) {
      leaderboardRecordedRef.current = false;
      return;
    }

    setIsActive(false); // Arrête le timer

    if (leaderboardRecordedRef.current || leaderboardRecorded) return;
    leaderboardRecordedRef.current = true;
    setLeaderboardRecorded(true);

    // Ajout du score au leaderboard de façon résiliente avec garantie d'utilisation des données les plus à jour (sans stale closure)
    setLeaderboard((prevBoard) => {
      const newEntry = { name: nickname || 'Agent Anonyme', score };
      
      // On évite les doublons stricts (même nom, même score) pour prévenir les soucis en mode dev (Strict Mode de React)
      // et éviter d'inonder le leaderboard avec la même performance
      const isDuplicate = prevBoard.some(entry => entry.score === newEntry.score && entry.name === newEntry.name);
      
      let updated;
      if (isDuplicate) {
         updated = prevBoard;
      } else {
         updated = [...prevBoard, newEntry]
            .sort((a, b) => b.score - a.score)
            .slice(0, 5); // Limite au Top 5
      }
      
      safeSetItem('hydrosave_leaderboard', JSON.stringify(updated));
      return updated;
    });
  }, [level, nickname, score, leaderboardRecorded]);

  const clearSave = () => {
    safeRemoveItem('hydrosave_progress');
    safeRemoveItem('hydrosave_lab_draft');
    saveFinalImageSafely(null);
    setHasSavedGame(false);
    setSavedGameInfo(null);
    setActCheckpoint(null);
    setFinalEvaluation(null);
    setFinalImageUrl(null);
    setFinalLabWaterMl(null);
    setDiscoveredTerms([]);
    setCollectedItems([]);
    setUsedItemIds([]);
    setRoomReadyToExit(null);
    setActiveCinematic(null);
    setVisitingRoom(null);
    setMidActHealCueKey(0);
    discoveredTermsRef.current = [];
    window.dispatchEvent(new CustomEvent('resetDiscoveredTerms'));
  };

  const loadGame = () => {
    const saved = safeGetItem('hydrosave_progress');
    if (!saved) return;
    try {
      const state = JSON.parse(saved);
      const loadedLevel =
        typeof state?.pendingLevel === 'number' &&
        state.pendingLevel > 0 &&
        state.pendingLevel <= 14
          ? state.pendingLevel
          : state?.level;
      if (typeof loadedLevel !== 'number' || loadedLevel <= 0 || loadedLevel > 14) {
        clearSave();
        return;
      }
      lastMistakeAtRef.current = 0;
      setMistakeCount(state.mistakeCount ?? 0);
      setLevelAttemptKey((k) => k + 1);
      setDevWaterBonus(Boolean(state.devWaterBonus));
      setNickname(state.nickname || '');
      const loadedTerms = (Array.isArray(state.discoveredTerms) ? state.discoveredTerms : []).filter(
        (t: unknown): t is string => typeof t === 'string' && t in TERMS_DICTIONARY
      );
      setDiscoveredTerms(loadedTerms);
      discoveredTermsRef.current = loadedTerms;
      const loadedItems = (Array.isArray(state.collectedItems) ? state.collectedItems : []).filter(
        (item: unknown): item is string => typeof item === 'string'
      );
      setCollectedItems(loadedItems);
      const loadedUsedItems = (Array.isArray(state.usedItemIds) ? state.usedItemIds : []).filter(
        (item: unknown): item is string => typeof item === 'string'
      );
      setUsedItemIds(loadedUsedItems);
      const loadedScanCounts: Partial<Record<RoomId, number>> = {};
      if (state.roomScanCounts && typeof state.roomScanCounts === 'object') {
        for (const [key, val] of Object.entries(state.roomScanCounts as Record<string, unknown>)) {
          if (key in ROOM_CONFIGS && typeof val === 'number' && Number.isFinite(val) && val > 0) {
            loadedScanCounts[key as RoomId] = Math.floor(val);
          }
        }
      }
      setRoomScanCounts(loadedScanCounts);
      const savedReadyRoom: RoomId | null =
        state.roomReadyToExit && state.roomReadyToExit in ROOM_CONFIGS
          ? (state.roomReadyToExit as RoomId)
          : state.act1ReadyToExit && loadedLevel === 3
          ? 'salle1'
          : null;
      const expectedReadyCfg = savedReadyRoom ? ROOM_CONFIGS[savedReadyRoom] : null;
      setRoomReadyToExit(
        expectedReadyCfg && loadedLevel === expectedReadyCfg.endLevel
          ? savedReadyRoom
          : null
      );
      setActiveCinematic(null);
      setVisitingRoom(null);
      setFinalEvaluation(state.finalEvaluation ?? null);
      setFinalLabWaterMl(typeof state.finalLabWaterMl === 'number' ? state.finalLabWaterMl : null);
      setCompletedBonus(Array.isArray(state.completedBonus) ? state.completedBonus : []);
      const wasRecorded = Boolean(state.leaderboardRecorded || loadedLevel === 14);
      leaderboardRecordedRef.current = wasRecorded;
      setLeaderboardRecorded(wasRecorded);
      setFinalImageUrl(safeGetItem(FINAL_IMAGE_STORAGE_KEY));

      const loadedLives = typeof state.lives === 'number' ? Math.max(0, Math.min(3, state.lives)) : 3;
      const loadedElapsedSeconds = resolveLegacyElapsedSeconds(state);
      const loadedSecondChanceUsed = Boolean(state.secondChanceUsed);
      const loadedCheckpoint = parseActCheckpoint(state.actCheckpoint);
      const loadedPermanentFail = loadedLevel < 14 && loadedLives <= 0 && loadedSecondChanceUsed;
      const loadedAct = getActForLevel(loadedLevel);

      // Si la sauvegarde provient d'un Game Over en Acte II ou III, restaurer directement le point de contrôle d'acte
      if (loadedPermanentFail && loadedAct && loadedAct.id > 1) {
        const cp: ActCheckpoint =
          loadedCheckpoint && loadedCheckpoint.actId === loadedAct.id
            ? loadedCheckpoint
            : {
                actId: loadedAct.id,
                level: loadedAct.startLevel,
                score: state.score ?? 0,
                baseNetworkWater: NETWORK_WATER_BY_LEVEL[loadedAct.startLevel - 1] ?? 0,
                elapsedSeconds: loadedElapsedSeconds,
              };

        const resumed = resolveActCheckpointResume(cp, loadedSecondChanceUsed);
        scoreRef.current = resumed.score;
        baseNetworkWaterRef.current = resumed.baseNetworkWater;
        setLevel(resumed.level);
        setScore(resumed.score);
        setBaseNetworkWater(resumed.baseNetworkWater);
        setLives(resumed.lives);
        setElapsedSeconds(resumed.elapsedSeconds);
        setSecondChanceUsed(resumed.secondChanceUsed);
        setActCheckpoint(cp);
        setIsActive(true);
      } else {
        const loadedScore = state.score ?? 0;
        const loadedBaseWater =
          typeof state.baseNetworkWater === 'number'
            ? Math.min(86, state.baseNetworkWater)
            : Math.min(86, state.waterSaved ?? 0);
        scoreRef.current = loadedScore;
        baseNetworkWaterRef.current = loadedBaseWater;
        setLevel(loadedLevel);
        setScore(loadedScore);
        setBaseNetworkWater(loadedBaseWater);
        setSecondChanceUsed(loadedSecondChanceUsed);
        setActCheckpoint(loadedCheckpoint);
        setLives(loadedLives);
        setElapsedSeconds(loadedElapsedSeconds);
        setIsActive(loadedLevel < 14 && loadedLives > 0);
      }
      soundManager.playStart();
    } catch {
      clearSave();
    }
  };

  const discoveredTermsRef = useRef<string[]>([]);
  const levelRef = useRef(level);
  useEffect(() => {
    // Keep ref in sync for the event listener to check without side-effects in updaters
    discoveredTermsRef.current = discoveredTerms;
  }, [discoveredTerms]);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  useEffect(() => {
    const handleDiscovery = (e: Event) => {
      const term = (e as CustomEvent<string>).detail;
      if (!term) return;
      
      // Check ref synchronously to prevent double-processing during rapid events or Strict Mode
      if (discoveredTermsRef.current.includes(term)) return;
      
      // Immediately track it to prevent multiple executions for the same event
      discoveredTermsRef.current = [...discoveredTermsRef.current, term];

      setDiscoveredTerms(prev => {
        if (prev.includes(term)) return prev;
        return [...prev, term];
      });

      // Figer les gains de points sur l'écran de fin (level 14) pour ne pas fausser le score/classement
      if (levelRef.current < 14) {
        setScore((s) => {
          const next = s + TERM_DISCOVERY_POINTS;
          scoreRef.current = next;
          return next;
        });
        window.dispatchEvent(new CustomEvent('glossaryPlusOne'));
      }
      soundManager.playDiscover();
    };
    window.addEventListener('discoverTerm', handleDiscovery);
    return () => window.removeEventListener('discoverTerm', handleDiscovery);
  }, []);

  // Developer Mode State (verified server-side via /api/dev-auth)
  const [devAnswers, setDevAnswers] = useState<Record<number, string> | null>(null);
  const isDevMode = devAnswers !== null;
  const setIsDevMode = useCallback((enabled: boolean) => {
    if (!enabled) setDevAnswers(null);
  }, []);
  const [showDevModal, setShowDevModal] = useState(false);
  const [showTeacherKit, setShowTeacherKit] = useState(false);
  const [skipTitleSplash, setSkipTitleSplash] = useState(false);
  const [devPassword, setDevPassword] = useState('');
  const [devError, setDevError] = useState<string | null>(null);
  const [isDevLoading, setIsDevLoading] = useState(false);
  const footerClickTimesRef = useRef<number[]>([]);

  const handleFooterCreditClick = () => {
    const now = Date.now();
    const recent = footerClickTimesRef.current.filter((t) => now - t < 1000);
    recent.push(now);
    footerClickTimesRef.current = recent;
    if (recent.length >= 2) {
      footerClickTimesRef.current = [];
      setShowDevModal(true);
    }
  };

  useEffect(() => {
    const handleTeacherShortcut = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowDevModal(true);
      }
    };
    window.addEventListener('keydown', handleTeacherShortcut);
    return () => window.removeEventListener('keydown', handleTeacherShortcut);
  }, []);

  useEffect(() => {
    safeRemoveItem('hydrosave_devmode');
    safeRemoveItem('hydrosave_devanswers');
  }, []);

  const isBlockingOverlayOpen =
    showTeacherKit || showGlossary || showDevModal;

  useEffect(() => {
    if (!isBlockingOverlayOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isBlockingOverlayOpen]);

  const hasLives = lives > 0;

  useEffect(() => {
    if (!isActive || isTabHidden || showTeacherKit || activeCinematic !== null || visitingRoom !== null || !hasLives || level <= 0 || level >= 13) {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds(elapsedSecondsRef.current + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive, isTabHidden, showTeacherKit, activeCinematic, visitingRoom, hasLives, level]);

  // Close modals on Escape key
  useEffect(() => {
    if (!showHint && !showGlossary && !showDevModal && !showTeacherKit) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowHint(false);
        setShowGlossary(false);
        setShowDevModal(false);
        setShowTeacherKit(false);
        setDevError(null);
        setDevPassword('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showHint, showGlossary, showDevModal, showTeacherKit]);

  const startGame = (name: string) => {
    lastMistakeAtRef.current = 0;

    // Vérifier si une partie précédente était sauvegardée avant de nettoyer le stockage
    const hadSavedGame = Boolean(safeGetItem('hydrosave_progress'));

    // Effacer immédiatement toute ancienne sauvegarde pour éviter qu'un niveau ne lise un état obsolète
    safeRemoveItem('hydrosave_progress');
    safeRemoveItem('hydrosave_lab_draft');
    saveFinalImageSafely(null);
    setHasSavedGame(false);
    setSavedGameInfo(null);

    // Conserver les points des termes découverts sur l'Intro uniquement lors d'un premier départ (pas sur Replay / Nouvelle Partie)
    const keepIntroDiscoveries = level === 0 && !hadSavedGame;
    const validIntroTerms = discoveredTerms.filter(t => t in TERMS_DICTIONARY);
    const initialScore = keepIntroDiscoveries ? validIntroTerms.length * TERM_DISCOVERY_POINTS : 0;
    if (!keepIntroDiscoveries) {
      setDiscoveredTerms([]);
      discoveredTermsRef.current = [];
      window.dispatchEvent(new CustomEvent('resetDiscoveredTerms'));
    }

    scoreRef.current = initialScore;
    baseNetworkWaterRef.current = 0;
    setNickname(name);
    setIsActive(true);
    setLevel(1);
    setScore(initialScore);
    setBaseNetworkWater(0);
    setMistakeCount(0);
    setSecondChanceUsed(false);
    setActCheckpoint(null);
    setLevelAttemptKey((k) => k + 1);
    setDevWaterBonus(false);
    setLives(3);
    setElapsedSeconds(0);
    leaderboardRecordedRef.current = false;
    setLeaderboardRecorded(false);
    setFinalEvaluation(null);
    setFinalImageUrl(null);
    setFinalLabWaterMl(null);
    setCompletedBonus([]);
    setCollectedItems([]);
    setUsedItemIds([]);
    setRoomScanCounts({});
    setRoomReadyToExit(null);
    setActiveCinematic(null);
    setVisitingRoom(null);
    setMidActHealCueKey(0);
    soundManager.playStart();
  };

  const resumeFromLockout = useCallback(() => {
    if (level <= 0 || level >= 13 || secondChanceUsed) return;
    lastMistakeAtRef.current = 0;
    setSecondChanceUsed(true);
    setLives(LOCKOUT_RESTORE_LIVES);
    setLevelAttemptKey((k) => k + 1);
    setShowHint(false);
    setIsActive(true);
    soundManager.playStart();
  }, [level, secondChanceUsed]);

  const effectiveActCheckpoint = useMemo<ActCheckpoint | null>(() => {
    const currentAct = getActForLevel(level);
    if (!currentAct || currentAct.id === 1) return null;
    if (actCheckpoint && actCheckpoint.actId === currentAct.id) {
      return actCheckpoint;
    }
    const startLevel = currentAct.startLevel;
    return {
      actId: currentAct.id,
      level: startLevel,
      score,
      baseNetworkWater: NETWORK_WATER_BY_LEVEL[startLevel - 1] ?? 0,
      elapsedSeconds,
    };
  }, [level, actCheckpoint, score, elapsedSeconds]);

  const resumeFromActCheckpoint = useCallback(() => {
    if (!effectiveActCheckpoint) return;

    const resumed = resolveActCheckpointResume(effectiveActCheckpoint, secondChanceUsed);
    lastMistakeAtRef.current = 0;
    scoreRef.current = resumed.score;
    baseNetworkWaterRef.current = resumed.baseNetworkWater;
    setLevel(resumed.level);
    setScore(resumed.score);
    setBaseNetworkWater(resumed.baseNetworkWater);
    setElapsedSeconds(resumed.elapsedSeconds);
    setLives(resumed.lives);
    setSecondChanceUsed(resumed.secondChanceUsed);
    setShowHint(false);
    setLevelAttemptKey((k) => k + 1);
    setActCheckpoint(effectiveActCheckpoint);
    setIsActive(true);
    soundManager.playStart();
  }, [effectiveActCheckpoint, secondChanceUsed]);

  const handleCollectItem = useCallback((itemId: string) => {
    setCollectedItems((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
  }, []);

  const handleUseItem = useCallback((itemId: string) => {
    setUsedItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
  }, []);

  const handleRoomScan = useCallback((roomId: RoomId, costPoints: number) => {
    setRoomScanCounts((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] ?? 0) + 1,
    }));
    if (costPoints > 0) {
      setScore((s) => {
        const next = Math.max(0, s - costPoints);
        scoreRef.current = next;
        return next;
      });
    }
  }, []);

  const handleRoomPuzzleComplete = useCallback(
    (roomId: RoomId, solvedLevel: PlayableLevel) => {
      const room = ROOM_CONFIGS[roomId];
      if (solvedLevel < room.endLevel) {
        const next = (solvedLevel + 1) as PlayableLevel;
        const { nextLives, restoreKind } = getLevelTransitionLifeRecovery(next, lives);
        if (nextLives !== lives) {
          setLives(nextLives);
        }
        if (restoreKind === 'plus_one') {
          soundManager.playHeartRestore();
          setMidActHealCueKey((k) => k + 1);
        }
        progressSnapshotRef.current = {
          ...progressSnapshotRef.current,
          level: next,
          lives: nextLives,
          roomReadyToExit: null,
        };
        persistProgress();
        setLevel(next);
        return;
      }

      setRoomReadyToExit(roomId);
      progressSnapshotRef.current = {
        ...progressSnapshotRef.current,
        level: solvedLevel,
        roomReadyToExit: roomId,
      };
      persistProgress();
    },
    [lives, persistProgress]
  );

  const handleRoomExit = useCallback(
    (roomId: RoomId) => {
      if (roomId === 'salle1') {
        setActiveCinematic('act1-to-2');
        return;
      }
      if (roomId === 'salle2') {
        setActiveCinematic('act2a-to-2b');
        return;
      }
      if (roomId === 'salle3') {
        setActiveCinematic('act2-to-3');
        return;
      }

      // Salle 4 exit -> Mission Finale (level 14)
      soundManager.playVictory();
      triggerCelebration(140);
      setRoomReadyToExit(null);
      setActiveCinematic(null);
      setVisitingRoom(null);
      progressSnapshotRef.current = {
        ...progressSnapshotRef.current,
        level: 14,
        score: scoreRef.current,
        baseNetworkWater: baseNetworkWaterRef.current,
        elapsedSeconds: elapsedSecondsRef.current,
        roomReadyToExit: null,
      };
      persistProgress();
      setLevel(14);
    },
    [persistProgress, triggerCelebration]
  );

  const handleCompleteCinematic = useCallback(
    (cinematicId: CinematicPreviewId) => {
      const next: PlayableLevel =
        cinematicId === 'act1-to-2' ? 4 : cinematicId === 'act2a-to-2b' ? 9 : 11;
      const latestScore = scoreRef.current;
      const latestBaseWater = baseNetworkWaterRef.current;
      const latestElapsed = elapsedSecondsRef.current;
      const { nextLives } = getLevelTransitionLifeRecovery(next, lives);
      const enteredAct = getActForLevel(next);
      const nextActCheckpoint: ActCheckpoint | null =
        enteredAct && isActCheckpointEntry(next)
          ? {
              actId: enteredAct.id,
              level: next,
              score: latestScore,
              baseNetworkWater: latestBaseWater,
              elapsedSeconds: latestElapsed,
            }
          : actCheckpoint;

      if (nextLives !== lives) {
        setLives(nextLives);
      }
      if (nextActCheckpoint) {
        setActCheckpoint(nextActCheckpoint);
      }
      setRoomReadyToExit(null);
      setActiveCinematic(null);
      setVisitingRoom(null);
      setIsActive(true);

      progressSnapshotRef.current = {
        ...progressSnapshotRef.current,
        level: next,
        score: latestScore,
        baseNetworkWater: latestBaseWater,
        lives: nextLives,
        actCheckpoint: nextActCheckpoint,
        roomReadyToExit: null,
        elapsedSeconds: latestElapsed,
      };
      persistProgress();
      setLevel(next);
      soundManager.playStart();
    },
    [actCheckpoint, lives, persistProgress]
  );

  const handleScoreUpdate = (points: number, water: number, celebrate = true) => {
    const nextScore = Math.max(0, scoreRef.current + points);
    scoreRef.current = nextScore;
    setScore(nextScore);
    if (water > 0) {
      const targetWater = NETWORK_WATER_BY_LEVEL[level] ?? Math.min(86, Math.round((water / 94) * 86));
      const nextBaseWater = Math.max(baseNetworkWaterRef.current, targetWater);
      baseNetworkWaterRef.current = nextBaseWater;
      setBaseNetworkWater(nextBaseWater);
    }
    if (celebrate && (points > 0 || water > 0)) {
      triggerCelebration(100);
    }
  };

  const handleMistake = () => {
    const now = Date.now();
    if (now - lastMistakeAtRef.current < 600) return;
    lastMistakeAtRef.current = now;

    if (lives <= 1) {
      soundManager.playGameOver();
    } else {
      soundManager.playError();
    }
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 500); // Shake for 500ms
    setMistakeCount((c) => c + 1);
    setScore((s) => {
      const next = Math.max(0, s - MISTAKE_SCORE_PENALTY);
      scoreRef.current = next;
      return next;
    });
    setLives((l) => {
      const newLives = Math.max(0, l - 1);
      if (newLives === 0) {
        setIsActive(false);
      }
      return newLives;
    });
  };

  const handleDevSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPassword.trim() || isDevLoading) return;
    setIsDevLoading(true);
    setDevError(null);
    try {
      const res = await fetch('/api/dev-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: devPassword })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) {
          setDevError('Mot de passe incorrect.');
        } else if (res.status === 503) {
          setDevError(data?.error || 'Mode enseignant non configuré sur le serveur.');
        } else {
          setDevError("Service d'authentification indisponible.");
        }
        soundManager.playError();
        return;
      }
      if (data?.answers && typeof data.answers === 'object') {
        setDevAnswers(data.answers);
        setShowDevModal(false);
        setDevPassword('');
        setDevError(null);
        soundManager.playBadgeUnlock();
      } else {
        setDevError("Réponse invalide du serveur d'authentification.");
        soundManager.playError();
      }
    } catch {
      setDevError("Serveur d'authentification inaccessible.");
      soundManager.playError();
    } finally {
      setIsDevLoading(false);
    }
  };

  const restoreIfGameOverDev = () => {
    if (lives <= 0) setLives(3);
  };

  const jumpToLevelDev = (targetLevel: number) => {
    restoreIfGameOverDev();
    setRoomReadyToExit(null);
    setActiveCinematic(null);
    setVisitingRoom(null);
    if (targetLevel <= 2) {
      setBaseNetworkWater(0);
      setDevWaterBonus(false);
    } else if (targetLevel >= 13) {
      setBaseNetworkWater(86);
      if (targetLevel === 14 && !finalEvaluation) {
        setDevWaterBonus(true);
      } else if (targetLevel === 13) {
        setDevWaterBonus(false);
      }
    } else {
      const targetWater = NETWORK_WATER_BY_LEVEL[targetLevel - 1] ?? 0;
      setBaseNetworkWater(targetWater);
      setDevWaterBonus(false);
    }
    const targetAct = getActForLevel(targetLevel);
    if (!targetAct || targetAct.id === 1) {
      setActCheckpoint(null);
    } else if (actCheckpoint?.actId !== targetAct.id) {
      const startLevel = targetAct.startLevel;
      setActCheckpoint({
        actId: targetAct.id,
        level: startLevel,
        score,
        baseNetworkWater: NETWORK_WATER_BY_LEVEL[startLevel - 1] ?? 0,
        elapsedSeconds: elapsedSecondsRef.current,
      });
    }
    if (targetLevel > 0 && targetLevel < 14) {
      setIsActive(true);
    } else {
      setIsActive(false);
    }
    setLevel(targetLevel);
  };

  const prevLevelDev = () => {
    jumpToLevelDev(Math.max(0, level - 1));
  };

  const previewInterludeDev = (cinematicId: CinematicPreviewId) => {
    restoreIfGameOverDev();
    const targetLevel =
      cinematicId === 'act1-to-2' ? 4 : cinematicId === 'act2a-to-2b' ? 9 : 11;
    const targetWater = NETWORK_WATER_BY_LEVEL[targetLevel - 1] ?? 0;
    setBaseNetworkWater(targetWater);
    setDevWaterBonus(false);
    setVisitingRoom(null);
    setRoomReadyToExit(null);
    setActiveCinematic(cinematicId);
  };

  const skipLevelDev = () => {
    if (level >= 14) return;
    restoreIfGameOverDev();
    setRoomReadyToExit(null);
    setActiveCinematic(null);
    setVisitingRoom(null);
    if (level === 0) {
      setIsActive(true);
      setLevel(1);
      return;
    }
    if (level === 13) {
      setDevWaterBonus(true);
    }
    handleScoreUpdate(200, NETWORK_WATER_BY_LEVEL[level] ?? 0, false);
    if (level === 13) {
      soundManager.playVictory();
      triggerCelebration(140);
      jumpToLevelDev(14);
      return;
    }
    jumpToLevelDev(level + 1);
  };

  const buyHeart = useCallback(() => {
    if (level > 0 && level < 13 && score >= HEART_COST_POINTS && lives > 0 && lives < 3) {
      setScore((s) => {
        const next = s - HEART_COST_POINTS;
        scoreRef.current = next;
        return next;
      });
      setLives(l => Math.min(3, l + 1));
      soundManager.playHeartRestore();
    }
  }, [level, score, lives]);

  const activeObjectiveText =
    objectiveEntry.level === level ? objectiveEntry.text : '';

  const naiaHintContextValue = useMemo(
    () => ({
      level,
      isHintOpen: showHint,
      setIsHintOpen: setShowHint,
      objectiveText: activeObjectiveText,
      setObjectiveText,
      isMuted,
    }),
    [level, showHint, activeObjectiveText, setObjectiveText, isMuted]
  );

  const activeRoom = useMemo(() => getRoomForLevel(level), [level]);
  const isActiveRoom25D = Boolean(
    activeRoom && lives > 0 && activeCinematic === null
  );
  const isVisitingRoom25D = Boolean(
    visitingRoom && level >= 1 && level < 14 && lives > 0 && activeCinematic === null
  );
  const isViewingRoom25D = isActiveRoom25D || isVisitingRoom25D;
  const displayedRoomConfig = visitingRoom
    ? ROOM_CONFIGS[visitingRoom]
    : activeRoom;

  // Staged, memory-bounded preloading:
  // 1) Pin & decode the visible phase of the displayed room at high priority
  // 2) Warm the room's alternate phase (e.g. stabilized planes) at normal priority right after
  // 3) Warm next cinematic + next room's alert planes ONLY (idle normally, promoted to normal near room exit)
  useEffect(() => {
    if (!displayedRoomConfig) return;
    const isVisiting = visitingRoom !== null;
    const isNearRoomExit =
      !isVisiting &&
      Boolean(
        activeRoom &&
          (roomReadyToExit === activeRoom.id || level >= activeRoom.endLevel)
      );
    const preferStabilized =
      isVisiting || Boolean(activeRoom && roomReadyToExit === activeRoom.id);

    const plan = getStagedRoomPreloadPlan(
      displayedRoomConfig.id,
      ROOM_CONFIGS,
      {
        'act1-to-2': ACT1_TO_ACT2_CINEMATIC,
        'act2a-to-2b': ACT2A_TO_2B_CINEMATIC,
        'act2-to-3': ACT2_TO_3_CINEMATIC,
      },
      { preferStabilized }
    );

    pinActiveImageUrls([...plan.critical, ...plan.deferred]);
    preloadImageUrls(plan.critical, 'high');
    preloadImageUrls(plan.deferred, 'normal');

    if (isVisiting || plan.next.length === 0) {
      return;
    }
    return preloadImageUrls(plan.next, isNearRoomExit ? 'normal' : 'idle');
  }, [displayedRoomConfig, activeRoom, visitingRoom, roomReadyToExit, level]);

  // Warm Game Over backdrop only when player is down to their last life
  useEffect(() => {
    if (lives === 1 && level > 0 && level < 13) {
      return preloadImageUrls(['/chapters/gameover.webp'], 'idle');
    }
  }, [lives, level]);

  const completedCountOverride =
    isActiveRoom25D && activeRoom && roomReadyToExit === activeRoom.id
      ? activeRoom.endLevel
      : undefined;

  return (
    <MotionConfig reducedMotion="user">
    <NaiaHintContext.Provider value={naiaHintContextValue}>
    <div
      className={
        isViewingRoom25D
          ? 'h-[100dvh] w-full bg-slate-950 text-slate-200 font-sans flex flex-col items-center p-0 overflow-hidden relative'
          : 'min-h-screen bg-slate-950 text-slate-200 font-sans flex flex-col items-center p-4 pb-2 overflow-hidden relative'
      }
    >
      {/* Decorative background elements (skipped for Intro/2.5D Rooms/GameOver/Outro which have dedicated backdrops) */}
      {level > 0 && level < 14 && lives > 0 && !isViewingRoom25D && activeCinematic === null && <Background level={level} />}
      {/* Success Flash Overlay */}
      <AnimatePresence>
        {isSuccessFlash && !prefersReducedMotion && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: [0, 0.4, 0], scale: [0.8, 1.2, 1.5] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="fixed inset-0 z-[120] bg-emerald-400 pointer-events-none flex items-center justify-center"
          >
            <div className="w-full h-full bg-[radial-gradient(circle,white_0%,transparent_70%)] opacity-50"></div>
          </motion.div>
        )}
      </AnimatePresence>

      <HUD
        level={level}
        elapsedSeconds={elapsedSeconds}
        lives={lives}
        score={score}
        isDevMode={isDevMode}
        devAnswers={devAnswers}
        isMuted={isMuted}
        discoveredCount={discoveredTerms.filter(t => t in TERMS_DICTIONARY).length}
        totalTerms={Object.keys(TERMS_DICTIONARY).length}
        setIsDevMode={setIsDevMode}
        onOpenTeacherKit={() => setShowTeacherKit(true)}
        setShowGlossary={setShowGlossary}
        setLevel={jumpToLevelDev}
        onPreloadLevel={preloadLevel}
        onPreviewInterlude={previewInterludeDev}
        prevLevelDev={prevLevelDev}
        skipLevelDev={skipLevelDev}
        buyHeart={buyHeart}
        onGoHome={() => {
          if (persistProgress()) {
            setHasSavedGame(true);
            setSavedGameInfo(
              buildSavedGameInfo({
                level,
                score,
                elapsedSeconds: elapsedSecondsRef.current,
                lives,
                secondChanceUsed,
                nickname,
                actCheckpoint,
              })
            );
          }
          setVisitingRoom(null);
          setIsActive(false);
          if (lives <= 0) {
            setLives(3);
          }
          setSkipTitleSplash(true);
          setLevel(0);
        }}
        onToggleMute={() => setIsMuted(m => !m)}
        hideHeader={level === 0 && (isBriefingOpen || isTitleSplash)}
        immersiveRoom={isViewingRoom25D}
        roomLabel={displayedRoomConfig?.hudLabel}
        completedCountOverride={completedCountOverride}
        visitingRoom={visitingRoom}
        onVisitRoom={(targetRoomId) => {
          if (level >= 1 && level < 14) setVisitingRoom(targetRoomId);
        }}
        onExitVisitMode={() => setVisitingRoom(null)}
      />

      {/* Glossary Modal */}
      <AnimatePresence>
        {showGlossary && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            onClick={() => setShowGlossary(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm"
          >
            <motion.div 
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-2xl max-w-3xl w-full max-h-[84vh] flex flex-col overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_24px_48px_rgba(0,0,0,0.65)]"
            >
              <div className="flex justify-between items-center bg-slate-900/95 px-5 py-4 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg sm:text-xl font-bold text-emerald-400 flex items-center gap-2">
                    <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
                    GLOSSAIRE TECHNIQUE
                  </h2>
                  <span className="text-xs font-mono bg-emerald-950/60 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    {discoveredTerms.filter(t => t in TERMS_DICTIONARY).length}/{Object.keys(TERMS_DICTIONARY).length}
                  </span>
                </div>
                <button onClick={() => setShowGlossary(false)} className="text-slate-400 hover:text-white transition-colors p-1.5 hover:bg-slate-800 rounded-full">
                  <X className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </div>
              
              <div className="overflow-y-auto overscroll-contain flex-1 p-5">
                <div className="grid sm:grid-cols-2 gap-3">
                  {Object.entries(TERMS_DICTIONARY).map(([term, item]) => {
                    const isDiscovered = discoveredTerms.includes(term) || isDevMode;
                    return (
                      <div key={term} className={`border p-3.5 rounded-xl transition-all ${
                        isDiscovered 
                          ? 'bg-slate-950/50 border-emerald-500/30' 
                          : 'bg-slate-900/20 border-slate-800 opacity-50 grayscale'
                      }`}>
                        <div className="flex justify-between items-start mb-1">
                          <h3 className={`text-sm font-bold ${isDiscovered ? 'text-emerald-400' : 'text-slate-600'}`}>
                            {isDiscovered ? item.title : '???'} ({term})
                          </h3>
                          {!isDiscovered && <Lock className="w-3 h-3 text-slate-700 shrink-0 mt-1" />}
                        </div>
                        <p className={`text-xs sm:text-sm leading-relaxed ${isDiscovered ? 'text-slate-300' : 'text-slate-700 italic'}`}>
                          {isDiscovered
                            ? item.definition
                            : level < 14
                            ? `Survolez ou cliquez sur ce terme dans la mission (2,5 s) pour débloquer sa définition (+${TERM_DISCOVERY_POINTS} pts).`
                            : 'Survolez ou cliquez sur ce terme dans la mission pour débloquer sa définition.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
              
              <div className="bg-slate-900/95 px-5 py-3.5 border-t border-white/10 shrink-0">
                <button 
                  onClick={() => setShowGlossary(false)}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 rounded-xl font-bold text-sm transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:shadow-[0_0_18px_rgba(16,185,129,0.35),inset_0_1px_0_rgba(255,255,255,0.25)]"
                >
                  RETOUR À LA MISSION
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progress Bar (Top edge under header) */}
      {/* Dev Mode Modal */}
      <AnimatePresence>
        {showDevModal && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            onClick={() => { setShowDevModal(false); setDevError(null); setDevPassword(''); }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_24px_48px_rgba(0,0,0,0.65)]"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2 text-indigo-400 font-bold">
                  <GraduationCap className="w-5 h-5" />
                  MODE ENSEIGNANT
                </div>
                <button onClick={() => { setShowDevModal(false); setDevError(null); setDevPassword(''); }} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {isDevMode ? (
                <div className="space-y-2.5">
                  <p className="text-slate-300 text-sm mb-4">
                    Le mode enseignant est actuellement activé. Vous pouvez consulter les réponses attendues et naviguer librement entre les niveaux.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDevModal(false);
                      setShowTeacherKit(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-indigo-950/70 hover:bg-indigo-900/70 text-indigo-200 font-bold py-2 rounded-lg transition-colors border border-indigo-500/40 text-sm"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Ouvrir le Kit Enseignant</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDevMode(false);
                      setShowDevModal(false);
                    }}
                    className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-2 rounded-lg transition-colors border border-slate-600 text-sm"
                  >
                    DÉSACTIVER LE MODE ENSEIGNANT
                  </button>
                </div>
              ) : (
                <div>
                  <form onSubmit={handleDevSubmit}>
                    <input
                      type="password"
                      value={devPassword}
                      onChange={(e) => {
                        setDevPassword(e.target.value);
                        if (devError) setDevError(null);
                      }}
                      placeholder="Mot de passe..."
                      className={`w-full bg-slate-950 border ${devError ? 'border-red-500' : 'border-slate-700'} rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 mb-4`}
                      autoFocus
                    />
                    {devError && <p className="text-red-500 text-xs mb-4">{devError}</p>}
                    <button
                      type="submit"
                      disabled={isDevLoading}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold py-2 rounded-lg transition-colors"
                    >
                      {isDevLoading ? 'VÉRIFICATION...' : 'ACTIVER'}
                    </button>
                  </form>
                  <div className="mt-4 pt-3.5 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDevModal(false);
                        setDevError(null);
                        setDevPassword('');
                        setShowTeacherKit(true);
                      }}
                      className="w-full flex items-center justify-center gap-2 bg-slate-950/70 hover:bg-indigo-950/60 text-slate-300 hover:text-indigo-200 border border-white/10 hover:border-indigo-500/40 font-semibold py-2 px-3 rounded-lg text-xs transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Kit Enseignant (déroulé, programmes, débat)</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Teacher Kit Modal (lazy-loaded, sans corrigés) */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {showTeacherKit && (
            <TeacherKitModal key="teacher-kit-modal" onClose={() => setShowTeacherKit(false)} />
          )}
        </AnimatePresence>
      </Suspense>

      {/* V2 Transition Cinematics */}
      <AnimatePresence>
        {activeCinematic === 'act1-to-2' && (
          <CinematicPlayer
            key="act1-to-2-cinematic"
            title="Transition · Vers le Cœur d'HYDRA"
            subtitle="Acte I terminé · Entrée dans l'Acte II"
            slides={ACT1_TO_ACT2_CINEMATIC}
            nextRoomAssets={getRoomAssetUrls(ROOM_CONFIGS.salle2, 'alert')}
            finalCtaLabel="ENTRER DANS L'ACTE II"
            isMuted={isMuted}
            onToggleMute={() => setIsMuted((m) => !m)}
            onComplete={() => handleCompleteCinematic('act1-to-2')}
          />
        )}
        {activeCinematic === 'act2a-to-2b' && (
          <CinematicPlayer
            key="act2a-to-2b-cinematic"
            title="Transition · Vers la Gouvernance"
            subtitle="Cœur HYDRA assaini · Salle d'Audit & Charte"
            slides={ACT2A_TO_2B_CINEMATIC}
            nextRoomAssets={getRoomAssetUrls(ROOM_CONFIGS.salle3, 'alert')}
            finalCtaLabel="ENTRER EN GOUVERNANCE"
            isMuted={isMuted}
            onToggleMute={() => setIsMuted((m) => !m)}
            onComplete={() => handleCompleteCinematic('act2a-to-2b')}
          />
        )}
        {activeCinematic === 'act2-to-3' && (
          <CinematicPlayer
            key="act2-to-3-cinematic"
            title="Transition · Vers le Mode Symbiose"
            subtitle="Acte II terminé · Entrée dans l'Acte III"
            slides={ACT2_TO_3_CINEMATIC}
            nextRoomAssets={getRoomAssetUrls(ROOM_CONFIGS.salle4, 'alert')}
            finalCtaLabel="ENTRER DANS L'ACTE III"
            isMuted={isMuted}
            onToggleMute={() => setIsMuted((m) => !m)}
            onComplete={() => handleCompleteCinematic('act2-to-3')}
          />
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <motion.main 
        className={`w-full relative ${
          level > 0 && level < 14 && lives > 0
            ? isViewingRoom25D
              ? 'flex-1 h-full p-0'
              : 'flex-1 pt-14 md:pt-[68px] pb-6'
            : 'pt-14 md:pt-16 pb-2 my-auto'
        }`}
        animate={isShaking && !prefersReducedMotion ? {
          x: [-5, 5, -3, 3, 0],
          transition: { duration: 0.3 }
        } : { x: 0 }}
      >
        <Suspense fallback={<LevelLoadingFallback />}>
        <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
          {level > 0 && lives === 0 && level !== 14 ? (
            <GameOver
              key="gameover"
              onRetry={startGame}
              onResumeLevel={!secondChanceUsed ? resumeFromLockout : undefined}
              onResumeAct={effectiveActCheckpoint ? resumeFromActCheckpoint : undefined}
              actCheckpoint={effectiveActCheckpoint}
              onGoHome={() => {
                if (persistProgress()) {
                  setHasSavedGame(true);
                  setSavedGameInfo(
                    buildSavedGameInfo({
                      level,
                      score,
                      elapsedSeconds: elapsedSecondsRef.current,
                      lives,
                      secondChanceUsed,
                      nickname,
                      actCheckpoint,
                    })
                  );
                }
                setIsActive(false);
                setLives(3);
                setSkipTitleSplash(true);
                setLevel(0);
              }}
              nickname={nickname}
              level={level}
              score={score}
              elapsedSeconds={elapsedSeconds}
              secondChanceUsed={secondChanceUsed}
            />
          ) : level === 0 ? (
            <Intro 
              key="intro" 
              onStart={startGame} 
              hasSavedGame={hasSavedGame} 
              savedGameInfo={savedGameInfo}
              onLoadGame={loadGame} 
              isMuted={isMuted}
              onToggleMute={() => setIsMuted(m => !m)}
              onBriefingOpenChange={setIsBriefingOpen}
              onSplashActiveChange={setIsTitleSplash}
              skipSplash={skipTitleSplash}
            />
          ) : visitingRoom !== null ? (
            <MissionRoom25D
              key={`visit-${visitingRoom}`}
              roomId={visitingRoom}
              currentLevel={ROOM_CONFIGS[visitingRoom].endLevel}
              roomDone={true}
              visitMode={true}
              levelAttemptKey={levelAttemptKey}
              collectedItems={collectedItems}
              usedItemIds={usedItemIds}
              onCollectItem={handleCollectItem}
              onUseItem={handleUseItem}
              onPuzzleScore={handleScoreUpdate}
              onPuzzleMistake={handleMistake}
              onPuzzleComplete={() => {}}
              onExitRoom={() => setVisitingRoom(null)}
              onReturnToActiveMission={() => setVisitingRoom(null)}
              isDevMode={isDevMode}
              isMuted={isMuted}
              isTabHidden={isTabHidden}
              nickname={nickname}
              finalEvaluation={finalEvaluation}
              finalImageUrl={finalImageUrl}
              finalLabWaterMl={finalLabWaterMl}
              onFinalizeLab={(evalData, imgUrl, labWaterMl) => {
                setFinalEvaluation(evalData);
                setFinalImageUrl(imgUrl);
                setFinalLabWaterMl(typeof labWaterMl === 'number' ? labWaterMl : null);
                if (!evalData) {
                  setDevWaterBonus(false);
                }
                saveFinalImageSafely(imgUrl);
              }}
            />
          ) : activeRoom && level >= 1 && level <= 13 ? (
            <MissionRoom25D
              key={`room-${activeRoom.id}`}
              roomId={activeRoom.id}
              currentLevel={level as PlayableLevel}
              roomDone={roomReadyToExit === activeRoom.id}
              levelAttemptKey={levelAttemptKey}
              collectedItems={collectedItems}
              usedItemIds={usedItemIds}
              roomScanCount={roomScanCounts[activeRoom.id] ?? 0}
              midActHealCueKey={midActHealCueKey}
              onCollectItem={handleCollectItem}
              onUseItem={handleUseItem}
              onRoomScan={(costPoints) => handleRoomScan(activeRoom.id, costPoints)}
              onPuzzleScore={handleScoreUpdate}
              onPuzzleMistake={handleMistake}
              onPuzzleComplete={(solved) => handleRoomPuzzleComplete(activeRoom.id, solved)}
              onExitRoom={() => handleRoomExit(activeRoom.id)}
              isDevMode={isDevMode}
              isMuted={isMuted}
              isTabHidden={isTabHidden}
              nickname={nickname}
              finalEvaluation={finalEvaluation}
              finalImageUrl={finalImageUrl}
              finalLabWaterMl={finalLabWaterMl}
              onFinalizeLab={(evalData, imgUrl, labWaterMl) => {
                setFinalEvaluation(evalData);
                setFinalImageUrl(imgUrl);
                setFinalLabWaterMl(typeof labWaterMl === 'number' ? labWaterMl : null);
                if (!evalData) {
                  setDevWaterBonus(false);
                }
                saveFinalImageSafely(imgUrl);
              }}
            />
          ) : level === 14 ? (
            <Outro 
              key="outro" 
              elapsedSeconds={elapsedSeconds} 
              score={score} 
              waterSaved={waterSaved}
              mistakeCount={mistakeCount}
              onRestart={startGame} 
              nickname={nickname}
              evaluation={finalEvaluation}
              imageUrl={finalImageUrl}
              labWaterMl={finalLabWaterMl}
              leaderboard={leaderboard}
              completedBonus={completedBonus}
              onCompleteBonus={(id) => setCompletedBonus((prev) => (prev.includes(id) ? prev : [...prev, id]))}
            />
          ) : null}
        </AnimatePresence>
        </Suspense>
      </motion.main>

      {/* Background moved to the top for z-index layering */}

      {!isViewingRoom25D &&
        (level === 0 && isTitleSplash ? (
          <motion.footer
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
          >
            <span
              onClick={handleFooterCreditClick}
              className="pointer-events-auto text-[11px] font-sans text-slate-400/60 hover:text-slate-200/85 px-3 py-1 rounded-md cursor-default select-none transition-colors"
            >
              Réalisé par la constellation Echo
            </span>
          </motion.footer>
        ) : (
          <motion.footer
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="w-full max-w-4xl mx-auto flex justify-center relative z-20 pt-2"
          >
            <span
              onClick={handleFooterCreditClick}
              className="text-[11px] font-sans text-slate-500/75 hover:text-slate-300/90 px-3 py-1.5 rounded-md cursor-default select-none transition-colors"
            >
              Réalisé par la constellation Echo
            </span>
          </motion.footer>
        ))}
    </div>
    </NaiaHintContext.Provider>
    </MotionConfig>
  );
}

const BACKGROUND_PARTICLES = Array.from({ length: 15 }, (_, i) => {
  const seed = (i * 37 + 13) % 100;
  const size = 2 + ((i * 7) % 4);
  const driftPx = Math.round(Math.sin(i) * 42);
  return {
    id: i,
    size,
    startX: `${seed}%`,
    driftPx,
    opacity: 0.12 + ((i * 3) % 3) * 0.08,
    duration: 14 + (i % 10),
    delay: (i * 1.9) % 20,
  };
});

// Optimized Act-Colored Static Bokeh Background Component (GPU-cached static bokeh, 0 backdrop-blur, pure CSS particles)
const Background = React.memo(({ level }: { level: number }) => {
  const prefersReducedMotion = useReducedMotion();
  const actBackdrop =
    level <= 3
      ? '/chapters/acte-1.webp'
      : level <= 10
      ? '/chapters/acte-2.webp'
      : '/chapters/acte-3.webp';

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-slate-950 select-none">
      {/* Static Act bokeh backdrop (never animates -> blurred texture cached once on GPU) */}
      <img
        src={actBackdrop}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center scale-105 blur-md opacity-[0.40] select-none"
      />

      {/* Balanced radial vignette: deep readable puzzle center + luminous Act color ambience in margins */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_58%_68%_at_50%_52%,rgba(2,6,23,0.82)_0%,rgba(2,6,23,0.58)_58%,rgba(2,6,23,0.34)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/65 via-transparent to-slate-950/75" />

      {/* Subtle floating ambient particles (pure CSS compositor, skipped if reducedMotion) */}
      {!prefersReducedMotion &&
        BACKGROUND_PARTICLES.map((p) => (
          <div
            key={p.id}
            className="absolute top-0 rounded-full bg-cyan-400/20 bg-ambient-particle"
            style={
              {
                width: `${p.size}px`,
                height: `${p.size}px`,
                left: p.startX,
                '--bg-drift-x': `${p.driftPx}px`,
                '--bg-particle-opacity': p.opacity,
                animationDuration: `${p.duration}s`,
                animationDelay: `-${p.delay.toFixed(1)}s`,
              } as React.CSSProperties
            }
          />
        ))}
    </div>
  );
});

