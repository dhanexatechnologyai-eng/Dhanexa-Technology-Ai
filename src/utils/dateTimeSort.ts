export type SortOrder = 'newest' | 'oldest';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Safely converts ISO strings, epoch numbers, Date instances, Firestore Timestamps,
 * or YYYY-MM-DD strings into Unix epoch milliseconds. Returns 0 when invalid.
 */
export function parseTimestampMs(value?: unknown): number {
  if (value === null || value === undefined || value === '') return 0;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  if (typeof value === 'object') {
    const maybeObj = value as {
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
    };
    if (typeof maybeObj.toDate === 'function') {
      const d = maybeObj.toDate();
      const ms = d instanceof Date ? d.getTime() : NaN;
      return Number.isFinite(ms) ? ms : 0;
    }
    const secs =
      typeof maybeObj.seconds === 'number'
        ? maybeObj.seconds
        : typeof maybeObj._seconds === 'number'
        ? maybeObj._seconds
        : null;
    if (secs !== null && Number.isFinite(secs)) {
      const nanos = typeof maybeObj.nanoseconds === 'number' ? maybeObj.nanoseconds : 0;
      return secs * 1000 + Math.floor(nanos / 1_000_000);
    }
    return 0;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;

    // Parse calendar-only YYYY-MM-DD as local midnight to avoid UTC off-by-one-day shifts
    const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      const localDate = new Date(year, month - 1, day, 0, 0, 0, 0);
      const ms = localDate.getTime();
      return Number.isFinite(ms) ? ms : 0;
    }

    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

/**
 * Pure non-mutating chronological sort.
 * - 'newest': most recent timestamp at the top (descending)
 * - 'oldest': earliest timestamp at the top (ascending)
 */
export function sortByDateOrder<T>(
  items: readonly T[],
  getTimestamp: (item: T) => unknown,
  order: SortOrder = 'newest'
): T[] {
  return items
    .map((item, idx) => ({ item, idx, ms: parseTimestampMs(getTimestamp(item)) }))
    .sort((a, b) => {
      if (a.ms !== b.ms) {
        return order === 'newest' ? b.ms - a.ms : a.ms - b.ms;
      }
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Sorts demo bookings chronologically by createdAt (submission time) first,
 * falling back to preferredDate when timestamps tie.
 */
export function sortDemoBookings<
  T extends { createdAt?: string; preferredDate?: string; preferredTime?: string }
>(items: readonly T[], order: SortOrder = 'newest'): T[] {
  return items
    .map((item, idx) => ({
      item,
      idx,
      createdMs: parseTimestampMs(item.createdAt),
      preferredMs: parseTimestampMs(item.preferredDate),
    }))
    .sort((a, b) => {
      const primaryA = a.createdMs || a.preferredMs;
      const primaryB = b.createdMs || b.preferredMs;
      if (primaryA !== primaryB) {
        return order === 'newest' ? primaryB - primaryA : primaryA - primaryB;
      }
      if (a.preferredMs !== b.preferredMs) {
        return order === 'newest'
          ? b.preferredMs - a.preferredMs
          : a.preferredMs - b.preferredMs;
      }
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Groups demo bookings by preferredDate (or 'Unscheduled Date'), sorting both
 * the date groups and the bookings within each group in the requested order.
 */
export function groupDemoBookingsByDate<
  T extends { createdAt?: string; preferredDate?: string }
>(items: readonly T[], order: SortOrder = 'newest'): Array<[string, T[]]> {
  const map = new Map<string, T[]>();

  for (const item of items) {
    const key =
      item.preferredDate && item.preferredDate.trim().length > 0
        ? item.preferredDate.trim()
        : 'Unscheduled Date';
    const list = map.get(key) || [];
    list.push(item);
    map.set(key, list);
  }

  const entries: Array<[string, T[]]> = Array.from(map.entries()).map(([key, list]) => [
    key,
    sortByDateOrder(list, (d) => d.createdAt || d.preferredDate, order),
  ]);

  entries.sort(([keyA, listA], [keyB, listB]) => {
    const isUnscheduledA = keyA === 'Unscheduled Date';
    const isUnscheduledB = keyB === 'Unscheduled Date';
    if (isUnscheduledA && !isUnscheduledB) return 1;
    if (!isUnscheduledA && isUnscheduledB) return -1;

    const msA = parseTimestampMs(keyA) || parseTimestampMs(listA[0]?.createdAt);
    const msB = parseTimestampMs(keyB) || parseTimestampMs(listB[0]?.createdAt);
    if (msA !== msB) {
      return order === 'newest' ? msB - msA : msA - msB;
    }
    return order === 'newest' ? keyB.localeCompare(keyA) : keyA.localeCompare(keyB);
  });

  return entries;
}

/**
 * Formats a timestamp into a clean human-readable real-time date + 12h time string,
 * e.g. "20 Nov 2026, 02:20 PM".
 */
export function formatRealTimeDateTime(
  value?: unknown,
  options?: { timeZone?: string; includeSeconds?: boolean }
): string {
  const ms = parseTimestampMs(value);
  if (!ms) return '—';
  const date = new Date(ms);

  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...(options?.includeSeconds ? { second: '2-digit' } : {}),
      hour12: true,
      ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Formats a calendar date string (e.g. "2026-11-20") or ISO timestamp as a readable date
 * without UTC off-by-one-day shifts, e.g. "Fri, 20 Nov 2026".
 */
export function formatCalendarDate(
  value?: unknown,
  options?: { includeWeekday?: boolean; timeZone?: string }
): string {
  if (typeof value === 'string' && value.trim() === 'Unscheduled Date') {
    return 'Unscheduled Date';
  }
  const ms = parseTimestampMs(value);
  if (!ms) return typeof value === 'string' && value.trim() ? value.trim() : '—';
  const date = new Date(ms);

  try {
    return new Intl.DateTimeFormat('en-IN', {
      ...(options?.includeWeekday !== false ? { weekday: 'short' } : {}),
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      ...(options?.timeZone ? { timeZone: options.timeZone } : {}),
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

/**
 * Computes a concise real-time relative timestamp ("Just now", "5m ago", "2h ago", "3d ago", "In 2d").
 */
export function formatRelativeTime(value?: unknown, nowMs: number = Date.now()): string {
  const ms = parseTimestampMs(value);
  if (!ms) return '';

  const diffMs = nowMs - ms;
  const absSec = Math.floor(Math.abs(diffMs) / 1000);

  if (absSec < 45) return 'Just now';

  const mins = Math.floor(absSec / 60);
  if (mins < 60) return diffMs >= 0 ? `${mins}m ago` : `In ${mins}m`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return diffMs >= 0 ? `${hours}h ago` : `In ${hours}h`;

  const days = Math.floor(hours / 24);
  if (days === 1) return diffMs >= 0 ? 'Yesterday' : 'Tomorrow';
  if (days < 30) return diffMs >= 0 ? `${days}d ago` : `In ${days}d`;

  const months = Math.floor(days / 30);
  if (months < 12) return diffMs >= 0 ? `${months}mo ago` : `In ${months}mo`;

  const years = Math.floor(days / 365);
  return diffMs >= 0 ? `${years}y ago` : `In ${years}y`;
}

/**
 * Formats a Date into live header clock segments (date, ticking time, short timezone label).
 */
export function formatLiveClock(
  date: Date = new Date(),
  timeZone?: string
): { dateText: string; timeText: string; zoneLabel: string } {
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date();
  const tzOpt = timeZone ? { timeZone } : {};

  try {
    const dateText = new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      ...tzOpt,
    }).format(safeDate);

    const timeText = new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      ...tzOpt,
    }).format(safeDate);

    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZoneName: 'short',
      ...tzOpt,
    }).formatToParts(safeDate);
    const zoneLabel = parts.find((p) => p.type === 'timeZoneName')?.value || '';

    return { dateText, timeText, zoneLabel };
  } catch {
    return {
      dateText: safeDate.toDateString(),
      timeText: safeDate.toLocaleTimeString(),
      zoneLabel: '',
    };
  }
}

/**
 * Returns YYYY-MM-DD in local calendar time (avoids UTC day-shift bugs on HTML date inputs and CSV filenames).
 */
export function getLocalDateInputValue(date: Date = new Date()): string {
  const safe = Number.isFinite(date.getTime()) ? date : new Date();
  const year = safe.getFullYear();
  const month = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
