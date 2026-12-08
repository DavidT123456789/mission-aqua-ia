import { memo, useEffect, useId, useState, type CSSProperties } from 'react';

export interface Act3AnimatedSceneProps {
  imageUrl?: string;
  reducedMotion?: boolean;
  className?: string;
}

interface CloudSpriteRecipe {
  seed: number;
  freq: string;
  shadows: Array<[number, number, number, number, number]>;
  bodies: Array<[number, number, number, number, number]>;
  sunlit: Array<[number, number, number, number, number]>;
}

interface CloudWispConfig {
  id: string;
  spriteIndex: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  flipX: boolean;
  duration: number;
  delay: number;
  opacity: number;
  staticX: number;
  staticY: number;
}

interface SunbeamConfig {
  id: string;
  angle: number;
  cx: number;
  rx: number;
  ry: number;
  duration: string;
  delay: string;
  opacity: number;
}

interface CanalFlowLane {
  id: string;
  tone: 'gold' | 'aqua' | 'trough';
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  rx: number;
  ry: number;
  scaleStart: number;
  scaleEnd: number;
  duration: number;
  phaseOffset: number;
  waves: number;
  opacity: number;
}

interface PreparedCanalWave {
  key: string;
  tone: 'gold' | 'aqua' | 'trough';
  originX: number;
  originY: number;
  rx: number;
  ry: number;
  style: CSSProperties;
}

interface CanalShimmer {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone: 'gold' | 'aqua';
  style: CSSProperties;
}

interface TerraceLightNode {
  cx: number;
  cy: number;
  r: number;
  halo: number;
  tone: 'cyan' | 'emerald';
  duration: string;
  delay: string;
}

interface GlassGlint {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  duration: string;
  delay: string;
}

// ============================================================================
// Pré-rendu unique (offscreen) de 3 sprites PNG de nuages d'aube dorée
// Zéro <filter> ni <mask> SVG dans le DOM temps réel : la texture nuageuse est
// cuite 1 seule fois en ~5 ms sur un canvas hors-écran puis mise en cache.
// ============================================================================
const CLOUD_SPRITE_W = 288;
const CLOUD_SPRITE_H = 112;

const CLOUD_SPRITE_RECIPES: CloudSpriteRecipe[] = [
  {
    seed: 11,
    freq: '0.016 0.032',
    shadows: [
      [148, 44, 92, 24, 0.34],
      [104, 48, 62, 20, 0.28],
    ],
    bodies: [
      [142, 54, 98, 25, 0.84],
      [96, 58, 64, 21, 0.72],
      [194, 56, 56, 19, 0.68],
      [134, 42, 52, 17, 0.62],
    ],
    sunlit: [
      [144, 67, 88, 17, 0.82],
      [104, 68, 52, 14, 0.66],
      [190, 66, 46, 13, 0.60],
    ],
  },
  {
    seed: 29,
    freq: '0.015 0.029',
    shadows: [
      [136, 43, 86, 22, 0.32],
      [182, 46, 58, 18, 0.26],
    ],
    bodies: [
      [146, 53, 94, 24, 0.82],
      [92, 56, 58, 19, 0.68],
      [198, 58, 58, 18, 0.70],
      [158, 40, 48, 16, 0.58],
    ],
    sunlit: [
      [148, 66, 86, 16, 0.84],
      [188, 68, 50, 13, 0.64],
      [100, 67, 46, 13, 0.58],
    ],
  },
  {
    seed: 53,
    freq: '0.018 0.034',
    shadows: [
      [150, 46, 82, 20, 0.30],
      [112, 48, 52, 17, 0.24],
    ],
    bodies: [
      [144, 55, 90, 21, 0.78],
      [98, 58, 56, 18, 0.66],
      [192, 57, 52, 16, 0.64],
    ],
    sunlit: [
      [142, 66, 82, 15, 0.80],
      [182, 67, 44, 12, 0.58],
    ],
  },
];

