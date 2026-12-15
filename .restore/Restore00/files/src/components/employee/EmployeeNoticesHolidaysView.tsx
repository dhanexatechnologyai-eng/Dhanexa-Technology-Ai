import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  Megaphone,
  Pin,
} from 'lucide-react';
import { CompanyHoliday, CompanyNotice } from '../../types/index.ts';
import { formatIstDateLabel, formatIstShortDate, getIstDateKey } from '../../utils/hrLogic.ts';
import { formatMonthKeyLabel } from '../../utils/employeePortalLogic.ts';
import { HrEmptyState, HrErrorState, HrSkeletonCards } from './EmployeeSharedUi.tsx';
import { NoticeAttachmentPreview } from './NoticeAttachmentPreview.tsx';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

interface EmployeeNoticesHolidaysViewProps {
  notices: CompanyNotice[];
  readNoticeIds: Set<string>;
  holidays: CompanyHoliday[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onMarkNoticeRead: (noticeId: string) => Promise<void>;
  onNotify?: (
    title: string,
    variant?: 'success' | 'error' | 'info',
    description?: string
  ) => void;
}

export const EmployeeNoticesHolidaysView: React.FC<EmployeeNoticesHolidaysViewProps> = ({
  notices,
  readNoticeIds,
  holidays,
  loading,
  error,
  onRetry,
  onMarkNoticeRead,
  onNotify,
}) => {
  const [tab, setTab] = useState<'notices' | 'holidays'>('notices');
  const [noticeFilter, setNoticeFilter] = useState<'all' | 'unread'>('all');
  const [markingId, setMarkingId] = useState<string | null>(null);
  const todayIst = getIstDateKey();

  const unreadCount = useMemo(
    () => notices.filter((n) => !readNoticeIds.has(n.id)).length,
    [notices, readNoticeIds]
  );

  const visibleNotices = useMemo(() => {
    if (noticeFilter === 'unread') {
      return notices.filter((n) => !readNoticeIds.has(n.id));
    }
    return notices;
  }, [notices, noticeFilter, readNoticeIds]);

  const groupedHolidays = useMemo(() => {
    const groups = new Map<string, CompanyHoliday[]>();
    const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));
    for (const h of sorted) {
      const mKey = h.date.slice(0, 7);
      const list = groups.get(mKey) || [];
      list.push(h);
      groups.set(mKey, list);
    }
    return Array.from(groups.entries());
  }, [holidays]);

  const handleAck = async (noticeId: string) => {
    setMarkingId(noticeId);
    try {
      await onMarkNoticeRead(noticeId);
    } finally {
      setMarkingId(null);
    }
  };

  if (loading) return <HrSkeletonCards count={3} />;
  if (error) return <HrErrorState message={error} onRetry={onRetry} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Notices &amp; Holidays
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Official HR announcements, policy updates, and the company holiday calendar.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'notices' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Notices {unreadCount > 0 ? `(${unreadCount} new)` : `(${notices.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('holidays')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'holidays' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Holidays ({holidays.length})
          </button>
        </div>
      </div>

      {tab === 'notices' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex gap-1.5">
              <button
                type="button"
                onClick={() => setNoticeFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  noticeFilter === 'all'
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                All ({notices.length})
              </button>
              <button
                type="button"
                onClick={() => setNoticeFilter('unread')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  noticeFilter === 'unread'
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>
          </div>

          {visibleNotices.length === 0 ? (
            <HrEmptyState
              icon={Megaphone}
              title={
                noticeFilter === 'unread'
                  ? 'All caught up!'
                  : 'No company notices posted yet'
              }
              hint={
                noticeFilter === 'unread'
                  ? 'You have read all company announcements.'
                  : 'HR announcements, office schedule updates, and policy notices will appear here.'
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleNotices.map((notice) => {
                const isRead = readNoticeIds.has(notice.id);
                const priorityTone =
                  notice.priority === 'urgent'
                    ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
                    : notice.priority === 'important'
                    ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
                    : 'text-blue-400 border-blue-500/35 bg-blue-500/10';

                return (
                  <article
                    key={notice.id}
                    className={`rounded-2xl bg-slate-900 border p-5 space-y-3 ${
                      !isRead ? 'border-blue-500/45' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!isRead && (
                            <span
                              className="w-2 h-2 rounded-full bg-blue-400 shrink-0"
                              title="Unread notice"
                            />
                          )}
                          {notice.pinned && (
                            <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${priorityTone}`}
                          >
                            {notice.category}
                          </span>
                          {notice.priority !== 'normal' && (
                            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                              {notice.priority}
                            </span>
                          )}
                        </div>
                        <h2 className="text-base font-extrabold text-white leading-snug">
                          {notice.title}
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          Posted {formatIstShortDate((notice.publishedAt || notice.createdAt).slice(0, 10))}
                          {notice.createdByName ? ` · by ${notice.createdByName}` : ''}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {isRead ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <CheckCheck className="w-4 h-4" />
                            <span>Read</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={markingId === notice.id}
                            onClick={() => handleAck(notice.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{markingId === notice.id ? 'Saving...' : 'Mark as Read'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {notice.body ? (
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {notice.body}
                      </p>
                    ) : null}

                    <NoticeAttachmentPreview notice={notice} onNotify={onNotify} />
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : holidays.length === 0 ? (
        <HrEmptyState
          icon={CalendarDays}
          title="No company holidays added yet"
          hint="HR can publish the annual holiday list from the Admin HR Notices & Holidays panel."
        />
      ) : (
        <div className="space-y-5">
          {groupedHolidays.map(([monthKey, monthHolidays]) => (
            <ResponsiveTableWrapper
              key={monthKey}
              ariaLabel={`${formatMonthKeyLabel(monthKey)} holiday schedule`}
              className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
              header={
                <div className="px-5 py-3 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    {formatMonthKeyLabel(monthKey)}
                  </h2>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {monthHolidays.length} {monthHolidays.length === 1 ? 'holiday' : 'holidays'}
                  </span>
                </div>
              }
            >
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-5 py-2.5 whitespace-nowrap">Holiday</th>
                    <th className="px-5 py-2.5 whitespace-nowrap">Date</th>
                    <th className="px-5 py-2.5 text-right whitespace-nowrap">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {monthHolidays.map((h) => {
                    const isPast = h.date < todayIst;
                    const isToday = h.date === todayIst;
                    return (
                      <tr
                        key={h.id}
                        className={`hover:bg-slate-800/30 ${isPast ? 'opacity-70' : ''}`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-white">{h.name}</span>
                            {isToday && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
                                <Bell className="w-3 h-3" /> Today
                              </span>
                            )}
                          </div>
                          {h.description ? (
                            <p className="text-xs text-slate-400 mt-0.5">{h.description}</p>
                          ) : null}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-300 tabular-nums whitespace-nowrap">
                          {formatIstDateLabel(h.date)}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-300">
                            {h.type}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ResponsiveTableWrapper>
          ))}
        </div>
      )}
    </div>
  );
};
