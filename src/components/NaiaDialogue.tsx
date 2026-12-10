import React, { useState, useEffect, useMemo, useId, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, Target, AudioLines, Square, VolumeX, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { soundManager } from '../utils/soundManager';
import { naiaSpeech, pickNaiaVoice } from '../utils/naiaSpeech';
import { getLevelHint } from '../constants';
import { useNaiaHints } from './NaiaContext';
import HydraLog, { type HydraLogData } from './HydraLog';
import { EASE_OUT_EXPO, EASE_IN_OUT } from '../utils/motion';

export type NaiaEmotion = 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad';

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (React.isValidElement<{ children?: React.ReactNode; term?: string }>(node)) {
    if (node.props?.children) return extractNodeText(node.props.children);
    if (typeof node.props?.term === 'string') return node.props.term;
  }
  return '';
}

function extractChipsText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim();
  if (Array.isArray(node)) {
    return node.map(extractChipsText).filter(Boolean).join(', ');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    if (node.type === React.Fragment) {
      return extractChipsText(node.props.children);
    }
    return extractNodeText(node).replace(/\s+/g, ' ').trim();
  }
  return '';
}

function TypewriterNode({
  content,
  contentKey,
  skipRequested,
  typingDelayMs = 0,
  onTypingStateChange
}: {
  content: React.ReactNode;
  contentKey: string;
  skipRequested: boolean;
  typingDelayMs?: number;
  onTypingStateChange?: (isTyping: boolean) => void;
}) {
  const prefersReducedMotion = useReducedMotion();

  const getLen = (node: React.ReactNode): number => {
    if (typeof node === 'string' || typeof node === 'number') return String(node).length;
    if (Array.isArray(node)) return node.reduce((acc, n) => acc + getLen(n), 0);
    if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
      if (node.props && node.props.children) return getLen(node.props.children);
      return 1;
    }
    return 0;
  };

  const totalLength = useMemo(() => getLen(content), [contentKey]);
  const shouldSkip = skipRequested || Boolean(prefersReducedMotion);
  const [visibleCount, setVisibleCount] = useState(() => (shouldSkip ? totalLength : 0));

  useEffect(() => {
    if (shouldSkip) {
      setVisibleCount(totalLength);
      onTypingStateChange?.(false);
      return;
    }
  }, [shouldSkip, totalLength, onTypingStateChange]);

  useEffect(() => {
    if (shouldSkip) {
      setVisibleCount(totalLength);
      onTypingStateChange?.(false);
      return;
    }

    setVisibleCount(0);
    onTypingStateChange?.(totalLength > 0);
    if (totalLength === 0) return;

    const charsPerSecond = 175;
    let rafId = 0;
    let startTime: number | null = null;
    let lastCount = 0;
    let lastSoundBucket = 0;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsedSec = (now - startTime) / 1000;
      const nextCount = Math.min(totalLength, Math.floor(elapsedSec * charsPerSecond));

      if (nextCount > lastCount) {
        lastCount = nextCount;
        setVisibleCount(nextCount);
        const soundBucket = Math.floor(nextCount / 16);
        if (soundBucket > lastSoundBucket && nextCount < totalLength) {
          lastSoundBucket = soundBucket;
          soundManager.playTyping();
        }
      }

      if (nextCount >= totalLength) {
        setVisibleCount(totalLength);
        onTypingStateChange?.(false);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    if (typingDelayMs > 0) {
      delayTimer = setTimeout(() => {
        rafId = requestAnimationFrame(tick);
      }, typingDelayMs);
    } else {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      if (delayTimer !== null) clearTimeout(delayTimer);
      cancelAnimationFrame(rafId);
    };
  }, [contentKey, totalLength, shouldSkip, typingDelayMs, onTypingStateChange]);

  const renderProgressive = (node: React.ReactNode, counter: { val: number }): React.ReactNode => {
    if (counter.val >= visibleCount) {
      if (typeof node === 'string' || typeof node === 'number') {
        const text = String(node);
        counter.val += text.length;
        return <span className="opacity-0">{text}</span>;
      }
      if (Array.isArray(node)) {
        return node.map((n, i) => <React.Fragment key={i}>{renderProgressive(n, counter)}</React.Fragment>);
      }
      if (React.isValidElement<{ children?: React.ReactNode; className?: string }>(node)) {
        if (node.props && node.props.children) {
          if (node.type === React.Fragment) {
            return <React.Fragment>{renderProgressive(node.props.children, counter)}</React.Fragment>;
          }
          return React.cloneElement(node, { ...node.props, className: `${node.props.className || ''} opacity-0 pointer-events-none`.trim(), children: renderProgressive(node.props.children, counter) });
        }
        counter.val += 1;
        return <span className="opacity-0 pointer-events-none">{node}</span>;
      }
      return null;
    }

    if (typeof node === 'string' || typeof node === 'number') {
      const text = String(node);
      if (counter.val + text.length <= visibleCount) {
        counter.val += text.length;
        return text;
      } else {
        const diff = visibleCount - counter.val;
        counter.val += text.length;
        return (
          <>
            {text.slice(0, diff)}
            <span className="opacity-0">{text.slice(diff)}</span>
          </>
        );
      }
    }

    if (Array.isArray(node)) {
      return node.map((n, i) => <React.Fragment key={i}>{renderProgressive(n, counter)}</React.Fragment>);
    }

    if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
      if (node.props && node.props.children) {
        return React.cloneElement(node, { ...node.props, children: renderProgressive(node.props.children, counter) });
      }
      counter.val += 1;
      return node;
    }

    return node;
  };

  const counter = { val: 0 };
  return <span className="inline">{renderProgressive(content, counter)}</span>;
}

const AVATAR_PALETTE: Record<
  NaiaEmotion,
  {
    glow: string;
    dropShadow: string;
    focusDropShadow: string;
    stroke: string;
    eye: string;
    antenna: string;
    badge: string;
    tooltipBorder: string;
    statusLabel: string;
    statusNote: string;
    deckBorder: string;
    deckTopLine: string;
    deckDivider: string;
  }