function buildCloudSpriteSvg(recipe: CloudSpriteRecipe): string {
  const renderEllipses = (
    items: Array<[number, number, number, number, number]>,
    fill: string,
  ) =>
    items
      .map(
        ([cx, cy, rx, ry, op]) =>
          `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${op}"/>`,
      )
      .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CLOUD_SPRITE_W}" height="${CLOUD_SPRITE_H}" viewBox="0 0 ${CLOUD_SPRITE_W} ${CLOUD_SPRITE_H}">
  <defs>
    <filter id="c" x="-15%" y="-20%" width="130%" height="140%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${recipe.freq}" numOctaves="4" seed="${recipe.seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feGaussianBlur in="d" stdDeviation="1.4"/>
    </filter>
    <radialGradient id="sh" cx="50%" cy="42%" r="52%">
      <stop offset="0%" stop-color="#7ca6c4" stop-opacity="0.72"/>
      <stop offset="56%" stop-color="#5e89ab" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#476e8f" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bd" cx="48%" cy="48%" r="54%">
      <stop offset="0%" stop-color="#f8fafc" stop-opacity="0.88"/>
      <stop offset="52%" stop-color="#e2eef6" stop-opacity="0.58"/>
      <stop offset="82%" stop-color="#cbdce9" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#b6cede" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="su" cx="50%" cy="56%" r="52%">
      <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92"/>
      <stop offset="46%" stop-color="#fde68a" stop-opacity="0.62"/>
      <stop offset="80%" stop-color="#fcd34d" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#fbbf24" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g filter="url(#c)">
    ${renderEllipses(recipe.shadows, 'url(#sh)')}
    ${renderEllipses(recipe.bodies, 'url(#bd)')}
    ${renderEllipses(recipe.sunlit, 'url(#su)')}
  </g>
