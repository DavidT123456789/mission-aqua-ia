import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLiftOffset,
  computePickupOrigin,
  computeStowEndScale,
  computeStowStartScale,
  computeStowTrajectory,
  getWorldHiddenItemIds,
  resolveDiscoveryCloseAction,
} from './pickupChoreography';

describe('pickupChoreography', () => {
  it('computes exact center pickup origin from sourceRect and falls back cleanly', () => {
    const origin = computePickupOrigin(
      { left: 200, top: 600, width: 80, height: 60 },
      { width: 1440, height: 900 }
    );
    assert.deepEqual(origin, { x: 240, y: 630 });

    const fallback = computePickupOrigin(undefined, { width: 1440, height: 900 });
    assert.deepEqual(fallback, { x: 720, y: 396 });
  });

  it('computes lift delta from world origin to floating showcase hero anchor', () => {
    const delta = computeLiftOffset(
      { x: 240, y: 630 },
      { left: 640, top: 200, width: 160, height: 160 }
    );
    // Hero center is (720, 280); delta from hero back to origin is (-480, +350)
    assert.deepEqual(delta, { x: -480, y: 350 });
  });

  it('computes elevated curved stow trajectory for both bottom-right and top-right docks', () => {
    const heroRect = { left: 640, top: 200, width: 160, height: 160 };
    const bottomRightSlot = { left: 1200, top: 820, width: 48, height: 48 };
    const bottomArc = computeStowTrajectory(heroRect, bottomRightSlot);

    assert.equal(bottomArc.startX, 720);
    assert.equal(bottomArc.startY, 280);
    assert.equal(bottomArc.endX, 1224);
    assert.equal(bottomArc.endY, 844);
    assert.ok(bottomArc.midY < bottomArc.startY, 'arc apex lifts above start');
    assert.ok(bottomArc.midX > bottomArc.startX && bottomArc.midX < bottomArc.endX);

    const topRightSlot = { left: 1200, top: 72, width: 48, height: 48 };
    const topArc = computeStowTrajectory(heroRect, topRightSlot);
    assert.ok(topArc.midY < topArc.endY, 'top-right arc still curves above the higher endpoint');
  });

  it('matches stow start and end scales accurately for seamless visual handoff', () => {
    const startScale = computeStowStartScale(
      { left: 640, top: 200, width: 160, height: 160 },
      128
    );
    assert.equal(startScale, 1.25);

    const endScale = computeStowEndScale(
      { left: 1200, top: 820, width: 48, height: 48 },
      128
    );
    assert.ok(endScale > 0.24 && endScale < 0.32);
  });

  it('hides collected, actively discovered, and in-flight items from the 2.5D room stage without duplicates', () => {
    const hidden = getWorldHiddenItemIds(
      ['badge-clara'],
      'rapport-bassin',
      ['note-vannes', 'badge-clara']
    );
    assert.deepEqual(hidden.sort(), ['badge-clara', 'note-vannes', 'rapport-bassin']);
  });

  it('selects stow-flight only when sprite, slot rect, and motion preference allow it', () => {
    assert.equal(
      resolveDiscoveryCloseAction({
        hasSpriteUrl: true,
        prefersReducedMotion: false,
        hasTargetSlotRect: true,
      }),
      'stow-flight'
    );
    assert.equal(
      resolveDiscoveryCloseAction({
        hasSpriteUrl: true,
        prefersReducedMotion: true,
        hasTargetSlotRect: true,
      }),
      'commit-immediately'
    );
    assert.equal(
      resolveDiscoveryCloseAction({
        hasSpriteUrl: false,
        prefersReducedMotion: false,
        hasTargetSlotRect: true,
      }),
      'commit-immediately'
    );
    assert.equal(
      resolveDiscoveryCloseAction({
        hasSpriteUrl: true,
        prefersReducedMotion: false,
        hasTargetSlotRect: false,
      }),
      'commit-immediately'
    );
  });
});
