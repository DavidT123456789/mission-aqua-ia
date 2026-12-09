import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTooltipRectToBounds,
  computeViewportClampedTooltip,
  getHotspotTooltipAnchor,
  type RectLike,
} from './tooltipPosition.ts';
import { ACT1_HOTSPOTS } from '../data/act1Data.ts';

function makeRect(left: number, top: number, width: number, height: number): RectLike {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

describe('tooltipPosition', () => {
  it('anchors ACT1_HOTSPOTS labels away from stage edges', () => {
    const byId = new Map(ACT1_HOTSPOTS.map((h) => [h.id, h]));

    const coffret = byId.get('note-vannes')!;
    const coffretAnchor = getHotspotTooltipAnchor(coffret);
    assert.equal(coffretAnchor.placement, 'top');
    assert.ok(coffretAnchor.className.includes('left-0'));

    const tablet = byId.get('station-n1')!;
    const tabletAnchor = getHotspotTooltipAnchor(tablet);
    assert.equal(tabletAnchor.placement, 'top');
    assert.ok(tabletAnchor.className.includes('left-0'));

    const exit = byId.get('exit-hydra-core')!;
    const exitAnchor = getHotspotTooltipAnchor(exit);
    assert.equal(exitAnchor.placement, 'top');
    assert.ok(exitAnchor.className.includes('right-0'));

    const badge = byId.get('badge-clara')!;
    const badgeAnchor = getHotspotTooltipAnchor(badge);
    assert.equal(badgeAnchor.placement, 'right');
    assert.ok(badgeAnchor.className.includes('left-full'));

    const valves = byId.get('station-n2')!;
    const valvesAnchor = getHotspotTooltipAnchor(valves);
    assert.equal(valvesAnchor.placement, 'top');
    assert.ok(valvesAnchor.className.includes('left-1/2'));
  });

  it('handles top-edge and bottom-right corner hotspot edge cases', () => {
    const topHotspot = getHotspotTooltipAnchor({ x: 50, y: 12, width: 10, height: 12 });
    assert.equal(topHotspot.placement, 'bottom');
    assert.ok(topHotspot.className.includes('top-full'));

    const bottomRightHotspot = getHotspotTooltipAnchor({ x: 88, y: 88, width: 10, height: 10 });
    assert.equal(bottomRightHotspot.placement, 'left');
    assert.ok(bottomRightHotspot.className.includes('right-full'));
  });

  it('clamps raw tooltip rect into stage bounds with scale compensation', () => {
    const stage = makeRect(100, 50, 1000, 562.5);

    // Left overflow simulating "Coffret de maintenance" under scale 1.025
    const leftOverflow = makeRect(82, 200, 164, 30);
    const leftFix = clampTooltipRectToBounds(leftOverflow, stage, {
      scale: 1.025,
      padX: 16,
      padY: 12,
    });
    assert.ok(leftFix.dx > 0);
    assert.equal(leftFix.dy, 0);
    // Applying leftFix.dx * scale shifts leftOverflow.left to stage.left + padX (116)
    assert.ok(Math.abs(leftOverflow.left + leftFix.dx * 1.025 - (stage.left + 16)) < 0.05);

    // Right overflow simulating "Sas vers HYDRA" on small stage
    const rightOverflow = makeRect(980, 200, 150, 30);
    const rightFix = clampTooltipRectToBounds(rightOverflow, stage, {
      scale: 1.025,
      padX: 16,
      padY: 12,
    });
    assert.ok(rightFix.dx < 0);
    assert.ok(Math.abs(rightOverflow.right + rightFix.dx * 1.025 - (stage.right - 16)) < 0.05);

    // Top and bottom overflows
    const topOverflow = makeRect(400, 40, 140, 30);
    assert.equal(clampTooltipRectToBounds(topOverflow, stage).dy, 22);

    const bottomOverflow = makeRect(400, 590, 140, 30);
    assert.equal(clampTooltipRectToBounds(bottomOverflow, stage).dy, -19.5);

    // Already inside bounds -> zero shift
    const inside = makeRect(300, 200, 140, 30);
    assert.deepEqual(clampTooltipRectToBounds(inside, stage), { dx: 0, dy: 0 });
  });

  it('clamps viewport portal tooltips horizontally and flips vertically when clipped', () => {
    const viewport = { width: 800, height: 600 };

    // Near right edge (e.g. Score tooltip in HUD)
    const rightTrigger = makeRect(730, 16, 40, 28);
    const rightResult = computeViewportClampedTooltip(
      rightTrigger,
      { width: 320, height: 80 },
      viewport,
      { preferredPlacement: 'bottom', gap: 10, margin: 12 }
    );
    assert.equal(rightResult.placement, 'bottom');
    assert.equal(rightResult.left, 800 - 320 - 12);
    assert.ok(rightResult.arrowLeft > 160);
    assert.ok(rightResult.arrowLeft <= 320 - 14);

    // Near left edge
    const leftTrigger = makeRect(10, 16, 36, 28);
    const leftResult = computeViewportClampedTooltip(
      leftTrigger,
      { width: 200, height: 40 },
      viewport,
      { preferredPlacement: 'bottom', gap: 10, margin: 12 }
    );
    assert.equal(leftResult.left, 12);
    assert.equal(leftResult.arrowLeft, 16);

    // Near top edge with preferred 'top' -> flips to 'bottom'
    const topTrigger = makeRect(350, 18, 60, 28);
    const flippedBottom = computeViewportClampedTooltip(
      topTrigger,
      { width: 224, height: 72 },
      viewport,
      { preferredPlacement: 'top', gap: 8, margin: 12 }
    );
    assert.equal(flippedBottom.placement, 'bottom');
    assert.equal(flippedBottom.top, 54);
  });

  it('places Carnet desktop tooltip to the right of dockRect and falls back when narrow', () => {
    const trigger = makeRect(24, 420, 110, 40);
    const dock = makeRect(16, 120, 260, 460);

    const desktopPos = computeViewportClampedTooltip(
      trigger,
      { width: 224, height: 72 },
      { width: 1280, height: 720 },
      { preferredPlacement: 'right', gap: 12, margin: 12, anchorRightOfRect: dock }
    );
    assert.equal(desktopPos.placement, 'right');
    assert.equal(desktopPos.left, dock.right + 12);

    // Narrow viewport where right placement doesn't fit -> falls back to vertical clamped
    const narrowPos = computeViewportClampedTooltip(
      trigger,
      { width: 224, height: 72 },
      { width: 420, height: 720 },
      { preferredPlacement: 'right', gap: 12, margin: 12, anchorRightOfRect: dock }
    );
    assert.notEqual(narrowPos.placement, 'right');
    assert.ok(narrowPos.left >= 12);
    assert.ok(narrowPos.left + 224 <= 420 - 12);
  });
});
