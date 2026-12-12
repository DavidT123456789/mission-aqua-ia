import { motion } from 'motion/react';
import {
  RotateCcw,
  HeartCrack,
  Heart,
  Home,
  Layers,
  Star,
  Zap,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  LEVEL_NAMES,
  TOTAL_PLAYABLE_LEVELS,
  formatMissionClock,
  LOCKOUT_RESTORE_LIVES,
  getActForLevel,
  formatActRoman,
  type ActCheckpoint,
} from '../constants';
import ActionButton from '../components/ActionButton';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';

interface GameOverProps {
  onRetry: (name: string) => void;
  onResumeLevel?: () => void;
  onResumeAct?: () => void;
  onGoHome: () => void;
  nickname: string;
  level: number;
  score: number;
  elapsedSeconds: number;
  secondChanceUsed?: boolean;
  actCheckpoint?: ActCheckpoint | null;
  key?: string;
}

export default function GameOver({
  onRetry,
  onResumeLevel,
  onResumeAct,
  onGoHome,
  nickname,
  level,
  score,
  elapsedSeconds,
  secondChanceUsed = false,
  actCheckpoint = null,
}: GameOverProps) {
  const rawName = nickname.trim();
  const isAnonymous = !rawName || rawName.toLowerCase() === 'agent anonyme';
  const displayAgent = isAnonymous
    ? 'Agent'
    : /^agent\b/i.test(rawName)
    ? rawName
    : `Agent ${rawName}`;
  const levelName = LEVEL_NAMES[level] || `Mission ${level}`;
  const canUseSecondChance = !secondChanceUsed && Boolean(onResumeLevel);
  const canResumeAct =
    !canUseSecondChance &&
    Boolean(onResumeAct) &&
    Boolean(actCheckpoint) &&
    (actCheckpoint?.actId ?? 1) > 1;
  const checkpointAct = canResumeAct && actCheckpoint ? getActForLevel(actCheckpoint.level) : undefined;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.24, ease: EASE_OUT_EXPO } }}
      exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_IN_OUT } }}
      className="w-full"
    >
      {/* Full-Bleed Crisis Game Over Backdrop (moody crimson-slate scrim) */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden">
        <img
          src="/chapters/gameover.webp"
          alt=""
          aria-hidden="true"
          decoding="async"
          fetchPriority="high"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-slate-950/42" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.22)_0%,rgba(69,10,10,0.38)_65%,rgba(2,6,23,0.85)_100%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-950/85 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/90 to-transparent" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.28, ease: EASE_OUT_EXPO },
        }}
        className="relative z-10 overflow-hidden bg-slate-950/80 backdrop-blur-xl border border-red-500/35 p-5 sm:p-8 rounded-2xl max-w-[520px] w-full mx-auto text-center shadow-[inset_0_1px_0_rgba(248,113,113,0.12),0_24px_56px_rgba(0,0,0,0.72)]"
      >
        {/* Subtle atmospheric top accent */}
        <div
          className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-red-400/55 to-transparent"
          aria-hidden="true"
        />

      <div className="relative z-10 flex flex-col items-center">
        {/* Emblem */}
        <div className="mb-4">
          <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-b from-red-500/15 to-red-950/50 border border-red-500/30 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_24px_rgba(239,68,68,0.18)]">
            <HeartCrack className="w-8 h-8 text-red-400" strokeWidth={1.75} />
          </div>
        </div>

        {/* Title */}
        <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-red-400/80 mb-1">
          {canUseSecondChance ? 'Alerte pare-feu HYDRA' : 'Session verrouillée'}
        </p>
        <h1 className="font-mono text-2xl sm:text-[28px] font-bold text-white mb-3 uppercase tracking-[0.12em] leading-tight">
          {canUseSecondChance ? (
            <>
              SECONDE <span className="text-red-400">CHANCE</span>
            </>
          ) : (
            <>
              MISSION <span className="text-red-400">INTERROMPUE</span>
            </>
          )}
        </h1>

        {/* Narrative & Conditions */}
        {canUseSecondChance ? (
          <>
            <p className="text-slate-300 text-sm sm:text-[15px] leading-relaxed max-w-[42ch] mb-5 font-sans">
              {isAnonymous ? (
                <>Vous n'avez plus de vies.</>
              ) : (
                <>
                  <span className="text-white font-semibold">{displayAgent}</span>, vous n'avez plus de vies.
                </>
              )}{' '}
              NAÏA peut forcer le système <strong className="text-white">une seule fois sur toute la mission</strong> pour relancer le niveau {level}. Notez bien vos réponses dans votre cahier avant de valider !
            </p>

            <div className="w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-y border-white/10 py-3 mb-6 text-xs sm:text-[13px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {LOCKOUT_RESTORE_LIVES}/3 vies
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                {formatMissionClock(elapsedSeconds)}
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Joker unique
              </span>
            </div>
          </>
        ) : (
          <>
            <p className="text-slate-300 text-sm sm:text-[15px] mb-5 font-sans leading-relaxed max-w-[44ch]">
              {canResumeAct && checkpointAct ? (
                <>
                  {!isAnonymous && (
                    <>
                      <span className="text-white font-semibold">{displayAgent}</span>,{' '}
                    </>
                  )}
                  {isAnonymous ? 'Vous' : 'vous'} avez épuisé vos vies et votre seconde chance. NAÏA restaure votre point de contrôle au début de l&apos;Acte {formatActRoman(checkpointAct.id)} : appuyez-vous sur les réponses notées dans votre cahier pour remonter rapidement !
                </>
              ) : (
                <>
                  {!isAnonymous && (
                    <>
                      <span className="text-white font-semibold">{displayAgent}</span>,{' '}
                    </>
                  )}
                  {isAnonymous ? 'Vous' : 'vous'} avez épuisé vos vies et votre seconde chance. Relancez la mission et notez vos réponses dans votre cahier au fil des niveaux !
                </>
              )}
            </p>

            {/* Clean Hairline Stats Row — Zero Nested Sub-Boxes */}
            <div className={`grid grid-cols-2 divide-x divide-white/10 border-y border-white/10 py-3.5 w-full ${canResumeAct ? 'mb-3.5' : 'mb-6'}`}>
              <div className="px-3 flex flex-col items-center gap-1">
                <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  Niveau atteint
                </span>
                <span className="font-mono font-bold text-white text-lg sm:text-xl tabular-nums leading-tight">
                  {level}
                  <span className="text-slate-500 text-sm font-semibold">/{TOTAL_PLAYABLE_LEVELS}</span>
                </span>
                <span className="text-xs text-slate-400 truncate max-w-full">{levelName}</span>
              </div>

              <div className="px-3 flex flex-col items-center gap-1">
                <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  Score cumulé
                </span>
                <span className="font-mono font-bold text-yellow-400 text-lg sm:text-xl tabular-nums leading-tight">
                  {score}
                  <span className="ml-1 text-sm font-semibold text-yellow-400/80">pts</span>
                </span>
                <span className="text-xs text-slate-400 truncate max-w-full">{displayAgent}</span>
              </div>
            </div>

            {canResumeAct && actCheckpoint && checkpointAct && (
              <div className="w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-white/10 pb-3.5 mb-6 text-xs sm:text-[13px] font-mono">
                <span className="inline-flex items-center gap-1.5 text-cyan-300">
                  <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  {formatMissionClock(actCheckpoint.elapsedSeconds)}
                </span>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  3/3 vies
                </span>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 text-yellow-300">
                  <Star className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  {actCheckpoint.score} pts
                </span>
              </div>
            )}
          </>
        )}

        {/* Actions */}
        {canUseSecondChance && onResumeLevel ? (
          <div className="w-full flex flex-col gap-3">
            <ActionButton
              variant="primary"
              size="md"
              fullWidth
              onClick={onResumeLevel}
              className="whitespace-nowrap"
            >
              <Zap className="w-4 h-4" />
              <span>REPRENDRE AU NIVEAU {level}</span>
            </ActionButton>
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-1">
              <button
                type="button"
                onClick={() => onRetry(nickname)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Recommencer (Niv. 1)</span>
              </button>
              <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Retour à l'accueil</span>
              </button>
            </div>
          </div>
        ) : canResumeAct && onResumeAct && actCheckpoint && checkpointAct ? (
          <div className="w-full flex flex-col gap-3">
            <ActionButton
              variant="primary"
              size="md"
              fullWidth
              onClick={onResumeAct}
              className="whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                REPRENDRE À L&apos;{checkpointAct.label} (NIV. {actCheckpoint.level})
              </span>
            </ActionButton>
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-1">
              <button
                type="button"
                onClick={() => onRetry(nickname)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Recommencer (Niv. 1)</span>
              </button>
              <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Retour à l'accueil</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full flex flex-col gap-3">
            <ActionButton
              variant="danger"
              size="md"
              fullWidth
              onClick={() => onRetry(nickname)}
              className="whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>RELANCER LA SIMULATION</span>
            </ActionButton>
            <div className="flex items-center justify-center pt-1">
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Retour à l'accueil</span>
              </button>
            </div>
          </div>
        )}
      </div>
      </motion.div>
    </motion.div>
  );
}
