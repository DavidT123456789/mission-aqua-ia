import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isActCheckpointEntry,
  getLevelTransitionLifeRecovery,
  resolveActCheckpointResume,
} from './checkpointRules';
import {
  MAX_LIVES,
  HEART_COST_POINTS,
  MISSION_ACTS,
  formatActRoman,
  type ActCheckpoint,
} from '../constants';
import { ROOM_CONFIGS, ROOM_ORDER } from '../v2/data/roomRegistry';

test('Every room maps 1-to-1 to a unique Act with identical level bounds', () => {
  assert.equal(MISSION_ACTS.length, 4);
  assert.equal(ROOM_ORDER.length, MISSION_ACTS.length);

  ROOM_ORDER.forEach((roomId, idx) => {
    const room = ROOM_CONFIGS[roomId];
    const act = MISSION_ACTS[idx];
    assert.equal(room.actId, act.id);
    assert.equal(room.startLevel, act.startLevel);
    assert.equal(room.endLevel, act.endLevel);
    assert.equal(act.label, `ACTE ${formatActRoman(act.id)}`);
  });
});

test('Act checkpoint entries are strictly Level 4 (Act II), Level 9 (Act III), and Level 11 (Act IV)', () => {
  for (let lvl = 1; lvl <= 14; lvl++) {
    const expected = lvl === 4 || lvl === 9 || lvl === 11;
    assert.equal(
      isActCheckpointEntry(lvl),
      expected,
      `Level ${lvl} checkpoint entry should be ${expected}`
    );
  }
});

test('Entering Act II (N4), Act III (N9), or Act IV (N11) restores lives to 3/3 only when below max', () => {
  for (const actEntry of [4, 9, 11] as const) {
    assert.deepEqual(getLevelTransitionLifeRecovery(actEntry, 1), {
      nextLives: MAX_LIVES,
      restoreKind: 'full',
    });
    assert.deepEqual(getLevelTransitionLifeRecovery(actEntry, 2), {
      nextLives: MAX_LIVES,
      restoreKind: 'full',
    });
    assert.deepEqual(getLevelTransitionLifeRecovery(actEntry, 3), {
      nextLives: MAX_LIVES,
      restoreKind: 'none',
    });
  }
});

test('No automatic heal occurs on non-checkpoint levels (N2, N3, N5, N6, N7, N8, N10, N12, N13)', () => {
  for (const lvl of [2, 3, 5, 6, 7, 8, 10, 12, 13]) {
    assert.deepEqual(
      getLevelTransitionLifeRecovery(lvl, 1),
      { nextLives: 1, restoreKind: 'none' },
      `Level ${lvl} must not auto-heal`
    );
  }
});

test('Resuming from Act Checkpoint restores 3/3 lives without resetting a spent second chance', () => {
  const checkpoint: ActCheckpoint = {
    actId: 3,
    level: 9,
    score: 520,
    baseNetworkWater: 60,
    elapsedSeconds: 510,
  };

  const resumed = resolveActCheckpointResume(checkpoint, true);
  assert.deepEqual(resumed, {
    level: 9,
    score: 520,
    baseNetworkWater: 60,
    elapsedSeconds: 510,
    lives: MAX_LIVES,
    secondChanceUsed: true,
  });
});

test('Anti-exploit invariant: entering N4/N9/N11 with spent second chance matches checkpoint resume state', () => {
  const actEntries: Array<{ actId: 2 | 3 | 4; level: number; water: number }> = [
    { actId: 2, level: 4, water: 16 },
    { actId: 3, level: 9, water: 60 },
    { actId: 4, level: 11, water: 71 },
  ];
  for (const entry of actEntries) {
    const entryRecovery = getLevelTransitionLifeRecovery(entry.level, 1);
    const checkpoint: ActCheckpoint = {
      actId: entry.actId,
      level: entry.level,
      score: 500,
      baseNetworkWater: entry.water,
      elapsedSeconds: 600,
    };
    const resumed = resolveActCheckpointResume(checkpoint, true);
    assert.equal(entryRecovery.nextLives, resumed.lives);
    assert.equal(resumed.secondChanceUsed, true);
  }
});

test('Heart purchase cost is tightened to 150 points', () => {
  assert.equal(HEART_COST_POINTS, 150);
});
