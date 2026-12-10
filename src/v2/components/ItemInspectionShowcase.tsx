import React, { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  motion,
  AnimatePresence,
  useAnimate,
  useMotionValue,
  useSpring,
  useReducedMotion,
} from 'motion/react';
import {
  KeyRound,
  FileText,
  Compass,
  Info,
  ArrowDownToLine,
} from 'lucide-react';
import type { InventoryItem } from '../types';
import TechTerm from '../../components/TechTerm';
import { EASE_IN_OUT, EASE_OUT_EXPO } from '../../utils/motion';
import { computeLiftOffset, type Point2D, type RectBounds } from '../utils/pickupChoreography';

export type ShowcaseMode = 'discovery' | 'inspect';

export interface ItemInspectionShowcaseProps {
  item: InventoryItem | null;
  mode: ShowcaseMode;
  /** Exact viewport center of the clicked world prop/hotspot during first-time discovery */
  origin?: Point2D | null;
  /** Called when user closes or stows the item; passes live hero sprite rect for seamless stow-to-slot handoff */
  onClose: (heroSpriteRect?: RectBounds) => void;
}

const KIND_THEME = {
  key: {
    label: 'Objet clé',
    kickerText: 'text-amber-300',
    auraRadial:
      'bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.34)_0%,rgba(251,191,36,0.11)_42%,transparent_72%)]',
    ringStroke: 'rgba(251, 191, 36, 0.24)',
    topHighlight: 'via-amber-300/55',
    tipBox: 'bg-amber-400/[0.07] border-amber-400/20 text-amber-100/95',
    tipIcon: 'text-amber-300',
    primaryBtn:
      'bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-slate-950 shadow-[0_10px_28px_rgba(251,191,36,0.26)]',
    dropShadow:
      'drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)] drop-shadow-[0_0_24px_rgba(251,191,36,0.22)]',
    iconColor: 'text-amber-300',
  },
  clue: {
    label: 'Indice technique',
    kickerText: 'text-cyan-300',
    auraRadial:
      'bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.32)_0%,rgba(34,211,238,0.1)_42%,transparent_72%)]',
    ringStroke: 'rgba(34, 211, 238, 0.24)',
    topHighlight: 'via-cyan-300/50',
    tipBox: 'bg-cyan-400/[0.07] border-cyan-400/20 text-cyan-100/95',
    tipIcon: 'text-cyan-300',
    primaryBtn:
      'bg-cyan-400 hover:bg-cyan-300 active:bg-cyan-500 text-slate-950 shadow-[0_10px_28px_rgba(34,211,238,0.24)]',
    dropShadow:
      'drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)] drop-shadow-[0_0_24px_rgba(34,211,238,0.22)]',
    iconColor: 'text-cyan-300',
  },
  lore: {
    label: 'Archive du bassin',
    kickerText: 'text-sky-300',
    auraRadial:
      'bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.3)_0%,rgba(56,189,248,0.09)_42%,transparent_72%)]',
    ringStroke: 'rgba(125, 211, 252, 0.24)',
    topHighlight: 'via-sky-300/45',
    tipBox: 'bg-sky-400/[0.07] border-sky-400/20 text-sky-100/95',
    tipIcon: 'text-sky-300',
    primaryBtn:
      'bg-cyan-400 hover:bg-cyan-300 active:bg-cyan-500 text-slate-950 shadow-[0_10px_28px_rgba(34,211,238,0.24)]',
    dropShadow:
      'drop-shadow-[0_18px_28px_rgba(0,0,0,0.82)] drop-shadow-[0_0_24px_rgba(56,189,248,0.22)]',
    iconColor: 'text-sky-300',
  },
} as const;

interface FloatingHeroStageProps {
  item: InventoryItem;
  mode: ShowcaseMode;
  origin?: Point2D | null;
  prefersReducedMotion: boolean;
  isStowingOut: boolean;
  heroImgRef: React.RefObject<HTMLDivElement | null>;
}

