import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Calendar,
  Eye,
  FileSpreadsheet,
  HeartHandshake,
  Inbox,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ActivityLogEntry,
  DataPrivacyRequest,
  EnquirySubmission,
  PartnerSubmission,
  ServiceDetail,
  UserProfile,
  VisitorStatsSnapshot,
} from '../../types/index.ts';
import {
  computeDashboardMetrics,
  computeLeadsByService,
  computeLeadsByStatus,
  computeMonthlyTrends,
  formatAdminRoleLabel,
} from '../../utils/adminLogic.ts';
import { summarizeUserDirectoryCounts } from '../../utils/adminUserPrivacyLogic.ts';
import {
  SortOrder,
  formatRealTimeDateTime,
  formatRelativeTime,
  sortByDateOrder,
} from '../../utils/dateTimeSort.ts';
import { SortOrderToggle, useRealTimeTick } from '../SortOrderToggle.tsx';

interface AdminDashboardViewProps {
  leads: EnquirySubmission[];
  partners: PartnerSubmission[];
  users: UserProfile[];
  privacyRequests?: DataPrivacyRequest[];
  visitorStats: VisitorStatsSnapshot;
  services: ServiceDetail[];
  logs: ActivityLogEntry[];
  onNavigateModule: (moduleId: any) => void;
}

interface KpiEdgeTheme {
  cornerBracket: string;
  topEdgeGradient: string;
  glowHalo: string;
  hoverRing: string;
  iconShell: string;
  iconColor: string;
  arrowColor: string;
}

