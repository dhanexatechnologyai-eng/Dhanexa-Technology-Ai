import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_ORBIT_CARDS,
  ORBIT_A_TILT_DEG,
  ORBIT_B_TILT_DEG,
  advanceOrbitAngle,
  computeOrbitGeometry,
  computeTiltedEllipsePoint,
} from './heroOrbitLogic';

test('computeOrbitGeometry computes centered radii at 40% width and 21% height', () => {
  const geo = computeOrbitGeometry(500, 480);
  assert.equal(geo.cx, 250);
  assert.equal(geo.cy, 240);
  assert.equal(geo.rx, 200);
  assert.ok(Math.abs(geo.ry - 100.8) < 1e-6);
});

test('computeTiltedEllipsePoint rotates ellipse points accurately around stage center', () => {
  const geo = computeOrbitGeometry(600, 500);
  const pt0 = computeTiltedEllipsePoint({
    ...geo,
    angleRad: 0,
    tiltDeg: ORBIT_A_TILT_DEG,
  });
  const ptPi = computeTiltedEllipsePoint({
    ...geo,
    angleRad: Math.PI,
    tiltDeg: ORBIT_A_TILT_DEG,
  });

  // Opposite points (0 and pi) must be symmetric around (cx, cy)
  assert.ok(Math.abs((pt0.x + ptPi.x) / 2 - geo.cx) < 1e-6);
  assert.ok(Math.abs((pt0.y + ptPi.y) / 2 - geo.cy) < 1e-6);

  // Distance at angle 0 equals rx
  const dist = Math.hypot(pt0.x - geo.cx, pt0.y - geo.cy);
  assert.ok(Math.abs(dist - geo.rx) < 1e-6);
});

test('HERO_ORBIT_CARDS configures 4 cards with opposite starting angles and phase-locked track speeds', () => {
  assert.equal(HERO_ORBIT_CARDS.length, 4);
  const [c1, c2, c3, c4] = HERO_ORBIT_CARDS;

  // Orbit A: Cards 1 & 3 clockwise, +28 deg, 180 deg apart (phase-locked 29s)
  assert.equal(c1.track, 'A');
  assert.equal(c3.track, 'A');
  assert.equal(c1.tiltDeg, ORBIT_A_TILT_DEG);
  assert.equal(c1.direction, 1);
  assert.equal(c3.direction, 1);
  assert.ok(Math.abs(c3.initialAngleRad - c1.initialAngleRad - Math.PI) < 1e-6);
  assert.equal(c1.periodSeconds, c3.periodSeconds);

  // Orbit B: Cards 2 & 4 counter-clockwise, -28 deg, 180 deg apart (phase-locked 35s)
  assert.equal(c2.track, 'B');
  assert.equal(c4.track, 'B');
  assert.equal(c2.tiltDeg, ORBIT_B_TILT_DEG);
  assert.equal(c2.direction, -1);
  assert.equal(c4.direction, -1);
  assert.ok(Math.abs(c4.initialAngleRad - c2.initialAngleRad - Math.PI) < 1e-6);
  assert.equal(c2.periodSeconds, c4.periodSeconds);

  // Orbit A and Orbit B run at different opposing speeds
  assert.notEqual(c1.periodSeconds, c2.periodSeconds);

  // Each of the 4 cards uses a distinct theme palette (Cyan, Emerald, Amber, Indigo)
  const themes = new Set(HERO_ORBIT_CARDS.map((card) => card.theme));
  assert.deepEqual(themes, new Set(['cyan', 'emerald', 'amber', 'indigo']));
});

test('advanceOrbitAngle advances clockwise/counter-clockwise and freezes when paused', () => {
  const paused = advanceOrbitAngle({
    currentAngleRad: 1.2,
    deltaSeconds: 1,
    periodSeconds: 29,
    direction: 1,
    paused: true,
  });
  assert.equal(paused, 1.2);

  const halfTurnCw = advanceOrbitAngle({
    currentAngleRad: 0,
    deltaSeconds: 14.5,
    periodSeconds: 29,
    direction: 1,
    paused: false,
  });
  assert.ok(Math.abs(halfTurnCw - Math.PI) < 1e-6);

  const quarterTurnCcw = advanceOrbitAngle({
    currentAngleRad: Math.PI / 2,
    deltaSeconds: 8.75,
    periodSeconds: 35,
    direction: -1,
    paused: false,
  });
  assert.ok(Math.abs(quarterTurnCcw) < 1e-6 || Math.abs(quarterTurnCcw - 2 * Math.PI) < 1e-6);
});
