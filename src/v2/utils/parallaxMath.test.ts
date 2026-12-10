import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineParallaxInput,
  computeAmbientDrift,
  computeLayerOffset,
  computeSafeLayerScale,
  computeViewportOverscanScale,
} from './parallaxMath.ts';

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

test('computeSafeLayerScale covers true [-0.5, 0.5] overscan travel and respects explicitScale', () => {
  const autoScale = computeSafeLayerScale(18, 1.25, 720);
  // maxTravelEachSide = 18 * 1.25 * 0.5 = 11.25 -> 22.5 / 720 + 0.006 = 0.03725 -> 1.0373
  assert.ok(autoScale >= 1.035 && autoScale <= 1.045, `unexpected autoScale=${autoScale}`);

  // Margin per side on 720px axis must strictly exceed max pixel shift (11.25px)
  const marginPerSide = (720 * (autoScale - 1)) / 2;
  assert.ok(marginPerSide > 11.25, `marginPerSide=${marginPerSide} must exceed 11.25`);

  const overridden = computeSafeLayerScale(18, 0.35, 720, 1.05);
  assert.equal(overridden, 1.05);

  const clampedMax = computeSafeLayerScale(500, 2, 720, 1.5);
  assert.equal(clampedMax, 1.25);
});

test('computeViewportOverscanScale minimizes edge crop on wide stages while preventing empty edges', () => {
  const hdScale = computeViewportOverscanScale(28, 14, 1, 1440, 810);
  assert.ok(hdScale < 1.035, `expected tight desktop overscan, got ${hdScale}`);
  assert.ok((1440 * (hdScale - 1)) / 2 > 14, 'horizontal margin must exceed 14px max shift');
  assert.ok((810 * (hdScale - 1)) / 2 > 7, 'vertical margin must exceed 7px max shift');

  const compactScale = computeViewportOverscanScale(28, 14, 1, 640, 360);
  assert.ok((640 * (compactScale - 1)) / 2 > 14, 'compact horizontal margin must exceed 14px');
  assert.ok((360 * (compactScale - 1)) / 2 > 7, 'compact vertical margin must exceed 7px');
});

test('computeAmbientDrift stays within configured amplitudes and varies smoothly', () => {
  const atZero = computeAmbientDrift(0, 0.15, 0.1);
  assert.equal(atZero.x, 0);
  assert.ok(Math.abs(atZero.y - 0.1) < 1e-9);

  for (let t = 0; t <= 25; t += 0.5) {
    const sample = computeAmbientDrift(t, 0.15, 0.1);
    assert.ok(Math.abs(sample.x) <= 0.15 + 1e-9);
    assert.ok(Math.abs(sample.y) <= 0.1 + 1e-9);
  }
});

test('combineParallaxInput clamps combined pointer and ambient drift to [-0.5, 0.5]', () => {
  assert.equal(combineParallaxInput(0.45, 0.15), 0.5);
  assert.equal(combineParallaxInput(-0.45, -0.15), -0.5);
  assert.ok(Math.abs(combineParallaxInput(0.2, -0.05) - 0.15) < 1e-9);
  assert.equal(combineParallaxInput(Number.NaN, 0.1), 0.1);
});