> = {
  neutral: {
    glow: 'bg-cyan-400/30',
    dropShadow: 'drop-shadow-[0_4px_12px_rgba(34,211,238,0.28)]',
    focusDropShadow: 'group-focus-visible:drop-shadow-[0_0_10px_rgba(34,211,238,0.95)]',
    stroke: '#22d3ee',
    eye: '#67e8f9',
    antenna: '#22d3ee',
    badge: 'text-cyan-300 bg-cyan-950/70 border-cyan-500/35',
    tooltipBorder: 'border-cyan-500/35',
    statusLabel: 'En ligne',
    statusNote: "Votre alliée IA : elle vous guide pour empêcher HYDRA de gaspiller l'eau de la ville.",
    deckBorder: 'border-cyan-400/25',
    deckTopLine: 'via-cyan-400/55',
    deckDivider: 'border-cyan-400/15',
  },
  alert: {
    glow: 'bg-amber-400/35',
    dropShadow: 'drop-shadow-[0_4px_12px_rgba(245,158,11,0.32)]',
    focusDropShadow: 'group-focus-visible:drop-shadow-[0_0_10px_rgba(245,158,11,0.95)]',
    stroke: '#f59e0b',
    eye: '#fbbf24',
    antenna: '#ef4444',
    badge: 'text-amber-300 bg-amber-950/70 border-amber-500/40',
    tooltipBorder: 'border-amber-500/40',
    statusLabel: 'Attention',
    statusNote: 'Une erreur a été détectée : lisez son message pour corriger le tir.',
    deckBorder: 'border-amber-400/35',
    deckTopLine: 'via-amber-400/60',
    deckDivider: 'border-amber-400/20',
  },
  happy: {
    glow: 'bg-emerald-400/30',
    dropShadow: 'drop-shadow-[0_4px_12px_rgba(16,185,129,0.3)]',
    focusDropShadow: 'group-focus-visible:drop-shadow-[0_0_10px_rgba(16,185,129,0.95)]',
    stroke: '#10b981',
    eye: '#34d399',
    antenna: '#34d399',
    badge: 'text-emerald-300 bg-emerald-950/70 border-emerald-500/40',
    tooltipBorder: 'border-emerald-500/40',
    statusLabel: 'Bravo !',
    statusNote: "Étape réussie ! Les réserves d'eau sont protégées sur ce secteur.",
    deckBorder: 'border-emerald-400/28',
    deckTopLine: 'via-emerald-400/55',
    deckDivider: 'border-emerald-400/18',
  },
  thinking: {
    glow: 'bg-indigo-400/30',
    dropShadow: 'drop-shadow-[0_4px_12px_rgba(129,140,248,0.3)]',
    focusDropShadow: 'group-focus-visible:drop-shadow-[0_0_10px_rgba(129,140,248,0.95)]',
    stroke: '#818cf8',
    eye: '#a5b4fc',
    antenna: '#c084fc',
    badge: 'text-indigo-300 bg-indigo-950/70 border-indigo-500/40',
    tooltipBorder: 'border-indigo-500/40',
    statusLabel: 'Indice',
    statusNote: "Elle vous partage une piste pour vous aider à résoudre l'énigme.",
    deckBorder: 'border-indigo-400/35',
    deckTopLine: 'via-indigo-400/60',
    deckDivider: 'border-indigo-400/20',
  },
  sad: {
    glow: 'bg-sky-400/28',
    dropShadow: 'drop-shadow-[0_4px_12px_rgba(96,165,250,0.28)]',
    focusDropShadow: 'group-focus-visible:drop-shadow-[0_0_10px_rgba(96,165,250,0.95)]',
    stroke: '#60a5fa',
    eye: '#93c5fd',
    antenna: '#7dd3fc',
    badge: 'text-sky-300 bg-sky-950/70 border-sky-500/40',
    tooltipBorder: 'border-sky-500/40',
    statusLabel: 'Inquiète',
    statusNote: "Les réserves d'eau baissent : elle compte sur vous pour protéger le bassin.",
    deckBorder: 'border-sky-400/30',
    deckTopLine: 'via-sky-400/55',
    deckDivider: 'border-sky-400/18',
  },
};

/**
 * Expressive SVG droplet-bot mascot representing NAÏA, with hover micro-interaction,
 * click-to-speak voice synthesis trigger, and an identity + live status tooltip rendered via fixed portal.
 */
