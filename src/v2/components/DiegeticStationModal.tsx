import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronUp,
  Compass,
  ExternalLink,
  FileText,
  KeyRound,
  Lightbulb,
  Lock,
  MapPin,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../utils/motion';
import { soundManager } from '../../utils/soundManager';
import type { HydraTone, InventoryItem, StationThemeVariant } from '../types';

export type { StationThemeVariant };

interface DiegeticStationModalProps {
  variant: StationThemeVariant;
  title: string;
  onClose: () => void;
  hydraMessage?: string | null;
  hydraStatus?: HydraTone;
  clueTip?: string | null;
  /** Documents/indices liés à ce poste déjà collectés par l'élève */
  collectedDocuments?: InventoryItem[];
  /** Documents/indices liés à ce poste encore présents dans la salle */
  missingDocuments?: InventoryItem[];
  /** Ouvre automatiquement le bandeau mémo compact à la première consultation de documents collectés */
  autoExpandDocuments?: boolean;
  /** Appelé lorsque l'élève a vu/replié les documents liés sur ce poste */
  onDocumentsAcknowledged?: (docIds: string[]) => void;
  /** Objet clé (ex. badge de Clara) ayant servi à déverrouiller ce poste */
  requiredKeyItem?: InventoryItem | null;
  /** Si true, affiche l'écran de verrouillage diégétique superposé sur le terminal à géométrie fixe */
  requireKeyScanUnlock?: boolean;
  /** Appelé lorsque l'élève passe l'objet clé sur le lecteur de la station */
  onCompleteKeyScan?: (keyItemId: string) => void;
  /** Permet de fermer la station et de surligner l'indice manquant dans la salle */
  onLocateMissingDocument?: (itemId: string) => void;
  /** Permet d'ouvrir la fiche complète d'un document collecté */
  onInspectDocument?: (item: InventoryItem) => void;
  isSolved?: boolean;
  children: React.ReactNode;
}

const VARIANT_STYLES: Record<
  StationThemeVariant,
  {
    frame: string;
    headerBar: string;
    accentDot: string;
    maxWidth: string;
  }
> = {
  tablet: {
    frame:
      'border-cyan-400/25 bg-slate-950/95 shadow-[0_0_0_1px_rgba(34,211,238,0.08),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-cyan-400',
    maxWidth: 'max-w-[860px]',
  },
  valves: {
    frame:
      'border-amber-500/25 bg-slate-950/95 shadow-[0_0_0_1px_rgba(245,158,11,0.08),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-400',
    maxWidth: 'max-w-5xl',
  },
  holotable: {
    frame:
      'border-sky-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(56,189,248,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-sky-400',
    maxWidth: 'max-w-5xl',
  },
  datacenter: {
    frame:
      'border-cyan-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(6,182,212,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-cyan-400',
    maxWidth: 'max-w-5xl',
  },
  workbench: {
    frame:
      'border-amber-400/25 bg-slate-950/95 shadow-[0_0_45px_rgba(245,158,11,0.10),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-400',
    maxWidth: 'max-w-5xl',
  },
  thermal: {
    frame:
      'border-orange-400/25 bg-slate-950/95 shadow-[0_0_45px_rgba(251,146,60,0.10),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-orange-400',
    maxWidth: 'max-w-5xl',
  },
  governance: {
    frame:
      'border-indigo-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(129,140,248,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-indigo-400',
    maxWidth: 'max-w-5xl',
  },
  charter: {
    frame:
      'border-emerald-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-emerald-400',
    maxWidth: 'max-w-5xl',
  },
  agritech: {
    frame:
      'border-emerald-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-emerald-400',
    maxWidth: 'max-w-6xl',
  },
  symbiose: {
    frame:
      'border-teal-400/30 bg-slate-950/95 shadow-[0_0_50px_rgba(45,212,191,0.12),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-teal-400',
    maxWidth: 'max-w-5xl',
  },
  lab: {
    frame:
      'border-emerald-400/35 bg-slate-950/95 shadow-[0_0_55px_rgba(16,185,129,0.14),0_32px_90px_rgba(0,0,0,0.88)]',
    headerBar: 'border-b border-white/[0.08] bg-slate-900/55',
    accentDot: 'bg-amber-300',
    maxWidth: 'max-w-6xl',
  },
};