</svg>`;
}

let cachedCloudSprites: string[] | null = null;
let bakingCloudSpritesPromise: Promise<string[] | null> | null = null;

function rasterizeCloudSvgToPng(svgString: string): Promise<string | null> {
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
        canvas.width = CLOUD_SPRITE_W;
        canvas.height = CLOUD_SPRITE_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, CLOUD_SPRITE_W, CLOUD_SPRITE_H);
        ctx.drawImage(img, 0, 0, CLOUD_SPRITE_W, CLOUD_SPRITE_H);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  });
}

function bakeCloudSprites(): Promise<string[] | null> {
  if (cachedCloudSprites) return Promise.resolve(cachedCloudSprites);
  if (!bakingCloudSpritesPromise) {
    bakingCloudSpritesPromise = Promise.all(
      CLOUD_SPRITE_RECIPES.map((recipe) =>
        rasterizeCloudSvgToPng(buildCloudSpriteSvg(recipe)),
      ),
    ).then((results) => {
      const valid = results.filter((u): u is string => Boolean(u));
      if (valid.length === CLOUD_SPRITE_RECIPES.length) {
        cachedCloudSprites = valid;
        return valid;
      }
      bakingCloudSpritesPromise = null;
      return null;
    });
  }
  return bakingCloudSpritesPromise;
}

// 3 bancs nuageux doux dérivant très lentement dans le ciel supérieur au-dessus des sommets
const CLOUD_WISPS: CloudWispConfig[] = [
  {
    id: 'cloud-high-left',
    spriteIndex: 0,
    originX: 85,
    originY: 82,
    width: 318,
    height: 102,
    dx: 220,
    dy: -5,
    flipX: false,
    duration: 56,
    delay: -16,
    opacity: 0.28,
    staticX: 195,
    staticY: 80,
  },
  {
    id: 'cloud-mid-sun',
    spriteIndex: 1,
    originX: 290,
    originY: 126,
    width: 344,
    height: 108,
    dx: 235,
    dy: -7,
    flipX: true,
    duration: 48,
    delay: -24,
    opacity: 0.30,
    staticX: 412,
    staticY: 122,
  },
  {
    id: 'cloud-soft-horizon',
    spriteIndex: 2,
    originX: 18,
    originY: 162,
    width: 286,
    height: 90,
    dx: 215,
    dy: -4,
    flipX: false,
    duration: 64,
    delay: -38,
    opacity: 0.24,
    staticX: 146,
    staticY: 160,
  },
];

// 3 rayons solaires dorés rayonnant depuis le lever du soleil (436, 286) + léger reflet vers la vallée
const SUNBEAMS: SunbeamConfig[] = [
  {
    id: 'beam-nw',
    angle: -144,
    cx: 215,
    rx: 265,
    ry: 46,
    duration: '12.4s',
    delay: '0s',
    opacity: 0.32,
  },
  {
    id: 'beam-n',
    angle: -115,
    cx: 198,
    rx: 242,
    ry: 54,
    duration: '14.8s',
    delay: '-4.6s',
    opacity: 0.28,
  },
  {
    id: 'beam-ne',
    angle: -62,
    cx: 210,
    rx: 248,
    ry: 48,
    duration: '13.6s',
    delay: '-8.4s',
    opacity: 0.26,
  },
];

// Courants lumineux du canal turquoise (du méandre lointain vers le premier plan bas-gauche)
const CANAL_FLOW_LANES: CanalFlowLane[] = [
  {
    id: 'upper-gold',
    tone: 'gold',
    originX: 422,
    originY: 368,
    dx: -24,
    dy: 32,
    rx: 18,
    ry: 2.5,
    scaleStart: 0.56,
    scaleEnd: 1.06,
    duration: 10.4,
    phaseOffset: -0.6,
    waves: 3,
    opacity: 0.42,
  },
  {
    id: 'mid-gold',
    tone: 'gold',
    originX: 424,
    originY: 420,
    dx: -18,
    dy: 148,
    rx: 28,
    ry: 3.9,
    scaleStart: 0.58,
    scaleEnd: 1.18,
    duration: 12.6,
    phaseOffset: -1.8,
    waves: 5,
    opacity: 0.44,
  },
  {
    id: 'mid-aqua',
    tone: 'aqua',
    originX: 430,
    originY: 466,
    dx: -76,
    dy: 124,
    rx: 38,
    ry: 5.0,
    scaleStart: 0.64,
    scaleEnd: 1.24,
    duration: 13.8,
    phaseOffset: -3.9,
    waves: 5,
    opacity: 0.38,
  },
  {
    id: 'fore-aqua',
    tone: 'aqua',
    originX: 306,
    originY: 572,
    dx: -222,
    dy: 202,
    rx: 46,
    ry: 6.2,
    scaleStart: 0.72,
    scaleEnd: 1.32,
    duration: 14.4,
    phaseOffset: -5.2,
    waves: 5,
    opacity: 0.40,
  },
  {
    id: 'trough-mid',
    tone: 'trough',
    originX: 418,
    originY: 472,
    dx: -70,
    dy: 118,
    rx: 36,
    ry: 4.8,
    scaleStart: 0.64,
    scaleEnd: 1.22,
    duration: 11.4,
    phaseOffset: -1.4,
    waves: 4,
    opacity: 0.24,
  },
  {
    id: 'trough-fore',
    tone: 'trough',
    originX: 290,
    originY: 588,
    dx: -206,
    dy: 186,
    rx: 48,
    ry: 6.4,
    scaleStart: 0.74,
    scaleEnd: 1.34,
    duration: 13.0,
    phaseOffset: -4.8,
    waves: 4,
    opacity: 0.26,
  },
];

const PREPARED_CANAL_WAVES: PreparedCanalWave[] = CANAL_FLOW_LANES.flatMap((lane) =>
  Array.from({ length: lane.waves }, (_, i) => {
    const progress = i / lane.waves;
    const delay = lane.phaseOffset - progress * lane.duration;
    return {
      key: `${lane.id}-${i}`,
      tone: lane.tone,
      originX: lane.originX,
      originY: lane.originY,
      rx: lane.rx,
      ry: lane.ry,
      style: {
        '--canal-dx': `${lane.dx}px`,
        '--canal-dy': `${lane.dy}px`,
        '--canal-scale-start': lane.scaleStart,
        '--canal-scale-end': lane.scaleEnd,
        '--canal-opacity': lane.opacity,
        animationDuration: `${lane.duration}s`,
        animationDelay: `${delay.toFixed(2)}s`,
      } as CSSProperties,
    };
  }),
);

const PREPARED_CANAL_TROUGHS = PREPARED_CANAL_WAVES.filter((w) => w.tone === 'trough');
const PREPARED_CANAL_CRESTS = PREPARED_CANAL_WAVES.filter((w) => w.tone !== 'trough');

// Miroitements spéculaires fins sur le reflet doré du pont et le canal turquoise
const CANAL_SHIMMERS: CanalShimmer[] = [
  { cx: 416, cy: 384, rx: 12, ry: 1.2, tone: 'gold', style: { animationDelay: '-0.7s', animationDuration: '5.4s' } },
  { cx: 424, cy: 424, rx: 16, ry: 1.4, tone: 'gold', style: { animationDelay: '-2.6s', animationDuration: '6.1s' } },
  { cx: 426, cy: 446, rx: 19, ry: 1.6, tone: 'gold', style: { animationDelay: '-1.3s', animationDuration: '5.8s' } },
  { cx: 420, cy: 474, rx: 22, ry: 1.8, tone: 'gold', style: { animationDelay: '-4.0s', animationDuration: '6.7s' } },
  { cx: 414, cy: 504, rx: 23, ry: 1.8, tone: 'gold', style: { animationDelay: '-0.4s', animationDuration: '5.5s' } },
  { cx: 396, cy: 534, rx: 24, ry: 1.9, tone: 'gold', style: { animationDelay: '-3.1s', animationDuration: '6.9s' } },
  { cx: 342, cy: 568, rx: 25, ry: 2.0, tone: 'aqua', style: { animationDelay: '-1.8s', animationDuration: '6.2s' } },
  { cx: 278, cy: 618, rx: 27, ry: 2.1, tone: 'aqua', style: { animationDelay: '-4.5s', animationDuration: '6.8s' } },
  { cx: 216, cy: 672, rx: 28, ry: 2.2, tone: 'aqua', style: { animationDelay: '-2.2s', animationDuration: '7.2s' } },
  { cx: 150, cy: 730, rx: 27, ry: 2.2, tone: 'aqua', style: { animationDelay: '-3.7s', animationDuration: '6.4s' } },
  { cx: 84, cy: 792, rx: 25, ry: 2.1, tone: 'aqua', style: { animationDelay: '-0.9s', animationDuration: '6.0s' } },
];

// Balises architecturales cyan/émeraude calées au pixel près sur les terrasses végétalisées
const TERRACE_LIGHT_NODES: TerraceLightNode[] = [
  { cx: 705, cy: 429, r: 1.4, halo: 8.5, tone: 'emerald', duration: '5.8s', delay: '-1.1s' },
  { cx: 726, cy: 439, r: 1.4, halo: 8.5, tone: 'emerald', duration: '6.2s', delay: '-3.4s' },
  { cx: 777, cy: 466, r: 1.8, halo: 11.0, tone: 'cyan', duration: '5.2s', delay: '-0.6s' },
  { cx: 775, cy: 476, r: 1.7, halo: 10.5, tone: 'cyan', duration: '5.9s', delay: '-2.8s' },
  { cx: 679, cy: 462, r: 1.8, halo: 11.0, tone: 'cyan', duration: '5.0s', delay: '-1.9s' },
  { cx: 735, cy: 471, r: 1.9, halo: 11.5, tone: 'cyan', duration: '5.6s', delay: '-4.2s' },
  { cx: 755, cy: 482, r: 1.7, halo: 10.5, tone: 'cyan', duration: '6.4s', delay: '-0.9s' },
  { cx: 649, cy: 477, r: 1.9, halo: 11.5, tone: 'cyan', duration: '4.8s', delay: '-3.1s' },
  { cx: 677, cy: 484, r: 1.6, halo: 9.5, tone: 'emerald', duration: '6.0s', delay: '-2.2s' },
  { cx: 728, cy: 494, r: 1.6, halo: 9.5, tone: 'emerald', duration: '5.5s', delay: '-4.7s' },
  { cx: 631, cy: 494, r: 1.7, halo: 10.5, tone: 'cyan', duration: '5.1s', delay: '-1.4s' },
  { cx: 676, cy: 504, r: 2.1, halo: 13.0, tone: 'cyan', duration: '4.6s', delay: '-0.3s' },
  { cx: 709, cy: 517, r: 1.9, halo: 11.5, tone: 'cyan', duration: '5.7s', delay: '-3.6s' },
  { cx: 599, cy: 508, r: 1.9, halo: 12.0, tone: 'cyan', duration: '5.3s', delay: '-2.5s' },
  { cx: 636, cy: 519, r: 2.1, halo: 13.0, tone: 'cyan', duration: '4.9s', delay: '-4.1s' },
  { cx: 663, cy: 534, r: 1.9, halo: 12.0, tone: 'cyan', duration: '5.8s', delay: '-1.7s' },
  { cx: 727, cy: 542, r: 2.0, halo: 12.5, tone: 'cyan', duration: '5.4s', delay: '-3.9s' },
  { cx: 618, cy: 536, r: 1.9, halo: 12.0, tone: 'cyan', duration: '6.1s', delay: '-0.8s' },
  { cx: 573, cy: 556, r: 2.1, halo: 13.0, tone: 'cyan', duration: '5.0s', delay: '-2.9s' },
  { cx: 598, cy: 561, r: 1.8, halo: 11.0, tone: 'emerald', duration: '6.5s', delay: '-5.1s' },
  { cx: 564, cy: 536, r: 1.6, halo: 10.0, tone: 'emerald', duration: '5.6s', delay: '-4.4s' },
];

// Reflets solaires très discrets sur les serres bioclimatiques vitrées
const GLASS_GLINTS: GlassGlint[] = [
  { id: 'dome-lower', cx: 742, cy: 326, rx: 28, ry: 7.5, angle: -14, duration: '9.4s', delay: '-1.2s' },
  { id: 'dome-upper', cx: 806, cy: 294, rx: 24, ry: 6.2, angle: -8, duration: '11.2s', delay: '-5.4s' },
  { id: 'chalet-roof', cx: 290, cy: 448, rx: 25, ry: 7.0, angle: -24, duration: '10.6s', delay: '-3.3s' },
];

const SCOPED_CSS = `
@keyframes act3-cloud-drift {
  0% {
    transform: translate3d(0, 0, 0);
    opacity: 0;
  }
  16% {
    opacity: var(--cloud-opacity, 0.28);
  }
  82% {
    opacity: var(--cloud-opacity, 0.28);
  }
  100% {
    transform: translate3d(var(--cloud-dx, 210px), var(--cloud-dy, -6px), 0);
    opacity: 0;
  }
}

