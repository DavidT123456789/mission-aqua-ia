import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronRight, FastForward, Play, Volume2, VolumeX, ArrowLeft } from 'lucide-react';
import type { CinematicSlide } from '../types';
import { NaiaAvatar } from '../../components/NaiaDialogue';
import { soundManager } from '../../utils/soundManager';
import { EASE_OUT_EXPO } from '../../utils/motion';

interface CinematicPlayerProps {
  title: string;
  subtitle?: string;
  slides: CinematicSlide[];
  finalCtaLabel: string;
  onComplete: () => void;
  onBack?: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
}

const CAMERA_ANIMATIONS = {
  'zoom-in': {
    initial: { scale: 1.0, x: '0%', y: '0%' },
    animate: { scale: 1.09, x: '-1%', y: '-0.8%' },
  },
  'zoom-out': {
    initial: { scale: 1.1, x: '0.8%', y: '-0.6%' },
    animate: { scale: 1.0, x: '0%', y: '0%' },
  },
  'pan-left': {
    initial: { scale: 1.08, x: '2%', y: '0%' },
    animate: { scale: 1.08, x: '-2%', y: '0%' },
  },
  'pan-right': {
    initial: { scale: 1.08, x: '-2%', y: '0%' },
    animate: { scale: 1.08, x: '2%', y: '0%' },
  },
} as const;

