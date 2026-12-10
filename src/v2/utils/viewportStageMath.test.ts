import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SAFE_TOP_CROP_RATIO,
  computeFullScreenStageLayout,
} from './viewportStageMath';

test('exact 16:9 desktop viewport fills 100% edge-to-edge without crop', () => {
  const layout = computeFullScreenStageLayout(1920, 1080);
  assert.equal(layout.mode, 'exact');
  assert.equal(layout.stageWidth, 1920);
  assert.equal(layout.stageHeight, 1080);
  assert.equal(layout.horizontalMargin, 0);
  assert.equal(layout.verticalMargin, 0);
  assert.equal(layout.topCropRatio, 0);
  assert.equal(layout.verticalAlign, 'center');
  assert.equal(layout.isCompactViewport, false);
});

test('wide 2:1 viewport (1600x800) fills 100% width anchored bottom with zero side bands', () => {
  const layout = computeFullScreenStageLayout(1600, 800);
  assert.equal(layout.mode, 'cover-bottom');
  assert.equal(layout.stageWidth, 1600);
  assert.equal(layout.stageHeight, 900);
  assert.equal(layout.horizontalMargin, 0);
  assert.equal(layout.verticalAlign, 'bottom');
  assert.ok(layout.topCropRatio > 0.1 && layout.topCropRatio < 0.12);
  assert.ok(layout.topCropRatio <= MAX_SAFE_TOP_CROP_RATIO);
});

test('extreme ultrawide 21:9 viewport (2560x1080) caps top crop strictly at 20%', () => {
  const layout = computeFullScreenStageLayout(2560, 1080);
  assert.equal(layout.mode, 'pillarbox');
  assert.equal(layout.stageHeight, 1350);
  assert.equal(layout.stageWidth, 2400);
  assert.equal(layout.horizontalMargin, 80);
  assert.equal(layout.verticalAlign, 'bottom');
  assert.equal(layout.topCropRatio, 0.2);
});

test('16:10 laptop viewport (1440x900) fills full width cleanly centered', () => {
  const layout = computeFullScreenStageLayout(1440, 900);
  assert.equal(layout.mode, 'letterbox');
  assert.equal(layout.stageWidth, 1440);
  assert.equal(layout.stageHeight, 810);
  assert.equal(layout.horizontalMargin, 0);
  assert.equal(layout.verticalMargin, 45);
  assert.equal(layout.topCropRatio, 0);
  assert.equal(layout.verticalAlign, 'center');
  assert.equal(layout.isCompactViewport, false);
});

test('mobile portrait viewport (390x844) flags compact viewport and preserves full width', () => {
  const layout = computeFullScreenStageLayout(390, 844);
  assert.equal(layout.mode, 'letterbox');
  assert.equal(layout.stageWidth, 390);
  assert.ok(Math.abs(layout.stageHeight - 219.38) < 0.1);
  assert.equal(layout.horizontalMargin, 0);
  assert.equal(layout.topCropRatio, 0);
  assert.equal(layout.isCompactViewport, true);
});

test('invalid or zero dimensions fall back safely to 1280x720', () => {
  const layout = computeFullScreenStageLayout(0, -100);
  assert.equal(layout.mode, 'exact');
  assert.equal(layout.stageWidth, 1280);
  assert.equal(layout.stageHeight, 720);
});