export function NaiaAvatar({
  emotion = 'neutral',
  size = 'md',
  isSpeaking = false,
  isMuted = false,
  tooltipBoundaryRef,
  onToggleSpeech,
  disableTooltip = false,
  hasUnread = false,
  onActivate,
  ariaLabel,
  ariaExpanded,
  statusNote,
}: {
  emotion?: NaiaEmotion;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isSpeaking?: boolean;
  isMuted?: boolean;
  tooltipBoundaryRef?: React.RefObject<HTMLElement | null>;
  onToggleSpeech?: (e: React.MouseEvent | React.KeyboardEvent) => void;
  disableTooltip?: boolean;
  hasUnread?: boolean;
  onActivate?: (e: React.MouseEvent | React.KeyboardEvent) => void;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  statusNote?: string;
}) {
  const gradId = useId();
  const prefersReducedMotion = useReducedMotion();
  const pal = AVATAR_PALETTE[emotion];
  const dims =
    size === 'xs'
      ? 'w-6 h-8'
      : size === 'sm'
      ? 'w-8 h-11'
      : size === 'lg'
      ? 'w-12 h-16 sm:w-14 sm:h-[74px]'
      : size === 'xl'
      ? 'w-16 h-[84px] sm:w-[74px] sm:h-[98px]'
      : 'w-9 h-12 sm:w-10 sm:h-13';

  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const isOpen = isHovered || isPinned;
  const isTooltipOpen = !disableTooltip && isOpen;
  const isActive = isOpen || isSpeaking || hasUnread;

  const avatarRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [tooltipPos, setTooltipPos] = useState({ top: 0, left: 0, arrowLeft: 128, placeBelow: false });

  const updatePosition = useCallback(() => {
    if (!avatarRef.current) return;
    const rect = avatarRef.current.getBoundingClientRect();
    const boundaryRect = tooltipBoundaryRef?.current?.getBoundingClientRect() ?? null;
    const tooltipWidth = 256; // w-64 = 16rem = 256px
    const halfTooltip = tooltipWidth / 2;
    const avatarCenterX = rect.left + rect.width / 2;

    let targetLeft = boundaryRect
      ? Math.max(boundaryRect.left + halfTooltip, avatarCenterX)
      : avatarCenterX;

    if (targetLeft + halfTooltip > window.innerWidth - 16) {
      targetLeft = window.innerWidth - 16 - halfTooltip;
    } else if (targetLeft - halfTooltip < 16) {
      targetLeft = 16 + halfTooltip;
    }

    const tooltipLeftEdge = targetLeft - halfTooltip;
    const arrowLeft = avatarCenterX - tooltipLeftEdge;

    const anchorTop = boundaryRect ? Math.min(rect.top, boundaryRect.top) : rect.top;
    const anchorBottom = boundaryRect ? Math.max(rect.bottom, boundaryRect.bottom) : rect.bottom;
    const placeBelow = anchorTop < 165;

    setTooltipPos({
      top: placeBelow ? anchorBottom : anchorTop,
      left: targetLeft,
      arrowLeft: Math.max(18, Math.min(tooltipWidth - 18, arrowLeft)),
      placeBelow,
    });
  }, [tooltipBoundaryRef]);

  useEffect(() => {
    if (!isTooltipOpen) return;
    updatePosition();
    window.addEventListener('scroll', updatePosition, { passive: true, capture: true });
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, { capture: true });
      window.removeEventListener('resize', updatePosition);
    };
  }, [isTooltipOpen, updatePosition]);

  useEffect(() => {
    if (disableTooltip || !isPinned) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (avatarRef.current?.contains(target) || tooltipRef.current?.contains(target)) return;
      setIsPinned(false);
      setIsHovered(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPinned(false);
        setIsHovered(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [disableTooltip, isPinned]);

  const handleActivate = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (onActivate) {
      onActivate(e);
      return;
    }
    if (onToggleSpeech) {
      onToggleSpeech(e);
      return;
    }
    if (disableTooltip) return;
    setIsPinned((prev) => {
      const next = !prev;
      if (!next) setIsHovered(false);
      return next;
    });
  };

  return (
    <>
      <button
        ref={avatarRef}
        type="button"
        aria-expanded={ariaExpanded ?? (disableTooltip ? undefined : isTooltipOpen)}
        aria-pressed={onToggleSpeech ? isSpeaking : undefined}
        aria-label={
          ariaLabel ??
          (onToggleSpeech
            ? isMuted
              ? 'Son coupé : activez le son dans la barre du haut pour écouter NAÏA'
              : isSpeaking
              ? 'NAÏA — Arrêter la lecture vocale'
              : 'NAÏA — Cliquer pour écouter le message'
            : `NAÏA — Votre alliée IA (${pal.statusLabel})`)
        }
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={handleActivate}
        className={`group relative ${dims} shrink-0 flex items-center justify-center select-none cursor-pointer bg-transparent border-0 p-0 focus:outline-none focus-visible:outline-none`}
      >
        <div
          className={`w-full h-full relative flex items-center justify-center ${
            prefersReducedMotion ? '' : 'naia-float'
          }`}
        >
          <motion.div
            animate={
              prefersReducedMotion
                ? { scale: isActive ? 1.05 : 1 }
                : isOpen
                ? { y: -3, scale: 1.1, rotate: [null, -6, 5, -2, 0] }
                : { y: 0, scale: 1, rotate: 0 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.15 }
                : isOpen
                ? {
                    y: { duration: 0.3, ease: EASE_OUT_EXPO },
                    scale: { duration: 0.3, ease: EASE_OUT_EXPO },
                    rotate: { duration: 0.42, ease: 'easeInOut' },
                  }
                : { duration: 0.3, ease: EASE_OUT_EXPO }
            }
            className="w-full h-full relative flex items-center justify-center"
          >
            <div
              className={`w-full h-full relative flex items-center justify-center ${
                isSpeaking && !prefersReducedMotion ? 'naia-speak-bob' : ''
              }`}
            >
              <div
                className={`absolute inset-x-0.5 inset-y-1.5 rounded-full blur-md transition-all duration-300 pointer-events-none ${pal.glow} ${
                  isActive ? 'scale-125 opacity-100' : 'scale-100 opacity-85'
                } group-focus-visible:scale-150 group-focus-visible:opacity-100`}
              />
              <svg
                viewBox="10 0 44 59"
                className={`w-full h-full relative z-10 overflow-visible transition-[filter] duration-300 ${
                  size === 'xl'
                    ? 'drop-shadow-[0_10px_26px_rgba(2,6,23,0.92)]'
                    : size === 'lg'
                    ? 'drop-shadow-[0_6px_18px_rgba(2,6,23,0.92)]'
                    : pal.dropShadow
                } ${pal.focusDropShadow}`}
              >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
              </defs>

              {/* Antenna */}
              <line x1="32" y1="10" x2="32" y2="4" stroke={pal.stroke} strokeWidth="2" strokeLinecap="round" />
              {isActive && !prefersReducedMotion && (
                <circle
                  cx="32"
                  cy="4"
                  r="2.6"
                  fill="none"
                  stroke={pal.antenna}
                  strokeWidth="1.2"
                  className="naia-antenna-ring"
                  style={{
                    transformOrigin: '32px 4px',
                    animationDuration: isSpeaking ? '0.75s' : '1s',
                  }}
                />
              )}
              <circle
                cx="32"
                cy="4"
                r="2.6"
                fill={pal.antenna}
                opacity={prefersReducedMotion ? 0.9 : undefined}
                className={
                  prefersReducedMotion
                    ? undefined
                    : isActive || emotion === 'alert'
                    ? 'naia-antenna-active'
                    : 'naia-antenna-idle'
                }
                style={{ transformOrigin: '32px 4px' }}
              />

              {/* Cyber Water-Drop Silhouette */}
              <path
                d="M32 9 C32 9 50 25 50 38.5 C50 48.7 41.9 56 32 56 C22.1 56 14 48.7 14 38.5 C14 25 32 9 32 9 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth={isActive ? '2.5' : '2.2'}
              />

              {/* Specular Water Highlight */}
              <path
                d="M25 19 C22 23 19.5 28 19 33"
                fill="none"
                stroke={isActive ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.22)'}
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Dark Visor */}
              <rect
                x="19"
                y="29"
                width="26"
                height="16"
                rx="7.5"
                fill="#020617"
                stroke={isActive ? 'rgba(103,232,249,0.45)' : 'rgba(148,163,184,0.25)'}
                strokeWidth="1"
              />

              {/* Subtle glowing cheek blushes on hover or while speaking */}
              {isActive && (
                <>
                  <ellipse cx="22.8" cy="39.8" rx="1.7" ry="1" fill={pal.eye} opacity="0.38" />
                  <ellipse cx="41.2" cy="39.8" rx="1.7" ry="1" fill={pal.eye} opacity="0.38" />
                </>
              )}

              {/* Expressive Eyes & Mouth */}
              {isSpeaking ? (
                <>
                  <path d="M23.5 36.2 Q26.5 32.5 29.5 36.2" fill="none" stroke={pal.eye} strokeWidth="2.3" strokeLinecap="round" />
                  <path d="M34.5 36.2 Q37.5 32.5 40.5 36.2" fill="none" stroke={pal.eye} strokeWidth="2.3" strokeLinecap="round" />
                  <ellipse
                    cx="32"
                    cy="41.3"
                    rx="2.6"
                    ry="1.7"
                    fill={pal.eye}
                    className={prefersReducedMotion ? undefined : 'naia-speak-mouth'}
                    style={{ transformOrigin: '32px 41.3px' }}
                  />
                </>
              ) : isOpen && (emotion === 'neutral' || emotion === 'happy') ? (
                <>
                  {/* Playful wink & cheerful smile on hover */}
                  <path d="M23.5 36.5 Q26.5 32.3 29.5 36.5" fill="none" stroke={pal.eye} strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M34.5 35.8 Q37.5 33 40.5 36.2" fill="none" stroke={pal.eye} strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M28 40.3 Q32 43.5 36 40.3" fill="none" stroke={pal.eye} strokeWidth="1.9" strokeLinecap="round" />
                </>
              ) : emotion === 'happy' ? (
                <>
                  <path d="M23.5 36.5 Q26.5 32.5 29.5 36.5" fill="none" stroke={pal.eye} strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M34.5 36.5 Q37.5 32.5 40.5 36.5" fill="none" stroke={pal.eye} strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M28.5 40.5 Q32 43.2 35.5 40.5" fill="none" stroke={pal.eye} strokeWidth="1.8" strokeLinecap="round" />
                </>
              ) : emotion === 'alert' ? (
                <>
                  {/* Sourcils inquiets remontés au centre */}
                  <path d="M22.5 34.8 Q25.8 33.0 29.2 33.4" fill="none" stroke={pal.eye} strokeWidth="1.7" strokeLinecap="round" />
                  <path d="M41.5 34.8 Q38.2 33.0 34.8 33.4" fill="none" stroke={pal.eye} strokeWidth="1.7" strokeLinecap="round" />
                  <ellipse cx="26.5" cy="37.4" rx="2.1" ry={isOpen ? 2.5 : 2.25} fill={pal.eye} />
                  <circle cx="27.3" cy="36.6" r="0.6" fill="#ffffff" opacity="0.85" />
                  <ellipse cx="37.5" cy="37.4" rx="2.1" ry={isOpen ? 2.5 : 2.25} fill={pal.eye} />
                  <circle cx="38.3" cy="36.6" r="0.6" fill="#ffffff" opacity="0.85" />
                  <path d="M29.2 42.1 Q32 40.3 34.8 42.1" fill="none" stroke={pal.eye} strokeWidth="1.6" strokeLinecap="round" opacity="0.88" />
                </>
              ) : emotion === 'sad' ? (
                <>
                  {/* Sourcils tombants doux + grands yeux abaissés + petite larme */}
                  <path d="M22.2 35.6 Q25.5 34.2 28.8 32.8" fill="none" stroke={pal.eye} strokeWidth="1.65" strokeLinecap="round" />
                  <path d="M41.8 35.6 Q38.5 34.2 35.2 32.8" fill="none" stroke={pal.eye} strokeWidth="1.65" strokeLinecap="round" />
                  <ellipse cx="26.5" cy="38.1" rx="2.15" ry="2.4" fill={pal.eye} />
                  <circle cx="27.3" cy="37.2" r="0.7" fill="#ffffff" opacity="0.9" />
                  <ellipse cx="37.5" cy="38.1" rx="2.15" ry="2.4" fill={pal.eye} />
                  <circle cx="38.3" cy="37.2" r="0.7" fill="#ffffff" opacity="0.9" />
                  <circle cx="23.5" cy="40.6" r="0.95" fill="#7dd3fc" opacity="0.85" />
                  <path d="M28.8 42.5 Q32 40.1 35.2 42.5" fill="none" stroke={pal.eye} strokeWidth="1.6" strokeLinecap="round" opacity="0.88" />
                </>
              ) : emotion === 'thinking' ? (
                <>
                  <circle cx="26.5" cy="36.5" r="2.4" fill={pal.eye} />
                  <ellipse cx="37.5" cy="35.5" rx="2.4" ry={isOpen ? '2.1' : '1.6'} fill={pal.eye} />
                  <circle cx="34.5" cy="41.5" r="1.2" fill={pal.eye} opacity="0.85" />
                </>
              ) : (
                <>
                  <ellipse
                    cx="26.5"
                    cy="36.5"
                    rx="2.3"
                    ry="2.8"
                    fill={pal.eye}
                    className={prefersReducedMotion ? undefined : 'naia-eye-blink'}
                    style={{ transformOrigin: '26.5px 36.5px' }}
                  />
                  <ellipse
                    cx="37.5"
                    cy="36.5"
                    rx="2.3"
                    ry="2.8"
                    fill={pal.eye}
                    className={prefersReducedMotion ? undefined : 'naia-eye-blink'}
                    style={{ transformOrigin: '37.5px 36.5px' }}
                  />
                  <path d="M29 41 Q32 42.6 35 41" fill="none" stroke={pal.eye} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
                </>
              )}
              </svg>
            </div>
          </motion.div>
        </div>
      </button>

      {typeof document !== 'undefined' &&
        !disableTooltip &&
        createPortal(
          <AnimatePresence>
            {isTooltipOpen && (
              <motion.div
                ref={tooltipRef}
                role="tooltip"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  top: tooltipPos.placeBelow ? tooltipPos.top + 12 : tooltipPos.top - 12,
                  left: tooltipPos.left,
                  zIndex: 999999,
                  pointerEvents: isPinned ? 'auto' : 'none',
                }}
                initial={{
                  opacity: 0,
                  y: tooltipPos.placeBelow ? '-6px' : 'calc(-100% + 6px)',
                  x: '-50%',
                  scale: 0.95,
                }}
                animate={{
                  opacity: 1,
                  y: tooltipPos.placeBelow ? '0%' : '-100%',
                  x: '-50%',
                  scale: 1,
                  transition: { duration: 0.18, ease: EASE_OUT_EXPO },
                }}
                exit={{
                  opacity: 0,
                  y: tooltipPos.placeBelow ? '-4px' : 'calc(-100% + 4px)',
                  x: '-50%',
                  scale: 0.96,
                  transition: { duration: 0.12, ease: EASE_IN_OUT },
                }}
                className={`w-64 p-3 bg-slate-900/95 backdrop-blur-xl border ${pal.tooltipBorder} rounded-xl shadow-2xl text-left font-sans normal-case tracking-normal`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-mono text-xs font-black uppercase tracking-[0.18em] text-cyan-300">
                    NAÏA
                  </span>
                  <span
                    className={`inline-flex items-center text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0 ${pal.badge}`}
                  >
                    {pal.statusLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-200/90 leading-snug font-normal">
                  {statusNote ?? pal.statusNote}
                </p>

                {onToggleSpeech && (
                  <div className={`mt-2 pt-1.5 border-t border-white/[0.08] flex items-center gap-1.5 text-[11px] font-medium ${isMuted ? 'text-slate-400' : 'text-cyan-300'}`}>
                    {isMuted ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Son coupé : activez le son dans la barre du haut pour écouter NAÏA</span>
                      </>
                    ) : isSpeaking ? (
                      <>
                        <Square className="w-2.5 h-2.5 fill-current text-cyan-300 shrink-0" />
                        <span>Lecture en cours · Cliquez pour arrêter</span>
                      </>
                    ) : (
                      <>
                        <AudioLines className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>Cliquez sur NAÏA pour écouter</span>
                      </>
                    )}
                  </div>
                )}

                {tooltipPos.placeBelow ? (
                  <>
                    <span
                      className="absolute bottom-full border-[7px] border-transparent border-b-slate-700/80 -translate-x-1/2"
                      style={{ left: `${tooltipPos.arrowLeft}px` }}
                    />
                    <span
                      className="absolute bottom-[calc(100%-1px)] border-[7px] border-transparent border-b-slate-900 -translate-x-1/2"
                      style={{ left: `${tooltipPos.arrowLeft}px` }}
                    />
                  </>
                ) : (
                  <>
                    <span
                      className="absolute top-full border-[7px] border-transparent border-t-slate-700/80 -translate-x-1/2"
                      style={{ left: `${tooltipPos.arrowLeft}px` }}
                    />
                    <span
                      className="absolute top-[calc(100%-1px)] border-[7px] border-transparent border-t-slate-900 -translate-x-1/2"
                      style={{ left: `${tooltipPos.arrowLeft}px` }}
                    />
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

interface NaiaDialogueProps {
  message: React.ReactNode;
  emotion?: NaiaEmotion;
  objective?: React.ReactNode;
  objectiveChips?: React.ReactNode;
  hydra?: HydraLogData | null;
  reaction?: { message: React.ReactNode; emotion?: NaiaEmotion } | null;
  successFeedback?: { title?: React.ReactNode; message: React.ReactNode } | null;
  /** @deprecated Conservé pour compatibilité ; la correction reste consultable sans bouton de fermeture destructif. */
  onDismissReaction?: () => void;
  hideHintButton?: boolean;
  hintStep?: number;
  typingDelayMs?: number;
  variant?: 'default' | 'deck' | 'minimal';
  deckActionSlot?: React.ReactNode;
  deckFooterSlot?: React.ReactNode;
  avatarStatusNote?: string;
}

export default function NaiaDialogue({
  message,
  emotion = 'neutral',
  objective,
  objectiveChips,
  hydra,
  reaction,
  successFeedback = null,
  hideHintButton = false,
  hintStep,
  typingDelayMs = 0,
  variant = 'default',
  deckActionSlot,
  deckFooterSlot,
  avatarStatusNote,
}: NaiaDialogueProps) {
  const hintCtx = useNaiaHints();
  const rootRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const contentKey = useMemo(() => extractNodeText(message), [message]);
  const successKey = useMemo(
    () => (successFeedback ? extractNodeText(successFeedback.message) : ''),
    [successFeedback]
  );
  const successTitleText = useMemo(
    () => (successFeedback?.title ? extractNodeText(successFeedback.title) : ''),
    [successFeedback?.title]
  );
  const objectiveText = useMemo(() => {
    const obj = objective ? extractNodeText(objective).replace(/\s+/g, ' ').trim() : '';
    const chips = objectiveChips ? extractChipsText(objectiveChips) : '';
    if (obj && chips) {
      return /[:.!?]$/.test(obj) ? `${obj} ${chips}` : `${obj} · ${chips}`;
    }
    return obj || chips;
  }, [objective, objectiveChips]);
  const effectiveObjectiveText = objectiveText || hintCtx?.objectiveText || '';
  const isAudioMuted = hintCtx?.isMuted ?? soundManager.isMuted;
  const incomingReactionKey = useMemo(
    () => (reaction ? extractNodeText(reaction.message) : ''),
    [reaction]
  );
  const reactionRef = useRef(reaction);
  reactionRef.current = reaction;

  const tabPillId = useId();
  const [speechAvailable, setSpeechAvailable] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [preferBriefing, setPreferBriefing] = useState(false);
  const [rememberedReaction, setRememberedReaction] = useState<{
    message: React.ReactNode;
    emotion?: NaiaEmotion;
  } | null>(null);
  const [hasReadHint, setHasReadHint] = useState(false);

  const [skipRequested, setSkipRequested] = useState(() => Boolean(prefersReducedMotion));
  const [isTyping, setIsTyping] = useState(() => !prefersReducedMotion);

  const setIsHintOpen = hintCtx?.setIsHintOpen;

  // Mémorise la dernière correction de l'étape en cours pour éviter que la barre d'onglets
  // ne disparaisse pendant que l'élève ajuste ses commandes, jusqu'au succès ou changement d'étape.
  const effectiveReaction = reaction ?? (emotion === 'happy' ? null : rememberedReaction);
  const reactionKey = useMemo(
    () => (effectiveReaction ? extractNodeText(effectiveReaction.message) : ''),
    [effectiveReaction]
  );

  const levelHint = hintCtx ? getLevelHint(hintCtx.level, hintStep) : null;
  // L'indice de NAÏA ne se débloque qu'après une réponse erronée sur l'étape en cours.
  const canShowHintControl = Boolean(
    hintCtx && levelHint && !hideHintButton && emotion !== 'happy' && effectiveReaction && !successFeedback
  );
  const isHintOpen = Boolean(hintCtx?.isHintOpen && canShowHintControl);
  const showUnreadHintCue = canShowHintControl && !hasReadHint && !isHintOpen;

  const activeChannel: 'success' | 'hint' | 'reaction' | 'briefing' = successFeedback
    ? 'success'
    : isHintOpen
    ? 'hint'
    : effectiveReaction && !preferBriefing
    ? 'reaction'
    : 'briefing';

  const effectiveEmotion: NaiaEmotion =
    activeChannel === 'success'
      ? 'happy'
      : activeChannel === 'reaction'
      ? effectiveReaction?.emotion ?? 'alert'
      : emotion === 'happy'
      ? 'happy'
      : activeChannel === 'hint'
      ? 'thinking'
      : emotion;

  useEffect(() => {
    setRememberedReaction(null);
    setHasReadHint(false);
    setPreferBriefing(false);
    setIsHintOpen?.(false);
  }, [hintCtx?.level, hintStep, setIsHintOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    setSpeechAvailable(true);
    const warmUpVoices = () => {
      pickNaiaVoice();
    };
    warmUpVoices();
    const retryTimer = setTimeout(warmUpVoices, 250);
    window.speechSynthesis.addEventListener?.('voiceschanged', warmUpVoices);
    return () => {
      clearTimeout(retryTimer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', warmUpVoices);
    };
  }, []);

  const stopSpeech = useCallback(() => {
    naiaSpeech.stop(false);
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    stopSpeech();
    return () => stopSpeech();
  }, [activeChannel, contentKey, reactionKey, successKey, levelHint, stopSpeech]);

  useEffect(() => {
    const handleExternalStop = () => setIsSpeaking(false);
    window.addEventListener('naiaStopSpeech', handleExternalStop);
    return () => window.removeEventListener('naiaStopSpeech', handleExternalStop);
  }, []);

  const handleToggleSpeech = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (soundManager.isMuted || isAudioMuted) {
      stopSpeech();
      return;
    }

    if (isSpeaking) {
      stopSpeech();
      return;
    }

    let blocks: string[] = [];
    if (activeChannel === 'success' && successKey) {
      blocks = [successTitleText, successKey].filter(Boolean);
    } else if (activeChannel === 'reaction' && reactionKey) {
      blocks = [reactionKey];
    } else if (activeChannel === 'hint' && levelHint) {
      blocks = [`Indice : ${levelHint}`];
    } else {
      blocks = [
        contentKey,
        effectiveObjectiveText ? `Objectif : ${effectiveObjectiveText}` : '',
      ].filter(Boolean);
    }

    if (!blocks.length) return;

    setSkipRequested(true);
    setIsTyping(false);

    naiaSpeech.speak({
      blocks,
      emotion: effectiveEmotion,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  // When a new reaction arrives, NAÏA immediately switches to Correction and scrolls into view if needed
  useEffect(() => {
    if (!incomingReactionKey) return;
    if (reactionRef.current) {
      setRememberedReaction(reactionRef.current);
    }
    setPreferBriefing(false);
    setIsHintOpen?.(false);
    setSkipRequested(true);
    setIsTyping(false);

    const rafId = requestAnimationFrame(() => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 64;
      if (rect.top < headerBottom || rect.bottom > window.innerHeight) {
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'nearest' });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [incomingReactionKey, setIsHintOpen]);

  // Stop typewriter when switching to Hint channel
  useEffect(() => {
    if (isHintOpen) {
      setHasReadHint(true);
      setSkipRequested(true);
      setIsTyping(false);
    }
  }, [isHintOpen]);

  // Reset typewriter when a new phase/step dialogue arrives
  useEffect(() => {
    setPreferBriefing(false);
    setSkipRequested(Boolean(prefersReducedMotion));
    setIsTyping(!prefersReducedMotion);
  }, [contentKey, prefersReducedMotion]);

  useEffect(() => {
    if (emotion === 'happy') {
      setRememberedReaction(null);
      setHasReadHint(false);
      setIsHintOpen?.(false);
      setPreferBriefing(false);
    }
  }, [emotion, setIsHintOpen]);

  const handleTypingStateChange = useCallback((typing: boolean) => {
    setIsTyping(typing);
    if (!typing) {
      setSkipRequested(true);
    }
  }, []);

  const handleSelectBriefing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHintOpen?.(false);
    setPreferBriefing(true);
  };

  const handleSelectReaction = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHintOpen?.(false);
    setPreferBriefing(false);
  };

  const handleSelectHint = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!hintCtx) return;
    setHasReadHint(true);
    setSkipRequested(true);
    setIsTyping(false);
    hintCtx.setIsHintOpen(true);
  };

  const moodStyles: Record<
    NaiaEmotion,
    {
      bubbleSurface: string;
      tag: string;
      text: string;
    }
  > = {
    neutral: {
      bubbleSurface:
        'bg-gradient-to-br from-cyan-950/60 via-slate-900/75 to-slate-950/80 border-cyan-400/25 shadow-[inset_0_1px_0_rgba(103,232,249,0.12),0_10px_28px_rgba(0,0,0,0.28)]',
      tag: 'text-cyan-300',
      text: 'text-slate-100/95',
    },
    alert: {
      bubbleSurface:
        'bg-gradient-to-br from-amber-950/70 via-slate-900/80 to-slate-950/85 border-amber-400/40 shadow-[inset_0_1px_0_rgba(251,191,36,0.14),0_10px_28px_rgba(0,0,0,0.32)]',
      tag: 'text-amber-300',
      text: 'text-amber-50',
    },
    thinking: {
      bubbleSurface:
        'bg-gradient-to-br from-indigo-950/70 via-slate-900/80 to-slate-950/85 border-indigo-400/40 shadow-[inset_0_1px_0_rgba(129,140,248,0.14),0_10px_28px_rgba(0,0,0,0.3)]',
      tag: 'text-indigo-300',
      text: 'text-indigo-50/95',
    },
    happy: {
      bubbleSurface:
        'bg-gradient-to-br from-emerald-950/60 via-slate-900/75 to-slate-950/80 border-emerald-400/35 shadow-[inset_0_1px_0_rgba(52,211,153,0.14),0_10px_28px_rgba(0,0,0,0.28)]',
      tag: 'text-emerald-300',
      text: 'text-slate-100',
    },
    sad: {
      bubbleSurface:
        'bg-gradient-to-br from-sky-950/65 via-slate-900/80 to-slate-950/85 border-sky-400/35 shadow-[inset_0_1px_0_rgba(96,165,250,0.14),0_10px_28px_rgba(0,0,0,0.3)]',
      tag: 'text-sky-300',
      text: 'text-slate-100',
    },
  };

  const currentMood = moodStyles[effectiveEmotion];
  const currentPal = AVATAR_PALETTE[effectiveEmotion];
  const hasSegmentedControl = Boolean(effectiveReaction) && activeChannel !== 'success';

  const speakerLabel = hasSegmentedControl
    ? 'NAÏA'
    : emotion === 'happy' || activeChannel === 'success'
    ? objective
      ? 'NAÏA · Validé'
      : 'NAÏA'
    : emotion === 'alert'
    ? 'NAÏA · Alerte'
    : emotion === 'sad'
    ? 'NAÏA · Inquiète'
    : 'NAÏA';

  const speechMotionKey =
    activeChannel === 'success'
      ? `success-${successKey}`
      : activeChannel === 'reaction'
      ? `reaction-${reactionKey}`
      : activeChannel === 'hint'
      ? `hint-${hintStep ?? 0}`
      : `briefing-${contentKey}`;

  const pillSpring = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 460, damping: 34 };

  const speakerHeaderBar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 font-mono">
        <span
          className={`text-[10px] font-bold uppercase tracking-[0.16em] transition-colors duration-300 ${currentMood.tag}`}
        >
          {speakerLabel}
        </span>

        {isSpeaking && (
          <span
            className={`inline-flex items-end gap-[2px] h-2.5 ${currentMood.tag}`}
            aria-label="Lecture vocale en cours"
          >
            <span
              className="w-[2px] h-full rounded-full bg-current naia-eq-bar"
              style={{ animationDelay: '0s' }}
            />
            <span
              className="w-[2px] h-full rounded-full bg-current naia-eq-bar"
              style={{ animationDelay: '0.18s' }}
            />
            <span
              className="w-[2px] h-full rounded-full bg-current naia-eq-bar"
              style={{ animationDelay: '0.36s' }}
            />
          </span>
        )}
      </div>

      {hasSegmentedControl && (
        <motion.div
          role="tablist"
          aria-label="Canaux de dialogue de NAÏA"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center p-0.5 rounded-full bg-slate-950/75 border border-white/[0.09] gap-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeChannel === 'briefing'}
            onClick={handleSelectBriefing}
            className={`relative px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeChannel === 'briefing'
                ? emotion === 'alert'
                  ? 'text-amber-100'
                  : 'text-cyan-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeChannel === 'briefing' && (
              <motion.span
                layoutId={tabPillId}
                transition={pillSpring}
                className={`absolute inset-0 rounded-full border ${
                  emotion === 'alert'
                    ? 'bg-amber-400/15 border-amber-400/35'
                    : 'bg-cyan-400/15 border-cyan-400/35'
                }`}
              />
            )}
            <span className="relative z-10">Briefing</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeChannel === 'reaction'}
            onClick={handleSelectReaction}
            className={`relative inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeChannel === 'reaction'
                ? 'text-amber-100'
                : 'text-slate-400 hover:text-amber-200'
            }`}
          >
            {activeChannel === 'reaction' && (
              <motion.span
                layoutId={tabPillId}
                transition={pillSpring}
                className="absolute inset-0 rounded-full bg-amber-400/20 border border-amber-400/45"
              />
            )}
            <span className="relative z-10">Correction</span>
          </button>

          {canShowHintControl && hintCtx && (
            <button
              type="button"
              role="tab"
              aria-selected={activeChannel === 'hint'}
              title={
                showUnreadHintCue
                  ? 'Nouvel indice débloqué pour cette étape'
                  : "Afficher l'indice de NAÏA"
              }
              onClick={handleSelectHint}
              className={`relative inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeChannel === 'hint'
                  ? 'text-indigo-100'
                  : showUnreadHintCue
                  ? 'text-slate-200 hover:text-indigo-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {activeChannel === 'hint' && (
                <motion.span
                  layoutId={tabPillId}
                  transition={pillSpring}
                  className="absolute inset-0 rounded-full bg-indigo-400/20 border border-indigo-400/45"
                />
              )}
              <Lightbulb
                className={`relative z-10 w-3 h-3 shrink-0 transition-colors ${
                  activeChannel === 'hint'
                    ? 'text-indigo-300 fill-indigo-400/20'
                    : showUnreadHintCue
                    ? 'text-indigo-300 fill-indigo-400/25 drop-shadow-[0_0_3px_rgba(129,140,248,0.45)]'
                    : 'text-slate-400'
                }`}
              />
              <span className="relative z-10">Indice</span>
            </button>
          )}
        </motion.div>
      )}
    </div>
  );

  const speechBody = (
    <div
      className={`${
        variant === 'minimal'
          ? 'text-xs sm:text-[13px] leading-snug'
          : 'text-[13px] sm:text-sm leading-relaxed'
      } font-normal min-w-0 ${
        hasSegmentedControl ? 'sm:min-h-[2.2rem]' : ''
      } ${currentMood.text}`}
      role={activeChannel === 'reaction' || activeChannel === 'success' ? 'status' : undefined}
      aria-live={activeChannel === 'reaction' || activeChannel === 'success' ? 'polite' : undefined}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={speechMotionKey}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT_EXPO } }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -3, transition: { duration: 0.1 } }}
        >
          {activeChannel === 'success' && successFeedback ? (
            <span>{successFeedback.message}</span>
          ) : activeChannel === 'reaction' && effectiveReaction ? (
            <span>{effectiveReaction.message}</span>
          ) : activeChannel === 'hint' && levelHint && hintCtx ? (
            <span>{levelHint}</span>
          ) : (
            <TypewriterNode
              content={message}
              contentKey={contentKey}
              skipRequested={skipRequested}
              typingDelayMs={typingDelayMs}
              onTypingStateChange={handleTypingStateChange}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  if (variant === 'deck') {
    return (
      <motion.div
        ref={rootRef}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
        className="w-full font-sans scroll-mt-20"
      >
        <div
          className={`relative rounded-2xl bg-slate-950/82 backdrop-blur-xl border ${currentPal.deckBorder} shadow-[inset_0_1px_0_rgba(103,232,249,0.16),0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden transition-colors duration-300`}
        >
          {/* Top specular hairline */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent ${currentPal.deckTopLine} to-transparent`}
          />

          {/* Subtle atmospheric sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(34,211,238,0.05),transparent_55%)]"
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-stretch">
            {/* Left Floating NAÏA + Center Dialogue */}
            <div
              onClick={() => {
                if (activeChannel === 'briefing' && isTyping) {
                  setSkipRequested(true);
                  setIsTyping(false);
                }
              }}
              className={`flex-1 min-w-0 flex items-start sm:items-center gap-3.5 sm:gap-4 px-4 py-3 sm:px-5 sm:py-3.5 ${
                activeChannel === 'briefing' && isTyping ? 'cursor-pointer' : ''
              }`}
            >
              <motion.div
                key={activeChannel}
                initial={prefersReducedMotion ? false : { scale: 0.94 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                className="shrink-0 pl-0.5"
              >
                <NaiaAvatar
                  emotion={effectiveEmotion}
                  size="md"
                  isSpeaking={isSpeaking}
                  isMuted={isAudioMuted}
                  tooltipBoundaryRef={rootRef}
                  onToggleSpeech={speechAvailable ? handleToggleSpeech : undefined}
                  statusNote={activeChannel === 'briefing' ? avatarStatusNote : undefined}
                />
              </motion.div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                {speakerHeaderBar}
                {speechBody}
              </div>
            </div>

            {/* Right Integrated Action Zone (Lives / Status + Primary Tactical CTA) */}
            {deckActionSlot && (
              <div
                className={`shrink-0 lg:w-[276px] xl:w-[296px] flex flex-col justify-center gap-2 px-4 py-3 sm:px-5 lg:py-3.5 border-t lg:border-t-0 lg:border-l ${currentPal.deckDivider} bg-slate-900/35`}
              >
                {deckActionSlot}
              </div>
            )}
          </div>

          {/* Optional integrated footer strip (e.g. "Le saviez-vous ?" on Actes II & III) */}
          {deckFooterSlot && (
            <div className="relative z-10 border-t border-white/[0.07] bg-slate-950/50 px-4 py-2 sm:px-5">
              {deckFooterSlot}
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  if (variant === 'minimal') {
    const isHighlightedChannel =
      activeChannel === 'reaction' || activeChannel === 'hint' || activeChannel === 'success';
    return (
      <motion.div
        ref={rootRef}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
        className="w-full font-sans"
      >
        <div
          onClick={() => {
            if (activeChannel === 'briefing' && isTyping) {
              setSkipRequested(true);
              setIsTyping(false);
            }
          }}
          className={`flex items-center gap-2.5 sm:gap-3 rounded-xl transition-colors duration-200 ${
            isHighlightedChannel
              ? `px-2.5 py-1.5 border backdrop-blur-md ${currentMood.bubbleSurface}`
              : 'px-1 py-0'
          } ${activeChannel === 'briefing' && isTyping ? 'cursor-pointer' : ''}`}
        >
          <NaiaAvatar
            emotion={effectiveEmotion}
            size="sm"
            isSpeaking={isSpeaking}
            isMuted={isAudioMuted}
            tooltipBoundaryRef={rootRef}
            onToggleSpeech={speechAvailable ? handleToggleSpeech : undefined}
            statusNote={activeChannel === 'briefing' ? avatarStatusNote : undefined}
          />
          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
            {hasSegmentedControl && speakerHeaderBar}
            {activeChannel === 'success' && successFeedback?.title && (
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{successFeedback.title}</span>
              </div>
            )}
            <div className="text-xs sm:text-[13px] leading-snug">
              {speechBody}
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
      className="w-full font-sans scroll-mt-20"
    >
      <div className="flex items-start gap-2.5 sm:gap-3.5">
        {/* Expressive NAÏA Avatar positioned cleanly beside her speech bubble */}
        <motion.div
          key={activeChannel}
          initial={prefersReducedMotion ? false : { scale: 0.94 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          className="shrink-0 pt-1"
        >
          <NaiaAvatar
            emotion={effectiveEmotion}
            size="md"
            isSpeaking={isSpeaking}
            isMuted={isAudioMuted}
            onToggleSpeech={speechAvailable ? handleToggleSpeech : undefined}
            statusNote={activeChannel === 'briefing' ? avatarStatusNote : undefined}
          />
        </motion.div>

        {/* Conversational Companion Speech Bubble */}
        <div
          className={`flex-1 min-w-0 relative rounded-2xl rounded-tl-md backdrop-blur-xl border overflow-hidden transition-colors duration-300 ${currentMood.bubbleSurface}`}
        >
          {hydra && (
            <HydraLog
              integrated
              status={hydra.status}
              label={hydra.label}
              message={hydra.message}
            />
          )}

          {/* Single-Tier Living Speech Row */}
          <div
            onClick={() => {
              if (activeChannel === 'briefing' && isTyping) {
                setSkipRequested(true);
                setIsTyping(false);
              }
            }}
            className={`px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-1.5 ${
              activeChannel === 'briefing' && isTyping ? 'cursor-pointer' : ''
            }`}
          >
            {speakerHeaderBar}
            {speechBody}
          </div>

          {/* Legacy Objective Strip (only rendered if a caller still passes objective directly to NaiaDialogue) */}
          {objective && (
            <div className="px-3.5 py-2 sm:px-4 bg-white/[0.025] border-t border-white/[0.06] flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <div className="flex items-start gap-2 min-w-0 text-xs sm:text-[13px] text-slate-100 font-medium leading-snug">
                <Target className="w-3.5 h-3.5 text-cyan-400/90 shrink-0 mt-0.5" />
                <span>{objective}</span>
              </div>
              {objectiveChips && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {objectiveChips}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
