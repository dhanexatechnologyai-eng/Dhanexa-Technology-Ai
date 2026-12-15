import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNavIndicatorMetrics, isNavbarScrolled } from './navIndicatorLogic';

test('computeNavIndicatorMetrics returns relative left and width for visible active item', () => {
  const result = computeNavIndicatorMetrics(
    { left: 300, width: 640 },
    { left: 384.5, width: 92.25 }
  );
  assert.deepEqual(result, {
    left: 84.5,
    width: 92.25,
    visible: true,
  });
});

test('computeNavIndicatorMetrics hides indicator when container or item is collapsed (mobile)', () => {
  assert.deepEqual(
    computeNavIndicatorMetrics({ left: 0, width: 0 }, { left: 0, width: 80 }),
    { left: 0, width: 0, visible: false }
  );
  assert.deepEqual(
    computeNavIndicatorMetrics({ left: 100, width: 500 }, { left: 120, width: 0 }),
    { left: 0, width: 0, visible: false }
  );
  assert.deepEqual(computeNavIndicatorMetrics(null, undefined), {
    left: 0,
    width: 0,
    visible: false,
  });
});

test('computeNavIndicatorMetrics clamps values within container bounds', () => {
  const result = computeNavIndicatorMetrics(
    { left: 200, width: 400 },
    { left: 560, width: 90 }
  );
  assert.deepEqual(result, {
    left: 360,
    width: 40,
    visible: true,
  });
});

test('computeNavIndicatorMetrics subtracts container border-left width for exact alignment', () => {
  const result = computeNavIndicatorMetrics(
    { left: 100, width: 500 },
    { left: 107, width: 72 },
    1
  );
  assert.deepEqual(result, {
    left: 6,
    width: 72,
    visible: true,
  });
});

test('isNavbarScrolled triggers strictly above threshold and ignores invalid inputs', () => {
  assert.equal(isNavbarScrolled(0), false);
  assert.equal(isNavbarScrolled(16), false);
  assert.equal(isNavbarScrolled(17), true);
  assert.equal(isNavbarScrolled(240), true);
  assert.equal(isNavbarScrolled(-10), false);
  assert.equal(isNavbarScrolled(Number.NaN), false);
  assert.equal(isNavbarScrolled(10, 8), true);
});