export default function DiegeticStationModal({
  variant,
  title,
  onClose,
  hydraMessage = null,
  hydraStatus = 'hostile',
  clueTip = null,
  collectedDocuments = [],
  missingDocuments = [],
  autoExpandDocuments = false,
  onDocumentsAcknowledged,
  requiredKeyItem = null,
  requireKeyScanUnlock = false,
  onCompleteKeyScan,
  onLocateMissingDocument,
  onInspectDocument,
  isSolved = false,
  children,
}: DiegeticStationModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const style = VARIANT_STYLES[variant];
  const [openPopover, setOpenPopover] = useState<'hydra' | 'missing' | null>(null);
  const [hoveredPopover, setHoveredPopover] = useState<'hydra' | 'missing' | null>(null);
  const [isMemoOpen, setIsMemoOpen] = useState<boolean>(
    () => autoExpandDocuments && collectedDocuments.length > 0
  );
  const [selectedDocIndex, setSelectedDocIndex] = useState(0);
  const [scanPhase, setScanPhase] = useState<'locked' | 'scanning' | 'unlocked'>(() =>
    requireKeyScanUnlock && requiredKeyItem ? 'locked' : 'unlocked'
  );
  const popoverAreaRef = useRef<HTMLDivElement>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanBtnRef = useRef<HTMLButtonElement | null>(null);
  const puzzleLayerRef = useRef<HTMLDivElement | null>(null);
  const acknowledgedRef = useRef(false);

  const isGateActive = scanPhase !== 'unlocked' && Boolean(requiredKeyItem);

  // Enforce DOM inert on underlying exercise layer while lock screen is active
  useEffect(() => {
    const el = puzzleLayerRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (el) {
      el.inert = isGateActive;
    }
  }, [isGateActive]);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (scanPhase === 'locked') {
      const raf = window.requestAnimationFrame(() => {
        scanBtnRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [scanPhase]);

  // Mark auto-expanded documents as acknowledged once shown so future re-opens respect user preference
  useEffect(() => {
    if (
      !isGateActive &&
      isMemoOpen &&
      collectedDocuments.length > 0 &&
      !acknowledgedRef.current
    ) {
      acknowledgedRef.current = true;
      onDocumentsAcknowledged?.(collectedDocuments.map((d) => d.id));
    }
  }, [isGateActive, isMemoOpen, collectedDocuments, onDocumentsAcknowledged]);

  // Clamp selected document tab index if collectedDocuments changes
  useEffect(() => {
    if (selectedDocIndex >= collectedDocuments.length && collectedDocuments.length > 0) {
      setSelectedDocIndex(0);
    }
  }, [collectedDocuments.length, selectedDocIndex]);

  const handleTriggerKeyScan = () => {
    if (scanPhase !== 'locked' || !requiredKeyItem) return;
    soundManager.playBadgeUnlock();
    setScanPhase('scanning');
    onCompleteKeyScan?.(requiredKeyItem.id);
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    const scanDuration = prefersReducedMotion ? 260 : 880;
    scanTimerRef.current = setTimeout(() => {
      setScanPhase('unlocked');
    }, scanDuration);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openPopover) {
          setOpenPopover(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, openPopover]);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        popoverAreaRef.current &&
        !popoverAreaRef.current.contains(e.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [openPopover]);

  const hasCollectedDocs = collectedDocuments.length > 0;
  const hasMissingDocs = missingDocuments.length > 0;
  const showHydra = !isGateActive && (openPopover === 'hydra' || hoveredPopover === 'hydra');
  const showMissingPopover =
    !isGateActive && (openPopover === 'missing' || hoveredPopover === 'missing');

  const activeDoc = hasCollectedDocs
    ? collectedDocuments[Math.min(selectedDocIndex, collectedDocuments.length - 1)]
    : null;

  const collectedButtonLabel =
    collectedDocuments.length === 1
      ? collectedDocuments[0].shortLabel
      : `Notes (${collectedDocuments.length})`;

  const keyActionLabel =
    requiredKeyItem?.useActionLabel ??
    (requiredKeyItem ? `Passer ${requiredKeyItem.shortLabel}` : 'Déverrouiller');

  const keyActiveHeaderLabel =
    requiredKeyItem?.activeBadgeLabel ??
    (requiredKeyItem ? `${requiredKeyItem.shortLabel} actif` : 'Accès actif');

  return (
    <motion.div
      {...MODAL_BACKDROP_MOTION}
      onClick={() => {
        if (openPopover) {
          setOpenPopover(null);
        } else {
          soundManager.playClick();
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[45] flex items-center justify-center pt-[58px] sm:pt-[64px] px-2 pb-2 sm:px-3 sm:pb-3 md:px-4 md:pb-4 bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,0.78)_0%,rgba(2,6,23,0.58)_100%)] backdrop-blur-[4px]"
    >
      <motion.div
        {...MODAL_PANEL_MOTION}
        onClick={(e) => e.stopPropagation()}
        data-testid="station-modal-frame"
        className={`w-full ${style.maxWidth} max-h-full flex flex-col rounded-2xl sm:rounded-3xl border overflow-visible transition-colors duration-300 ${
          isSolved
            ? 'border-emerald-400/35 bg-slate-950/95 shadow-[0_0_45px_rgba(16,185,129,0.12),0_32px_90px_rgba(0,0,0,0.88)]'
            : style.frame
        }`}
      >
        {/* Minimalist Single-Line Header (Stable height across locked & unlocked states) */}
        <div
          className={`shrink-0 px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-t-2xl sm:rounded-t-3xl flex items-center justify-between gap-3 ${style.headerBar}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-white/12 px-2.5 py-1 rounded-xl transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Salle</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {title}
              </h2>
              {isSolved && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-300 shrink-0 whitespace-nowrap">
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Stabilisé</span>
                </span>
              )}
            </div>
          </div>

          {/* Right Header Zone: Quiet Lock State OR Interactive Utility Controls */}
          <div ref={popoverAreaRef} className="flex items-center gap-2 shrink-0 relative">
            {isGateActive ? (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-transparent text-[11px] font-mono font-semibold whitespace-nowrap transition-colors duration-200 ${
                  scanPhase === 'scanning' ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {scanPhase === 'scanning' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Accès autorisé</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Verrouillé</span>
                  </>
                )}
              </div>
            ) : (
              <>
                {requiredKeyItem && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onInspectDocument) {
                        soundManager.playClick();
                        onInspectDocument(requiredKeyItem);
                      }
                    }}
                    title={`Accès déverrouillé via ${requiredKeyItem.name}`}
                    aria-label={`Accès autorisé : ${requiredKeyItem.name}`}
                    className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-400/30 text-[11px] font-mono text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {requiredKeyItem.spriteUrl ? (
                      <img
                        src={requiredKeyItem.spriteUrl}
                        alt=""
                        aria-hidden="true"
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                    ) : (
                      <KeyRound className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                    <span>{keyActiveHeaderLabel}</span>
                  </button>
                )}

                {hydraMessage && (
                  <div className="sm:relative">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredPopover('hydra')}
                      onMouseLeave={() => setHoveredPopover((p) => (p === 'hydra' ? null : p))}
                      onClick={() => {
                        soundManager.playClick();
                        setOpenPopover((p) => (p === 'hydra' ? null : 'hydra'));
                      }}
                      aria-label={hydraStatus === 'synced' ? 'Télémétrie HYDRA Symbiose' : 'Journal HYDRA'}
                      aria-expanded={showHydra}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                        hydraStatus === 'synced'
                          ? showHydra
                            ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-900/75 hover:bg-emerald-950/50 border-white/10 hover:border-emerald-400/35 text-emerald-300/90'
                          : hydraStatus === 'warning'
                          ? showHydra
                            ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                            : 'bg-slate-900/75 hover:bg-amber-950/50 border-white/10 hover:border-amber-400/35 text-amber-300/90'
                          : showHydra
                          ? 'bg-rose-950/80 border-rose-400/50 text-rose-200'
                          : 'bg-slate-900/75 hover:bg-rose-950/50 border-white/10 hover:border-rose-400/35 text-rose-300/90'
                      }`}
                    >
                      {hydraStatus === 'synced' ? (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="hidden sm:inline">HYDRA</span>
                    </button>

                    <AnimatePresence>
                      {showHydra && (
                        <motion.div
                          initial={{ opacity: 0, y: 4, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          transition={{ duration: 0.14 }}
                          className={`absolute right-0 top-full mt-2 z-50 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-950 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)] border ${
                            hydraStatus === 'synced'
                              ? 'border-emerald-400/40'
                              : hydraStatus === 'warning'
                              ? 'border-amber-400/40'
                              : 'border-rose-400/40'
                          }`}
                        >
                          <span
                            className={`block text-[10px] font-mono uppercase tracking-[0.14em] mb-1 ${
                              hydraStatus === 'synced'
                                ? 'text-emerald-300'
                                : hydraStatus === 'warning'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {hydraStatus === 'synced'
                              ? 'Télémétrie HYDRA · Symbiose'
                              : 'Télémétrie HYDRA interceptée'}
                          </span>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            {hydraMessage}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Collected Documents Toggle Button (controls non-blocking inline memo strip) */}
                {hasCollectedDocs && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setOpenPopover(null);
                      setIsMemoOpen((prev) => {
                        const next = !prev;
                        if (!next && !acknowledgedRef.current) {
                          acknowledgedRef.current = true;
                          onDocumentsAcknowledged?.(collectedDocuments.map((d) => d.id));
                        }
                        return next;
                      });
                    }}
                    aria-expanded={isMemoOpen}
                    aria-label={
                      isMemoOpen
                        ? `Masquer la note technique (${collectedButtonLabel})`
                        : `Afficher la note technique (${collectedButtonLabel})`
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                      isMemoOpen
                        ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-100'
                        : 'bg-slate-900/80 hover:bg-cyan-950/55 border-cyan-400/35 text-cyan-200'
                    }`}
                  >
                    {collectedDocuments.length === 1 && collectedDocuments[0].spriteUrl ? (
                      <img
                        src={collectedDocuments[0].spriteUrl}
                        alt=""
                        aria-hidden="true"
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                    ) : (
                      <FileText className="w-3.5 h-3.5 shrink-0 text-cyan-300" />
                    )}
                    <span className="hidden sm:inline">{collectedButtonLabel}</span>
                  </button>
                )}

                {/* Discreet Missing Document Locator Popover (never nags or blocks the puzzle) */}
                {hasMissingDocs && (
                  <div className="relative">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredPopover('missing')}
                      onMouseLeave={() => setHoveredPopover((p) => (p === 'missing' ? null : p))}
                      onClick={() => {
                        soundManager.playClick();
                        setOpenPopover((p) => (p === 'missing' ? null : 'missing'));
                      }}
                      aria-label={
                        hasCollectedDocs
                          ? `${missingDocuments.length} autre indice à trouver dans la salle`
                          : 'Indice disponible dans la salle'
                      }
                      aria-expanded={showMissingPopover}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-dashed text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                        showMissingPopover
                          ? 'bg-amber-950/80 border-amber-400/55 text-amber-100'
                          : 'bg-slate-900/75 hover:bg-amber-950/45 border-amber-400/35 text-amber-300/90'
                      }`}
                    >
                      <Compass className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                      <span className="hidden sm:inline">
                        {hasCollectedDocs
                          ? `+${missingDocuments.length} à trouver`
                          : 'Indice à trouver'}
                      </span>
                    </button>

                    <AnimatePresence>
                      {showMissingPopover && (
                        <motion.div
                          initial={{ opacity: 0, y: 4, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          transition={{ duration: 0.14 }}
                          onMouseEnter={() => setHoveredPopover('missing')}
                          onMouseLeave={() => setHoveredPopover((p) => (p === 'missing' ? null : p))}
                          className="absolute right-0 top-full mt-2 z-50 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-slate-950/98 border border-white/15 p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.92)] space-y-2.5"
                        >
                          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-amber-300">
                            {missingDocuments.length > 1
                              ? 'Documents utiles à repérer dans la salle'
                              : 'Document utile à repérer dans la salle'}
                          </span>
                          {missingDocuments.map((doc) => (
                            <div
                              key={doc.id}
                              className="rounded-xl bg-amber-950/25 border border-amber-400/25 p-2.5 flex items-center justify-between gap-2.5"
                            >
                              <p className="text-xs text-slate-200 leading-snug">
                                {doc.searchClue}
                              </p>
                              {onLocateMissingDocument && (
                                <button
                                  type="button"
                                  aria-label={`Repérer dans la salle : ${doc.name}`}
                                  onClick={() => {
                                    soundManager.playInspect();
                                    setOpenPopover(null);
                                    setHoveredPopover(null);
                                    onLocateMissingDocument(doc.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-[11px] font-mono font-semibold text-amber-200 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>Repérer</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Fallback for legacy clueTip if no structured collected/missing docs */}
                {!hasCollectedDocs && !hasMissingDocs && clueTip && (
                  <div className="hidden md:flex items-center gap-1.5 text-[11px] text-amber-200/90 max-w-xs truncate">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">{clueTip}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Non-Blocking Collapsible Inline Memo Strip for Collected Linked Documents */}
        <AnimatePresence initial={false}>
          {!isGateActive && isMemoOpen && activeDoc && (
            <motion.div
              key="station-inline-memo"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              data-testid="station-inline-memo"
              className="shrink-0 border-b border-white/[0.08] bg-slate-900/72 px-3.5 py-2 sm:px-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
                {/* Document Sprite + Content */}
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/[0.08] border border-cyan-400/25 flex items-center justify-center shrink-0 mt-0.5">
                    {activeDoc.spriteUrl ? (
                      <img
                        src={activeDoc.spriteUrl}
                        alt=""
                        aria-hidden="true"
                        className="w-6 h-6 object-contain"
                      />
                    ) : (
                      <FileText className="w-4 h-4 text-cyan-300" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-white">
                        {activeDoc.name}
                      </span>

                      {collectedDocuments.length > 1 && (
                        <div
                          role="tablist"
                          aria-label="Documents collectés pour ce poste"
                          className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950/75 border border-white/[0.08] ml-auto sm:ml-2"
                        >
                          {collectedDocuments.map((doc, idx) => {
                            const isActiveTab = idx === selectedDocIndex;
                            return (
                              <button
                                key={doc.id}
                                type="button"
                                role="tab"
                                aria-selected={isActiveTab}
                                onClick={() => {
                                  soundManager.playClick();
                                  setSelectedDocIndex(idx);
                                }}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                                  isActiveTab
                                    ? 'bg-cyan-400/20 text-cyan-100 font-semibold'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {doc.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-slate-200/95 leading-snug">
                      {activeDoc.detail}
                    </p>

                    {activeDoc.hintTip && (
                      <p className="flex items-start gap-1.5 text-[11.5px] text-amber-200/95 leading-snug">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                        <span>{activeDoc.hintTip}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Inline Compact Actions */}
                <div className="flex items-center justify-end gap-2 shrink-0 sm:self-center">
                  {onInspectDocument && (
                    <button
                      type="button"
                      aria-label={`Ouvrir la fiche complète : ${activeDoc.name}`}
                      onClick={() => {
                        soundManager.playClick();
                        onInspectDocument(activeDoc);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-[11px] font-mono font-semibold text-cyan-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span>Fiche complète</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Masquer le mémo de terrain"
                    onClick={() => {
                      soundManager.playClick();
                      setIsMemoOpen(false);
                      if (!acknowledgedRef.current) {
                        acknowledgedRef.current = true;
                        onDocumentsAcknowledged?.(collectedDocuments.map((d) => d.id));
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    <span>Masquer</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fixed-Geometry Terminal Viewport: Real-Sized Exercise + Absolute Lock-Screen Overlay (0px resize) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain rounded-b-2xl sm:rounded-b-3xl">
          <div className="relative min-h-[380px]">
            {/* Layer 1: Underlying Exercise Workspace (Dictates exact final chassis dimensions -> 0px resize jump) */}
            <div
              ref={puzzleLayerRef}
              aria-hidden={isGateActive}
              className={`p-3 sm:p-3.5 md:p-4 transition-[opacity,filter] duration-300 ease-out ${
                isGateActive
                  ? 'opacity-[0.07] blur-[6px] pointer-events-none select-none'
                  : 'opacity-100 blur-0'
              }`}
            >
              {children}
            </div>

            {/* Layer 2: Diegetic Optical Card-Reader Lock Screen overlaid strictly inside exact viewport bounds */}
            <AnimatePresence>
              {isGateActive && requiredKeyItem && (
                <motion.div
                  key="diegetic-key-gate"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 1.015 }
                  }
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  data-testid="station-key-gate"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-5 sm:p-6 text-center bg-slate-950/88 backdrop-blur-md overflow-hidden"
                >
                  {/* Subtle top-edge optical unlock progress bar during scan */}
                  {scanPhase === 'scanning' && !prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.84, ease: [0.22, 1, 0.36, 1] }}
                      style={{ transformOrigin: 'left center' }}
                      className="pointer-events-none absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-cyan-400 via-emerald-300 to-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]"
                    />
                  )}

                  {/* Optical Card Reader Zone */}
                  <div className="relative w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center mb-4">
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-3xl border transition-colors duration-300 ${
                        scanPhase === 'scanning'
                          ? 'border-emerald-400/65 bg-emerald-500/[0.12] shadow-[0_0_40px_rgba(16,185,129,0.28)]'
                          : 'border-cyan-400/30 bg-cyan-500/[0.06] shadow-[0_0_28px_rgba(34,211,238,0.12)]'
                      }`}
                    />

                    {/* Corner reticle brackets */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 120 120"
                      className="pointer-events-none absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)]"
                    >
                      <path
                        d="M8 28 V12 H24 M96 12 H112 V28 M112 92 V108 H96 M24 108 H8 V92"
                        fill="none"
                        stroke={
                          scanPhase === 'scanning'
                            ? 'rgba(52,211,153,0.85)'
                            : 'rgba(34,211,238,0.45)'
                        }
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>

                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : scanPhase === 'scanning'
                          ? { scale: [1, 1.07, 1], rotate: [0, -3, 0] }
                          : { y: [0, -4, 0] }
                      }
                      transition={
                        scanPhase === 'scanning'
                          ? { duration: 0.45, ease: 'easeOut' }
                          : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
                      }
                      className="relative z-10 w-18 h-18 sm:w-20 sm:h-20 flex items-center justify-center"
                    >
                      {requiredKeyItem.spriteUrl ? (
                        <img
                          src={requiredKeyItem.spriteUrl}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="w-full h-full object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)]"
                        />
                      ) : (
                        <KeyRound className="w-11 h-11 text-cyan-300" />
                      )}
                    </motion.div>

                    {/* Sweeping optical laser line during scan (compositor-only translateY) */}
                    {scanPhase === 'scanning' && !prefersReducedMotion && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ y: -40, opacity: 0 }}
                        animate={{
                          y: [-40, 40, -32],
                          opacity: [0, 1, 0],
                        }}
                        transition={{ duration: 0.8, ease: 'easeInOut' }}
                        className="pointer-events-none absolute inset-x-3 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_14px_rgba(52,211,153,0.95)] z-20"
                      />
                    )}
                  </div>

                  {/* Minimalist Diegetic Terminal Status Title */}
                  <div className="max-w-sm mb-5">
                    <h3
                      className={`text-base sm:text-lg font-bold tracking-tight text-balance transition-colors duration-200 ${
                        scanPhase === 'scanning' ? 'text-emerald-300' : 'text-white'
                      }`}
                    >
                      {scanPhase === 'scanning'
                        ? 'Accès autorisé'
                        : 'Terminal verrouillé'}
                    </h3>
                  </div>

                  {/* Tactile 1-click badge presentation button */}
                  <button
                    ref={scanBtnRef}
                    type="button"
                    disabled={scanPhase === 'scanning'}
                    onClick={handleTriggerKeyScan}
                    className={`inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl font-semibold text-sm transition-all duration-200 cursor-pointer whitespace-nowrap ${
                      scanPhase === 'scanning'
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 cursor-default'
                        : 'bg-cyan-400 hover:bg-cyan-300 active:bg-cyan-500 text-slate-950 shadow-[0_10px_28px_rgba(34,211,238,0.24)]'
                    }`}
                  >
                    {scanPhase === 'scanning' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Ouverture…</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4 shrink-0" />
                        <span>{keyActionLabel}</span>
                      </>
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
