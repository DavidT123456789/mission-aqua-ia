import type {
  CinematicSlide,
  HydraTone,
  InventoryItem,
  NaiaPortraitEmotion,
  RoomHotspot,
  RoomState,
  StabilizationReport,
  StageVisualConfig,
} from '../types';

export const ACT2_TO_3_CINEMATIC: CinematicSlide[] = [
  {
    id: 'act2-to-3-1',
    imageUrl: '/v2/cinematics/act2-to-3-1.jpg',
    fallbackImageUrl: '/chapters/acte-3.jpg',
    speaker: 'naia',
    emotion: 'happy',
    speakerLabel: 'NAÏA · Charte Ratifiée',
    text: "La Charte Municipale de l'IA Responsable est scellée ! HYDRA abandonne les prélèvements destructeurs pour passer sous contrôle citoyen et écologique.",
    camera: 'zoom-in',
  },
  {
    id: 'act2-to-3-2',
    imageUrl: '/v2/cinematics/act2-to-3-2.jpg',
    fallbackImageUrl: '/chapters/acte-3.jpg',
    speaker: 'hydra',
    hydraTone: 'synced',
    speakerLabel: 'HYDRA · Mode Symbiose',
    text: "Protocoles recalibrés sur l'intérêt général. Tours évaporatives désactivées, boucles thermiques actives. Prête à coopérer sur la gestion du bassin.",
    camera: 'pan-right',
  },
  {
    id: 'act2-to-3-3',
    imageUrl: '/v2/cinematics/act2-to-3-3.jpg',
    fallbackImageUrl: '/chapters/acte-3.jpg',
    speaker: 'naia',
    emotion: 'happy',
    speakerLabel: 'NAÏA · Acte III : Mode Symbiose',
    text: "Dernière étape dans l'Observatoire Solarpunk : programmons l'irrigation sobre, équilibrons les ressources du territoire et brevetons une innovation utile.",
    camera: 'zoom-in',
  },
];

export const SALLE3_ITEMS: InventoryItem[] = [
  {
    id: 'audit-stockage',
    name: 'Cartouche · Inventaire Stockage',
    shortLabel: 'Stockage',
    kind: 'clue',
    spriteUrl: '/v2/items/audit-stockage.webp',
    emptyPatch: {
      left: 44.2,
      top: 56.2,
      width: 4.0,
      height: 7.4,
      alertSrc: '/v2/rooms/patches/audit-stockage-alert.webp',
      stabilizedSrc: '/v2/rooms/patches/audit-stockage-stabilized.webp',
    },
    searchClue: 'Une cartouche lumineuse enfichée à droite du mur de données…',
    summary: 'Audit des 230 To d’archives brutes collectées par HYDRA.',
    detail:
      "Chaque jeu de données conservé doit passer trois filtres : concerner notre bassin hydrographique local, ne pas être redondant et utiliser un format numérique léger plutôt que des flux vidéo lourds.",
    relatedLevel: 9,
    hintTip:
      'Pour passer sous le plafond de stockage, ne gardez que les séries scientifiques locales non dupliquées.',
    glossaryTerms: ['Datacenter', 'Cloud', 'Hydrologie', 'Topographie'],
  },
  {
    id: 'rapport-quartier-nord',
    name: 'Enquête Terrain · Secteurs Urbains',
    shortLabel: 'Enquête',
    kind: 'clue',
    spriteUrl: '/v2/items/rapport-quartier-nord.webp',
    emptyPatch: {
      left: 8.4,
      top: 81.2,
      width: 13.2,
      height: 11.4,
      alertSrc: '/v2/rooms/patches/rapport-quartier-nord-alert.webp',
      stabilizedSrc: '/v2/rooms/patches/rapport-quartier-nord-stabilized.webp',
    },
    searchClue: 'Un dossier posé sur le banc vitré tout à gauche…',
    summary: 'Relevé comparatif de couverture des capteurs urbains.',
    detail:
      "Un territoire historiquement moins équipé en capteurs connectés apparaît sous-estimé dans les moyennes historiques : ajouter de la puissance de calcul ou copier un autre secteur ne corrige pas ce déficit de mesures.",
    relatedLevel: 9,
    hintTip:
      "Le défaut provient des données d'entraînement elles-mêmes : identifiez le manque de représentativité et complétez les relevés réels.",
    glossaryTerms: ['Biais', 'Algorithme'],
  },
  {
    id: 'avis-juridique',
    name: 'Note Juridique · Anti-Greenwashing',
    shortLabel: 'Juridique',
    kind: 'clue',
    spriteUrl: '/v2/items/avis-juridique.webp',
    emptyPatch: {
      left: 43.5,
      top: 80.6,
      width: 13.0,
      height: 11.0,
      alertSrc: '/v2/rooms/patches/avis-juridique-alert.webp',
      stabilizedSrc: '/v2/rooms/patches/avis-juridique-stabilized.webp',
    },
    searchClue: 'Un classeur sombre avec onglet ambre sur le bureau central…',
    summary: 'Grille de contrôle réglementaire des clauses municipales.',
    detail:
      "Un engagement environnemental opposable impose une obligation locale, mesurable et vérifiée avant tout déploiement, sans dérogation déclarative ni compensation symbolique à l'étranger.",
    relatedLevel: 10,
    hintTip:
      'Écartez les promesses floues, auto-déclarées ou différées, et retenez les articles contraignants dès maintenant.',
    glossaryTerms: ['IA', 'IA Générative'],
  },
];