@keyframes act3-sun-breathe {
  0%, 100% {
    opacity: 0.56;
    transform: scale(0.97);
  }
  50% {
    opacity: 0.92;
    transform: scale(1.04);
  }
}

@keyframes act3-beam-breathe {
  0%, 100% {
    opacity: calc(var(--beam-opacity, 0.3) * 0.45);
    transform: scaleX(0.95) scaleY(0.92);
  }
  50% {
    opacity: var(--beam-opacity, 0.3);
    transform: scaleX(1.05) scaleY(1.06);
  }
}

@keyframes act3-shuttle-glide {
  0% {
    transform: translate3d(-34px, 0, 0) scale(1.04);
    opacity: 0;
  }
  4% {
    opacity: 0.94;
  }
  52% {
    transform: translate3d(376px, 0, 0) scale(0.47);
    opacity: 0.84;
  }
  61% {
    transform: translate3d(416px, 0, 0) scale(0.40);
    opacity: 0;
  }
  100% {
    transform: translate3d(416px, 0, 0) scale(0.40);
    opacity: 0;
  }
}

@keyframes act3-canal-flow {
  0% {
    transform: translate3d(0, 0, 0) scale(var(--canal-scale-start, 0.65));
    opacity: 0;
  }
  18% {
    opacity: var(--canal-opacity, 0.38);
  }
  78% {
    opacity: calc(var(--canal-opacity, 0.38) * 0.82);
  }
  100% {
    transform: translate3d(var(--canal-dx, -120px), var(--canal-dy, 140px), 0)
      scale(var(--canal-scale-end, 1.25));
    opacity: 0;
  }
}

