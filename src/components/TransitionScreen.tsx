import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Play,
  ChevronRight,
  Star,
  ArrowUpRight,
  Heart,
  Clock,
  CheckCircle2,
  ShieldCheck,
  BookmarkCheck,
  FastForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import NaiaDialogue, { NaiaAvatar } from './NaiaDialogue';
import Act2AnimatedScene from './Act2AnimatedScene';
import Act3AnimatedScene from './Act3AnimatedScene';
import ActionButton from './ActionButton';
import { getLevelIcon } from './levelIcons';
import { LEVEL_NAMES, MAX_LIVES, formatMissionClock, getActForLevel } from '../constants';
import type { LifeRestoreKind } from '../utils/checkpointRules';
import { soundManager } from '../utils/soundManager';
import { EASE_OUT_EXPO, EASE_IN_OUT, SPRING_SNAPPY } from '../utils/motion';

const FACT_REVEAL_START_DELAY_MS = 320;
const ATTACH_TO_PREV = new Set([':', ';', '!', '?', '»', '%']);

function tokenizeFrenchWords(text: string): string[] {
  const raw = text.trim().split(/\s+/);
  const tokens: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const part = raw[i];
    if (tokens.length > 0 && (ATTACH_TO_PREV.has(part) || tokens[tokens.length - 1] === '«')) {
      tokens[tokens.length - 1] = `${tokens[tokens.length - 1]}\u00A0${part}`;
    } else {
      tokens.push(part);
    }
  }
  return tokens;
}

