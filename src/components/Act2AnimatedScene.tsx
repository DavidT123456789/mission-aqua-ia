import { memo, useEffect, useId, useState, type CSSProperties } from 'react';

export interface Act2AnimatedSceneProps {
  imageUrl?: string;
  reducedMotion?: boolean;
  className?: string;
}

interface AuroraSpriteRecipe {
  seed: number;
  freq: string;
  /** [cx, cy, rx, ry, opacity] — voiles de fond bleu-sarcelle */
  veils: Array<[number, number, number, number, number]>;
  /** [cx, cy, rx, ry, opacity] — cœur émeraude lumineux en bas du rideau */
  cores: Array<[number, number, number, number, number]>;
  /** [cx, cy, rx, ry, opacity] — rayons verticaux caractéristiques des aurores */
  pillars: Array<[number, number, number, number, number]>;
}

interface AuroraLayerConfig {
  id: string;
  spriteIndex: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotation: number;
  flipX?: boolean;
  animClass: 'act2-aurora-a' | 'act2-aurora-b' | 'act2-aurora-c';
  duration: number;
  delay: number;
  baseOpacity: number;
}

interface FjordRippleConfig {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone: 'warm' | 'aurora' | 'ice';
  style: CSSProperties;
}

interface ServerTelemetryBarConfig {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: 'cyan' | 'emerald';
  strokeWidth: number;
  style: CSSProperties;
}

interface ServerMicroLedConfig {
  id: string;
  cx: number;
  cy: number;
  r: number;
  tone: 'cyan' | 'emerald';
  style: CSSProperties;
}

interface CoolVentPulseConfig {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  style: CSSProperties;
}

// ============================================================================
// Pré-rendu unique (offscreen) de 3 sprites PNG de voilages d'aurore boréale
// Zéro <filter> ni <mask> SVG dans le DOM temps réel : la turbulence anisotrope
// verticale est cuite 1 seule fois sur canvas hors écran (~5 ms) puis mise en cache.
// ============================================================================
const AURORA_SPRITE_W = 360;
const AURORA_SPRITE_H = 220;

const AURORA_SPRITE_RECIPES: AuroraSpriteRecipe[] = [
  {
    seed: 11,
    freq: '0.044 0.008',
    veils: [
      [112, 110, 74, 62, 0.62],
      [184, 118, 86, 66, 0.7],
      [254, 108, 72, 60, 0.58],
    ],
    cores: [
      [98, 128, 52, 34, 0.8],
      [164, 134, 62, 36, 0.9],
      [234, 122, 58, 34, 0.84],
      [278, 116, 40, 28, 0.64],
    ],
    pillars: [
      [90, 102, 22, 66, 0.58],
      [148, 108, 28, 70, 0.72],
      [212, 106, 25, 66, 0.66],
      [268, 98, 22, 60, 0.54],
    ],
  },
  {
    seed: 29,
    freq: '0.048 0.009',
    veils: [
      [108, 118, 74, 60, 0.6],
      [182, 106, 84, 66, 0.7],
      [256, 116, 70, 58, 0.56],
    ],
    cores: [
      [104, 134, 54, 34, 0.82],
      [172, 122, 60, 36, 0.88],
      [242, 130, 54, 32, 0.8],
      [284, 118, 36, 26, 0.58],
    ],
    pillars: [
      [98, 112, 24, 64, 0.6],
      [166, 100, 26, 68, 0.74],
      [232, 110, 25, 64, 0.62],
      [280, 104, 20, 54, 0.48],
    ],
  },
  {
    seed: 53,
    freq: '0.041 0.007',
    veils: [
      [120, 114, 78, 60, 0.58],
      [196, 108, 84, 64, 0.66],
      [258, 112, 66, 56, 0.52],
    ],
    cores: [
      [112, 128, 56, 32, 0.78],
      [188, 124, 62, 34, 0.86],
      [252, 120, 48, 30, 0.74],
    ],
    pillars: [
      [106, 106, 26, 62, 0.54],
      [182, 104, 30, 68, 0.66],
      [250, 98, 24, 60, 0.56],
    ],
  },
];

