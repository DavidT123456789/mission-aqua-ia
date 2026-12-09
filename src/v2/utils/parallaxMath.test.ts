import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayerOffset, computeSafeLayerScale } from './parallaxMath.ts';

test('computeLayerOffset clamps normalized pointer to [-0.5, 0.5]', () => {
  assert.equal(computeLayerOffset(0, 20, 1.5), 0);
  assert.equal(computeLayerOffset(0.5, 20, 1), -10);
  assert.equal(computeLayerOffset(-0.5, 20, 1), 10);
  assert.equal(computeLayerOffset(2.5, 20, 1), -10);
  assert.equal(computeLayerOffset(-4, 20, 1.5), 15);
});

test('computeLayerOffset keeps depth 0 stationary', () => {
  assert.equal(computeLayerOffset(0.4, 24, 0), 0);
  assert.equal(computeLayerOffset(-0.4, 24, 0), 0);
});

test('computeSafeLayerScale covers full overscan travel and respects explicitScale', () => {
  const autoScale = computeSafeLayerScale(18, 1.25, 720);
  // 2 * 22.5 / 720 + 0.015 = 0.0775 -> 1.0775
  assert.ok(autoScale >= 1.075 && autoScale <= 1.09, `unexpected autoScale=${autoScale}`);

  const overridden = computeSafeLayerScale(18, 0.35, 720, 1.05);
  assert.equal(overridden, 1.05);

  const clampedMax = computeSafeLayerScale(500, 2, 720, 1.5);
  assert.equal(clampedMax, 1.25);
});