export const SALLE3_HOTSPOTS: RoomHotspot[] = [
  {
    id: 'rapport-quartier-nord',
    label: 'Enquête terrain urbaine',
    subtitle: 'Relevé sur le banc vitré',
    kind: 'item',
    x: 15.5,
    y: 86,
    width: 14,
    height: 12,
    itemId: 'rapport-quartier-nord',
  },
  {
    id: 'station-n9',
    label: "Mur d'Audit des Données",
    subtitle: 'Énigme 9 · Hygiène & Équité',
    kind: 'puzzle',
    x: 33,
    y: 51,
    width: 29,
    height: 34,
    puzzleLevel: 9,
    stationVariant: 'governance',
    unlockAtLevel: 9,
  },
  {
    id: 'audit-stockage',
    label: 'Cartouche de stockage',
    subtitle: 'Inventaire des archives',
    kind: 'item',
    x: 46.2,
    y: 63,
    width: 5.5,
    height: 16,
    itemId: 'audit-stockage',
  },
  {
    id: 'avis-juridique',
    label: 'Note juridique municipale',
    subtitle: 'Critères anti-greenwashing',
    kind: 'item',
    x: 49.5,
    y: 83.5,
    width: 10,
    height: 10,
    itemId: 'avis-juridique',
  },
  {
    id: 'station-n10',
    label: 'Pupitre de la Charte',
    subtitle: 'Énigme 10 · La Charte Éthique',
    kind: 'puzzle',
    x: 62,
    y: 78,
    width: 17,
    height: 16,
    puzzleLevel: 10,
    stationVariant: 'charter',
    unlockAtLevel: 10,
  },
  {
    id: 'exit-symbiose-observatory',
    label: 'Passerelle vers Symbiose',
    subtitle: "Rejoindre l'Acte III",
    kind: 'exit',
    x: 87.5,
    y: 56,
    width: 22,
    height: 38,
  },
];

export const SALLE3_HYDRA_MESSAGES: Record<
  9 | 10,
  { tone: HydraTone; message: string }
> = {
  9: {
    tone: 'warning',
    message:
      "Indexation automatique de 230 To d'archives brutes en cours pour l'entraînement…",
  },
  10: {
    tone: 'warning',
    message:
      'Verrouillage éthique activé. En attente de signature de la Charte municipale pour autoriser le redémarrage.',
  },
};

export const SALLE3_STABILIZATION_REPORTS: Record<9 | 10, StabilizationReport> = {
  9: {
    level: 9,
    title: 'Hygiène & Équité des Données',
    stationLabel: "Mur d'Audit des Données",
    summary:
      "Trier les données mortes ou hors sujet allège le stockage, tandis que la collecte de relevés terrain équilibrés corrige les angles morts liés au biais de représentativité.",
    glossaryTerms: ['Hydrologie', 'Topographie', 'Biais'],
  },
  10: {
    level: 10,
    title: 'La Charte Éthique',
    stationLabel: 'Pupitre de la Charte',
    summary:
      "Des règles locales contraignantes, mesurables et vérifiées avant déploiement protègent durablement la ressource en eau contre les promesses de façade du greenwashing.",
    glossaryTerms: ['IA', 'IA Générative', 'Algorithme'],
  },
};

export const SALLE3_STAGE_VISUALS: StageVisualConfig = {
  altText: 'Salle de Gouvernance & Audit',
  maxStage: 2,
  globalCrossfadeByStage: [0, 0.42, 1],
  revealMasks: [
    {
      minStage: 1,
      maskImage:
        'linear-gradient(to right, black 0%, black 48%, transparent 62%)',
    },
  ],
  ambientEffects: [],
  beacons: [
    {
      left: '44%',
      top: '21%',
      sizeClass: 'w-20 h-10',
      resolveAtStage: 1,
      alertClass: 'bg-amber-500/35',
      resolvedClass: 'bg-emerald-400/35',
      pulseOnAlert: true,
    },
    {
      left: '60%',
      top: '18%',
      sizeClass: 'w-24 h-12',
      resolveAtStage: 2,
      alertClass: 'bg-amber-500/35',
      resolvedClass: 'bg-emerald-400/40',
      pulseOnAlert: true,
    },
    {
      left: '87.5%',
      top: '56%',
      sizeClass: 'w-32 h-24',
      resolveAtStage: 2,
      alertClass: 'bg-rose-500/30',
      resolvedClass: 'bg-emerald-400/45',
      pulseOnAlert: true,
    },
  ],
  pulseTargets: {
    1: { x: '33%', y: '51%' },
    2: { x: '62%', y: '78%' },
  },
  pulseTone: 'emerald',
};

export function getSalle3GuideMessage(state: RoomState): {
  emotion: NaiaPortraitEmotion;
  message: string;
} {
  if (state.roomCompleted) {
    return {
      emotion: 'happy',
      message:
        "Audit validé et Charte ratifiée ! Les grandes baies vitrées à droite s'ouvrent sur la passerelle de l'Observatoire Symbiose.",
    };
  }

  if (state.currentLevel === 9) {
    return {
      emotion: 'alert',
      message:
        "Avant de relancer l'entraînement, inspectez le grand mur holographique à gauche pour assainir les données et corriger l'inéquité entre quartiers.",
    };
  }

  return {
    emotion: 'thinking',
    message:
      "Les données sont propres et équitables ! Approchez-vous du pupitre central pour sceller la Charte municipale de l'IA Responsable.",
  };
}
