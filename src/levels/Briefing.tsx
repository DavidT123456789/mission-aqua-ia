import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Play,
  ChevronRight,
  Droplets,
  Cpu,
  Heart,
  FastForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import NaiaDialogue from '../components/NaiaDialogue';
import Act1AnimatedScene from '../components/Act1AnimatedScene';
import { MISSION_ACTS, MAX_LIVES } from '../constants';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';
import { soundManager } from '../utils/soundManager';

type TelemetryKey = 'hydra' | 'water';

const TELEMETRY_DETAILS: Record<
  TelemetryKey,
  {
    title: string;
    badge: string;
    description: string;
    borderClass: string;
    badgeClass: string;
    titleClass: string;
  }
> = {
  hydra: {
    title: 'Datacenter HYDRA · 94 °C',
    badge: 'Critique',
    description:
      "Les serveurs d'IA tournent en surrégime : les tours en toiture évaporent en continu de l'eau douce pour dissiper cette chaleur.",
    borderClass: 'border-rose-400/35',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    titleClass: 'text-rose-200',
  },
  water: {
    title: "Réserves d'eau potable · 32 %",
    badge: 'Alerte',
    description:
      "Entre le pompage prioritaire d'HYDRA et des fuites sur le réseau souterrain, le niveau des réserves urbaines chute rapidement.",
    borderClass: 'border-amber-400/35',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    titleClass: 'text-amber-200',
  },
};

/**
 * Emplacement prêt pour une future vidéo d'introduction plein écran (16:9).
 * Pour l'activer, déposez par ex. `briefing.mp4` dans `public/` puis renseignez :
 *   export const BRIEFING_VIDEO_URL: string | null = '/briefing.mp4';
 */
export const BRIEFING_VIDEO_URL: string | null = null;
export const BRIEFING_IMAGE_URL = '/chapters/acte-1.jpg?v=7';

interface BriefingProps {
  agentName: string;
  onBack: () => void;
  onLaunch: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
  videoUrl?: string | null;
  imageUrl?: string;
}