function buildAuroraSpriteSvg(recipe: AuroraSpriteRecipe): string {
  const renderEllipses = (items: Array<[number, number, number, number, number]>, fill: string) =>
    items
      .map(
        ([cx, cy, rx, ry, op]) =>
          `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${op}"/>`,
      )
      .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${AURORA_SPRITE_W}" height="${AURORA_SPRITE_H}" viewBox="0 0 ${AURORA_SPRITE_W} ${AURORA_SPRITE_H}">
  <defs>
    <filter id="aur" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${recipe.freq}" numOctaves="3" seed="${recipe.seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="20" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feGaussianBlur in="d" stdDeviation="2.6"/>
    </filter>
    <radialGradient id="veil" cx="50%" cy="56%" r="50%">
      <stop offset="0%" stop-color="#14b8a6" stop-opacity="0.62"/>
      <stop offset="44%" stop-color="#0ea5e9" stop-opacity="0.34"/>
      <stop offset="78%" stop-color="#0284c7" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="core" cx="50%" cy="62%" r="50%">
      <stop offset="0%" stop-color="#a7f3d0" stop-opacity="0.9"/>
      <stop offset="36%" stop-color="#5eead4" stop-opacity="0.64"/>
      <stop offset="72%" stop-color="#14b8a6" stop-opacity="0.2"/>
      <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ray" cx="50%" cy="64%" r="50%">
      <stop offset="0%" stop-color="#a7f3d0" stop-opacity="0.82"/>
      <stop offset="38%" stop-color="#2dd4bf" stop-opacity="0.46"/>
      <stop offset="74%" stop-color="#0ea5e9" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g filter="url(#aur)">
    ${renderEllipses(recipe.veils, 'url(#veil)')}
    ${renderEllipses(recipe.cores, 'url(#core)')}
    ${renderEllipses(recipe.pillars, 'url(#ray)')}
  </g>
</svg>`;
}

let cachedAuroraSprites: string[] | null = null;
let bakingAuroraSpritesPromise: Promise<string[] | null> | null = null;

function rasterizeAuroraSvgToPng(svgString: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = AURORA_SPRITE_W;
        canvas.height = AURORA_SPRITE_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, AURORA_SPRITE_W, AURORA_SPRITE_H);
        ctx.drawImage(img, 0, 0, AURORA_SPRITE_W, AURORA_SPRITE_H);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  });
}

function bakeAuroraSprites(): Promise<string[] | null> {
  if (cachedAuroraSprites) return Promise.resolve(cachedAuroraSprites);
  if (!bakingAuroraSpritesPromise) {
    bakingAuroraSpritesPromise = Promise.all(
      AURORA_SPRITE_RECIPES.map((recipe) => rasterizeAuroraSvgToPng(buildAuroraSpriteSvg(recipe))),
    ).then((results) => {
      const valid = results.filter((u): u is string => Boolean(u));
      if (valid.length === AURORA_SPRITE_RECIPES.length) {
        cachedAuroraSprites = valid;
        return valid;
      }
      bakingAuroraSpritesPromise = null;
      return null;
    });
  }
  return bakingAuroraSpritesPromise;
}

// ============================================================================
// Calibrage géométrique exact sur `public/chapters/acte-2.jpg` (1376 × 768)
// ============================================================================

// 3 voilages d'aurore boréale alignés sur la perspective des baies vitrées (pente +12° à +13°)
const AURORA_LAYERS: AuroraLayerConfig[] = [
  {
    id: 'aur-left',
    spriteIndex: 0,
    cx: 215,
    cy: 244,
    width: 440,
    height: 190,
    rotation: 13,
    animClass: 'act2-aurora-a',
    duration: 16.5,
    delay: -2.4,
    baseOpacity: 0.52,
  },
  {
    id: 'aur-center',
    spriteIndex: 1,
    cx: 432,
    cy: 296,
    width: 400,
    height: 185,
    rotation: 12,
    animClass: 'act2-aurora-b',
    duration: 19.4,
    delay: -8.1,
    baseOpacity: 0.5,
  },
  {
    id: 'aur-right',
    spriteIndex: 2,
    cx: 622,
    cy: 332,
    width: 310,
    height: 150,
    rotation: 11.5,
    flipX: true,
    animClass: 'act2-aurora-c',
    duration: 14.8,
    delay: -5.3,
    baseOpacity: 0.42,
  },
];

// 13 miroitements calmes sur le fjord / rivière glacée (reflet chaud horizon + teinte aurore + glace)
const FJORD_RIPPLES: FjordRippleConfig[] = [
  // Baie 3 (x=404..554) : reflet doré de l'horizon nordique
  { id: 'fr-1', cx: 438, cy: 516, rx: 22, ry: 2.1, tone: 'warm', style: { animationDuration: '7.8s', animationDelay: '-1.2s' } },
  { id: 'fr-2', cx: 476, cy: 534, rx: 32, ry: 2.6, tone: 'warm', style: { animationDuration: '9.2s', animationDelay: '-4.6s' } },
  { id: 'fr-3', cx: 516, cy: 546, rx: 26, ry: 2.2, tone: 'warm', style: { animationDuration: '8.4s', animationDelay: '-2.9s' } },
  { id: 'fr-4', cx: 444, cy: 562, rx: 34, ry: 2.8, tone: 'aurora', style: { animationDuration: '10.1s', animationDelay: '-6.3s' } },
  // Baie 2 (x=195..391) : transition horizon ambré -> reflet émeraude / cyan glacé
  { id: 'fr-5', cx: 364, cy: 510, rx: 20, ry: 1.9, tone: 'warm', style: { animationDuration: '8.8s', animationDelay: '-0.7s' } },
  { id: 'fr-6', cx: 350, cy: 542, rx: 34, ry: 2.8, tone: 'aurora', style: { animationDuration: '9.6s', animationDelay: '-3.8s' } },
  { id: 'fr-7', cx: 306, cy: 568, rx: 42, ry: 3.4, tone: 'aurora', style: { animationDuration: '10.8s', animationDelay: '-7.2s' } },
  { id: 'fr-8', cx: 256, cy: 595, rx: 40, ry: 3.3, tone: 'ice', style: { animationDuration: '9.4s', animationDelay: '-2.1s' } },
  { id: 'fr-9', cx: 232, cy: 624, rx: 36, ry: 3.1, tone: 'ice', style: { animationDuration: '11.2s', animationDelay: '-5.5s' } },
  // Baie 1 (x=0..178) : eau froide au premier plan gauche
  { id: 'fr-10', cx: 144, cy: 598, rx: 34, ry: 3.0, tone: 'ice', style: { animationDuration: '9.8s', animationDelay: '-4.1s' } },
  { id: 'fr-11', cx: 98, cy: 626, rx: 38, ry: 3.3, tone: 'ice', style: { animationDuration: '10.6s', animationDelay: '-8.0s' } },
  { id: 'fr-12', cx: 48, cy: 652, rx: 32, ry: 3.0, tone: 'ice', style: { animationDuration: '8.9s', animationDelay: '-1.6s' } },
  // Baie 4 (x=620..662) : anse lointaine derrière le pilier
  { id: 'fr-13', cx: 636, cy: 546, rx: 14, ry: 1.7, tone: 'ice', style: { animationDuration: '9.5s', animationDelay: '-3.3s' } },
];

// Bandeaux télémétriques existants sur les façades des baies serveurs (respiration très sobre)
const SERVER_TELEMETRY_BARS: ServerTelemetryBarConfig[] = [
  // Rangée arrière (x=762..910)
  { id: 'sb-1a-c', x1: 768, y1: 456.5, x2: 796, y2: 458.5, tone: 'cyan', strokeWidth: 2.2, style: { animationDuration: '6.8s', animationDelay: '-0.8s' } },
  { id: 'sb-1a-e', x1: 772, y1: 503, x2: 796, y2: 502.5, tone: 'emerald', strokeWidth: 2.0, style: { animationDuration: '7.6s', animationDelay: '-3.1s' } },
  { id: 'sb-1b-c', x1: 817, y1: 459.5, x2: 842, y2: 461, tone: 'cyan', strokeWidth: 2.0, style: { animationDuration: '7.2s', animationDelay: '-4.4s' } },
  { id: 'sb-1b-e', x1: 820, y1: 501.5, x2: 842, y2: 501, tone: 'emerald', strokeWidth: 1.8, style: { animationDuration: '8.1s', animationDelay: '-1.7s' } },
  { id: 'sb-1c-c', x1: 860, y1: 461.5, x2: 882, y2: 462.5, tone: 'cyan', strokeWidth: 1.8, style: { animationDuration: '6.5s', animationDelay: '-2.6s' } },
  { id: 'sb-1c-e', x1: 862, y1: 500.5, x2: 882, y2: 500, tone: 'emerald', strokeWidth: 1.7, style: { animationDuration: '7.9s', animationDelay: '-5.2s' } },
  { id: 'sb-1d-c', x1: 896, y1: 463.5, x2: 909, y2: 464, tone: 'cyan', strokeWidth: 1.6, style: { animationDuration: '7.4s', animationDelay: '-3.9s' } },
  // Rangée premier plan (x=1004..1134)
  { id: 'sb-2a-c', x1: 1006, y1: 455.5, x2: 1028, y2: 457, tone: 'cyan', strokeWidth: 2.3, style: { animationDuration: '6.4s', animationDelay: '-1.4s' } },
  { id: 'sb-2a-e', x1: 1008, y1: 505, x2: 1028, y2: 504.5, tone: 'emerald', strokeWidth: 2.2, style: { animationDuration: '7.8s', animationDelay: '-4.7s' } },
  { id: 'sb-2b-c', x1: 1045, y1: 457.5, x2: 1062, y2: 459, tone: 'cyan', strokeWidth: 2.0, style: { animationDuration: '7.1s', animationDelay: '-2.9s' } },
  { id: 'sb-2b-e', x1: 1047, y1: 504, x2: 1062, y2: 503.5, tone: 'emerald', strokeWidth: 1.9, style: { animationDuration: '8.3s', animationDelay: '-0.5s' } },
  { id: 'sb-2c-c', x1: 1077, y1: 459.5, x2: 1091, y2: 460.5, tone: 'cyan', strokeWidth: 1.8, style: { animationDuration: '6.9s', animationDelay: '-5.1s' } },
  { id: 'sb-2c-e', x1: 1079, y1: 502.5, x2: 1091, y2: 502, tone: 'emerald', strokeWidth: 1.7, style: { animationDuration: '7.5s', animationDelay: '-2.2s' } },
  { id: 'sb-2d-c', x1: 1103, y1: 461, x2: 1113, y2: 461.5, tone: 'cyan', strokeWidth: 1.6, style: { animationDuration: '8.0s', animationDelay: '-3.6s' } },
  { id: 'sb-2e-e', x1: 1124, y1: 501.5, x2: 1132, y2: 501.5, tone: 'emerald', strokeWidth: 1.5, style: { animationDuration: '7.3s', animationDelay: '-1.1s' } },
];

// Micro-LEDs de statut calées sur les colonnes indicatrices gauche de chaque rack serveur
const SERVER_MICRO_LEDS: ServerMicroLedConfig[] = [
  // Rack 1A (colonne gauche x=768)
  { id: 'led-1a-1', cx: 768, cy: 422, r: 1.35, tone: 'cyan', style: { animationDuration: '4.8s', animationDelay: '-0.6s' } },
  { id: 'led-1a-2', cx: 768, cy: 444, r: 1.35, tone: 'emerald', style: { animationDuration: '6.2s', animationDelay: '-2.9s' } },
  { id: 'led-1a-3', cx: 768, cy: 476, r: 1.35, tone: 'cyan', style: { animationDuration: '5.5s', animationDelay: '-4.1s' } },
  { id: 'led-1a-4', cx: 768, cy: 528, r: 1.35, tone: 'emerald', style: { animationDuration: '6.9s', animationDelay: '-1.5s' } },
  { id: 'led-1a-5', cx: 768, cy: 558, r: 1.3, tone: 'cyan', style: { animationDuration: '5.1s', animationDelay: '-3.4s' } },
  // Rack 1B (colonne gauche x=818)
  { id: 'led-1b-1', cx: 818, cy: 432, r: 1.25, tone: 'emerald', style: { animationDuration: '5.9s', animationDelay: '-2.2s' } },
  { id: 'led-1b-2', cx: 818, cy: 478, r: 1.25, tone: 'cyan', style: { animationDuration: '4.6s', animationDelay: '-0.9s' } },
  { id: 'led-1b-3', cx: 818, cy: 526, r: 1.25, tone: 'emerald', style: { animationDuration: '6.4s', animationDelay: '-4.8s' } },
  { id: 'led-1b-4', cx: 818, cy: 552, r: 1.2, tone: 'cyan', style: { animationDuration: '5.3s', animationDelay: '-1.8s' } },
  // Rack 1C (colonne gauche x=861)
  { id: 'led-1c-1', cx: 861, cy: 438, r: 1.15, tone: 'cyan', style: { animationDuration: '6.1s', animationDelay: '-3.7s' } },
  { id: 'led-1c-2', cx: 861, cy: 482, r: 1.15, tone: 'emerald', style: { animationDuration: '5.0s', animationDelay: '-1.1s' } },
  { id: 'led-1c-3', cx: 861, cy: 534, r: 1.15, tone: 'cyan', style: { animationDuration: '6.7s', animationDelay: '-2.6s' } },
  // Rack 2A premier plan (colonne gauche x=1008)
  { id: 'led-2a-1', cx: 1008, cy: 418, r: 1.4, tone: 'cyan', style: { animationDuration: '5.4s', animationDelay: '-1.3s' } },
  { id: 'led-2a-2', cx: 1008, cy: 440, r: 1.4, tone: 'emerald', style: { animationDuration: '4.7s', animationDelay: '-3.2s' } },
  { id: 'led-2a-3', cx: 1008, cy: 474, r: 1.4, tone: 'cyan', style: { animationDuration: '6.6s', animationDelay: '-0.4s' } },
  { id: 'led-2a-4', cx: 1008, cy: 528, r: 1.4, tone: 'emerald', style: { animationDuration: '5.8s', animationDelay: '-4.5s' } },
  { id: 'led-2a-5', cx: 1008, cy: 564, r: 1.35, tone: 'cyan', style: { animationDuration: '6.3s', animationDelay: '-2.0s' } },
  // Rack 2B (colonne gauche x=1047)
  { id: 'led-2b-1', cx: 1047, cy: 426, r: 1.3, tone: 'emerald', style: { animationDuration: '6.0s', animationDelay: '-4.0s' } },
  { id: 'led-2b-2', cx: 1047, cy: 478, r: 1.3, tone: 'cyan', style: { animationDuration: '5.2s', animationDelay: '-1.7s' } },
  { id: 'led-2b-3', cx: 1047, cy: 534, r: 1.25, tone: 'emerald', style: { animationDuration: '7.1s', animationDelay: '-3.5s' } },
  // Rack 2C (colonne gauche x=1079)
  { id: 'led-2c-1', cx: 1079, cy: 434, r: 1.2, tone: 'cyan', style: { animationDuration: '5.6s', animationDelay: '-2.4s' } },
  { id: 'led-2c-2', cx: 1079, cy: 482, r: 1.2, tone: 'emerald', style: { animationDuration: '6.5s', animationDelay: '-0.8s' } },
  { id: 'led-2c-3', cx: 1079, cy: 538, r: 1.15, tone: 'cyan', style: { animationDuration: '4.9s', animationDelay: '-3.9s' } },
  // Racks distants (perspective arrière-plan droite)
  { id: 'led-far-1', cx: 1105, cy: 480, r: 1.05, tone: 'emerald', style: { animationDuration: '6.8s', animationDelay: '-1.9s' } },
  { id: 'led-far-2', cx: 1162, cy: 499, r: 1.0, tone: 'cyan', style: { animationDuration: '7.4s', animationDelay: '-4.2s' } },
  { id: 'led-far-3', cx: 1185, cy: 499, r: 0.95, tone: 'emerald', style: { animationDuration: '6.2s', animationDelay: '-2.7s' } },
  { id: 'led-far-4', cx: 1210, cy: 499, r: 0.9, tone: 'cyan', style: { animationDuration: '7.8s', animationDelay: '-0.5s' } },
];

// Souffle d'air froid ultra-discret à travers les grilles de Free Cooling au-dessus des vitres
const COOL_VENT_PULSES: CoolVentPulseConfig[] = [
  { id: 'vent-2', cx: 312, cy: 140, rx: 86, ry: 22, angle: 17.5, style: { animationDuration: '9.6s', animationDelay: '-1.2s' } },
  { id: 'vent-3', cx: 464, cy: 186, rx: 42, ry: 17, angle: 17.5, style: { animationDuration: '10.8s', animationDelay: '-4.8s' } },
  { id: 'vent-4', cx: 691, cy: 251, rx: 34, ry: 13, angle: 18, style: { animationDuration: '9.2s', animationDelay: '-6.5s' } },
  { id: 'vent-5', cx: 777, cy: 277, rx: 42, ry: 13, angle: 18, style: { animationDuration: '11.4s', animationDelay: '-2.7s' } },
];

const ACT2_SCOPED_STYLES = `
  @keyframes act2-aurora-drift-a {
    0%, 100% {
      transform: translate3d(-14px, 4px, 0) scale(0.97, 0.95);
      opacity: 0.34;
    }
    38% {
      transform: translate3d(12px, -5px, 0) scale(1.04, 1.06);
      opacity: 0.62;
    }
    70% {
      transform: translate3d(20px, 2px, 0) scale(1.01, 0.99);
      opacity: 0.44;
    }
  }

  @keyframes act2-aurora-drift-b {
    0%, 100% {
      transform: translate3d(16px, -4px, 0) scale(1.02, 0.96);
      opacity: 0.32;
    }
    45% {
      transform: translate3d(-12px, 5px, 0) scale(0.98, 1.07);
      opacity: 0.58;
    }
    76% {
      transform: translate3d(-4px, -2px, 0) scale(1.04, 1.01);
      opacity: 0.42;
    }
  }

  @keyframes act2-aurora-drift-c {
    0%, 100% {
      transform: translate3d(-10px, -3px, 0) scale(0.96, 0.98);
      opacity: 0.24;
    }
    50% {
      transform: translate3d(14px, 4px, 0) scale(1.05, 1.05);
      opacity: 0.52;
    }
  }

  @keyframes act2-fjord-ripple {
    0% {
      transform: translate3d(12px, -1.5px, 0) scaleX(0.84);
      opacity: 0;
    }
    28% {
      transform: translate3d(2px, 0, 0) scaleX(1.08);
      opacity: 0.48;
    }
    72% {
      transform: translate3d(-8px, 1.5px, 0) scaleX(1.02);
      opacity: 0.32;
    }
    100% {
      transform: translate3d(-15px, 2.5px, 0) scaleX(0.86);
      opacity: 0;
    }
  }

  @keyframes act2-rack-bar-breathe {
    0%, 100% {
      opacity: 0.16;
    }
    50% {
      opacity: 0.52;
    }
  }

  @keyframes act2-rack-led-pulse {
    0%, 42%, 100% {
      opacity: 0.18;
    }
    58%, 68% {
      opacity: 0.86;
    }
  }

  @keyframes act2-vent-mist {
    0%, 100% {
      transform: translate3d(-14px, -4px, 0) scaleX(0.9);
      opacity: 0.05;
    }
    50% {
      transform: translate3d(16px, 5px, 0) scaleX(1.08);
      opacity: 0.2;
    }
  }

  .act2-aurora-a {
    animation: act2-aurora-drift-a 16.5s ease-in-out infinite;
    will-change: transform, opacity;
  }

  .act2-aurora-b {
    animation: act2-aurora-drift-b 19.4s ease-in-out infinite;
    will-change: transform, opacity;
  }

  .act2-aurora-c {
    animation: act2-aurora-drift-c 14.8s ease-in-out infinite;
    will-change: transform, opacity;
  }

  .act2-fjord-ripple {
    animation: act2-fjord-ripple 9.4s ease-in-out infinite;
    will-change: transform, opacity;
  }

  .act2-rack-bar {
    animation: act2-rack-bar-breathe 7.2s ease-in-out infinite;
  }

  .act2-rack-led {
    animation: act2-rack-led-pulse 5.6s ease-in-out infinite;
  }

  .act2-vent-flow {
    animation: act2-vent-mist 10.2s ease-in-out infinite;
    will-change: transform, opacity;
  }

  .act2-reduced-motion * {
    animation: none !important;
  }

  .act2-paused * {
    animation-play-state: paused !important;
  }

  @media (prefers-reduced-motion: reduce) {
    .act2-scene * {
      animation: none !important;
    }
  }
`;

function Act2AnimatedScene({
  imageUrl = '/chapters/acte-2.jpg',
  reducedMotion = false,
  className = '',
}: Act2AnimatedSceneProps) {
  const uid = useId().replace(/:/g, '');
  const [bakedAuroraSprites, setBakedAuroraSprites] = useState<string[] | null>(
    () => cachedAuroraSprites,
  );
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    if (bakedAuroraSprites) return;
    let cancelled = false;
    bakeAuroraSprites().then((sprites) => {
      if (!cancelled && sprites) {
        setBakedAuroraSprites(sprites);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bakedAuroraSprites]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const ids = {
    auroraClip: `act2-aur-clip-${uid}`,
    riverClip: `act2-riv-clip-${uid}`,
    ventsClip: `act2-vent-clip-${uid}`,
    auroraFallback: `act2-aur-fb-${uid}`,
    fjordWarm: `act2-fw-${uid}`,
    fjordAurora: `act2-fa-${uid}`,
    fjordIce: `act2-fi-${uid}`,
    ledCyanHalo: `act2-lc-${uid}`,
    ledEmeraldHalo: `act2-le-${uid}`,
    ventMistGrad: `act2-vm-${uid}`,
  };

  return (
    <svg
      viewBox="0 0 1376 768"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Datacenter nordique en refroidissement naturel sous les aurores boréales"
      className={`act2-scene w-full h-full block ${reducedMotion ? 'act2-reduced-motion' : ''} ${
        isTabHidden ? 'act2-paused' : ''
      } ${className}`}
    >
      <style>{ACT2_SCOPED_STYLES}</style>

      <defs>
        {/* Vitres panoramiques de ciel (au-dessus des sapins et sommets enneigés, montants noirs préservés) */}
        <clipPath id={ids.auroraClip}>
          {/* Baie 1 : vitre haute + ciel au-dessus des sapins */}
          <polygon points="0,136 178,180 178,281 0,255" />
          <polygon points="0,274 178,298 178,408 156,408 135,368 112,408 82,326 48,392 16,302 0,338" />
          {/* Baie 2 : vitre haute + ciel au-dessus de la chaîne de montagnes */}
          <polygon points="195,185 391,232 391,315 195,285" />
          <polygon points="195,303 391,329 391,436 364,430 336,440 294,418 258,404 195,416" />
          {/* Baie 3 : vitre haute + ciel au-dessus des montagnes avant le pilier */}
          <polygon points="404,235 554,271 554,341 404,317" />
          <polygon points="404,333 554,354 554,428 512,418 452,436 426,434 404,442" />
          {/* Baie 4 : vitre haute + sommet du ciel à droite du pilier */}
          <polygon points="620,287 706,308 706,365 620,351" />
          <polygon points="620,365 706,377 706,396 670,384 620,412" />
          {/* Baie 5 : vitre haute au-dessus des serveurs */}
          <polygon points="717,311 804,333 804,381 717,367" />
        </clipPath>

        {/* Chenal précis du fjord / rivière glacée (contourne berges enneigées et montants vitrés) */}
        <clipPath id={ids.riverClip}>
          <polygon points="0,624 46,610 98,596 136,584 158,575 178,567 178,658 0,686" />
          <polygon points="195,567 248,556 310,544 364,533 386,522 380,516 336,510 340,504 391,503 391,600 346,616 298,632 268,643 195,655" />
          <polygon points="404,536 424,531 404,524 404,504 466,504 442,515 444,520 486,525 530,531 554,535 554,552 505,566 452,582 404,595" />
          <polygon points="620,535 655,541 662,548 635,556 620,560" />
        </clipPath>

        {/* Grilles d'entrée d'air Free Cooling au-dessus des vitres panoramiques */}
        <clipPath id={ids.ventsClip}>
          <polygon points="218,86 404,145 404,193 218,139" />
          <polygon points="427,153 502,177 502,217 427,196" />
          <polygon points="660,224 722,245 722,276 660,257" />
          <polygon points="737,250 817,276 817,304 737,281" />
        </clipPath>

        {/* Fallback doux ultra-court (~5 ms) avant fin du pré-rendu PNG des aurores */}
        <radialGradient id={ids.auroraFallback} cx="50%" cy="56%" r="50%">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0.62" />
          <stop offset="46%" stopColor="#14b8a6" stopOpacity="0.28" />
          <stop offset="80%" stopColor="#0ea5e9" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>

        {/* Miroitements du fjord : 3 palettes harmonisées aux reflets de l'illustration */}
        <radialGradient id={ids.fjordWarm} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.64" />
          <stop offset="38%" stopColor="#fde68a" stopOpacity="0.32" />
          <stop offset="74%" stopColor="#99f6e4" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#99f6e4" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.fjordAurora} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ccfbf1" stopOpacity="0.58" />
          <stop offset="40%" stopColor="#5eead4" stopOpacity="0.28" />
          <stop offset="76%" stopColor="#22d3ee" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.fjordIce} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.56" />
          <stop offset="42%" stopColor="#7dd3fc" stopOpacity="0.28" />
          <stop offset="76%" stopColor="#38bdf8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>

        {/* Halos micro-LED télémétrie serveurs (0 filtre SVG) */}
        <radialGradient id={ids.ledCyanHalo} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.82" />
          <stop offset="44%" stopColor="#22d3ee" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.ledEmeraldHalo} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.82" />
          <stop offset="44%" stopColor="#34d399" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </radialGradient>

        {/* Voile froid très discret dans les grilles d'entrée d'air */}
        <radialGradient id={ids.ventMistGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. Illustration de base Acte II (Datacenter nordique / Free Cooling) */}
      <image href={imageUrl} x="0" y="0" width="1376" height="768" preserveAspectRatio="none" />

      {/* 2. Signature — Aurores boréales vivantes (3 sprites PNG pré-cuits 1 fois, 0 filtre DOM) */}
      <g clipPath={`url(#${ids.auroraClip})`} style={{ mixBlendMode: 'screen' }}>
        {AURORA_LAYERS.map((layer) => {
          const spriteHref = bakedAuroraSprites?.[layer.spriteIndex] ?? null;
          const innerTransform = `${layer.flipX ? 'scale(-1 1) ' : ''}rotate(${layer.rotation})`;

          const graphic = spriteHref ? (
            <image
              href={spriteHref}
              x={-layer.width / 2}
              y={-layer.height / 2}
              width={layer.width}
              height={layer.height}
              preserveAspectRatio="none"
            />
          ) : (
            <ellipse
              cx="0"
              cy="0"
              rx={layer.width * 0.42}
              ry={layer.height * 0.34}
              fill={`url(#${ids.auroraFallback})`}
            />
          );

          return reducedMotion ? (
            <g
              key={layer.id}
              transform={`translate(${layer.cx} ${layer.cy}) ${innerTransform}`}
              opacity={layer.baseOpacity}
            >
              {graphic}
            </g>
          ) : (
            <g key={layer.id} transform={`translate(${layer.cx} ${layer.cy})`}>
              <g
                className={layer.animClass}
                style={{
                  animationDuration: `${layer.duration}s`,
                  animationDelay: `${layer.delay}s`,
                }}
              >
                <g transform={innerTransform}>{graphic}</g>
              </g>
            </g>
          );
        })}
      </g>

      {!reducedMotion && (
        <>
          {/* 3. Miroitements calmes du fjord / rivière glacée */}
          <g clipPath={`url(#${ids.riverClip})`} style={{ mixBlendMode: 'screen' }}>
            {FJORD_RIPPLES.map((ripple) => {
              const fillId =
                ripple.tone === 'warm'
                  ? ids.fjordWarm
                  : ripple.tone === 'aurora'
                    ? ids.fjordAurora
                    : ids.fjordIce;

              return (
                <g key={ripple.id} transform={`translate(${ripple.cx} ${ripple.cy})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={ripple.rx}
                    ry={ripple.ry}
                    fill={`url(#${fillId})`}
                    className="act2-fjord-ripple"
                    style={ripple.style}
                  />
                </g>
              );
            })}
          </g>

          {/* 4. Souffle d'air froid ultra-discret dans les grilles Free Cooling */}
          <g clipPath={`url(#${ids.ventsClip})`} style={{ mixBlendMode: 'screen' }}>
            {COOL_VENT_PULSES.map((vent) => (
              <g key={vent.id} transform={`translate(${vent.cx} ${vent.cy}) rotate(${vent.angle})`}>
                <ellipse
                  cx="0"
                  cy="0"
                  rx={vent.rx}
                  ry={vent.ry}
                  fill={`url(#${ids.ventMistGrad})`}
                  className="act2-vent-flow"
                  style={vent.style}
                />
              </g>
            ))}
          </g>

          {/* 5. Télémétrie sobre des baies serveurs (bandeaux + micro-LEDs décalées, 0 filtre) */}
          <g style={{ mixBlendMode: 'screen' }}>
            {/* Respiration douce des bandeaux cyan / émeraude existants (bloom vectoriel 2 couches) */}
            {SERVER_TELEMETRY_BARS.map((bar) => {
              const outerStroke = bar.tone === 'cyan' ? '#22d3ee' : '#34d399';
              const coreStroke = bar.tone === 'cyan' ? '#cffafe' : '#d1fae5';
              return (
                <g
                  key={bar.id}
                  className="act2-rack-bar"
                  style={bar.style}
                  strokeLinecap="round"
                  fill="none"
                >
                  <line
                    x1={bar.x1}
                    y1={bar.y1}
                    x2={bar.x2}
                    y2={bar.y2}
                    stroke={outerStroke}
                    strokeWidth={bar.strokeWidth * 2.8}
                    opacity="0.24"
                  />
                  <line
                    x1={bar.x1}
                    y1={bar.y1}
                    x2={bar.x2}
                    y2={bar.y2}
                    stroke={coreStroke}
                    strokeWidth={bar.strokeWidth}
                    opacity="0.9"
                  />
                </g>
              );
            })}

            {/* Micro-LEDs de statut posées sur les façades avant des serveurs */}
            {SERVER_MICRO_LEDS.map((led) => (
              <g key={led.id} className="act2-rack-led" style={led.style}>
                <circle
                  cx={led.cx}
                  cy={led.cy}
                  r={led.r * 3.4}
                  fill={`url(#${led.tone === 'cyan' ? ids.ledCyanHalo : ids.ledEmeraldHalo})`}
                />
                <circle
                  cx={led.cx}
                  cy={led.cy}
                  r={led.r}
                  fill={led.tone === 'cyan' ? '#22d3ee' : '#34d399'}
                />
                <circle
                  cx={led.cx}
                  cy={led.cy}
                  r={led.r * 0.5}
                  fill={led.tone === 'cyan' ? '#ecfeff' : '#ecfdf5'}
                />
              </g>
            ))}
          </g>
        </>
      )}
    </svg>
  );
}

export default memo(Act2AnimatedScene);
