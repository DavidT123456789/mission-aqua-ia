import { memo, useEffect, useId, useState, type CSSProperties } from 'react';

interface Act1AnimatedSceneProps {
  imageUrl?: string;
  reducedMotion?: boolean;
  className?: string;
}

interface PlumeColumn {
  id: string;
  cx: number;
  cy: number;
  dx: number;
  dy: number;
  rx: number;
  ry: number;
  duration: number;
  phaseOffset: number;
  puffs: number;
}

interface PreparedSteamPuff {
  key: string;
  spriteIndex: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  flipX: boolean;
  rotation: number;
  style: CSSProperties;
  staticCx: number;
  staticCy: number;
  staticScale: number;
  staticOpacity: number;
}

interface RiverFlowLane {
  id: string;
  tone: 'warm' | 'cool' | 'trough';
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

interface PreparedRiverWave {
  key: string;
  tone: 'warm' | 'cool' | 'trough';
  originX: number;
  originY: number;
  rx: number;
  ry: number;
  style: CSSProperties;
}

interface RiverShimmer {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone: 'warm' | 'cool';
  style: CSSProperties;
}

interface DistantRiverGlint {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  style: CSSProperties;
}

interface PipeBranchConfig {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  rx: number;
  ry: number;
  /** La branche vers HYDRA reçoit un flux plus soutenu, légèrement teinté alerte */
  toHydra?: boolean;
}

interface PreparedPipeBranch extends PipeBranchConfig {
  transform: string;
  style: CSSProperties;
}

// ============================================================================
// Pré-rendu unique (offscreen) de 3 sprites PNG de volutes nuageuses volumétriques
// Zéro <filter> SVG dans le DOM temps réel : toute la turbulence fractale est
// cuite 1 seule fois en ~5 ms puis mise en cache pour toute la session.
// ============================================================================
const SPRITE_W = 192;
const SPRITE_H = 160;

interface SpriteRecipe {
  seed: number;
  freq: string;
  shadows: Array<[number, number, number, number, number]>;
  cores: Array<[number, number, number, number, number]>;
  highlights: Array<[number, number, number, number, number]>;
  twilight: [number, number, number, number, number];
}

const STEAM_SPRITE_RECIPES: SpriteRecipe[] = [
  {
    seed: 7,
    freq: '0.023 0.027',
    shadows: [
      [108, 92, 46, 33, 0.78],
      [78, 95, 38, 28, 0.62],
    ],
    cores: [
      [94, 78, 48, 36, 0.92],
      [68, 82, 34, 27, 0.82],
      [120, 74, 34, 28, 0.78],
      [98, 60, 32, 24, 0.74],
    ],
    highlights: [
      [84, 65, 30, 21, 0.78],
      [110, 62, 22, 17, 0.54],
    ],
    twilight: [72, 92, 28, 18, 0.24],
  },
  {
    seed: 19,
    freq: '0.021 0.025',
    shadows: [
      [104, 94, 48, 32, 0.76],
      [124, 86, 32, 26, 0.58],
    ],
    cores: [
      [96, 80, 46, 34, 0.90],
      [70, 74, 36, 28, 0.84],
      [122, 82, 33, 25, 0.76],
      [88, 60, 34, 23, 0.72],
    ],
    highlights: [
      [78, 64, 29, 20, 0.76],
      [104, 66, 24, 17, 0.58],
    ],
    twilight: [68, 88, 26, 17, 0.22],
  },
  {
    seed: 43,
    freq: '0.024 0.028',
    shadows: [
      [102, 93, 45, 33, 0.78],
      [80, 90, 35, 27, 0.60],
    ],
    cores: [
      [92, 79, 47, 35, 0.91],
      [118, 72, 36, 27, 0.82],
      [66, 84, 33, 25, 0.78],
      [96, 62, 30, 23, 0.75],
    ],
    highlights: [
      [88, 64, 28, 20, 0.78],
      [114, 63, 23, 16, 0.56],
    ],
    twilight: [74, 93, 27, 17, 0.23],
  },
];

function buildSteamSpriteSvg(recipe: SpriteRecipe): string {
  const renderEllipses = (items: Array<[number, number, number, number, number]>, fill: string) =>
    items
      .map(
        ([cx, cy, rx, ry, op]) =>
          `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${op}"/>`,
      )
      .join('');

  const [twX, twY, twRx, twRy, twOp] = recipe.twilight;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SPRITE_W}" height="${SPRITE_H}" viewBox="0 0 ${SPRITE_W} ${SPRITE_H}">
  <defs>
    <filter id="t" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${recipe.freq}" numOctaves="4" seed="${recipe.seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="26" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feGaussianBlur in="d" stdDeviation="1.15"/>
    </filter>
    <radialGradient id="sh" cx="56%" cy="58%" r="54%">
      <stop offset="0%" stop-color="#697b8f" stop-opacity="0.82"/>
      <stop offset="52%" stop-color="#536579" stop-opacity="0.54"/>
      <stop offset="84%" stop-color="#425163" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#3c4a5a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="co" cx="44%" cy="40%" r="54%">
      <stop offset="0%" stop-color="#e3ebf3" stop-opacity="0.92"/>
      <stop offset="48%" stop-color="#c6d2df" stop-opacity="0.76"/>
      <stop offset="78%" stop-color="#96a7b9" stop-opacity="0.36"/>
      <stop offset="100%" stop-color="#738496" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="hi" cx="40%" cy="36%" r="52%">
      <stop offset="0%" stop-color="#f5f8fc" stop-opacity="0.88"/>
      <stop offset="52%" stop-color="#dde6f0" stop-opacity="0.46"/>
      <stop offset="100%" stop-color="#c3d0de" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tw" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#edd1b7" stop-opacity="0.65"/>
      <stop offset="60%" stop-color="#d6b49a" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#b89882" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g filter="url(#t)">
    ${renderEllipses(recipe.shadows, 'url(#sh)')}
    ${renderEllipses(recipe.cores, 'url(#co)')}
    ${renderEllipses(recipe.highlights, 'url(#hi)')}
    <ellipse cx="${twX}" cy="${twY}" rx="${twRx}" ry="${twRy}" fill="url(#tw)" opacity="${twOp}"/>
  </g>
</svg>`;
}

let cachedSteamSprites: string[] | null = null;
let bakingSteamSpritesPromise: Promise<string[] | null> | null = null;

function rasterizeSvgToPng(svgString: string): Promise<string | null> {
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
        canvas.width = SPRITE_W;
        canvas.height = SPRITE_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
        ctx.drawImage(img, 0, 0, SPRITE_W, SPRITE_H);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  });
}

function bakeSteamSprites(): Promise<string[] | null> {
  if (cachedSteamSprites) return Promise.resolve(cachedSteamSprites);
  if (!bakingSteamSpritesPromise) {
    bakingSteamSpritesPromise = Promise.all(
      STEAM_SPRITE_RECIPES.map((recipe) => rasterizeSvgToPng(buildSteamSpriteSvg(recipe))),
    ).then((results) => {
      const valid = results.filter((u): u is string => Boolean(u));
      if (valid.length === STEAM_SPRITE_RECIPES.length) {
        cachedSteamSprites = valid;
        return valid;
      }
      bakingSteamSpritesPromise = null;
      return null;
    });
  }
  return bakingSteamSpritesPromise;
}

// 4 colonnes continues de vapeur : 7 sprites bitmap volumétriques par colonne = 28 sprites GPU-composités
const STEAM_COLUMNS: PlumeColumn[] = [
  { id: 'c1', cx: 966, cy: 318, dx: 102, dy: -228, rx: 43, ry: 34, duration: 10.6, phaseOffset: 0, puffs: 7 },
  { id: 'c2', cx: 1018, cy: 319, dx: 110, dy: -232, rx: 41, ry: 33, duration: 11.4, phaseOffset: -0.7, puffs: 7 },
  { id: 'c3', cx: 1142, cy: 311, dx: 124, dy: -238, rx: 50, ry: 39, duration: 10.0, phaseOffset: -0.3, puffs: 7 },
  { id: 'c4', cx: 1232, cy: 322, dx: 118, dy: -238, rx: 45, ry: 35, duration: 11.0, phaseOffset: -1.1, puffs: 7 },
];

const PREPARED_STEAM_PUFFS: PreparedSteamPuff[] = STEAM_COLUMNS.flatMap((col, colIdx) =>
  Array.from({ length: col.puffs }, (_, i) => {
    const progress = i / col.puffs;
    const staticProgress = (i + 0.85) / (col.puffs + 0.35);
    const delay = col.phaseOffset - progress * col.duration;
    const seed = colIdx * 5 + i * 7;
    const width = Math.round(col.rx * 2.85);
    const height = Math.round(col.ry * 2.85);
    const rotation = ((seed % 7) - 3) * 3.5;

    return {
      key: `${col.id}-sp-${i}`,
      spriteIndex: (colIdx + i) % STEAM_SPRITE_RECIPES.length,
      originX: col.cx,
      originY: col.cy,
      width,
      height,
      flipX: (colIdx + i) % 2 === 1,
      rotation,
      style: {
        '--steam-dx': `${col.dx}px`,
        '--steam-dy': `${col.dy}px`,
        '--steam-opacity': 0.9,
        animationDuration: `${col.duration}s`,
        animationDelay: `${delay.toFixed(2)}s`,
      } as CSSProperties,
      staticCx: col.cx + col.dx * staticProgress,
      staticCy: col.cy + col.dy * staticProgress,
      staticScale: 0.76 + staticProgress * 0.86,
      staticOpacity: (1 - staticProgress * 0.74) * 0.88,
    };
  }),
);

// Bases continues douces collées aux grilles d'extraction pour une sortie organique sans pop
const STEAM_ROOTS = [
  { id: 'r1', cx: 972, cy: 293, rx: 38, ry: 18 },
  { id: 'r2', cx: 1022, cy: 294, rx: 36, ry: 17 },
  { id: 'r3', cx: 1148, cy: 286, rx: 45, ry: 21 },
  { id: 'r4', cx: 1236, cy: 297, rx: 40, ry: 19 },
];

// Reflets chauds à la sortie des 3 batteries de refroidisseurs en toiture (gradient gaussien sans feGaussianBlur)
const CHILLER_HEAT_GLOWS = [
  { id: 'h1', cx: 992, cy: 290, rx: 84, ry: 35, delay: '0s' },
  { id: 'h2', cx: 1152, cy: 283, rx: 82, ry: 35, delay: '-1.5s' },
  { id: 'h3', cx: 1240, cy: 292, rx: 76, ry: 32, delay: '-2.8s' },
];

// 4 conduites souterraines partant du nœud central (701, 524), pré-calculées hors rendu
const RAW_PIPE_BRANCHES: PipeBranchConfig[] = [
  { id: 'nw', x1: 688, y1: 525, x2: 546, y2: 496, rx: 22, ry: 3.0 },
  { id: 'se', x1: 714, y1: 531, x2: 848, y2: 562, rx: 26, ry: 3.4 },
  { id: 'ne', x1: 712, y1: 520, x2: 772, y2: 492, rx: 17, ry: 3.1, toHydra: true },
  { id: 'sw', x1: 689, y1: 531, x2: 606, y2: 559, rx: 18, ry: 2.9 },
];

const PREPARED_PIPE_BRANCHES: PreparedPipeBranch[] = RAW_PIPE_BRANCHES.map((pipe) => {
  const dx = pipe.x2 - pipe.x1;
  const dy = pipe.y2 - pipe.y1;
  const dist = Math.round(Math.hypot(dx, dy));
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2);
  return {
    ...pipe,
    transform: `translate(${pipe.x1} ${pipe.y1}) rotate(${angle})`,
    style: { '--pipe-dist': `${dist}px` } as CSSProperties,
  };
});

// Balises aériennes calées précisément sur la pointe des 4 antennes visibles du skyline
const SKYLINE_BEACONS = [
  { cx: 226, cy: 179, r: 1.8, delay: '0s', duration: '3.4s' },
  { cx: 255, cy: 260, r: 1.5, delay: '-1.5s', duration: '3.8s' },
  { cx: 170, cy: 260, r: 1.4, delay: '-2.4s', duration: '3.6s' },
  { cx: 324, cy: 282, r: 1.3, delay: '-0.9s', duration: '4.1s' },
];

// Courants en perspective (du pont vers le premier plan) : crêtes lumineuses + creux d'ombre (0 filtre SVG)
const RIVER_FLOW_LANES: RiverFlowLane[] = [
  { id: 'bridge-warm', tone: 'warm', originX: 416, originY: 423, dx: -110, dy: 50, rx: 28, ry: 4.0, scaleStart: 0.56, scaleEnd: 1.15, duration: 11.4, phaseOffset: 0, waves: 4, opacity: 0.46 },
  { id: 'mid-warm', tone: 'warm', originX: 366, originY: 435, dx: -156, dy: 92, rx: 36, ry: 4.9, scaleStart: 0.62, scaleEnd: 1.24, duration: 12.8, phaseOffset: -2.4, waves: 5, opacity: 0.38 },
  { id: 'fore-cool', tone: 'cool', originX: 274, originY: 484, dx: -182, dy: 90, rx: 44, ry: 5.9, scaleStart: 0.72, scaleEnd: 1.32, duration: 13.6, phaseOffset: -4.1, waves: 5, opacity: 0.42 },
  { id: 'trough-mid', tone: 'trough', originX: 372, originY: 438, dx: -162, dy: 94, rx: 40, ry: 5.3, scaleStart: 0.65, scaleEnd: 1.26, duration: 10.6, phaseOffset: -1.3, waves: 4, opacity: 0.30 },
  { id: 'trough-fore', tone: 'trough', originX: 266, originY: 492, dx: -176, dy: 84, rx: 48, ry: 6.5, scaleStart: 0.75, scaleEnd: 1.34, duration: 12.1, phaseOffset: -5.2, waves: 4, opacity: 0.32 },
];

const PREPARED_RIVER_WAVES: PreparedRiverWave[] = RIVER_FLOW_LANES.flatMap((lane) =>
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
        '--river-dx': `${lane.dx}px`,
        '--river-dy': `${lane.dy}px`,
        '--river-scale-start': lane.scaleStart,
        '--river-scale-end': lane.scaleEnd,
        '--river-opacity': lane.opacity,
        animationDuration: `${lane.duration}s`,
        animationDelay: `${delay.toFixed(2)}s`,
      } as CSSProperties,
    };
  }),
);

const PREPARED_RIVER_TROUGHS = PREPARED_RIVER_WAVES.filter((w) => w.tone === 'trough');
const PREPARED_RIVER_CRESTS = PREPARED_RIVER_WAVES.filter((w) => w.tone !== 'trough');

// Micro-miroitements spéculaires pré-calculés hors rendu (chaud au pont, froid au premier plan)
const RIVER_SHIMMERS: RiverShimmer[] = [
  { cx: 414, cy: 425, rx: 16, ry: 1.5, tone: 'warm', style: { animationDelay: '-0.8s', animationDuration: '5.1s' } },
  { cx: 403, cy: 438, rx: 14, ry: 1.5, tone: 'warm', style: { animationDelay: '-3.1s', animationDuration: '6.3s' } },
  { cx: 363, cy: 432, rx: 17, ry: 1.6, tone: 'warm', style: { animationDelay: '-1.9s', animationDuration: '5.7s' } },
  { cx: 342, cy: 448, rx: 21, ry: 1.8, tone: 'warm', style: { animationDelay: '-4.2s', animationDuration: '6.6s' } },
  { cx: 318, cy: 465, rx: 23, ry: 1.9, tone: 'warm', style: { animationDelay: '-0.4s', animationDuration: '5.4s' } },
  { cx: 292, cy: 484, rx: 25, ry: 2.0, tone: 'cool', style: { animationDelay: '-2.7s', animationDuration: '6.9s' } },
  { cx: 258, cy: 505, rx: 27, ry: 2.1, tone: 'cool', style: { animationDelay: '-4.8s', animationDuration: '6.1s' } },
  { cx: 220, cy: 527, rx: 26, ry: 2.2, tone: 'cool', style: { animationDelay: '-1.5s', animationDuration: '7.3s' } },
  { cx: 142, cy: 550, rx: 24, ry: 2.1, tone: 'cool', style: { animationDelay: '-3.6s', animationDuration: '6.4s' } },
];

// Reflets très discrets sur le méandre lointain de la rivière à l'horizon (fenêtre centrale)
const DISTANT_RIVER_GLINTS: DistantRiverGlint[] = [
  { cx: 652, cy: 365, rx: 11, ry: 1.2, style: { animationDelay: '-1.1s', animationDuration: '6.2s' } },
  { cx: 632, cy: 377, rx: 9, ry: 1.1, style: { animationDelay: '-3.7s', animationDuration: '7.1s' } },
];

function Act1AnimatedScene({
  imageUrl = '/chapters/acte-1.jpg?v=7',
  reducedMotion = false,
  className = '',
}: Act1AnimatedSceneProps) {
  const uid = useId().replace(/:/g, '');
  const [bakedSprites, setBakedSprites] = useState<string[] | null>(() => cachedSteamSprites);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    if (bakedSprites) return;
    let cancelled = false;
    bakeSteamSprites().then((sprites) => {
      if (!cancelled && sprites) {
        setBakedSprites(sprites);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bakedSprites]);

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
    rightWindows: `act1-rw-${uid}`,
    leftWindows: `act1-lw-${uid}`,
    hologramVolume: `act1-hv-${uid}`,
    riverClip: `act1-rc-${uid}`,
    steamRoofClip: `act1-src-${uid}`,
    riverWarmCrest: `act1-rwc-${uid}`,
    riverCoolCrest: `act1-rcc-${uid}`,
    riverTroughGrad: `act1-rtg-${uid}`,
    steamCoreGrad: `act1-sc-${uid}`,
    steamShadowGrad: `act1-ss-${uid}`,
    chillerHeat: `act1-heat-${uid}`,
    beaconGlow: `act1-beacon-${uid}`,
    leakGlow: `act1-leak-${uid}`,
    breachGlow: `act1-breach-${uid}`,
    scanGrad: `act1-scan-${uid}`,
    intakePulseGrad: `act1-ip-${uid}`,
    cyanPulseGrad: `act1-cp-${uid}`,
    hydraPulseGrad: `act1-hp-${uid}`,
    hydraPipeGrad: `act1-hpipe-${uid}`,
  };

  return (
    <svg
      viewBox="0 0 1376 768"
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label="Poste de contrôle du réseau hydrique urbain"
      className={`w-full h-full block ${reducedMotion ? 'act1-reduced-motion' : ''} ${
        isTabHidden ? 'act1-paused' : ''
      } ${className}`}
    >
      <defs>
        {/* Masque strict des vitres de droite : sous la moulure haute et entre les montants noirs */}
        <clipPath id={ids.rightWindows}>
          <polygon points="1186,125 1376,105 1376,594 1186,567" />
          <polygon points="944,151 1172,127 1172,565 944,535" />
          <polygon points="749,171 930,152 930,534 749,505" />
        </clipPath>

        {/* Profil supérieur des refroidisseurs (clipPath vectoriel pur, zéro filtre SVG) */}
        <clipPath id={ids.steamRoofClip}>
          <path d="M 935 94 L 1380 94 L 1380 304 L 1278 302 L 1208 297 L 1204 287 L 1115 287 L 1108 296 L 935 296 Z" />
        </clipPath>

        {/* Masque des vitres de gauche (ville & rivière asséchée) */}
        <clipPath id={ids.leftWindows}>
          <polygon points="0,104 176,133 176,563 0,601" />
          <polygon points="194,136 374,164 374,522 194,559" />
          <polygon points="389,167 495,183 495,497 389,519" />
        </clipPath>

        {/* Chenal précis de la rivière (clipPath vectoriel pur, contourne berges et piles du pont) */}
        <clipPath id={ids.riverClip}>
          <polygon points="64,587 96,568 122,550 148,534 176,520 176,563" />
          <polygon points="194,516 214,509 232,499 237,489 256,478 280,469 304,462 312,455 306,447 302,442 326,435 343,432 343,435 353,435 353,415 374,415 374,461 354,467 337,474 322,484 314,496 318,509 329,521 336,529 194,559" />
          <polygon points="399,416 432,416 432,437 415,445 396,453 389,456 389,435 399,435" />
        </clipPath>

        {/* Volume de la projection holographique centrale (inclut la ville et la miniature d'HYDRA) */}
        <clipPath id={ids.hologramVolume}>
          <polygon points="424,521 424,442 505,405 568,364 662,368 750,412 855,414 934,422 934,529 799,588" />
        </clipPath>

        {/* Crêtes de vagues : reflet chaud du couchant (contraste organique sans filtre) */}
        <radialGradient id={ids.riverWarmCrest} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffedd5" stopOpacity="0.68" />
          <stop offset="38%" stopColor="#f4cfa4" stopOpacity="0.36" />
          <stop offset="72%" stopColor="#cbd5e1" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
        </radialGradient>

        {/* Crêtes de vagues : reflet crépusculaire froid (premier plan / ombre urbaine) */}
        <radialGradient id={ids.riverCoolCrest} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.60" />
          <stop offset="40%" stopColor="#7dd3fc" stopOpacity="0.30" />
          <stop offset="74%" stopColor="#38bdf8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>

        {/* Creux d'onde sombres pour donner du relief liquide sans blanchir l'eau */}
        <radialGradient id={ids.riverTroughGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#071526" stopOpacity="0.68" />
          <stop offset="42%" stopColor="#0f2942" stopOpacity="0.34" />
          <stop offset="75%" stopColor="#0f2942" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#0f2942" stopOpacity="0" />
        </radialGradient>

        {/* Gradients doux pour les bases d'extraction et le fallback ultra-court (~5ms avant fin du bake PNG) */}
        <radialGradient id={ids.steamCoreGrad} cx="44%" cy="42%" r="54%">
          <stop offset="0%" stopColor="#e5edf5" stopOpacity="0.66" />
          <stop offset="38%" stopColor="#c3d0dd" stopOpacity="0.44" />
          <stop offset="74%" stopColor="#8fa0b2" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#728191" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={ids.steamShadowGrad} cx="56%" cy="56%" r="54%">
          <stop offset="0%" stopColor="#718396" stopOpacity="0.50" />
          <stop offset="48%" stopColor="#58697b" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#465463" stopOpacity="0" />
        </radialGradient>

        {/* Reflet chaud ambré/rouge à la sortie des refroidisseurs (falloff gaussien riche sans filtre) */}
        <radialGradient id={ids.chillerHeat} cx="50%" cy="62%" r="52%">
          <stop offset="0%" stopColor="#ff8566" stopOpacity="0.56" />
          <stop offset="28%" stopColor="#f45452" stopOpacity="0.36" />
          <stop offset="56%" stopColor="#ef3b4c" stopOpacity="0.16" />
          <stop offset="80%" stopColor="#b91c1c" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#991b1b" stopOpacity="0" />
        </radialGradient>

        {/* Halo doux des balises aériennes rouges au sommet des antennes */}
        <radialGradient id={ids.beaconGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff4d6d" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#f43f5e" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
        </radialGradient>

        {/* Halo rouge calme au cœur du nœud surchargé */}
        <radialGradient id={ids.leakGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff4d6d" stopOpacity="0.62" />
          <stop offset="45%" stopColor="#f43f5e" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
        </radialGradient>

        {/* Point de pompage en haut du puits (lit de la rivière) */}
        <radialGradient id={ids.breachGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe4e6" stopOpacity="0.8" />
          <stop offset="40%" stopColor="#fb7185" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
        </radialGradient>

        {/* Impulsion liquide effilée pour le puits vertical (rivière -> nœud) */}
        <radialGradient id={ids.intakePulseGrad} cx="62%" cy="50%" r="52%">
          <stop offset="0%" stopColor="#fff1f2" stopOpacity="0.95" />
          <stop offset="38%" stopColor="#fb7185" stopOpacity="0.72" />
          <stop offset="76%" stopColor="#f43f5e" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
        </radialGradient>

        {/* Impulsion liquide cyan effilée pour les conduites urbaines */}
        <radialGradient id={ids.cyanPulseGrad} cx="64%" cy="50%" r="52%">
          <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.9" />
          <stop offset="38%" stopColor="#67e8f9" stopOpacity="0.65" />
          <stop offset="78%" stopColor="#22d3ee" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>

        {/* Impulsion rouge soutenue vers HYDRA sur la conduite NE */}
        <radialGradient id={ids.hydraPulseGrad} cx="64%" cy="50%" r="52%">
          <stop offset="0%" stopColor="#fff1f2" stopOpacity="0.96" />
          <stop offset="38%" stopColor="#fb7185" stopOpacity="0.82" />
          <stop offset="76%" stopColor="#f43f5e" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
        </radialGradient>

        {/* Teinte rouge continue douce sur la conduite NE alimentant la miniature d'HYDRA */}
        <linearGradient
          id={ids.hydraPipeGrad}
          gradientUnits="userSpaceOnUse"
          x1="710"
          y1="520"
          x2="772"
          y2="492"
        >
          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.88" />
          <stop offset="62%" stopColor="#fb7185" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.08" />
        </linearGradient>

        {/* Bande de balayage holographique très fine et raffinée */}
        <linearGradient id={ids.scanGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="42%" stopColor="#67e8f9" stopOpacity="0.18" />
          <stop offset="50%" stopColor="#ecfeff" stopOpacity="0.42" />
          <stop offset="58%" stopColor="#22d3ee" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 1. Illustration de base à ciel dégagé au-dessus d'HYDRA */}
      <image href={imageUrl} x="0" y="0" width="1376" height="768" preserveAspectRatio="none" />

      {/* 1b. Lueur rouge interne douce sur la conduite NE vers HYDRA (halo vectoriel 3 couches, 0 filtre) */}
      <g style={{ mixBlendMode: 'screen' }} stroke={`url(#${ids.hydraPipeGrad})`} strokeLinecap="round" fill="none">
        <line x1="712" y1="520" x2="769" y2="493" strokeWidth="20" opacity="0.14" />
        <line x1="712" y1="520" x2="769" y2="493" strokeWidth="11.5" opacity="0.34" />
        <line x1="712" y1="520" x2="769" y2="493" strokeWidth="5.5" opacity="0.68" />
      </g>

      {/* 2. Vapeur évaporative volumétrique (sprites PNG pré-cuits 1 fois, 0 filtre SVG temps réel) + reflet chaud */}
      <g clipPath={`url(#${ids.rightWindows})`}>
        <g clipPath={`url(#${ids.steamRoofClip})`}>
          {/* Bases douces collées aux grilles d'extraction */}
          {STEAM_ROOTS.map((r) => (
            <g key={r.id}>
              <ellipse
                cx={r.cx + 4}
                cy={r.cy + 2}
                rx={r.rx}
                ry={r.ry}
                fill={`url(#${ids.steamShadowGrad})`}
                opacity="0.46"
              />
              <ellipse
                cx={r.cx}
                cy={r.cy}
                rx={r.rx * 0.9}
                ry={r.ry * 0.9}
                fill={`url(#${ids.steamCoreGrad})`}
                opacity="0.6"
              />
            </g>
          ))}

          {PREPARED_STEAM_PUFFS.map((puff) => {
            const spriteHref = bakedSprites?.[puff.spriteIndex] ?? null;
            const innerTransform = `${puff.flipX ? 'scale(-1 1) ' : ''}rotate(${puff.rotation})`;

            const puffGraphic = spriteHref ? (
              <image
                href={spriteHref}
                x={-puff.width / 2}
                y={-puff.height / 2}
                width={puff.width}
                height={puff.height}
                preserveAspectRatio="none"
              />
            ) : (
              <>
                <ellipse
                  cx="5"
                  cy="4"
                  rx={puff.width * 0.34}
                  ry={puff.height * 0.32}
                  fill={`url(#${ids.steamShadowGrad})`}
                  opacity="0.52"
                />
                <ellipse
                  cx="0"
                  cy="-2"
                  rx={puff.width * 0.32}
                  ry={puff.height * 0.3}
                  fill={`url(#${ids.steamCoreGrad})`}
                  opacity="0.68"
                />
              </>
            );

            return reducedMotion ? (
              <g
                key={puff.key}
                transform={`translate(${puff.staticCx} ${puff.staticCy}) scale(${puff.staticScale}) ${innerTransform}`}
                opacity={puff.staticOpacity}
              >
                {puffGraphic}
              </g>
            ) : (
              <g key={puff.key} transform={`translate(${puff.originX} ${puff.originY})`}>
                <g className="act1-steam-puff" style={puff.style}>
                  <g transform={innerTransform}>{puffGraphic}</g>
                </g>
              </g>
            );
          })}

          {/* Reflets chauds à la sortie des refroidisseurs (sans feGaussianBlur) */}
          <g style={{ mixBlendMode: 'screen' }}>
            {CHILLER_HEAT_GLOWS.map((glow) => (
              <ellipse
                key={glow.id}
                cx={glow.cx}
                cy={glow.cy}
                rx={glow.rx}
                ry={glow.ry}
                fill={`url(#${ids.chillerHeat})`}
                className={reducedMotion ? undefined : 'act1-heat-pulse'}
                opacity={reducedMotion ? 0.45 : undefined}
                style={reducedMotion ? undefined : { animationDelay: glow.delay }}
              />
            ))}
          </g>
        </g>

        {/* Bandeaux LED rouges d'alerte surchauffe sur la façade d'HYDRA (bloom vectoriel 3 couches, 0 filtre) */}
        {!reducedMotion && (
          <g
            style={{ mixBlendMode: 'screen' }}
            fill="none"
            stroke="#ff3b5c"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="act1-alert-strip"
          >
            <g opacity="0.14">
              <line x1="883" y1="329" x2="972" y2="328" strokeWidth="12.5" />
              <polyline points="1084,327 1228,327 1286,331" strokeWidth="13" />
              <line x1="1010" y1="398" x2="1037" y2="398" strokeWidth="12.5" />
            </g>
            <g opacity="0.34">
              <line x1="883" y1="329" x2="972" y2="328" strokeWidth="6.2" />
              <polyline points="1084,327 1228,327 1286,331" strokeWidth="6.6" />
              <line x1="1010" y1="398" x2="1037" y2="398" strokeWidth="6.2" />
            </g>
            <g opacity="0.96" stroke="#ff5c77">
              <line x1="883" y1="329" x2="972" y2="328" strokeWidth="2.6" />
              <polyline points="1084,327 1228,327 1286,331" strokeWidth="2.8" />
              <line x1="1010" y1="398" x2="1037" y2="398" strokeWidth="2.6" />
            </g>
          </g>
        )}
      </g>

      {!reducedMotion && (
        <>
          {/* 3. Vitres de gauche : rivière animée en perspective (0 filtre SVG) + balises aériennes des tours */}
          <g clipPath={`url(#${ids.leftWindows})`}>
            {/* Passe 1 : creux d'onde sombres en mode multiply */}
            <g clipPath={`url(#${ids.riverClip})`} style={{ mixBlendMode: 'multiply' }}>
              {PREPARED_RIVER_TROUGHS.map((wave) => (
                <g key={wave.key} transform={`translate(${wave.originX} ${wave.originY})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={wave.rx}
                    ry={wave.ry}
                    fill={`url(#${ids.riverTroughGrad})`}
                    className="act1-river-wave"
                    style={wave.style}
                  />
                </g>
              ))}
            </g>

            {/* Passe 2 : crêtes lumineuses et miroitements spéculaires en mode screen */}
            <g clipPath={`url(#${ids.riverClip})`} style={{ mixBlendMode: 'screen' }}>
              {PREPARED_RIVER_CRESTS.map((wave) => (
                <g key={wave.key} transform={`translate(${wave.originX} ${wave.originY})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={wave.rx}
                    ry={wave.ry}
                    fill={`url(#${wave.tone === 'warm' ? ids.riverWarmCrest : ids.riverCoolCrest})`}
                    className="act1-river-wave"
                    style={wave.style}
                  />
                </g>
              ))}

              {RIVER_SHIMMERS.map((s, i) => (
                <g key={`shimmer-${i}`} transform={`translate(${s.cx} ${s.cy})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={s.rx}
                    ry={s.ry}
                    fill={`url(#${s.tone === 'warm' ? ids.riverWarmCrest : ids.riverCoolCrest})`}
                    className="act1-river-shimmer"
                    style={s.style}
                  />
                </g>
              ))}
            </g>

            <g style={{ mixBlendMode: 'screen' }}>
              {SKYLINE_BEACONS.map((b, i) => (
                <g
                  key={`beacon-${i}`}
                  className="act1-beacon"
                  style={{
                    animationDuration: b.duration,
                    animationDelay: b.delay,
                  }}
                >
                  <circle cx={b.cx} cy={b.cy} r={b.r * 3.8} fill={`url(#${ids.beaconGlow})`} />
                  <circle cx={b.cx} cy={b.cy} r={b.r} fill="#ff4d6d" />
                  <circle cx={b.cx} cy={b.cy} r={b.r * 0.55} fill="#ffe4e6" />
                </g>
              ))}
            </g>
          </g>

          {/* 3b. Reflets lointains sur le méandre de la rivière à l'horizon (fenêtre centrale) */}
          <g style={{ mixBlendMode: 'screen' }}>
            {DISTANT_RIVER_GLINTS.map((g, i) => (
              <g key={`distant-glint-${i}`} transform={`translate(${g.cx} ${g.cy})`}>
                <ellipse
                  cx="0"
                  cy="0"
                  rx={g.rx}
                  ry={g.ry}
                  fill={`url(#${ids.riverWarmCrest})`}
                  className="act1-river-shimmer"
                  style={g.style}
                />
              </g>
            ))}
          </g>

          {/* 4. Table holographique centrale — cycle hydraulique causal synchronisé (3,8 s) */}
          <g style={{ mixBlendMode: 'screen' }}>
            {/* Respiration des bandeaux cyan de la console (bloom vectoriel 3 couches, 0 filtre) */}
            <g className="act1-led-breathe" stroke="#67e8f9" strokeLinecap="round" fill="none">
              <line x1="408" y1="541" x2="768" y2="610" strokeWidth="14" opacity="0.14" />
              <line x1="408" y1="541" x2="768" y2="610" strokeWidth="7.5" opacity="0.32" />
              <line x1="408" y1="541" x2="768" y2="610" strokeWidth="3.4" opacity="0.96" />
            </g>
            <g
              className="act1-led-breathe"
              style={{ animationDelay: '-2.4s' }}
              stroke="#67e8f9"
              strokeLinecap="round"
              fill="none"
            >
              <line x1="844" y1="607" x2="960" y2="546" strokeWidth="13.5" opacity="0.14" />
              <line x1="844" y1="607" x2="960" y2="546" strokeWidth="7" opacity="0.32" />
              <line x1="844" y1="607" x2="960" y2="546" strokeWidth="3.2" opacity="0.96" />
            </g>

            {/* Micro-impulsions de données en aller-retour le long du pont : requêtes (Ville -> HYDRA) et réponses (HYDRA -> Ville) */}
            <g transform="translate(590 439) rotate(8.03)">
              <ellipse
                cx="0"
                cy="0"
                rx="10"
                ry="1.5"
                fill={`url(#${ids.cyanPulseGrad})`}
                className="act1-bridge-data"
              />
              <ellipse
                cx="0"
                cy="0"
                rx="9"
                ry="1.4"
                fill={`url(#${ids.cyanPulseGrad})`}
                className="act1-bridge-data-return"
                style={{ animationDelay: '-1.9s' }}
              />
            </g>

            {/* Étape 1 (0 -> 34 %) : aspiration depuis le lit de la rivière (sous le pont) vers le nœud souterrain */}
            <ellipse
              cx="701"
              cy="474"
              rx="13"
              ry="4.8"
              fill={`url(#${ids.breachGlow})`}
              className="act1-intake-glow"
            />
            <g transform="translate(701 475) rotate(90)">
              <ellipse
                cx="0"
                cy="0"
                rx="14"
                ry="3.2"
                fill={`url(#${ids.intakePulseGrad})`}
                className="act1-intake-drop"
              />
            </g>

            {/* Étape 2 (30 -> 96 %) : impact au nœud central -> onde d'alerte + répartition dans les 4 conduites */}
            <g transform="translate(701 524)">
              <ellipse
                cx="0"
                cy="0"
                rx="44"
                ry="16"
                fill={`url(#${ids.leakGlow})`}
                className="act1-junction-pulse"
              />
              <g className="act1-alert-ripple" fill="none" stroke="#ff4d6d">
                <ellipse cx="0" cy="0" rx="76" ry="25.3" strokeWidth="7.5" opacity="0.14" />
                <ellipse cx="0" cy="0" rx="76" ry="25.3" strokeWidth="3.8" opacity="0.34" />
                <ellipse cx="0" cy="0" rx="76" ry="25.3" strokeWidth="1.5" opacity="0.96" />
              </g>
            </g>

            {/* Impulsions liquides effilées (sans bords durs) glissant du nœud vers les 4 branches */}
            {PREPARED_PIPE_BRANCHES.map((pipe) => (
              <g key={pipe.id} transform={pipe.transform}>
                <ellipse
                  cx="0"
                  cy="0"
                  rx={pipe.rx}
                  ry={pipe.ry}
                  fill={`url(#${pipe.toHydra ? ids.hydraPulseGrad : ids.cyanPulseGrad})`}
                  className="act1-branch-drop"
                  style={pipe.style}
                />
              </g>
            ))}

            {/* Bandeaux LED rouges pulsés sur la miniature holographique d'HYDRA (bloom vectoriel 3 couches, 0 filtre) */}
            <g
              fill="none"
              stroke="#ff3b5c"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="act1-alert-strip"
            >
              <g opacity="0.15">
                <line x1="759" y1="439" x2="779" y2="441" strokeWidth="7.5" />
                <polyline points="804,444 830,446 859,434" strokeWidth="7.8" />
              </g>
              <g opacity="0.34">
                <line x1="759" y1="439" x2="779" y2="441" strokeWidth="3.8" />
                <polyline points="804,444 830,446 859,434" strokeWidth="4" />
              </g>
              <g opacity="0.96" stroke="#ff5c77">
                <line x1="759" y1="439" x2="779" y2="441" strokeWidth="1.6" />
                <polyline points="804,444 830,446 859,434" strokeWidth="1.7" />
              </g>
            </g>

            {/* Balayage diagnostique très fin et espacé sur la maquette 3D */}
            <g clipPath={`url(#${ids.hologramVolume})`}>
              <rect
                x="420"
                y="515"
                width="520"
                height="14"
                fill={`url(#${ids.scanGrad})`}
                className="act1-holo-scan"
              />
            </g>
          </g>
        </>
      )}
    </svg>
  );
}

export default memo(Act1AnimatedScene);