@keyframes act3-water-shimmer {
  0% {
    opacity: 0;
    transform: translate3d(6px, -4px, 0) scaleX(0.84);
  }
  30% {
    opacity: 0.56;
    transform: translate3d(1px, 0, 0) scaleX(1.12);
  }
  72% {
    opacity: 0.36;
    transform: translate3d(-5px, 3px, 0) scaleX(1.02);
  }
  100% {
    opacity: 0;
    transform: translate3d(-9px, 5px, 0) scaleX(0.86);
  }
}

@keyframes act3-terrace-breathe {
  0%, 100% {
    opacity: 0.24;
    transform: scale(0.86);
  }
  50% {
    opacity: 0.92;
    transform: scale(1.14);
  }
}

@keyframes act3-glass-glint {
  0%, 100% {
    opacity: 0.06;
  }
  50% {
    opacity: 0.28;
  }
}

.act3-cloud-wisp {
  animation: act3-cloud-drift 54s linear infinite;
  will-change: transform, opacity;
}

.act3-sun-core {
  animation: act3-sun-breathe 9.6s ease-in-out infinite;
  will-change: transform, opacity;
}

.act3-sunbeam {
  animation: act3-beam-breathe 13s ease-in-out infinite;
  will-change: transform, opacity;
}

.act3-shuttle {
  animation: act3-shuttle-glide 18s cubic-bezier(0.32, 0.08, 0.52, 0.94) infinite;
  will-change: transform, opacity;
}

.act3-canal-wave {
  animation: act3-canal-flow 13s linear infinite;
}

.act3-water-shimmer {
  animation: act3-water-shimmer 6s linear infinite;
}

.act3-terrace-node {
  animation: act3-terrace-breathe 5.4s ease-in-out infinite;
}

.act3-glass-glint {
  animation: act3-glass-glint 10s ease-in-out infinite;
}

.act3-reduced-motion * {
  animation: none !important;
}

.act3-paused * {
  animation-play-state: paused !important;
}

