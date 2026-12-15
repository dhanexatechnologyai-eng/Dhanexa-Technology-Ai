import { VisitorDailyRecord } from '../types/index.ts';

export const VISITOR_SESSION_STORAGE_KEY = 'dhanexa_visit_counted_v1';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidVisitorDateKey(value: string): boolean {
  return DATE_KEY_PATTERN.test(value);
}

export function getVisitorDateKey(date: Date = new Date()): string {
  // Use Asia/Kolkata (IST) YYYY-MM-DD for consistent daily rollovers across Dhanexa
  const istMs = date.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftVisitorDateKey(dateKey: string, deltaDays: number): string {
  if (!isValidVisitorDateKey(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shouldRecordWebsiteVisit(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  pathname = '/'
): boolean {
  // Only count public website visits (skip /admin and /employee internal portals)
  if (pathname.startsWith('/admin') || pathname.startsWith('/employee')) {
    return false;
  }
  if (!storage) return true;
  try {
    return storage.getItem(VISITOR_SESSION_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

export function markWebsiteVisitRecorded(
  storage: Pick<Storage, 'setItem'> | null | undefined
): void {
  if (!storage) return;
  try {
    storage.setItem(VISITOR_SESSION_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }
}

export function normalizeVisitorDailyRows(
  rows: VisitorDailyRecord[]
): VisitorDailyRecord[] {
  return rows
    .filter((row) => isValidVisitorDateKey(row.date) && typeof row.count === 'number' && row.count >= 0)
    .map((row) => ({
      date: row.date,
      count: Math.max(0, Math.floor(row.count)),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getTodayVisitorCount(
  rows: VisitorDailyRecord[],
  todayDateKey: string
): number {
  const match = rows.find((row) => row.date === todayDateKey);
  return match ? Math.max(0, Math.floor(match.count)) : 0;
}

export function summarizeVisitorHistory(
  rows: VisitorDailyRecord[],
  todayDateKey: string
): { last7Days: number; last30Days: number } {
  const min7Key = shiftVisitorDateKey(todayDateKey, -6);
  const min30Key = shiftVisitorDateKey(todayDateKey, -29);
  let last7Days = 0;
  let last30Days = 0;
  for (const row of rows) {
    if (row.date <= todayDateKey && row.date >= min30Key) {
      last30Days += Math.max(0, Math.floor(row.count));
      if (row.date >= min7Key) {
        last7Days += Math.max(0, Math.floor(row.count));
      }
    }
  }
  return { last7Days, last30Days };
}

export function formatVisitorDateLabel(dateKey: string): string {
  if (!isValidVisitorDateKey(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
