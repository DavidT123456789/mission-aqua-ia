/**
 * Single source of truth for shared dark-glass HUD, dropdown, and modal surfaces.
 * Keeping these utility tokens centralized ensures visual consistency across
 * Mission Map, Teacher Menu, Teacher Kit, Teacher Login, and Glossary modals.
 */
export const UI_SURFACES = {
  /** Semi-transparent floating HUD clusters (top bar pills & buttons) */
  hudCluster:
    'bg-slate-950/60 backdrop-blur-xl border border-white/[0.11] shadow-[0_8px_28px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.08)]',
  /** Floating dropdowns, popovers, and compact floating panels */
  popover:
    'bg-slate-950/92 backdrop-blur-xl border border-white/[0.11] shadow-[0_24px_60px_rgba(0,0,0,0.85)]',
  /** Full modal dialogs (Glossary, Teacher Kit, Teacher Access) */
  modal:
    'bg-slate-950/95 backdrop-blur-xl border border-white/[0.11] shadow-[0_24px_60px_rgba(0,0,0,0.85)]',
  /** Modal backdrop scrim */
  modalBackdrop: 'bg-slate-950/85 backdrop-blur-sm',
  /** Subtle inner card container inside dark-glass modals */
  card: 'bg-white/[0.02] border border-white/[0.08]',
  /** Quiet / secondary card container (locked terms, collapsed optional blocks) */
  cardMuted: 'bg-white/[0.015] border border-white/[0.06]',
  /** Segmented filter / format switcher track */
  segmentedTrack:
    'inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]',
  /** Primary neutral secondary action button (Close, Print/PDF) */
  secondaryButton:
    'bg-white/[0.05] hover:bg-white/[0.09] text-slate-100 border border-white/[0.10] transition-colors cursor-pointer',
  /** Quiet tertiary action button inside menus */
  subtleButton:
    'bg-white/[0.03] hover:bg-white/[0.07] text-slate-200 hover:text-white border border-white/[0.09] transition-colors cursor-pointer',
  /** Standard modal close icon button */
  iconCloseButton:
    'w-9 h-9 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors cursor-pointer',
} as const;