@media (prefers-reduced-motion: reduce) {
  .act3-svg * {
    animation: none !important;
  }
}
`;

function Act3AnimatedSceneInner({
  imageUrl = '/chapters/acte-3.jpg',
  reducedMotion = false,
  className = '',
}: Act3AnimatedSceneProps) {
  const uid = useId().replace(/:/g, '');
  const [bakedClouds, setBakedClouds] = useState<string[] | null>(() => cachedCloudSprites);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    if (bakedClouds) return;
    let cancelled = false;
    bakeCloudSprites().then((sprites) => {
      if (!cancelled && sprites) {
        setBakedClouds(sprites);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bakedClouds]);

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
    skyClip: `act3-sky-${uid}`,
    exteriorClip: `act3-ext-${uid}`,
    railClip: `act3-rail-${uid}`,
    canalClip: `act3-canal-${uid}`,
    cloudFallbackGrad: `act3-cf-${uid}`,
    sunCoreGrad: `act3-sun-${uid}`,
    sunbeamGrad: `act3-beam-${uid}`,
    canalGoldCrest: `act3-cgc-${uid}`,
    canalAquaCrest: `act3-cac-${uid}`,
    canalTroughGrad: `act3-ctg-${uid}`,
    terraceCyanHalo: `act3-tch-${uid}`,
    terraceEmeraldHalo: `act3-teh-${uid}`,
    glassGlintGrad: `act3-ggg-${uid}`,
    shuttleBodyGrad: `act3-sbg-${uid}`,
    shuttleHeadlightGrad: `act3-shg-${uid}`,
    shuttleUnderGrad: `act3-sug-${uid}`,
  };

  return (
    <svg
      viewBox="0 25 1200 795"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Cité écologique en mode Symbiose au lever du soleil"
      className={`act3-svg w-full h-full block ${reducedMotion ? 'act3-reduced-motion' : ''} ${
        isTabHidden ? 'act3-paused' : ''
      } ${className}`}
    >
      <style>{SCOPED_CSS}</style>

      <defs>
        {/* Ciel ouvert au-dessus des sommets et derrière l'avant-toit béton en haut à droite */}
        <clipPath id={ids.skyClip}>
          <polygon points="0,0 578,0 790,88 756,98 758,198 710,214 640,224 610,208 586,232 490,248 335,244 316,214 294,214 274,244 170,234 90,220 0,188" />
        </clipPath>

        {/* Extérieur hors architecture sombre au premier plan (toiture haute droite & parapet pierre) */}
        <clipPath id={ids.exteriorClip}>
          <polygon points="0,0 578,0 790,88 756,98 758,198 788,214 892,234 892,368 780,372 780,440 788,554 544,570 372,586 80,896 0,896" />
        </clipPath>

        {/* Corridor du monorail surélevé de gauche jusqu'au virage dans la brume dorée */}
        <clipPath id={ids.railClip}>
          <polygon points="0,310 414,296 414,334 0,368" />
        </clipPath>

        {/* Chenal précis du canal turquoise (amont du pont + sous l'arche jusqu'au premier plan) */}
        <clipPath id={ids.canalClip}>
          <polygon points="415,356 448,364 442,380 433,395 438,403 366,403 380,392 406,378 424,368" />
          <polygon points="376,434 388,419 405,413 434,413 450,418 461,432 451,445 452,452 478,463 497,470 476,482 462,496 459,513 469,526 495,540 524,556 544,569 372,586 264,700 171,800 80,896 0,896 0,774 100,682 200,594 247,557 245,547 298,549 318,540 360,509 400,479 403,471 382,462 380,443" />
        </clipPath>

        {/* Fallback doux ultra-court (~5 ms avant fin du pré-rendu PNG des nuages) */}
        <radialGradient id={ids.cloudFallbackGrad} cx="50%" cy="56%" r="52%">
          <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.62" />
          <stop offset="48%" stopColor="#e2eef6" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#cbdce9" stopOpacity="0" />
        </radialGradient>

        {/* Halo solaire doré doux centré sur le lever du soleil */}
        <radialGradient id={ids.sunCoreGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.46" />
          <stop offset="32%" stopColor="#fde68a" stopOpacity="0.28" />
          <stop offset="68%" stopColor="#fbbf24" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>

        {/* Faisceau de lumière dorée à falloff gaussien intégral (0 filtre SVG) */}
        <radialGradient id={ids.sunbeamGrad} cx="32%" cy="50%" r="64%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.54" />
          <stop offset="34%" stopColor="#fde68a" stopOpacity="0.28" />
          <stop offset="68%" stopColor="#fcd34d" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>

        {/* Crêtes de vagues : reflet solaire doré/ivoire sous le pont et dans l'axe du soleil */}
        <radialGradient id={ids.canalGoldCrest} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.72" />
          <stop offset="38%" stopColor="#fde68a" stopOpacity="0.38" />
          <stop offset="72%" stopColor="#a5f3fc" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
        </radialGradient>

        {/* Crêtes de vagues : éclat turquoise lumineux au premier plan */}
        <radialGradient id={ids.canalAquaCrest} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.62" />
          <stop offset="40%" stopColor="#67e8f9" stopOpacity="0.34" />
          <stop offset="74%" stopColor="#22d3ee" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>

        {/* Creux d'onde turquoise profond pour le relief liquide sans ternir l'eau */}
        <radialGradient id={ids.canalTroughGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#083344" stopOpacity="0.58" />
          <stop offset="44%" stopColor="#0e4f63" stopOpacity="0.28" />
          <stop offset="78%" stopColor="#155e75" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#155e75" stopOpacity="0" />
        </radialGradient>

        {/* Halos respirants des balises architecturales sur les terrasses (cyan & émeraude) */}
        <radialGradient id={ids.terraceCyanHalo} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.92" />
          <stop offset="28%" stopColor="#5eead4" stopOpacity="0.56" />
          <stop offset="62%" stopColor="#22d3ee" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.terraceEmeraldHalo} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.88" />
          <stop offset="30%" stopColor="#6ee7b7" stopOpacity="0.52" />
          <stop offset="64%" stopColor="#10b981" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#059669" stopOpacity="0" />
        </radialGradient>

        {/* Reflet solaire discret sur les verrières des serres */}
        <radialGradient id={ids.glassGlintGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.72" />
          <stop offset="45%" stopColor="#a7f3d0" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0" />
        </radialGradient>

        {/* Navette aérienne silencieuse sur la voie surélevée */}
        <linearGradient id={ids.shuttleBodyGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="45%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>

        <radialGradient id={ids.shuttleHeadlightGrad} cx="28%" cy="50%" r="72%">
          <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.88" />
          <stop offset="45%" stopColor="#fde68a" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.shuttleUnderGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0.72" />
          <stop offset="60%" stopColor="#2dd4bf" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. Illustration de base (1200 × 896) */}
      <image href={imageUrl} x="0" y="0" width="1200" height="896" preserveAspectRatio="none" />

      {/* 2. Nuages d'aube pré-cuits en PNG (0 filtre SVG temps réel) dans le ciel ouvert */}
      <g clipPath={`url(#${ids.skyClip})`}>
        {CLOUD_WISPS.map((cloud) => {
          const spriteHref = bakedClouds?.[cloud.spriteIndex] ?? null;
          const innerTransform = cloud.flipX ? 'scale(-1 1)' : undefined;

          const cloudGraphic = spriteHref ? (
            <image
              href={spriteHref}
              x={-cloud.width / 2}
              y={-cloud.height / 2}
              width={cloud.width}
              height={cloud.height}
              preserveAspectRatio="none"
            />
          ) : (
            <ellipse
              cx="0"
              cy="0"
              rx={cloud.width * 0.42}
              ry={cloud.height * 0.36}
              fill={`url(#${ids.cloudFallbackGrad})`}
            />
          );

          if (reducedMotion) {
            return (
              <g
                key={cloud.id}
                transform={`translate(${cloud.staticX} ${cloud.staticY})`}
                opacity={cloud.opacity * 0.85}
              >
                <g transform={innerTransform}>{cloudGraphic}</g>
              </g>
            );
          }

          return (
            <g key={cloud.id} transform={`translate(${cloud.originX} ${cloud.originY})`}>
              <g
                className="act3-cloud-wisp"
                style={
                  {
                    '--cloud-dx': `${cloud.dx}px`,
                    '--cloud-dy': `${cloud.dy}px`,
                    '--cloud-opacity': cloud.opacity,
                    animationDuration: `${cloud.duration}s`,
                    animationDelay: `${cloud.delay}s`,
                  } as CSSProperties
                }
              >
                <g transform={innerTransform}>{cloudGraphic}</g>
              </g>
            </g>
          );
        })}
      </g>

      {/* 3. Rayons solaires dorés & halo d'aube (clipped hors toiture sombre droite) */}
      <g clipPath={`url(#${ids.exteriorClip})`} style={{ mixBlendMode: 'screen' }}>
        <g transform="translate(436 286)">
          <ellipse
            cx="0"
            cy="0"
            rx="168"
            ry="112"
            fill={`url(#${ids.sunCoreGrad})`}
            className={reducedMotion ? undefined : 'act3-sun-core'}
            opacity={reducedMotion ? 0.65 : undefined}
          />

          {SUNBEAMS.map((beam) => (
            <g key={beam.id} transform={`rotate(${beam.angle})`}>
              <ellipse
                cx={beam.cx}
                cy="0"
                rx={beam.rx}
                ry={beam.ry}
                fill={`url(#${ids.sunbeamGrad})`}
                className={reducedMotion ? undefined : 'act3-sunbeam'}
                opacity={reducedMotion ? beam.opacity * 0.72 : undefined}
                style={
                  reducedMotion
                    ? undefined
                    : ({
                        '--beam-opacity': beam.opacity,
                        animationDuration: beam.duration,
                        animationDelay: beam.delay,
                      } as CSSProperties)
                }
              />
            </g>
          ))}
        </g>
      </g>

      {!reducedMotion && (
        <>
          {/* 4. Navette de transit propre glissant lentement sur la voie surélevée */}
          <g clipPath={`url(#${ids.railClip})`}>
            <g transform="translate(0 352.5) rotate(-4.3)">
              <g className="act3-shuttle">
                {/* Halo discret de sustentation émeraude */}
                <ellipse
                  cx="0"
                  cy="-0.4"
                  rx="22"
                  ry="1.9"
                  fill={`url(#${ids.shuttleUnderGrad})`}
                  style={{ mixBlendMode: 'screen' }}
                />
                {/* Faisceau de phare doux vers le lever du soleil */}
                <ellipse
                  cx="28"
                  cy="-3.4"
                  rx="18"
                  ry="4.2"
                  fill={`url(#${ids.shuttleHeadlightGrad})`}
                  style={{ mixBlendMode: 'screen' }}
                />
                {/* Carrosserie aérodynamique sobre */}
                <rect
                  x="-26"
                  y="-7.4"
                  width="50"
                  height="6.6"
                  rx="3.3"
                  fill={`url(#${ids.shuttleBodyGrad})`}
                />
                {/* Bandeau vitré cyan lumineux */}
                <rect
                  x="-20"
                  y="-5.5"
                  width="38"
                  height="2.3"
                  rx="1.15"
                  fill="#67e8f9"
                  opacity="0.9"
                />
                {/* Feu avant discret */}
                <circle cx="22.8" cy="-3.8" r="1.1" fill="#fffbeb" opacity="0.95" />
              </g>
            </g>
          </g>

          {/* 5. Canal turquoise lumineux : creux sombres + crêtes dorées/turquoise + miroitements */}
          <g clipPath={`url(#${ids.canalClip})`}>
            {/* Passe 1 : creux d'onde sombres en mode multiply */}
            <g style={{ mixBlendMode: 'multiply' }}>
              {PREPARED_CANAL_TROUGHS.map((wave) => (
                <g key={wave.key} transform={`translate(${wave.originX} ${wave.originY})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={wave.rx}
                    ry={wave.ry}
                    fill={`url(#${ids.canalTroughGrad})`}
                    className="act3-canal-wave"
                    style={wave.style}
                  />
                </g>
              ))}
            </g>

            {/* Passe 2 : crêtes dorées/turquoise & miroitements spéculaires en mode screen */}
            <g style={{ mixBlendMode: 'screen' }}>
              {PREPARED_CANAL_CRESTS.map((wave) => (
                <g key={wave.key} transform={`translate(${wave.originX} ${wave.originY})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={wave.rx}
                    ry={wave.ry}
                    fill={`url(#${wave.tone === 'gold' ? ids.canalGoldCrest : ids.canalAquaCrest})`}
                    className="act3-canal-wave"
                    style={wave.style}
                  />
                </g>
              ))}

              {CANAL_SHIMMERS.map((shimmer, i) => (
                <g key={`shimmer-${i}`} transform={`translate(${shimmer.cx} ${shimmer.cy})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={shimmer.rx}
                    ry={shimmer.ry}
                    fill={`url(#${shimmer.tone === 'gold' ? ids.canalGoldCrest : ids.canalAquaCrest})`}
                    className="act3-water-shimmer"
                    style={shimmer.style}
                  />
                </g>
              ))}
            </g>
          </g>

          {/* 6. Terrasses végétalisées vivantes (« IA Symbiose ») & reflets des serres */}
          <g style={{ mixBlendMode: 'screen' }}>
            {TERRACE_LIGHT_NODES.map((node, i) => (
              <g key={`terrace-${i}`} transform={`translate(${node.cx} ${node.cy})`}>
                <g
                  className="act3-terrace-node"
                  style={{
                    animationDuration: node.duration,
                    animationDelay: node.delay,
                  }}
                >
                  <circle
                    cx="0"
                    cy="0"
                    r={node.halo}
                    fill={`url(#${
                      node.tone === 'cyan' ? ids.terraceCyanHalo : ids.terraceEmeraldHalo
                    })`}
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r={node.r}
                    fill={node.tone === 'cyan' ? '#ecfeff' : '#d1fae5'}
                    opacity="0.92"
                  />
                </g>
              </g>
            ))}

            {GLASS_GLINTS.map((glint) => (
              <g
                key={glint.id}
                transform={`translate(${glint.cx} ${glint.cy}) rotate(${glint.angle})`}
              >
                <ellipse
                  cx="0"
                  cy="0"
                  rx={glint.rx}
                  ry={glint.ry}
                  fill={`url(#${ids.glassGlintGrad})`}
                  className="act3-glass-glint"
                  style={{
                    animationDuration: glint.duration,
                    animationDelay: glint.delay,
                  }}
                />
              </g>
            ))}
          </g>
        </>
      )}
    </svg>
  );
}

export const Act3AnimatedScene = memo(Act3AnimatedSceneInner);
export default Act3AnimatedScene;