function FloatingHeroStage({
  item,
  mode,
  origin,
  prefersReducedMotion,
  isStowingOut,
  heroImgRef,
}: FloatingHeroStageProps) {
  const theme = KIND_THEME[item.kind];
  const [heroScope, animateHero] = useAnimate();
  const [liftSettled, setLiftSettled] = useState(
    mode !== 'discovery' || !origin || prefersReducedMotion
  );

  // Subtle interactive 3D artifact tilt on pointer hover
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 220, damping: 24, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 220, damping: 24, mass: 0.6 });

  const ItemFallbackIcon =
    item.kind === 'key' ? KeyRound : item.kind === 'lore' ? Compass : FileText;

  useLayoutEffect(() => {
    const el = heroScope.current;
    if (!el) return;

    if (mode === 'discovery' && origin && !prefersReducedMotion) {
      setLiftSettled(false);
      const restingRect = el.getBoundingClientRect();
      const delta = computeLiftOffset(origin, restingRect);

      const controls = animateHero(
        el,
        {
          x: [delta.x, delta.x * 0.24, 0],
          y: [delta.y, Math.min(delta.y, 0) - 34, 0],
          scale: [0.42, 1.07, 1],
          rotate: [-10, 4, 0],
          opacity: [0.88, 1, 1],
        },
        {
          duration: 0.46,
          times: [0, 0.58, 1],
          ease: EASE_OUT_EXPO,
        }
      );

      let cancelled = false;
      controls.then(() => {
        if (!cancelled) setLiftSettled(true);
      });
      return () => {
        cancelled = true;
        controls.stop();
      };
    }

    setLiftSettled(true);
    if (!prefersReducedMotion) {
      const controls = animateHero(
        el,
        {
          scale: [0.9, 1],
          y: [10, 0],
          opacity: [0, 1],
        },
        {
          duration: 0.18,
          ease: EASE_OUT_EXPO,
        }
      );
      return () => controls.stop();
    }
  }, [item.id, mode, origin, prefersReducedMotion, animateHero, heroScope]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !liftSettled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 .. 0.5
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(normX * 26);
    rawRotateX.set(-normY * 22);
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative z-20 flex flex-col items-center justify-center w-44 h-36 sm:w-52 sm:h-44 -mb-7 sm:-mb-9 select-none"
      style={{ perspective: 720 }}
    >
      {/* Diffuse frameless atmospheric light aura */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.72 }}
        animate={{
          opacity: isStowingOut ? 0 : 1,
          scale: isStowingOut ? 0.65 : 1,
        }}
        transition={{
          duration: isStowingOut ? 0.16 : 0.42,
          delay: isStowingOut ? 0 : mode === 'discovery' ? 0.14 : 0.04,
          ease: EASE_OUT_EXPO,
        }}
        className={`pointer-events-none absolute inset-0 -m-6 rounded-full blur-2xl ${theme.auraRadial}`}
      />

      {/* Subtle optical inspection reticle (frameless hairlines) */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{
          opacity: isStowingOut ? 0 : 0.9,
          scale: isStowingOut ? 0.8 : 1,
          rotate: prefersReducedMotion ? 0 : 360,
        }}
        transition={{
          opacity: { duration: isStowingOut ? 0.14 : 0.4, delay: isStowingOut ? 0 : 0.12 },
          scale: { duration: isStowingOut ? 0.14 : 0.4, ease: EASE_OUT_EXPO },
          rotate: { duration: 42, repeat: Infinity, ease: 'linear' },
        }}
        className="pointer-events-none absolute w-40 h-40 sm:w-48 sm:h-48"
      >
        <circle
          cx="90"
          cy="90"
          r="76"
          fill="none"
          stroke={theme.ringStroke}
          strokeWidth="1"
          strokeDasharray="18 14 4 14"
        />
        <circle
          cx="90"
          cy="90"
          r="58"
          fill="none"
          stroke={theme.ringStroke}
          strokeWidth="0.75"
          strokeOpacity="0.55"
        />
      </motion.svg>

      {/* Floating Frameless Object Sprite (glides in from room origin, then levitates + 3D tilts) */}
      <div
        ref={(node) => {
          (heroScope as React.MutableRefObject<HTMLDivElement | null>).current = node;
          (heroImgRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }}
        data-testid="showcase-floating-object"
        className="relative z-10 w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center will-change-transform"
        style={{
          opacity: isStowingOut ? 0 : undefined,
        }}
      >
        <motion.div
          animate={
            liftSettled && !prefersReducedMotion && !isStowingOut
              ? { y: [0, -7, 0] }
              : { y: 0 }
          }
          transition={
            liftSettled && !prefersReducedMotion && !isStowingOut
              ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.2 }
          }
          style={{
            rotateX: prefersReducedMotion ? 0 : rotateX,
            rotateY: prefersReducedMotion ? 0 : rotateY,
            transformStyle: 'preserve-3d',
          }}
          className="w-full h-full flex items-center justify-center"
        >
          {item.spriteUrl ? (
            <img
              src={item.spriteUrl}
              alt={item.name}
              draggable={false}
              className={`w-full h-full object-contain ${theme.dropShadow} select-none pointer-events-none`}
            />
          ) : (
            <ItemFallbackIcon className={`w-16 h-16 ${theme.iconColor} ${theme.dropShadow}`} />
          )}
        </motion.div>
      </div>

      {/* Soft grounded levitation contact shadow kept clear of card top rim */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scaleX: 0.5 }}
        animate={
          isStowingOut
            ? { opacity: 0, scaleX: 0.4 }
            : liftSettled && !prefersReducedMotion
            ? { opacity: [0.42, 0.24, 0.42], scaleX: [1, 0.84, 1] }
            : { opacity: 0.38, scaleX: 0.95 }
        }
        transition={
          isStowingOut
            ? { duration: 0.12 }
            : liftSettled && !prefersReducedMotion
            ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.26, delay: mode === 'discovery' ? 0.18 : 0.04 }
        }
        className="pointer-events-none absolute bottom-5 sm:bottom-6 w-20 sm:w-24 h-2.5 rounded-full bg-black/70 blur-md"
      />
    </div>
  );
}

