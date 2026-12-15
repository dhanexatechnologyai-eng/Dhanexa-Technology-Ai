import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VISITOR_SESSION_STORAGE_KEY,
  formatVisitorDateLabel,
  getTodayVisitorCount,
  getVisitorDateKey,
  isValidVisitorDateKey,
  markWebsiteVisitRecorded,
  normalizeVisitorDailyRows,
  shouldRecordWebsiteVisit,
  summarizeVisitorHistory,
} from './visitorLogic.ts';

test('getVisitorDateKey returns YYYY-MM-DD in Asia/Kolkata IST', () => {
  // 2026-11-22T20:00:00Z is 2026-11-23 01:30 IST
  assert.equal(getVisitorDateKey(new Date('2026-11-22T20:00:00.000Z')), '2026-11-23');
  assert.equal(getVisitorDateKey(new Date('2026-11-22T10:00:00.000Z')), '2026-11-22');
  assert.equal(isValidVisitorDateKey('2026-11-22'), true);
  assert.equal(isValidVisitorDateKey('2026/11/22'), false);
});

test('shouldRecordWebsiteVisit counts only once per browser session and skips internal portals', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.equal(shouldRecordWebsiteVisit(mockStorage, '/admin'), false);
  assert.equal(shouldRecordWebsiteVisit(mockStorage, '/employee'), false);
  assert.equal(shouldRecordWebsiteVisit(mockStorage, '/'), true);

  markWebsiteVisitRecorded(mockStorage);
  assert.equal(map.get(VISITOR_SESSION_STORAGE_KEY), '1');
  assert.equal(shouldRecordWebsiteVisit(mockStorage, '/'), false);
});

test('normalizeVisitorDailyRows sorts latest date first and getTodayVisitorCount extracts today count', () => {
  const rows = normalizeVisitorDailyRows([
    { date: '2026-11-20', count: 14 },
    { date: '2026-11-22', count: 31 },
    { date: '2026-11-21', count: 22 },
    { date: 'invalid', count: 5 },
  ]);

  assert.deepEqual(rows, [
    { date: '2026-11-22', count: 31 },
    { date: '2026-11-21', count: 22 },
    { date: '2026-11-20', count: 14 },
  ]);

  assert.equal(getTodayVisitorCount(rows, '2026-11-22'), 31);
  assert.equal(getTodayVisitorCount(rows, '2026-11-23'), 0);
  assert.equal(formatVisitorDateLabel('2026-11-22'), '22 Nov 2026');

  const summary = summarizeVisitorHistory(
    [
      { date: '2026-12-14', count: 12 },
      { date: '2026-12-08', count: 4 },
      { date: '2026-12-01', count: 20 },
      { date: '2026-10-01', count: 99 },
    ],
    '2026-12-14'
  );
  assert.equal(summary.last7Days, 16);
  assert.equal(summary.last30Days, 36);
});
