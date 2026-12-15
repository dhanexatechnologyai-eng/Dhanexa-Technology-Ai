import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLeadPriorityCounts,
  cycleLeadPriority,
  DEFAULT_LEAD_PRIORITY,
  detectNewIncomingIds,
  getDrawerStatusBadgeConfig,
  getLeadPriorityConfig,
  isValidLeadPriority,
  mergeLiveDrawerRecords,
  normalizeLeadPriority,
  splitHighlightSegments,
} from './adminDrawerUtils.ts';

test('getDrawerStatusBadgeConfig returns distinct color-coded badge configs for New, Reviewed, Scheduled, and Shortlisted', () => {
  const newBadge = getDrawerStatusBadgeConfig('new');
  const reviewedBadge = getDrawerStatusBadgeConfig('reviewed');
  const scheduledBadge = getDrawerStatusBadgeConfig('demo_scheduled');
  const shortlistedBadge = getDrawerStatusBadgeConfig('shortlisted');

  assert.equal(newBadge.label, 'New');
  assert.match(newBadge.badgeClass, /emerald/);

  assert.equal(reviewedBadge.label, 'Reviewed');
  assert.match(reviewedBadge.badgeClass, /cyan/);

  assert.equal(scheduledBadge.label, 'Scheduled');
  assert.match(scheduledBadge.badgeClass, /amber/);

  assert.equal(shortlistedBadge.label, 'Shortlisted');
  assert.match(shortlistedBadge.badgeClass, /purple/);
});

test('detectNewIncomingIds returns only unseen submission IDs after hydration', () => {
  const known = new Set(['DX-101', 'DX-102']);
  const incoming = detectNewIncomingIds(known, ['DX-103', 'DX-101', 'DX-104', 'DX-102']);
  assert.deepEqual(incoming, ['DX-103', 'DX-104']);
});

test('mergeLiveDrawerRecords deduplicates, applies live updates, excludes soft-deleted items, and sorts newest first', () => {
  const propItems = [
    { id: 'L-1', createdAt: '2026-11-18T10:00:00.000Z', status: 'new' },
    { id: 'L-2', createdAt: '2026-11-18T11:00:00.000Z', status: 'new' },
  ];
  const liveItems = [
    { id: 'L-1', createdAt: '2026-11-18T10:00:00.000Z', status: 'demo_scheduled' },
    { id: 'L-2', createdAt: '2026-11-18T11:00:00.000Z', status: 'new', deletedAt: '2026-11-19T00:00:00.000Z' },
    { id: 'L-3', createdAt: '2026-11-19T09:00:00.000Z', status: 'new' },
  ];

  const merged = mergeLiveDrawerRecords(propItems, liveItems);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'L-3');
  assert.equal(merged[1].id, 'L-1');
  assert.equal(merged[1].status, 'demo_scheduled');
});

test('lead priority helpers validate, normalize, style, cycle, and count active leads accurately', () => {
  assert.equal(DEFAULT_LEAD_PRIORITY, 'medium');
  assert.equal(isValidLeadPriority('high'), true);
  assert.equal(isValidLeadPriority('Medium'), true);
  assert.equal(isValidLeadPriority('low'), true);
  assert.equal(isValidLeadPriority('urgent'), false);
  assert.equal(isValidLeadPriority(null), false);

  assert.equal(normalizeLeadPriority(' HIGH '), 'high');
  assert.equal(normalizeLeadPriority('low'), 'low');
  assert.equal(normalizeLeadPriority(undefined), 'medium');
  assert.equal(normalizeLeadPriority('invalid'), 'medium');

  const highCfg = getLeadPriorityConfig('high');
  const medCfg = getLeadPriorityConfig(undefined);
  const lowCfg = getLeadPriorityConfig('low');
  assert.equal(highCfg.label, 'High');
  assert.match(highCfg.badgeClass, /rose/);
  assert.equal(medCfg.label, 'Medium');
  assert.match(medCfg.badgeClass, /amber/);
  assert.equal(lowCfg.label, 'Low');
  assert.match(lowCfg.badgeClass, /cyan/);

  assert.equal(cycleLeadPriority('high'), 'medium');
  assert.equal(cycleLeadPriority('medium'), 'low');
  assert.equal(cycleLeadPriority('low'), 'high');

  const counts = computeLeadPriorityCounts([
    { priority: 'high' },
    { priority: 'high' },
    { priority: undefined }, // defaults to medium
    { priority: 'low' },
    { priority: 'high', deletedAt: '2026-11-20T00:00:00.000Z' }, // ignored
  ]);
  assert.deepEqual(counts, { high: 2, medium: 1, low: 1 });
});

test('splitHighlightSegments splits case-insensitive matches safely without losing original casing', () => {
  assert.deepEqual(splitHighlightSegments('Ankita Dash', 'ank'), [
    { text: 'Ank', match: true },
    { text: 'ita Dash', match: false },
  ]);
  assert.deepEqual(splitHighlightSegments('principal@utkal.edu.in', 'UTKAL'), [
    { text: 'principal@', match: false },
    { text: 'utkal', match: true },
    { text: '.edu.in', match: false },
  ]);
  assert.deepEqual(splitHighlightSegments('No Match Here', 'xyz'), [
    { text: 'No Match Here', match: false },
  ]);
  assert.deepEqual(splitHighlightSegments('Ankita Dash', '   '), [
    { text: 'Ankita Dash', match: false },
  ]);
});