function buildFactRevealSchedule(text: string) {
  const tokens = tokenizeFrenchWords(text);
  let cursorSec = FACT_REVEAL_START_DELAY_MS / 1000;
  const items = tokens.map((word) => {
    const delay = cursorSec;
    const cleanLen = word.replace(/[^a-zA-ZÀ-ÿ0-9]/g, '').length;
    // Rythme organique : mots courts enchaînés naturellement, mots longs plus posés
    let stepMs = 52 + Math.min(cleanLen, 10) * 11;
    // Micro-respiration naturelle sur la ponctuation
    if (/[.!?…][»")]?$/.test(word)) {
      stepMs += 260;
    } else if (/[,;:][»")]?$/.test(word)) {
      stepMs += 140;
    }
    cursorSec += stepMs / 1000;
    return { word, delay };
  });
  const totalMs = Math.round((cursorSec + 0.24) * 1000);
  return { items, totalMs };
}

/**
 * Emplacements prêts pour de futures vidéos d'interlude d'acte plein écran (16:9).
 * Les illustrations locales servent automatiquement de décor (et de `poster` vidéo).
 * Pour activer une vidéo, déposez le fichier dans `public/` et renseignez `videoUrl`, ex. `'/acte-2.mp4'`.
 */
export const ACT_INTERLUDE_MEDIA: Record<2 | 3, { videoUrl: string | null; imageUrl: string }> = {
  2: { videoUrl: null, imageUrl: '/chapters/acte-2.jpg' },
  3: { videoUrl: null, imageUrl: '/chapters/acte-3.jpg' },
};

interface ActInterludeConfig {
  statusPill: string;
  statusPct: number;
  rangeLabel: string;
  naiaMessage: ReactNode;
  ctaLabel: string;
}

const ACT_INTERLUDES: Record<2 | 3, ActInterludeConfig> = {
  2: {
    statusPill: 'Réseau stabilisé · 16 %',
    statusPct: 16,
    rangeLabel: 'Niveaux 4 à 10',
    naiaMessage: (
      <>
        L'urgence immédiate est contenue : vannes régulées et fuite souterraine localisée. Mais{' '}
        <strong className="text-rose-300 font-mono">HYDRA</strong> continue d'absorber eau et électricité à l'échelle de ses datacenters. Dans cet acte, nous allons repenser son{' '}
        <strong className="text-cyan-300">architecture</strong>, ses modèles et imposer des{' '}
        <strong className="text-emerald-300">règles durables</strong>.
      </>
    ),
    ctaLabel: "ENTRER DANS L'ACTE II",
  },
  3: {
    statusPill: 'Charte ratifiée · 71 %',
    statusPct: 71,
    rangeLabel: 'Niveaux 11 à 13 · Labo en temps libre',
    naiaMessage: (
      <>
        La charte municipale est ratifiée : <strong className="text-rose-300 font-mono">HYDRA</strong> est désormais encadrée et{' '}
        <strong className="text-emerald-300 font-mono">71 %</strong> du réseau est stabilisé. Dernière étape : faire basculer l'IA en{' '}
        <strong className="text-cyan-300">mode Symbiose</strong> pour piloter l'eau intelligemment, équilibrer la ville et concevoir votre propre solution.
      </>
    ),
    ctaLabel: "ENTRER DANS L'ACTE III",
  },
};

interface TransitionScreenProps {
  level: number;
  fact?: string;
  onTransitionComplete: () => void;
  score: number;
  pointsGained: number;
  elapsedSeconds: number;
  lifeRestoreKind?: LifeRestoreKind;
  isMuted?: boolean;
  onToggleMute?: () => void;
  skipReadDelay?: boolean;
  key?: string;
}

export default function TransitionScreen({
  level,
  fact,
  onTransitionComplete,
  score,
  pointsGained,
  elapsedSeconds,
  lifeRestoreKind = 'none',
  isMuted = false,
  onToggleMute,
  skipReadDelay = false,
}: TransitionScreenProps) {
  const [displayScore, setDisplayScore] = useState(Math.max(0, score - pointsGained));
  const [videoFailed, setVideoFailed] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const currentAct = getActForLevel(level);
  const isActInterlude = Boolean(
    currentAct && level === currentAct.startLevel && (currentAct.id === 2 || currentAct.id === 3)
  );
  const actId = isActInterlude ? (currentAct!.id as 2 | 3) : null;
  const actConfig = actId ? ACT_INTERLUDES[actId] : null;
  const actMedia = actId ? ACT_INTERLUDE_MEDIA[actId] : null;
  const showActVideo = Boolean(actMedia?.videoUrl) && !videoFailed;
  const LevelIcon = getLevelIcon(level);
  const stageTwoDelay = prefersReducedMotion ? 0 : 0.48;
  const factSchedule = useMemo(
    () => (fact ? buildFactRevealSchedule(fact) : { items: [], totalMs: 0 }),
    [fact]
  );
  const shouldRevealFact = Boolean(
    !isActInterlude && factSchedule.items.length > 0 && !prefersReducedMotion && !skipReadDelay
  );
  const [isContinueReady, setIsContinueReady] = useState(() => !shouldRevealFact);

  useEffect(() => {
    if (!shouldRevealFact) {
      setIsContinueReady(true);
      return;
    }

    setIsContinueReady(false);

    const doneTimer = setTimeout(() => {
      setIsContinueReady(true);
    }, factSchedule.totalMs);

    return () => clearTimeout(doneTimer);
  }, [shouldRevealFact, factSchedule.totalMs, level]);

  const isRevealingFact = shouldRevealFact && !isContinueReady;

  useEffect(() => {
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, []);

  useEffect(() => {
    if (lifeRestoreKind === 'none') return;
    const timer = setTimeout(() => {
      soundManager.playHeartRestore();
    }, 350);
    return () => clearTimeout(timer);
  }, [lifeRestoreKind]);

  useEffect(() => {
    if (pointsGained <= 0) {
      setDisplayScore(score);
      return;
    }

    const duration = 900;
    const start = Math.max(0, score - pointsGained);
    const end = score;
    const startTime = performance.now();
    let rafId = 0;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.floor(start + (end - start) * easedProgress));
      if (progress < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [score, pointsGained]);

  const formattedTime = formatMissionClock(elapsedSeconds);

  // Full-Bleed 2-Stage Cinematic Chapter Interlude (Acte II before N4, Acte III before N11)
  if (isActInterlude && currentAct && actConfig && actMedia) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.28, ease: EASE_OUT_EXPO } }}
        exit={{ opacity: 0, transition: { duration: 0.22, ease: EASE_IN_OUT } }}
        className="fixed inset-0 z-[120] bg-slate-950 overflow-y-auto font-sans"
      >
        {/* Full-Bleed Edge-to-Edge Backdrop */}
        <div className="fixed inset-0 pointer-events-none select-none overflow-hidden">
          {showActVideo ? (
            <video
              src={actMedia.videoUrl ?? undefined}
              poster={actMedia.imageUrl}
              autoPlay
              playsInline
              controls
              onError={() => setVideoFailed(true)}
              className="w-full h-full object-cover bg-black pointer-events-auto"
            >
              Votre navigateur ne supporte pas la lecture vidéo intégrée.
            </video>
          ) : actMedia.imageUrl === '/chapters/acte-2.jpg' ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
              className="w-full h-full"
            >
              <Act2AnimatedScene
                imageUrl={actMedia.imageUrl}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            </motion.div>
          ) : actMedia.imageUrl === '/chapters/acte-3.jpg' ? (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
              className="w-full h-full"
            >
              <Act3AnimatedScene
                imageUrl={actMedia.imageUrl}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            </motion.div>
          ) : (
            <motion.img
              src={actMedia.imageUrl}
              alt={currentAct.title}
              initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
              className="w-full h-full object-cover object-center"
            />
          )}

          {/* Subtle corner vignettes for crisp corner HUD contrast */}
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-transparent" />
          <div className="absolute top-0 left-0 w-[480px] max-w-[75vw] h-40 bg-[radial-gradient(ellipse_at_top_left,rgba(2,6,23,0.82)_0%,rgba(2,6,23,0.42)_48%,transparent_76%)]" />
          <div className="absolute top-0 right-0 w-[520px] max-w-[75vw] h-36 bg-[radial-gradient(ellipse_at_top_right,rgba(2,6,23,0.78)_0%,rgba(2,6,23,0.35)_46%,transparent_74%)]" />

          {/* Stage 2 Sleek Bottom Scrim */}
          <motion.div
            initial={{ opacity: 0.45 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: stageTwoDelay, ease: EASE_OUT_EXPO }}
            className="absolute inset-x-0 bottom-0 h-[28%] sm:h-[30%] bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-transparent"
          />
        </div>

        {/* Foreground Diegetic Layer */}
        <div className="relative z-10 min-h-full w-full flex flex-col justify-between px-4 sm:px-6 lg:px-7 pt-3.5 sm:pt-4 pb-3.5 sm:pb-4">
          {/* Corner-Anchored Top Diegetic HUD Strip */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            className="w-full flex flex-wrap items-start justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                <span>{currentAct.label}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300/85 font-normal tracking-wider normal-case">{actConfig.rangeLabel}</span>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 text-cyan-300/90 font-semibold tracking-wider normal-case">
                  <BookmarkCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  Point de contrôle
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                {currentAct.title}
              </h2>
            </div>

            <div className="ml-auto">
              <div className="flex flex-wrap items-center gap-1.5 min-h-9 font-mono text-[11px] sm:text-xs bg-slate-950/78 backdrop-blur-md border border-white/10 rounded-full p-1 pl-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold tabular-nums whitespace-nowrap">
                  {actId === 3 ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span>{actConfig.statusPill}</span>
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-flex w-9 h-1.5 rounded-full bg-white/10 overflow-hidden ml-0.5 shrink-0"
                  >
                    <span
                      style={{ width: `${actConfig.statusPct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 shadow-[0_0_6px_rgba(52,211,153,0.5)]"
                    />
                  </span>
                </span>
                <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 text-white font-bold tabular-nums px-1 whitespace-nowrap">
                  <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400 shrink-0" />
                  {displayScore}
                  {pointsGained > 0 && <span className="text-emerald-400 ml-0.5">(+{pointsGained})</span>}
                </span>
                <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 font-bold tabular-nums text-cyan-300 px-1 whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  {formattedTime}
                </span>
                {lifeRestoreKind !== 'none' && (
                  <>
                    <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                    <span className="inline-flex items-center gap-1 text-rose-300 font-bold px-1 whitespace-nowrap">
                      <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
                      {lifeRestoreKind === 'full' ? `${MAX_LIVES}/${MAX_LIVES} vies` : '+1 vie'}
                    </span>
                  </>
                )}
                {showActVideo && (
                  <>
                    <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={onTransitionComplete}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-slate-300 hover:text-emerald-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <span>Passer</span>
                      <FastForward className="w-3 h-3" />
                    </button>
                  </>
                )}
                {onToggleMute && (
                  <>
                    <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                      title={isMuted ? 'Activer le son' : 'Couper le son'}
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                        isMuted
                          ? 'text-rose-400 hover:bg-white/[0.07] hover:text-rose-300'
                          : 'text-cyan-300 hover:bg-white/[0.07] hover:text-cyan-200'
                      }`}
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>

          {/* Unobstructed Center Breathing Room */}
          <div className="flex-1 min-h-[150px] sm:min-h-[200px]" aria-hidden="true" />

          {/* Stage 2: Unified Tactical Command Deck */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.46, delay: stageTwoDelay, ease: EASE_OUT_EXPO }}
            className="w-full max-w-6xl mx-auto"
          >
            <NaiaDialogue
              variant="deck"
              hideHintButton
              emotion="happy"
              message={actConfig.naiaMessage}
              deckActionSlot={
                <>
                  <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] font-mono text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span>Chrono en pause</span>
                    </span>
                    <span className="text-emerald-300/90 font-semibold tabular-nums">
                      Niveau {level}/13
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onTransitionComplete}
                    className="group relative w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-[13px] uppercase tracking-[0.1em] text-white bg-gradient-to-r from-emerald-600/95 via-teal-600/95 to-cyan-600/95 hover:from-emerald-500 hover:via-teal-500 hover:to-cyan-500 border border-emerald-300/45 hover:border-emerald-200/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_0_20px_rgba(16,185,129,0.28),0_8px_20px_rgba(0,0,0,0.45)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.44),0_0_28px_rgba(20,184,166,0.42),0_8px_22px_rgba(0,0,0,0.5)] transition-all duration-200 active:scale-[0.985] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-emerald-100 shrink-0" />
                    <span>{actConfig.ctaLabel}</span>
                    <ChevronRight className="w-4 h-4 text-emerald-100 transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
                  </button>
                </>
              }
              deckFooterSlot={
                fact ? (
                  <p className="text-[11px] sm:text-xs text-slate-300/90 leading-snug">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400 mr-2">
                      Le saviez-vous ?
                    </span>
                    {fact}
                  </p>
                ) : undefined
              }
            />
          </motion.div>
        </div>
      </motion.div>
    );
  }

  // Crisp Intra-Act Transition with gentle reading-pace cue on the CTA when a fact memo is shown
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.24, ease: 'easeOut' } }}
      exit={{ opacity: 0, transition: { duration: 0.2, ease: EASE_IN_OUT } }}
      className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-md overflow-y-auto flex items-center justify-center p-4 font-sans"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.955, y: 16 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.34, ease: EASE_OUT_EXPO },
        }}
        exit={{
          opacity: 0,
          scale: 0.97,
          y: -8,
          transition: { duration: 0.18, ease: EASE_IN_OUT },
        }}
        className="max-w-xl w-full bg-slate-900/88 backdrop-blur-xl border border-white/10 p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_24px_48px_rgba(0,0,0,0.55)] relative overflow-hidden flex flex-col items-center gap-4 sm:gap-5 my-auto"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-cyan-500/35 to-transparent" />

        {/* Compact Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04, ease: EASE_OUT_EXPO }}
          className="flex flex-col items-center text-center gap-2.5"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...SPRING_SNAPPY, delay: 0.06 }}
            className="p-3 bg-slate-950/85 border border-emerald-500/30 rounded-2xl shadow-lg"
          >
            <LevelIcon className="w-7 h-7 text-emerald-400" />
          </motion.div>

          <div className="space-y-1">
            {currentAct && (
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300/85">
                {currentAct.label} · {currentAct.title}
              </div>
            )}
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight font-sans">
              Niveau <span className="text-cyan-300">{level}</span>
              <span className="text-base sm:text-lg text-slate-500 font-semibold ml-1.5">/ 13</span>
            </h2>
            {LEVEL_NAMES[level] && (
              <p className="text-xs sm:text-sm font-medium text-slate-300">
                {LEVEL_NAMES[level]}
              </p>
            )}
          </div>

          {lifeRestoreKind !== 'none' && (
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...SPRING_SNAPPY, delay: 0.16 }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-950/60 border border-rose-400/45 text-rose-200 text-xs font-mono font-bold"
            >
              <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
              <span>
                {lifeRestoreKind === 'full'
                  ? `Vies rétablies (${MAX_LIVES}/${MAX_LIVES}) · Niveau ${level}`
                  : `+1 vie restaurée · Palier niveau ${level}`}
              </span>
            </motion.div>
          )}
        </motion.div>

        {/* Clean Stats Row */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-2 gap-3 w-full"
        >
          <div className="bg-slate-950/65 border border-white/10 p-3.5 rounded-2xl flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest font-bold mb-1">
              Score total
            </span>
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              <span className="text-2xl font-mono font-black text-white tabular-nums">{displayScore}</span>
            </div>
            {pointsGained > 0 && (
              <div className="mt-1 inline-flex items-center gap-0.5 text-emerald-400 font-mono font-bold text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                <ArrowUpRight className="w-3 h-3" />
                <span>+{pointsGained} pts</span>
              </div>
            )}
          </div>

          <div className="bg-slate-950/65 border border-white/10 p-3.5 rounded-2xl flex flex-col items-center justify-center">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest font-bold mb-1">
              Chrono mission
            </span>
            <span className="text-2xl font-mono font-black tabular-nums text-cyan-400">
              {formattedTime}
            </span>
            <span className="mt-1 text-[10px] font-mono text-slate-500 uppercase tracking-wider">
              {level === 13 ? 'Lab en temps libre' : 'Chrono en pause'}
            </span>
          </div>
        </motion.div>

        {/* NAÏA Fact Memo (progressive word-by-word reveal draws attention directly to the text) */}
        {fact && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.14, ease: EASE_OUT_EXPO }}
            className={`w-full p-4 bg-slate-950/60 border rounded-2xl text-left transition-all duration-500 ${
              isRevealingFact
                ? 'border-emerald-400/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_24px_rgba(16,185,129,0.12)]'
                : 'border-emerald-500/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
            }`}
          >
            <div className="flex items-start gap-3">
              <NaiaAvatar emotion="happy" size="sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-mono font-bold rounded uppercase tracking-wider">
                    Le saviez-vous ?
                  </span>
                </div>
                <p className="text-slate-100 text-xs sm:text-sm leading-relaxed" aria-label={fact}>
                  {shouldRevealFact
                    ? factSchedule.items.map((item, idx) => (
                        <span key={`${level}-${idx}`}>
                          <motion.span
                            aria-hidden="true"
                            initial={{ opacity: 0, y: 3, filter: 'blur(2px)' }}
                            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                            transition={{
                              duration: 0.38,
                              delay: item.delay,
                              ease: EASE_OUT_EXPO,
                            }}
                            className="inline-block"
                          >
                            {item.word}
                          </motion.span>
                          {idx < factSchedule.items.length - 1 ? ' ' : ''}
                        </span>
                      ))
                    : fact}
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Continue CTA — stays discreet while the memo reveals, unlocks once all text is displayed */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.18, ease: EASE_OUT_EXPO }}
          className="w-full"
        >
          <ActionButton
            variant="primary"
            size="md"
            fullWidth
            disabled={!isContinueReady}
            onClick={onTransitionComplete}
            className="transition-all duration-300"
          >
            <span>CONTINUER · NIVEAU {level}</span>
            <ChevronRight className="w-4 h-4" />
          </ActionButton>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
