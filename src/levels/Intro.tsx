import { useState, useEffect, type FormEvent } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Play, RotateCcw, Trash2, Trophy } from 'lucide-react';
import NaiaDialogue from '../components/NaiaDialogue';
import CinematicPlayer from '../v2/components/CinematicPlayer';
import ParallaxBackdrop25D from '../v2/components/ParallaxBackdrop25D';
import type { ParallaxLayer } from '../v2/types';
import { PROLOGUE_CINEMATIC } from '../v2/data/act1Data';
import { LEVEL_NAMES } from '../constants';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';

const TITLE_PARALLAX_LAYERS: ParallaxLayer[] = [
  { id: 'title-far', src: '/v2/title/title-far.webp', depth: 0.35, scale: 1.05 },
  { id: 'title-mid', src: '/v2/title/title-mid.webp', depth: 1.25, scale: 1.08 },
];

let hasPlayedAppIntro = false;

export default function Intro({ onStart, hasSavedGame, savedGameInfo, onLoadGame, onClearSave, isMuted, onToggleMute, onBriefingOpenChange }: { 
  onStart: (name: string) => void; 
  hasSavedGame?: boolean;
  savedGameInfo?: {
    level: number;
    score: number;
    elapsedSeconds: number;
    nickname?: string;
    isLockedOut?: boolean;
    isActCheckpointOver?: boolean;
    actCheckpointLabel?: string;
    actCheckpointLevel?: number;
    actCheckpointScore?: number;
  } | null;
  onLoadGame?: () => void;
  onClearSave?: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onBriefingOpenChange?: (open: boolean) => void;
  key?: string 
}) {
  const prefersReducedMotion = useReducedMotion();
  const [isInitialLaunch] = useState(() => !hasPlayedAppIntro);
  const [name, setName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showNewGameForm, setShowNewGameForm] = useState(false);
  const [briefingAgentName, setBriefingAgentName] = useState<string | null>(null);
  const [heroFallback, setHeroFallback] = useState(false);

  useEffect(() => {
    hasPlayedAppIntro = true;
    const preloadImg = new Image();
    preloadImg.src = PROLOGUE_CINEMATIC[0]?.imageUrl || '/chapters/acte-1.jpg';
  }, []);

  useEffect(() => {
    onBriefingOpenChange?.(briefingAgentName !== null);
    return () => onBriefingOpenChange?.(false);
  }, [briefingAgentName, onBriefingOpenChange]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  useEffect(() => {
    if (!hasSavedGame) {
      setConfirmClear(false);
      setShowNewGameForm(false);
    }
  }, [hasSavedGame]);

  const isFinished = savedGameInfo?.level === 14;
  const savedAgentLabel = savedGameInfo?.nickname
    ? savedGameInfo.nickname.toLowerCase().startsWith('agent')
      ? savedGameInfo.nickname
      : `Agent ${savedGameInfo.nickname}`
    : 'Partie en cours';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setBriefingAgentName(name.trim() || 'Agent Anonyme');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence mode="wait">
      {briefingAgentName !== null ? (
        <CinematicPlayer
          key="prologue-cinematic"
          title="Prologue · Alerte sur le Bassin"
          subtitle={`Briefing — ${briefingAgentName}`}
          slides={PROLOGUE_CINEMATIC}
          finalCtaLabel="ENTRER DANS LA STATION"
          isMuted={isMuted}
          onToggleMute={onToggleMute}
          onBack={() => setBriefingAgentName(null)}
          onComplete={() => onStart(briefingAgentName)}
        />
      ) : (
        <motion.div
          key="welcome"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.25, ease: EASE_OUT_EXPO } }}
          exit={{ opacity: 0, transition: { duration: 0.16, ease: EASE_IN_OUT } }}
          className="w-full"
        >
          {/* Full-Bleed Multi-Plane 2.5D Command-Room Backdrop (0 backdrop-blur, light center scrim so skyline & HYDRA shine) */}
          <ParallaxBackdrop25D
            layers={TITLE_PARALLAX_LAYERS}
            fallbackSrc={heroFallback ? '/chapters/intro.jpg' : '/v2/title-hero.jpg'}
            onFallbackError={() => setHeroFallback(true)}
            maxShiftX={18}
            maxShiftY={10}
            betweenLayerIndex={0}
            betweenLayersSlot={
              !prefersReducedMotion ? (
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                  <div className="absolute right-[16%] top-[43%] w-56 h-36 rounded-full bg-rose-500/20 blur-3xl animate-pulse" />
                  <div
                    style={{ animationDelay: '0s', animationDuration: '4.6s' }}
                    className="absolute right-[29%] top-[24%] w-24 h-24 rounded-full bg-[radial-gradient(circle,rgba(241,245,249,0.22)_0%,transparent_72%)] blur-xl animate-steam-rise"
                  />
                  <div
                    style={{ animationDelay: '1.8s', animationDuration: '5.2s' }}
                    className="absolute right-[18%] top-[21%] w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(241,245,249,0.2)_0%,transparent_72%)] blur-xl animate-steam-rise"
                  />
                </div>
              ) : null
            }
            className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
          >
            <div className="absolute inset-0 bg-slate-950/24" />
            <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-slate-950/80 via-slate-950/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent" />
          </ParallaxBackdrop25D>

          {/* Open 3-Band Cinematic Title Screen (Zero Box-in-Box, Matching Actes I-III) */}
          <div className="relative z-10 min-h-[calc(100dvh-8.75rem)] flex flex-col justify-between max-w-5xl w-full mx-auto px-1 sm:px-4 font-sans">
            {/* Upper-Center Floating Hero (Zero Box, lifted into upper ceiling space) */}
            <div className="-mt-2 sm:-mt-1 pt-0 sm:pt-1.5 text-center space-y-1.5">
              <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.92)]">
                <motion.span
                  initial={
                    prefersReducedMotion
                      ? false
                      : {
                          opacity: 0,
                          y: isInitialLaunch ? 8 : 4,
                        }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: isInitialLaunch ? 0.48 : 0.24,
                    delay: isInitialLaunch ? 0.12 : 0.04,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="block font-mono text-xs sm:text-[13px] font-bold uppercase tracking-[0.34em] text-cyan-300 mb-1.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                >
                  MISSION
                </motion.span>
                <motion.span
                  initial={
                    prefersReducedMotion
                      ? false
                      : {
                          opacity: 0,
                          y: isInitialLaunch ? 12 : 6,
                        }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: isInitialLaunch ? 0.54 : 0.26,
                    delay: isInitialLaunch ? 0.2 : 0.07,
                    ease: EASE_OUT_EXPO,
                  }}
                  className="inline-block"
                >
                  AQUA <span className="text-emerald-400">IA</span>
                </motion.span>
              </h1>
              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: isInitialLaunch ? 8 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: isInitialLaunch ? 0.46 : 0.24,
                  delay: isInitialLaunch ? 0.28 : 0.1,
                  ease: EASE_OUT_EXPO,
                }}
                className="text-xs sm:text-sm font-medium text-slate-200/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
              >
                Escape game · <span className="font-mono text-white">3 actes</span> ·{' '}
                <span className="font-mono text-white">13 niveaux</span>
              </motion.p>
            </div>

            {/* Open Panoramic Breathing Room */}
            <div className="flex-1 min-h-[64px] sm:min-h-[120px]" aria-hidden="true" />

            {/* Bottom Unified Command Deck (Single Panel, Zero Nested Boxes) */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: isInitialLaunch ? 16 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: isInitialLaunch ? 0.52 : 0.28,
                delay: isInitialLaunch ? 0.34 : 0.12,
                ease: EASE_OUT_EXPO,
              }}
              className="w-full space-y-2.5"
            >
              <NaiaDialogue
                variant="deck"
                hideHintButton
                emotion="alert"
                typingDelayMs={isInitialLaunch && !prefersReducedMotion ? 420 : 0}
                message={
                  <>
                    Agent, situation critique. Le réseau central{' '}
                    <strong className="text-rose-300 font-mono">HYDRA</strong> assèche les réserves d'eau de la ville pour refroidir ses serveurs : infiltrez ses systèmes et coupez la surchauffe avant la pénurie. On compte sur vous !
                  </>
                }
                deckActionSlot={
                  hasSavedGame && !showNewGameForm ? (
                    <div className="space-y-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                          {isFinished
                            ? 'Dossier final prêt'
                            : savedGameInfo?.isActCheckpointOver
                            ? 'Point de contrôle disponible'
                            : savedGameInfo?.isLockedOut
                            ? 'Seconde chance disponible'
                            : savedAgentLabel}
                        </div>
                        {savedGameInfo && (
                          <div className="text-[13px] font-bold text-white truncate">
                            {isFinished
                              ? `${savedGameInfo.nickname ? `${savedGameInfo.nickname} · ` : ''}${savedGameInfo.score} pts`
                              : savedGameInfo.isActCheckpointOver && savedGameInfo.actCheckpointLevel
                              ? `${savedGameInfo.actCheckpointLabel ? `${savedGameInfo.actCheckpointLabel} · ` : ''}Niveau ${savedGameInfo.actCheckpointLevel}/13 : ${LEVEL_NAMES[savedGameInfo.actCheckpointLevel] || `Mission ${savedGameInfo.actCheckpointLevel}`}`
                              : `Niveau ${savedGameInfo.level}/13 : ${LEVEL_NAMES[savedGameInfo.level] || `Mission ${savedGameInfo.level}`}`}
                          </div>
                        )}
                        {savedGameInfo && (
                          <div className="font-mono text-[11px] text-slate-400 truncate">
                            {isFinished
                              ? 'Brevet final & attestation A4 prêts'
                              : savedGameInfo.isActCheckpointOver
                              ? `${savedGameInfo.actCheckpointScore ?? savedGameInfo.score} pts · Reprise début d'acte`
                              : `${savedGameInfo.score} pts · Progression sauvegardée`}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={onLoadGame}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-[13px] uppercase tracking-[0.1em] text-white bg-gradient-to-r from-cyan-600/95 via-teal-600/95 to-cyan-500/95 hover:from-cyan-500 hover:via-teal-500 hover:to-cyan-400 border border-cyan-300/45 hover:border-cyan-200/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_0_20px_rgba(6,182,212,0.28),0_8px_20px_rgba(0,0,0,0.45)] transition-all duration-200 active:scale-[0.985] cursor-pointer whitespace-nowrap"
                      >
                        {isFinished ? (
                          <>
                            <Trophy className="w-4 h-4 text-yellow-300 shrink-0" />
                            <span>REVOIR MON DOSSIER</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span>REPRENDRE</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-2">
                      <label htmlFor="agent-name" className="sr-only">
                        Pseudo de l'agent
                      </label>
                      <input
                        id="agent-name"
                        type="text"
                        autoFocus={hasSavedGame && showNewGameForm}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Votre pseudo d'agent"
                        className="w-full bg-slate-950/90 border border-white/15 rounded-xl px-3.5 py-2 text-white text-center lg:text-left font-mono text-xs sm:text-sm placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/20 transition-all"
                        maxLength={20}
                      />
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-[13px] uppercase tracking-[0.1em] text-white bg-gradient-to-r from-emerald-600/95 via-teal-600/95 to-cyan-500/95 hover:from-emerald-500 hover:via-teal-500 hover:to-cyan-400 border border-emerald-300/45 hover:border-cyan-200/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_0_20px_rgba(16,185,129,0.28),0_8px_20px_rgba(0,0,0,0.45)] transition-all duration-200 active:scale-[0.985] cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>DÉMARRER LA MISSION</span>
                      </button>
                    </form>
                  )
                }
              />

              {/* Slim Quiet Secondary Utility Row Below the Deck (Only when Saved Game exists) */}
              {hasSavedGame && (
                <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 px-1.5 text-xs">
                  {!showNewGameForm ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClear(false);
                        setShowNewGameForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 font-semibold transition-colors drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Commencer une nouvelle partie</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNewGameForm(false)}
                      className="inline-flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-semibold transition-colors drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Revenir à la partie sauvegardée</span>
                    </button>
                  )}

                  <AnimatePresence mode="wait" initial={false}>
                    {confirmClear ? (
                      <motion.div
                        key="confirm-clear"
                        initial={{ opacity: 0, x: 6 }}
                        animate={{ opacity: 1, x: 0, transition: { duration: 0.16, ease: EASE_OUT_EXPO } }}
                        exit={{ opacity: 0, x: 6, transition: { duration: 0.12 } }}
                        className="flex items-center gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmClear(false);
                            onClearSave?.();
                          }}
                          className="inline-flex items-center gap-1 bg-red-600/90 hover:bg-red-500 text-white px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Confirmer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="text-slate-300 hover:text-white px-1.5 py-1 transition-colors cursor-pointer"
                        >
                          Annuler
                        </button>
                      </motion.div>
                    ) : (
                      <motion.button
                        key="trigger-clear"
                        type="button"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1, transition: { duration: 0.16 } }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        onClick={() => setConfirmClear(true)}
                        className="inline-flex items-center gap-1.5 text-slate-300/85 hover:text-red-300 transition-colors drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Effacer la sauvegarde</span>
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
