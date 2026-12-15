import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase.ts';
import { VisitorDailyRecord, VisitorStatsSnapshot } from '../types/index.ts';
import {
  getTodayVisitorCount,
  getVisitorDateKey,
  markWebsiteVisitRecorded,
  normalizeVisitorDailyRows,
  shouldRecordWebsiteVisit,
} from '../utils/visitorLogic.ts';

let inMemoryVisitRecorded = false;

/**
 * Increments visitors_daily/{YYYY-MM-DD} and stats/total by 1 using Firestore increment(1).
 * Runs at most once per browser session (guarded by sessionStorage + in-memory flag) and stores zero personal data.
 */
export async function recordWebsiteVisitOncePerSession(): Promise<boolean> {
  if (typeof window === 'undefined' || inMemoryVisitRecorded) {
    return false;
  }

  const pathname = window.location.pathname || '/';
  if (!shouldRecordWebsiteVisit(window.sessionStorage, pathname)) {
    inMemoryVisitRecorded = true;
    return false;
  }

  inMemoryVisitRecorded = true;
  markWebsiteVisitRecorded(window.sessionStorage);

  const dateKey = getVisitorDateKey();

  try {
    await Promise.all([
      setDoc(
        doc(db, 'visitors_daily', dateKey),
        {
          date: dateKey,
          count: increment(1),
        },
        { merge: true }
      ),
      setDoc(
        doc(db, 'stats', 'total'),
        {
          count: increment(1),
        },
        { merge: true }
      ),
    ]);
    return true;
  } catch (err) {
    // Allow retry later in session if offline/transient failure occurs
    inMemoryVisitRecorded = false;
    try {
      window.sessionStorage.removeItem('dhanexa_visit_counted_v1');
    } catch {
      // ignore
    }
    console.warn('Visitor count update skipped:', err);
    return false;
  }
}

export async function fetchVisitorStatsOnce(): Promise<VisitorStatsSnapshot> {
  const todayKey = getVisitorDateKey();
  const [totalSnap, dailySnap] = await Promise.all([
    getDoc(doc(db, 'stats', 'total')),
    getDocs(query(collection(db, 'visitors_daily'), orderBy('date', 'desc'), limit(90))),
  ]);

  const daily = normalizeVisitorDailyRows(
    dailySnap.docs.map((d) => {
      const data = d.data() as Partial<VisitorDailyRecord>;
      return {
        date: typeof data.date === 'string' ? data.date : d.id,
        count: typeof data.count === 'number' ? data.count : 0,
      };
    })
  );

  const rawTotal = totalSnap.exists() ? (totalSnap.data() as { count?: unknown }).count : 0;
  const totalVisitors =
    typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? Math.max(0, Math.floor(rawTotal)) : 0;

  return {
    todayDateKey: todayKey,
    todayVisitors: getTodayVisitorCount(daily, todayKey),
    totalVisitors,
    daily,
  };
}

export function subscribeVisitorStats(
  onData: (snapshot: VisitorStatsSnapshot) => void,
  onError?: (err: Error) => void
): () => void {
  let latestTotal = 0;
  let latestDaily: VisitorDailyRecord[] = [];

  const emit = () => {
    const todayKey = getVisitorDateKey();
    onData({
      todayDateKey: todayKey,
      todayVisitors: getTodayVisitorCount(latestDaily, todayKey),
      totalVisitors: latestTotal,
      daily: latestDaily,
    });
  };

  const unsubTotal = onSnapshot(
    doc(db, 'stats', 'total'),
    (snap) => {
      if (!auth.currentUser) return;
      const raw = snap.exists() ? (snap.data() as { count?: unknown }).count : 0;
      latestTotal =
        typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      emit();
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeVisitorStats (total) error:', err);
      onError?.(err);
    }
  );

  const unsubDaily = onSnapshot(
    query(collection(db, 'visitors_daily'), orderBy('date', 'desc'), limit(90)),
    (snap) => {
      if (!auth.currentUser) return;
      latestDaily = normalizeVisitorDailyRows(
        snap.docs.map((d) => {
          const data = d.data() as Partial<VisitorDailyRecord>;
          return {
            date: typeof data.date === 'string' ? data.date : d.id,
            count: typeof data.count === 'number' ? data.count : 0,
          };
        })
      );
      emit();
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeVisitorStats (daily) error:', err);
      onError?.(err);
    }
  );

  return () => {
    unsubTotal();
    unsubDaily();
  };
}