export default function ItemInspectionShowcase({
  item,
  mode,
  origin = null,
  onClose,
}: ItemInspectionShowcaseProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const heroImgRef = useRef<HTMLDivElement | null>(null);
  const primaryActionRef = useRef<HTMLButtonElement | null>(null);
  const [isStowingOut, setIsStowingOut] = useState(false);

  // Reset handoff flag and focus primary CTA cleanly for keyboard Enter/Space flow
  useEffect(() => {
    setIsStowingOut(false);
    if (!item) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        primaryActionRef.current?.focus({ preventScroll: true });
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [item?.id, mode]);

  const triggerClose = () => {
    if (!item) return;
    const rect = heroImgRef.current?.getBoundingClientRect();
    const snapshotRect: RectBounds | undefined =
      rect && rect.width > 0 && rect.height > 0
        ? {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }
        : undefined;

    if (mode === 'discovery' && !prefersReducedMotion) {
      setIsStowingOut(true);
    }
    onClose(snapshotRect);
  };

  useEffect(() => {
    if (!item) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        triggerClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {item && (() => {
        const theme = KIND_THEME[item.kind];
        const TipIcon = item.kind === 'key' ? KeyRound : Info;
        const cardDelay = mode === 'discovery' && !prefersReducedMotion ? 0.12 : 0;

        return (
          <motion.div
            key={`showcase-backdrop-${item.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.24, ease: 'easeOut' } }}
            exit={{ opacity: 0, transition: { duration: 0.16, ease: 'easeIn' } }}
            onClick={triggerClose}
            role="dialog"
            aria-modal="true"
            aria-label={item.name}
            data-showcase-mode={mode}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6 bg-slate-950/78 backdrop-blur-md overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex flex-col items-center w-full max-w-[460px] my-auto pt-2"
            >
              {/* Frameless Floating Object Hero Stage */}
              <FloatingHeroStage
                item={item}
                mode={mode}
                origin={origin}
                prefersReducedMotion={prefersReducedMotion}
                isStowingOut={isStowingOut}
                heroImgRef={heroImgRef}
              />

              {/* Sleek Single-Surface Inspection Sheet */}
              <motion.div
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: 18, scale: 0.97 }
                }
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: {
                    duration: mode === 'discovery' ? 0.28 : 0.18,
                    delay: cardDelay,
                    ease: EASE_OUT_EXPO,
                  },
                }}
                exit={{
                  opacity: 0,
                  y: 10,
                  scale: 0.97,
                  transition: { duration: 0.14, ease: EASE_IN_OUT },
                }}
                className="relative w-full rounded-3xl bg-slate-950/90 border border-white/[0.10] shadow-[0_28px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] pt-11 sm:pt-[52px] pb-6 px-6 sm:px-7 overflow-hidden"
              >
                {/* Luminous top rim light catch reflecting the floating artifact */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent ${theme.topHighlight} to-transparent`}
                />

                {/* Centered Metadata & Title Header */}
                <div className="text-center space-y-1.5 px-4">
                  <div className="inline-flex items-center justify-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase">
                    <span className={theme.kickerText}>{theme.label}</span>
                    {mode === 'discovery' && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-300">Nouvel objet</span>
                      </>
                    )}
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug text-balance">
                    {item.name}
                  </h3>

                  <p className="text-xs sm:text-[13px] text-slate-400 leading-snug">
                    {item.summary}
                  </p>
                </div>

                {/* Hairline divider */}
                <div
                  aria-hidden="true"
                  className="my-4 h-px bg-gradient-to-r from-transparent via-white/[0.1] to-transparent"
                />

                {/* Detailed Lore / Pedagogical Explanation */}
                <div className="space-y-3.5">
                  <p className="text-sm sm:text-[15px] text-slate-200/95 leading-relaxed">
                    {item.detail}
                  </p>

                  {item.hintTip && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-[13px] leading-relaxed ${theme.tipBox}`}
                    >
                      <TipIcon className={`w-4 h-4 shrink-0 mt-0.5 ${theme.tipIcon}`} />
                      <span>{item.hintTip}</span>
                    </div>
                  )}

                  {item.glossaryTerms && item.glossaryTerms.length > 0 && (
                    <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-slate-400 mr-1">
                        Glossaire :
                      </span>
                      {item.glossaryTerms.map((term, i) => (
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
                  )}
                </div>

                {/* Primary Action CTA */}
                <div className="mt-5">
                  <button
                    ref={primaryActionRef}
                    autoFocus
                    type="button"
                    onClick={triggerClose}
                    className={`w-full py-3 px-5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      mode === 'discovery'
                        ? theme.primaryBtn
                        : 'bg-white/[0.10] hover:bg-white/[0.16] active:bg-white/[0.20] text-white border border-white/[0.14]'
                    }`}
                  >
                    {mode === 'discovery' ? (
                      <>
                        <span>Ranger dans l'inventaire</span>
                        <ArrowDownToLine className="w-4 h-4 shrink-0" />
                      </>
                    ) : (
                      <span>Fermer</span>
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          </motion.div>
        );
      })()}
    </AnimatePresence>,
    document.body
  );
}