const KPI_EDGE_THEMES: Record<'emerald' | 'amber' | 'indigo' | 'cyan' | 'rose' | 'purple', KpiEdgeTheme> = {
  emerald: {
    cornerBracket: 'border-emerald-500/55 group-hover:border-emerald-400',
    topEdgeGradient: 'from-transparent via-emerald-400 to-transparent',
    glowHalo: 'from-emerald-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-emerald-500/45',
    iconShell: 'border-emerald-500/30 group-hover:border-emerald-400/65 bg-emerald-500/10',
    iconColor: 'text-emerald-400',
    arrowColor: 'text-emerald-400',
  },
  amber: {
    cornerBracket: 'border-amber-500/55 group-hover:border-amber-400',
    topEdgeGradient: 'from-transparent via-amber-400 to-transparent',
    glowHalo: 'from-amber-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-amber-500/45',
    iconShell: 'border-amber-500/30 group-hover:border-amber-400/65 bg-amber-500/10',
    iconColor: 'text-amber-400',
    arrowColor: 'text-amber-400',
  },
  indigo: {
    cornerBracket: 'border-indigo-500/55 group-hover:border-indigo-400',
    topEdgeGradient: 'from-transparent via-indigo-400 to-transparent',
    glowHalo: 'from-indigo-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-indigo-500/45',
    iconShell: 'border-indigo-500/30 group-hover:border-indigo-400/65 bg-indigo-500/10',
    iconColor: 'text-indigo-400',
    arrowColor: 'text-indigo-400',
  },
  cyan: {
    cornerBracket: 'border-cyan-500/55 group-hover:border-cyan-400',
    topEdgeGradient: 'from-transparent via-cyan-400 to-transparent',
    glowHalo: 'from-cyan-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-cyan-500/45',
    iconShell: 'border-cyan-500/30 group-hover:border-cyan-400/65 bg-cyan-500/10',
    iconColor: 'text-cyan-400',
    arrowColor: 'text-cyan-400',
  },
  rose: {
    cornerBracket: 'border-rose-500/55 group-hover:border-rose-400',
    topEdgeGradient: 'from-transparent via-rose-400 to-transparent',
    glowHalo: 'from-rose-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-rose-500/45',
    iconShell: 'border-rose-500/30 group-hover:border-rose-400/65 bg-rose-500/10',
    iconColor: 'text-rose-400',
    arrowColor: 'text-rose-400',
  },
  purple: {
    cornerBracket: 'border-purple-500/55 group-hover:border-purple-400',
    topEdgeGradient: 'from-transparent via-purple-400 to-transparent',
    glowHalo: 'from-purple-500/[0.08] via-transparent to-transparent',
    hoverRing: 'hover:border-purple-500/45',
    iconShell: 'border-purple-500/30 group-hover:border-purple-400/65 bg-purple-500/10',
    iconColor: 'text-purple-400',
    arrowColor: 'text-purple-400',
  },
};

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  leads,
  partners,
  users,
  privacyRequests = [],
  visitorStats,
  services,
  logs,
  onNavigateModule,
}) => {
  const [activitySortOrder, setActivitySortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);
  const sortedLogs = useMemo(
    () => sortByDateOrder(logs, (l) => l.createdAt, activitySortOrder),
    [logs, activitySortOrder]
  );

  const metrics = computeDashboardMetrics(leads, partners, users);
  const userSummary = useMemo(
    () => summarizeUserDirectoryCounts(users, privacyRequests),
    [users, privacyRequests]
  );
  const byStatus = computeLeadsByStatus(leads);
  const byService = computeLeadsByService(leads, services);
  const trends = computeMonthlyTrends(leads, partners, 6);

  const maxTrendValue = Math.max(
    1,
    ...trends.map((t) => Math.max(t.leads, t.partners, t.demos))
  );

  const kpis: Array<{
    label: string;
    value: number;
    sub: string;
    icon: typeof Inbox;
    themeKey: keyof typeof KPI_EDGE_THEMES;
    module: string;
  }> = [
    {
      label: 'Total Leads',
      value: metrics.totalLeads,
      sub: `${metrics.newLeads} new awaiting contact`,
      icon: Inbox,
      themeKey: 'emerald',
      module: 'leads',
    },
    {
      label: 'New Leads',
      value: metrics.newLeads,
      sub: `${metrics.conversionRate}% closed rate`,
      icon: TrendingUp,
      themeKey: 'amber',
      module: 'leads',
    },
    {
      label: 'Demo Requests',
      value: metrics.demoRequests,
      sub: 'Scheduled & pending bookings',
      icon: Calendar,
      themeKey: 'indigo',
      module: 'demos',
    },
    {
      label: 'Partner Applications',
      value: metrics.partnerApplications,
      sub: 'Colleges, distributors & AI',
      icon: HeartHandshake,
      themeKey: 'cyan',
      module: 'partners',
    },
    {
      label: 'Portal Users',
      value: metrics.totalUsers,
      sub:
        userSummary.openPrivacyRequests > 0
          ? `${metrics.activeUsers} active · ${userSummary.openPrivacyRequests} DPDP/erasure open`
          : userSummary.selfDeletedCount > 0
            ? `${metrics.activeUsers} active · ${userSummary.selfDeletedCount} self-deleted`
            : `${metrics.activeUsers} active accounts`,
      icon: Users,
      themeKey: 'rose',
      module: 'users',
    },
    {
      label: 'Website Visitors',
      value: visitorStats.totalVisitors,
      sub: `${visitorStats.todayVisitors} today`,
      icon: Eye,
      themeKey: 'purple',
      module: 'visitors',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
        data-testid="admin-kpi-grid"
      >
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          const edge = KPI_EDGE_THEMES[kpi.themeKey];
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateModule(kpi.module)}
              className={`relative overflow-hidden text-left p-5 rounded-2xl bg-slate-900 border border-slate-800/80 ${edge.hoverRing} ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_22px_-10px_rgba(15,23,42,0.16)] hover:shadow-[0_18px_36px_-14px_rgba(15,23,42,0.28)] hover:-translate-y-1 transition-all duration-200 cursor-pointer group`}
            >
              {/* Precision Top Accent Edge Hairline */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-7 top-0 h-[2px] bg-gradient-to-r ${edge.topEdgeGradient} opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300`}
              />

              {/* Subtle Corner Ambient Hover Sheen */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-bl ${edge.glowHalo} opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
              />

              {/* Architectural 4-Corner Edge Brackets */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 ${edge.cornerBracket} transition-colors duration-200`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 ${edge.cornerBracket} transition-colors duration-200`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 ${edge.cornerBracket} opacity-55 group-hover:opacity-100 transition-all duration-200`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 ${edge.cornerBracket} opacity-55 group-hover:opacity-100 transition-all duration-200`}
              />

              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-slate-400 group-hover:text-slate-200 transition-colors">
                    {kpi.label}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-xl border ${edge.iconShell} flex items-center justify-center shadow-xs transition-all duration-200 group-hover:scale-105`}
                  >
                    <Icon className={`w-4 h-4 ${edge.iconColor}`} />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline justify-between">
                  <div className="text-2xl sm:text-[26px] font-extrabold text-white font-mono tabular-nums tracking-tight">
                    {kpi.value}
                  </div>
                  <ArrowUpRight
                    className={`w-4 h-4 ${edge.arrowColor} opacity-0 -translate-x-1 translate-y-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 transition-all duration-200`}
                  />
                </div>

                <div className="mt-1 text-xs text-slate-400">{kpi.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trend Bar Chart */}
        <div className="relative overflow-hidden p-5 rounded-2xl bg-slate-900 border border-slate-800/80 hover:border-emerald-500/40 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_22px_-10px_rgba(15,23,42,0.16)] transition-all duration-200 group">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-75 group-hover:inset-x-4 group-hover:opacity-100 transition-all duration-300"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/45 group-hover:border-emerald-400 transition-colors duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/45 group-hover:border-emerald-400 transition-colors duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/45 group-hover:border-emerald-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/45 group-hover:border-emerald-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
          />

          <div className="relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-white">6-Month Acquisition Trend</h3>
                <p className="text-xs text-slate-400">
                  Leads, live demos, and partner submissions
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Leads
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" /> Partners
                </span>
              </div>
            </div>

            <div className="h-48 flex items-end gap-3 pt-4 border-b border-slate-800 pb-2">
              {trends.map((point) => {
                const leadHeight = Math.max(6, Math.round((point.leads / maxTrendValue) * 140));
                const partnerHeight = Math.max(4, Math.round((point.partners / maxTrendValue) * 140));
                return (
                  <div key={point.monthKey} className="flex-1 flex flex-col items-center gap-1.5">
                    <div className="w-full flex items-end justify-center gap-1.5 h-36">
                      <div
                        className="w-4 sm:w-5 rounded-t bg-emerald-500/85 transition-all"
                        style={{ height: `${point.leads === 0 ? 4 : leadHeight}px` }}
                        title={`${point.label}: ${point.leads} leads (${point.demos} demos)`}
                      />
                      <div
                        className="w-4 sm:w-5 rounded-t bg-indigo-500/85 transition-all"
                        style={{ height: `${point.partners === 0 ? 4 : partnerHeight}px` }}
                        title={`${point.label}: ${point.partners} partners`}
                      />
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {point.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Leads by Status & Service */}
        <div className="relative overflow-hidden p-5 rounded-2xl bg-slate-900 border border-slate-800/80 hover:border-indigo-500/40 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_22px_-10px_rgba(15,23,42,0.16)] transition-all duration-200 group">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-indigo-400 to-transparent opacity-75 group-hover:inset-x-4 group-hover:opacity-100 transition-all duration-300"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 border-indigo-500/45 group-hover:border-indigo-400 transition-colors duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 border-indigo-500/45 group-hover:border-indigo-400 transition-colors duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 border-indigo-500/45 group-hover:border-indigo-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 border-indigo-500/45 group-hover:border-indigo-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
          />

          <div className="relative z-10 space-y-5">
            <div>
              <h3 className="text-sm font-bold text-white">Leads by Pipeline Status</h3>
              <div className="mt-3 space-y-2.5">
                {byStatus.map((row) => (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">{row.label}</span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {row.count} ({row.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${row.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Top Services by Lead Volume
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigateModule('reports')}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Full Reports</span>
                </button>
              </div>
              {byService.length === 0 ? (
                <p className="text-xs text-slate-500">No service leads recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {byService.slice(0, 4).map((svc) => (
                    <div
                      key={svc.key}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-300 truncate pr-2">{svc.label}</span>
                      <span className="font-mono tabular-nums text-emerald-400 font-semibold shrink-0">
                        {svc.count} ({svc.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Admin Activity */}
      <div className="relative overflow-hidden p-5 rounded-2xl bg-slate-900 border border-slate-800/80 hover:border-cyan-500/40 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_22px_-10px_rgba(15,23,42,0.16)] transition-all duration-200 group">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-75 group-hover:inset-x-4 group-hover:opacity-100 transition-all duration-300"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 border-cyan-500/45 group-hover:border-cyan-400 transition-colors duration-200"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 border-cyan-500/45 group-hover:border-cyan-400 transition-colors duration-200"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 border-cyan-500/45 group-hover:border-cyan-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 border-cyan-500/45 group-hover:border-cyan-400 opacity-50 group-hover:opacity-100 transition-all duration-200"
        />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Recent Admin Activity</h3>
            </div>
            <div className="flex items-center gap-2.5">
              <SortOrderToggle
                value={activitySortOrder}
                onChange={setActivitySortOrder}
                compact
                testIdPrefix="dashboard-activity-sort"
              />
              <button
                type="button"
                onClick={() => onNavigateModule('activity-logs')}
                className="text-xs text-emerald-400 hover:underline cursor-pointer"
              >
                View All Logs
              </button>
            </div>
          </div>

          {sortedLogs.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              No administrative actions recorded yet. Actions like status updates, seeding, and edits are logged here automatically.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {sortedLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="enquiry-hover-zoom rounded-lg px-2.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-white">{log.action}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-300 truncate">
                      {log.targetLabel || log.targetCollection}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px] shrink-0 tabular-nums">
                    <span>
                      {log.actorEmail} ({formatAdminRoleLabel(log.actorRole)})
                    </span>
                    <span>·</span>
                    <span>{formatRealTimeDateTime(log.createdAt)}</span>
                    {formatRelativeTime(log.createdAt, nowMs) && (
                      <span className="text-emerald-400/90 font-sans">
                        ({formatRelativeTime(log.createdAt, nowMs)})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
