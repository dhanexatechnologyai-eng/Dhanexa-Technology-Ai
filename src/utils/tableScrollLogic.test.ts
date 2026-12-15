import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHorizontalScrollState,
  getHorizontalScrollHintLabel,
} from './tableScrollLogic';

test('computeHorizontalScrollState reports no overflow when table fits within container', () => {
  const exactFit = computeHorizontalScrollState({
    scrollLeft: 0,
    scrollWidth: 600,
    clientWidth: 600,
  });
  assert.deepEqual(exactFit, {
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });
  assert.equal(getHorizontalScrollHintLabel(exactFit), null);

  // Sub-pixel rounding difference within default threshold (2px) should not trigger overflow
  const subPixel = computeHorizontalScrollState({
    scrollLeft: 0,
    scrollWidth: 601,
    clientWidth: 600,
  });
  assert.equal(subPixel.hasOverflow, false);
});

test('computeHorizontalScrollState detects start, middle, and end scroll positions accurately', () => {
  const atStart = computeHorizontalScrollState({
    scrollLeft: 0,
    scrollWidth: 900,
    clientWidth: 360,
  });
  assert.deepEqual(atStart, {
    hasOverflow: true,
    canScrollLeft: false,
    canScrollRight: true,
  });
  assert.equal(getHorizontalScrollHintLabel(atStart), 'Swipe right to view more columns');

  const inMiddle = computeHorizontalScrollState({
    scrollLeft: 240,
    scrollWidth: 900,
    clientWidth: 360,
  });
  assert.deepEqual(inMiddle, {
    hasOverflow: true,
    canScrollLeft: true,
    canScrollRight: true,
  });
  assert.equal(
    getHorizontalScrollHintLabel(inMiddle),
    'Scroll left or right to view all columns'
  );

  const atEnd = computeHorizontalScrollState({
    scrollLeft: 540,
    scrollWidth: 900,
    clientWidth: 360,
  });
  assert.deepEqual(atEnd, {
    hasOverflow: true,
    canScrollLeft: true,
    canScrollRight: false,
  });
  assert.equal(
    getHorizontalScrollHintLabel(atEnd),
    'Scroll left to return to first columns'
  );
});

test('computeHorizontalScrollState handles zero or negative values safely', () => {
  const zeroWidth = computeHorizontalScrollState({
    scrollLeft: 0,
    scrollWidth: 0,
    clientWidth: 0,
  });
  assert.equal(zeroWidth.hasOverflow, false);

  const negativeScroll = computeHorizontalScrollState({
    scrollLeft: -12,
    scrollWidth: 800,
    clientWidth: 320,
  });
  assert.deepEqual(negativeScroll, {
    hasOverflow: true,
    canScrollLeft: false,
    canScrollRight: true,
  });
});