export default function CinematicPlayer({
  title,
  subtitle,
  slides,
  finalCtaLabel,
  onComplete,
  onBack,
  isMuted = false,
  onToggleMute,
}: CinematicPlayerProps) {
  const [index, setIndex] = useState(0);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [portraitErrors, setPortraitErrors] = useState<Record<string, boolean>>({});
  const prefersReducedMotion = useReducedMotion();

  const currentSlide = slides[index];
  const isLast = index >= slides.length - 1;

  const handlePrev = useCallback(() => {
    if (index > 0) {
      soundManager.playClick();
      setIndex((i) => i - 1);
    }
  }, [index]);

  const handleNext = useCallback(() => {
    soundManager.playClick();
    if (index < slides.length - 1) {
      setIndex((i) => i + 1);
    } else {
      onComplete();
    }
  }, [index, slides.length, onComplete]);

  const handleSkip = useCallback(() => {
    soundManager.playClick();
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    // Preload next slide image & optional parallax layers smoothly
    const nextSlide = slides[index + 1];
    if (nextSlide) {
      const img = new Image();
      img.src = nextSlide.imageUrl;
      nextSlide.layers?.forEach((layer) => {
        const layerImg = new Image();
        layerImg.src = layer.src;
      });
    }
  }, [index, slides]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrev, handleNext, handleSkip]);

  if (!currentSlide) return null;

  const cam = CAMERA_ANIMATIONS[currentSlide.camera];
  const activeImageSrc =
    imgErrors[currentSlide.id] && currentSlide.fallbackImageUrl
      ? currentSlide.fallbackImageUrl
      : currentSlide.imageUrl;

  const isHydra = currentSlide.speaker === 'hydra';
  const isHydraSynced = isHydra && currentSlide.hydraTone === 'synced';
  const hydraPortraitUrl = isHydraSynced
    ? '/v2/characters/hydra-synced.jpg'
    : '/v2/characters/hydra-hostile.jpg';
  const naiaEmotion = currentSlide.emotion ?? 'neutral';

  const cardSurfaceClass = isHydraSynced
    ? 'bg-slate-950/85 border-emerald-400/40'
    : isHydra
    ? 'bg-slate-950/88 border-rose-500/35'
    : naiaEmotion === 'sad'
    ? 'bg-slate-950/85 border-sky-400/35'
    : naiaEmotion === 'happy'
    ? 'bg-slate-950/85 border-emerald-400/35'
    : naiaEmotion === 'alert'
    ? 'bg-slate-950/85 border-amber-400/35'
    : 'bg-slate-950/85 border-cyan-400/25';

  const badgeToneClass = isHydraSynced
    ? 'text-emerald-300 bg-emerald-950/70 border-emerald-500/35'
    : isHydra
    ? 'text-rose-300 bg-rose-950/70 border-rose-500/35'
    : naiaEmotion === 'sad'
    ? 'text-sky-300 bg-sky-950/70 border-sky-500/30'
    : naiaEmotion === 'happy'
    ? 'text-emerald-300 bg-emerald-950/70 border-emerald-500/30'
    : naiaEmotion === 'alert'
    ? 'text-amber-300 bg-amber-950/70 border-amber-500/30'
    : 'text-cyan-300 bg-cyan-950/70 border-cyan-500/30';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] bg-slate-950 flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Fullscreen Animated Storyboard Frame */}
      <div className="absolute inset-0 overflow-hidden bg-slate-950">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {currentSlide.layers && currentSlide.layers.length > 0 && !imgErrors[currentSlide.id] ? (
              currentSlide.layers.map((layer) => {
                const initX = Number.parseFloat(cam.initial.x) * layer.depth;
                const initY = Number.parseFloat(cam.initial.y) * layer.depth;
                const animX = Number.parseFloat(cam.animate.x) * layer.depth;
                const animY = Number.parseFloat(cam.animate.y) * layer.depth;
                const baseScale = layer.scale ?? 1.04;
                const initScale = baseScale + (cam.initial.scale - 1) * layer.depth;
                const animScale = baseScale + (cam.animate.scale - 1) * layer.depth;

                return (
                  <motion.img
                    key={layer.id}
                    src={layer.src}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    onError={() =>
                      setImgErrors((prev) => ({ ...prev, [currentSlide.id]: true }))
                    }
                    initial={
                      prefersReducedMotion
                        ? false
                        : {
                            scale: initScale,
                            x: `${initX.toFixed(2)}%`,
                            y: `${initY.toFixed(2)}%`,
                          }
                    }
                    animate={
                      prefersReducedMotion
                        ? { scale: 1, x: '0%', y: '0%' }
                        : {
                            scale: animScale,
                            x: `${animX.toFixed(2)}%`,
                            y: `${animY.toFixed(2)}%`,
                          }
                    }
                    transition={{ duration: 9, ease: 'easeOut' }}
                    style={{ opacity: layer.opacity ?? 1 }}
                    className={`absolute inset-0 w-full h-full object-cover object-center ${layer.className ?? ''}`}
                  />
                );
              })
            ) : (
              <motion.img
                src={activeImageSrc}
                alt=""
                aria-hidden="true"
                onError={() =>
                  setImgErrors((prev) => ({ ...prev, [currentSlide.id]: true }))
                }
                initial={prefersReducedMotion ? false : cam.initial}
                animate={prefersReducedMotion ? { scale: 1 } : cam.animate}
                transition={{ duration: 9, ease: 'easeOut' }}
                className="w-full h-full object-cover object-center"
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Cinematic Vignettes & Letterbox Gradients */}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-transparent to-slate-950/95 pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(2,6,23,0.65)_100%)] pointer-events-none" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onBack();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-slate-300 hover:text-white bg-slate-900/75 hover:bg-slate-800/85 border border-white/10 px-3 py-2 rounded-xl backdrop-blur-md transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Retour</span>
            </button>
          )}
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-300/90 truncate">
              {title}
            </p>
            {subtitle && (
              <p className="text-xs text-slate-400 truncate hidden sm:block">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Slide Progress Pills (clickable to revisit any slide) */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/75 border border-white/10 backdrop-blur-md">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (idx !== index) {
                    soundManager.playClick();
                    setIndex(idx);
                  }
                }}
                aria-label={`Aller à la scène ${idx + 1} sur ${slides.length}`}
                aria-current={idx === index ? 'step' : undefined}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === index
                    ? 'w-5 bg-cyan-400'
                    : idx < index
                    ? 'w-2 bg-emerald-400/80 hover:bg-emerald-300'
                    : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
            <span className="ml-1 text-[11px] font-mono text-slate-300 tabular-nums">
              {index + 1}/{slides.length}
            </span>
          </div>

          {onToggleMute && (
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onToggleMute();
              }}
              aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
              className="p-2 rounded-xl bg-slate-900/75 hover:bg-slate-800/90 text-slate-300 hover:text-white border border-white/10 backdrop-blur-md transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-slate-200 hover:text-white bg-slate-900/75 hover:bg-slate-800/90 border border-white/15 px-3 py-2 rounded-xl backdrop-blur-md transition-colors"
          >
            <span>Passer</span>
            <FastForward className="w-3.5 h-3.5 text-cyan-300" />
          </button>
        </div>
      </header>

      {/* Bottom Narration Deck */}
      <footer className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 pb-5 sm:pb-7">
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
          {/* Free-floating NAÏA outside her dialogue bubble (vanishes when HYDRA takes over) */}
          <AnimatePresence>
            {currentSlide.speaker === 'naia' && (
              <motion.div
                key="cinematic-naia-companion"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: -14, y: 8, scale: 0.92 }
                }
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: -16, scale: 0.9 }
                }
                transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                className="shrink-0 self-start sm:self-center pl-2 sm:pl-0 -mb-3 sm:mb-0 relative z-20"
              >
                <NaiaAvatar
                  emotion={naiaEmotion}
                  size="xl"
                  disableTooltip
                />
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                className={`rounded-2xl sm:rounded-3xl p-4 sm:p-5 backdrop-blur-xl border shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col sm:flex-row items-start sm:items-center gap-4 ${cardSurfaceClass}`}
              >
                {/* Internal mechanical portrait reserved for HYDRA terminal intrusion */}
                {isHydra && (
                  <div
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shrink-0 border-2 shadow-lg bg-slate-900 flex items-center justify-center ${
                      isHydraSynced
                        ? 'border-emerald-400/60 shadow-emerald-950/60'
                        : 'border-rose-500/55 shadow-rose-950/60'
                    }`}
                  >
                    {!portraitErrors[hydraPortraitUrl] ? (
                      <img
                        src={hydraPortraitUrl}
                        alt={currentSlide.speakerLabel}
                        onError={() =>
                          setPortraitErrors((prev) => ({
                            ...prev,
                            [hydraPortraitUrl]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span
                        className={`font-mono font-bold text-xs ${
                          isHydraSynced ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        HYDRA
                      </span>
                    )}
                  </div>
                )}

                {/* Text */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-[0.16em] px-2 py-0.5 rounded-full border ${badgeToneClass}`}
                    >
                      {currentSlide.speakerLabel}
                    </span>
                    <span className="sm:hidden text-[11px] font-mono text-slate-400">
                      {index + 1}/{slides.length}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-sans">
                    {currentSlide.text}
                  </p>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  onClick={handleNext}
                  className={`w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg ${
                    isLast
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25'
                      : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/25'
                  }`}
                >
                  {isLast ? (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>{finalCtaLabel}</span>
                    </>
                  ) : (
                    <>
                      <span>Suivant</span>
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </footer>
    </motion.div>
  );
}
