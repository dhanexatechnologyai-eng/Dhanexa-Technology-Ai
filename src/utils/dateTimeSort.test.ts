import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCalendarDate,
  formatLiveClock,
  formatRealTimeDateTime,
  formatRelativeTime,
  getLocalDateInputValue,
  groupDemoBookingsByDate,
  parseTimestampMs,
  sortByDateOrder,
  sortDemoBookings,
} from './dateTimeSort';

test('parseTimestampMs handles ISO strings, Firestore Timestamps, Dates, YYYY-MM-DD, and invalid values', () => {
  assert.equal(parseTimestampMs(''), 0);
  assert.equal(parseTimestampMs(null), 0);
  assert.equal(parseTimestampMs(undefined), 0);
  assert.equal(parseTimestampMs('not-a-date'), 0);

  const iso = '2026-11-20T08:30:00.000Z';
  assert.equal(parseTimestampMs(iso), Date.parse(iso));
  assert.equal(parseTimestampMs(new Date(iso)), Date.parse(iso));

  // Firestore Timestamp-like objects
  assert.equal(parseTimestampMs({ toDate: () => new Date(iso) }), Date.parse(iso));
  assert.equal(parseTimestampMs({ seconds: 1795163400, nanoseconds: 0 }), 1795163400000);

  // YYYY-MM-DD parses as local midnight without shifting calendar day
  const localMs = parseTimestampMs('2026-11-20');
  const d = new Date(localMs);
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 10); // November is 0-indexed 10
  assert.equal(d.getDate(), 20);
});

test('sortByDateOrder puts newest first by default and supports oldest first without mutating input', () => {
  const input = [
    { id: 'mid', createdAt: '2026-11-19T10:00:00.000Z' },
    { id: 'old', createdAt: '2026-11-18T08:00:00.000Z' },
    { id: 'new', createdAt: '2026-11-20T14:30:00.000Z' },
  ];
  const snapshot = input.map((i) => i.id);

  const newest = sortByDateOrder(input, (i) => i.createdAt, 'newest');
  assert.deepEqual(
    newest.map((i) => i.id),
    ['new', 'mid', 'old']
  );

  const oldest = sortByDateOrder(input, (i) => i.createdAt, 'oldest');
  assert.deepEqual(
    oldest.map((i) => i.id),
    ['old', 'mid', 'new']
  );

  // Original array not mutated
  assert.deepEqual(
    input.map((i) => i.id),
    snapshot
  );
});

test('sortDemoBookings and groupDemoBookingsByDate arrange newest first (top-to-bottom) and toggle to oldest first', () => {
  const demos = [
    { id: 'D1', createdAt: '2026-11-18T09:00:00.000Z', preferredDate: '2026-11-20' },
    { id: 'D2', createdAt: '2026-11-19T11:00:00.000Z', preferredDate: '2026-11-25' },
    { id: 'D3', createdAt: '2026-11-20T15:00:00.000Z', preferredDate: '2026-11-25' },
    { id: 'D4', createdAt: '2026-11-20T16:00:00.000Z', preferredDate: '2026-12-10' },
    { id: 'D5', createdAt: '2026-11-17T09:00:00.000Z', preferredDate: '' },
  ];

  // Flat list: newest submission first
  assert.deepEqual(
    sortDemoBookings(demos, 'newest').map((d) => d.id),
    ['D4', 'D3', 'D2', 'D1', 'D5']
  );
  // Flat list: oldest submission first
  assert.deepEqual(
    sortDemoBookings(demos, 'oldest').map((d) => d.id),
    ['D5', 'D1', 'D2', 'D3', 'D4']
  );

  // Grouped schedule: newest date first, Unscheduled at bottom, items inside each date newest-first
  const groupedNewest = groupDemoBookingsByDate(demos, 'newest');
  assert.deepEqual(
    groupedNewest.map(([dateKey]) => dateKey),
    ['2026-12-10', '2026-11-25', '2026-11-20', 'Unscheduled Date']
  );
  assert.deepEqual(
    groupedNewest[1][1].map((d) => d.id),
    ['D3', 'D2']
  );

  // Grouped schedule: oldest date first, items inside oldest-first
  const groupedOldest = groupDemoBookingsByDate(demos, 'oldest');
  assert.deepEqual(
    groupedOldest.map(([dateKey]) => dateKey),
    ['2026-11-20', '2026-11-25', '2026-12-10', 'Unscheduled Date']
  );
  assert.deepEqual(
    groupedOldest[1][1].map((d) => d.id),
    ['D2', 'D3']
  );
});

test('real-time date, calendar date, relative time, and live clock format accurately', () => {
  const iso = '2026-11-20T08:50:00.000Z'; // 2:20 PM IST
  const formattedIst = formatRealTimeDateTime(iso, { timeZone: 'Asia/Kolkata' });
  assert.ok(formattedIst.includes('20'));
  assert.ok(formattedIst.includes('Nov'));
  assert.ok(formattedIst.includes('2026'));
  assert.match(formattedIst.toLowerCase(), /2:20\s*pm/);

  assert.equal(formatRealTimeDateTime(''), '—');

  const calDate = formatCalendarDate('2026-11-20');
  assert.ok(calDate.includes('20'));
  assert.ok(calDate.includes('Nov'));
  assert.ok(calDate.includes('2026'));
  assert.equal(formatCalendarDate('Unscheduled Date'), 'Unscheduled Date');

  const now = Date.parse('2026-11-20T10:00:00.000Z');
  assert.equal(formatRelativeTime('2026-11-20T09:59:40.000Z', now), 'Just now');
  assert.equal(formatRelativeTime('2026-11-20T09:45:00.000Z', now), '15m ago');
  assert.equal(formatRelativeTime('2026-11-20T07:00:00.000Z', now), '3h ago');
  assert.equal(formatRelativeTime('2026-11-19T08:00:00.000Z', now), 'Yesterday');
  assert.equal(formatRelativeTime('2026-11-15T10:00:00.000Z', now), '5d ago');
  assert.equal(formatRelativeTime('2026-11-23T10:00:00.000Z', now), 'In 3d');

  const clock = formatLiveClock(new Date(iso), 'Asia/Kolkata');
  assert.ok(clock.dateText.includes('2026'));
  assert.ok(clock.timeText.length > 0);

  const localInput = getLocalDateInputValue(new Date(2026, 10, 20, 23, 55, 0));
  assert.equal(localInput, '2026-11-20');
});
