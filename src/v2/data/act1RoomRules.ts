import type { Act1RoomState, HotspotStatus, RoomHotspot } from '../types';

/**
 * Retourne le ratio de stabilisation visuelle et sonore de la Salle 1 (0 -> 1).
 */
export function getAct1StabilizationRatio(
  currentLevel: 1 | 2 | 3,
  act1Completed: boolean
): number {
  if (act1Completed) return 1;
  if (currentLevel === 1) return 0;
  if (currentLevel === 2) return 0.34;
  return 0.68;
}

/**
 * Calcule l'état interactif d'un hotspot de la Salle 1 selon l'avancée et l'inventaire.
 * En mode enseignant (`isDevMode`), aucun verrou d'objet ou de niveau ne bloque l'inspection.
 */
export function getHotspotStatus(
  hotspot: RoomHotspot,
  state: Act1RoomState
): HotspotStatus {
  const { currentLevel, act1Completed, collectedItems, isDevMode } = state;

  if (hotspot.kind === 'item') {
    if (hotspot.itemId && collectedItems.includes(hotspot.itemId)) {
      return 'collected';
    }
    if (
      hotspot.itemId === 'badge-clara' &&
      currentLevel === 1 &&
      !act1Completed &&
      !isDevMode
    ) {
      return 'active-objective';
    }
    return 'available';
  }

  if (hotspot.kind === 'exit') {
    if (act1Completed || isDevMode) {
      return act1Completed ? 'active-objective' : 'available';
    }
    return 'locked';
  }

  // hotspot.kind === 'puzzle'
  const targetLevel = hotspot.puzzleLevel;
  if (!targetLevel) return 'available';

  if (act1Completed || targetLevel < currentLevel) {
    return 'completed';
  }

  if (targetLevel === currentLevel) {
    if (
      hotspot.requiresItemId &&
      !collectedItems.includes(hotspot.requiresItemId) &&
      !isDevMode
    ) {
      return 'locked';
    }
    return 'active-objective';
  }

  if (isDevMode) {
    return 'available';
  }

  return 'locked';
}

/**
 * Retourne le texte d'orientation contextuel de NAÏA dans la Salle 1.
 */
export function getAct1RoomGuideMessage(state: Act1RoomState): {
  emotion: 'neutral' | 'alert' | 'happy' | 'thinking' | 'sad';
  message: string;
} {
  if (state.act1Completed) {
    return {
      emotion: 'happy',
      message:
        "Station de pompage 100 % stabilisée ! La porte blindée à droite est déverrouillée : cliquez dessus pour rejoindre le cœur du datacenter HYDRA.",
    };
  }

  if (state.currentLevel === 1) {
    if (!state.collectedItems.includes('badge-clara') && !state.isDevMode) {
      return {
        emotion: 'alert',
        message:
          "Commencez par inspecter le bureau à gauche : récupérez le badge d'accès posé à côté de la tablette pour déverrouiller le premier relevé.",
      };
    }
    return {
      emotion: 'thinking',
      message:
        "Badge validé ! Cliquez sur la tablette de relevé sur le bureau pour calculer l'empreinte en eau par image d'HYDRA.",
    };
  }

  if (state.currentLevel === 2) {
    return {
      emotion: 'alert',
      message:
        "Les calculs sont clairs, mais les conduites vibrent encore ! Inspectez le panneau des 5 vannes sur le mur de gauche (pensez à consulter la note d'atelier).",
    };
  }

  return {
    emotion: 'thinking',
    message:
      "Le refroidissement est régulé, mais une fuite souterraine vide encore le bassin. Ouvrez la table holographique au centre-droit pour localiser le secteur touché.",
  };
}