export default function Briefing({
  agentName,
  onBack,
  onLaunch,
  isMuted = false,
  onToggleMute,
  videoUrl = BRIEFING_VIDEO_URL,
  imageUrl = BRIEFING_IMAGE_URL,
}: BriefingProps) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [activeTelemetry, setActiveTelemetry] = useState<TelemetryKey | null>(null);
  const telemetryRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!activeTelemetry) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (telemetryRef.current && !telemetryRef.current.contains(event.target as Node)) {
        setActiveTelemetry(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveTelemetry(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTelemetry]);

  const toggleTelemetry = (key: TelemetryKey) => {
    soundManager.playClick();
    setActiveTelemetry((prev) => (prev === key ? null : key));
  };

  const activeTelemetryInfo = activeTelemetry ? TELEMETRY_DETAILS[activeTelemetry] : null;

  const trimmedName = agentName.trim();
  const displayAgent =
    !trimmedName || trimmedName.toLowerCase() === 'agent anonyme'
      ? 'Agent'
      : /^agent\b/i.test(trimmedName)
      ? trimmedName
      : `Agent ${trimmedName}`;

  const showVideo = Boolean(videoUrl) && !videoFailed;
  const stageTwoDelay = prefersReducedMotion ? 0 : 0.45;
  const firstAct = MISSION_ACTS[0];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.28, ease: EASE_OUT_EXPO } }}
      exit={{ opacity: 0, transition: { duration: 0.2, ease: EASE_IN_OUT } }}
      className="fixed inset-0 z-[120] bg-slate-950 overflow-y-auto font-sans"
    >
      {/* Full-Bleed Edge-to-Edge Backdrop (Illustration or Video) */}
      <div className="fixed inset-0 pointer-events-none select-none overflow-hidden">
        {showVideo ? (
          <video
            src={videoUrl ?? undefined}
            poster={imageUrl}
            autoPlay
            playsInline
            controls
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover bg-black pointer-events-auto"
          >
            Votre navigateur ne supporte pas la lecture vidéo intégrée.
          </video>
        ) : imageUrl === BRIEFING_IMAGE_URL ? (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
            className="w-full h-full"
          >
            <Act1AnimatedScene
              imageUrl={imageUrl}
              reducedMotion={Boolean(prefersReducedMotion)}
            />
          </motion.div>
        ) : (
          <motion.img
            src={imageUrl}
            alt="Poste de contrôle du réseau hydrique urbain"
            initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.95, ease: EASE_OUT_EXPO }}
            className="w-full h-full object-cover object-bottom"
          />
        )}

        {/* Subtle corner vignettes for crisp corner HUD contrast without dimming the panoramic ceiling */}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-transparent" />
        <div className="absolute top-0 left-0 w-[480px] max-w-[75vw] h-40 bg-[radial-gradient(ellipse_at_top_left,rgba(2,6,23,0.82)_0%,rgba(2,6,23,0.42)_48%,transparent_76%)]" />
        <div className="absolute top-0 right-0 w-[460px] max-w-[75vw] h-36 bg-[radial-gradient(ellipse_at_top_right,rgba(2,6,23,0.78)_0%,rgba(2,6,23,0.35)_46%,transparent_74%)]" />

        {/* Stage 2 Sleek Bottom Scrim: anchors the Command Deck while keeping the hologram rim luminous */}
        <motion.div
          initial={{ opacity: 0.45 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: stageTwoDelay, ease: EASE_OUT_EXPO }}
          className="absolute inset-x-0 bottom-0 h-[28%] sm:h-[30%] bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-transparent"
        />
      </div>

      {/* Foreground Diegetic Layer: Corner-Anchored Top HUD + Unobstructed Hologram Center + Centered Command Deck */}
      <div className="relative z-10 min-h-full w-full flex flex-col justify-between px-4 sm:px-6 lg:px-7 pt-3.5 sm:pt-4 pb-3.5 sm:pb-4">
        {/* Corner-Anchored Top HUD */}
        <motion.header
          initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="w-full flex flex-wrap items-start justify-between gap-3"
        >
          {/* Left: Subtle Ghost Back Control + Narrative Chapter Title */}
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 -ml-2 px-2 py-0.5 rounded-md text-slate-400 hover:text-cyan-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3 shrink-0" />
                <span>Modifier le pseudo</span>
              </button>
              <span className="w-px h-3 bg-white/15" aria-hidden="true" />
              <span className="font-bold uppercase tracking-[0.2em] text-cyan-300">
                {firstAct.label}
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300/85 font-normal tracking-wider">
                Niveaux {firstAct.startLevel} à {firstAct.endLevel}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
              {firstAct.title}
            </h1>
          </div>

          {/* Right: Unified Interactive Telemetry Capsule + Integrated Mute Control */}
          <div ref={telemetryRef} className="relative z-30 ml-auto">
            <div className="flex flex-wrap items-center gap-1 min-h-9 font-mono text-[11px] sm:text-xs bg-slate-950/78 backdrop-blur-md border border-white/10 rounded-full p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
              <button
                type="button"
                onClick={() => toggleTelemetry('hydra')}
                aria-expanded={activeTelemetry === 'hydra'}
                aria-controls="briefing-telemetry-popover"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold tabular-nums transition-colors cursor-pointer ${
                  activeTelemetry === 'hydra'
                    ? 'bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/45'
                    : 'text-rose-300 hover:bg-white/[0.07] hover:text-rose-200'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>HYDRA 94 °C</span>
              </button>

              <span className="w-px h-4 bg-white/12" aria-hidden="true" />

              <button
                type="button"
                onClick={() => toggleTelemetry('water')}
                aria-expanded={activeTelemetry === 'water'}
                aria-controls="briefing-telemetry-popover"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold tabular-nums transition-colors cursor-pointer ${
                  activeTelemetry === 'water'
                    ? 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/45'
                    : 'text-amber-300 hover:bg-white/[0.07] hover:text-amber-200'
                }`}
              >
                <Droplets className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Réserves 32 %</span>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline-flex w-9 h-1.5 rounded-full bg-white/10 overflow-hidden ml-0.5 shrink-0"
                >
                  <span className="h-full w-[32%] rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.55)]" />
                </span>
              </button>

              {showVideo && (
                <>
                  <span className="w-px h-4 bg-white/12" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={onLaunch}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-slate-300 hover:text-emerald-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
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

            {/* Sober Diagnostic Popover */}
            <AnimatePresence mode="wait">
              {activeTelemetry && activeTelemetryInfo && (
                <motion.div
                  key={activeTelemetry}
                  id="briefing-telemetry-popover"
                  role="region"
                  aria-label={activeTelemetryInfo.title}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, y: -6, scale: 0.97 }
                  }
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: { duration: 0.18, ease: EASE_OUT_EXPO },
                  }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: EASE_IN_OUT } }
                  }
                  className={`absolute right-0 top-full mt-2.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-slate-950/88 backdrop-blur-xl border ${activeTelemetryInfo.borderClass} p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.6)]`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className={`font-mono text-xs font-bold ${activeTelemetryInfo.titleClass}`}>
                        {activeTelemetryInfo.title}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${activeTelemetryInfo.badgeClass}`}
                      >
                        {activeTelemetryInfo.badge}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTelemetry(null)}
                      aria-label="Fermer le diagnostic"
                      className="p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-200/90 leading-relaxed font-sans">
                    {activeTelemetryInfo.description}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.header>

        {/* Breathing Room — keeps the panoramic scene and hologram table cleanly unobstructed */}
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
            emotion="neutral"
            message={
              <>
                Merci d'être là, <strong className="text-cyan-300">{displayAgent}</strong>. La surchauffe d'
                <strong className="text-rose-300 font-mono">HYDRA</strong> s'aggrave : des fuites sur le réseau et des calculs superflus vident déjà les réserves potables. Vous avez{' '}
                <strong className="text-white">3 actes</strong> pour couper l'hémorragie et rendre son IA sobre. Notez vos réponses dans votre cahier : chaque erreur coûte une vie !
              </>
            }
            deckActionSlot={
              <>
                <div className="flex items-center justify-center px-0.5 text-[11px] font-mono">
                  <span
                    className="inline-flex items-center gap-1.5 text-slate-200 font-semibold"
                    aria-label={`${MAX_LIVES} vies`}
                  >
                    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                      {Array.from({ length: MAX_LIVES }, (_, idx) => (
                        <Heart
                          key={idx}
                          className="w-3.5 h-3.5 text-rose-400 fill-rose-400/90 drop-shadow-[0_0_5px_rgba(251,113,133,0.45)]"
                        />
                      ))}
                    </span>
                    <span>{MAX_LIVES} vies</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onLaunch}
                  className="group relative w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs sm:text-[13px] uppercase tracking-[0.1em] text-white bg-gradient-to-r from-cyan-600/95 via-teal-600/95 to-cyan-500/95 hover:from-cyan-500 hover:via-teal-500 hover:to-cyan-400 border border-cyan-300/45 hover:border-cyan-200/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_0_20px_rgba(6,182,212,0.28),0_8px_20px_rgba(0,0,0,0.45)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.44),0_0_28px_rgba(34,211,238,0.42),0_8px_22px_rgba(0,0,0,0.5)] transition-all duration-200 active:scale-[0.985] cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current text-cyan-100 shrink-0" />
                  <span>Lancer l'infiltration</span>
                  <ChevronRight className="w-4 h-4 text-cyan-100 transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
                </button>
              </>
            }
          />
        </motion.div>
      </div>
    </motion.div>
  );
}
