import React, { useState } from 'react';
import {
  GraduationCap,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Download,
  ShieldCheck,
  Calendar,
  Layers,
  ArrowRight,
  MessageSquare
} from 'lucide-react';
import { INITIAL_STUDENTS } from '../data/mockErpData.ts';
import { StudentAttendanceRecord } from '../types/index.ts';
import { calculateAttendanceSummary } from '../utils/erpCalculations.ts';
import { getLocalDateInputValue } from '../utils/dateTimeSort.ts';
import { sanitizeCsvCell } from '../utils/securityUtils.ts';

interface ErpInteractiveDemoProps {
  onRequestDemo: () => void;
  onOpenBackendDemo?: () => void;
  onOpenSimulator?: () => void;
}

export const ErpInteractiveDemo: React.FC<ErpInteractiveDemoProps> = ({
  onRequestDemo,
}) => {
  const [students] = useState<StudentAttendanceRecord[]>(INITIAL_STUDENTS);
  const summary = calculateAttendanceSummary(students, 75);

  const handleExportCsv = () => {
    const headers = 'Roll No,Student Name,Department,Semester,Status,Check-In Time,Method,Cumulative Attendance,Parent Name,Parent Phone\n';
    const rows = students
      .map((s) =>
        [
          s.rollNo,
          s.name,
          s.department,
          s.semester,
          s.status.toUpperCase(),
          s.checkInTime,
          s.method,
          `${s.attendanceRate}%`,
          s.parentName,
          s.parentPhone,
        ]
          .map((cell) => sanitizeCsvCell(cell))
          .join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Dhanexa_College_ERP_Attendance_${getLocalDateInputValue()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section id="erp-demo" className="py-20 bg-slate-950 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2">
              <GraduationCap className="w-4 h-4" />
              <span>Flagship Campus Solution</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>100% Proxy Elimination</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Interactive College ERP &amp; Attendance Architecture
            </h2>
            <p className="mt-3 text-slate-300 text-base leading-relaxed">
              Explore how Dhanexa ERP streamlines campus attendance, detects low-attendance students before exams, and notifies parents via automated WhatsApp alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              title="Download CSV attendance sheet"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={onRequestDemo}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition-all shadow-md shadow-emerald-500/20 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Full Campus Demo</span>
            </button>
          </div>
        </div>

        {/* Live Attendance Macro Metrics Bar */}
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="text-xs text-slate-400">Enrolled Students</div>
            <div className="text-2xl font-bold text-white mt-1">{summary.total}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Across 5 Departments</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-emerald-900/30">
            <div className="text-xs text-emerald-400 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Present</span>
            </div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{summary.presentCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Biometric &amp; RFID verified</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-rose-900/30">
            <div className="text-xs text-rose-400 flex items-center gap-1">
              <XCircle className="w-3.5 h-3.5" />
              <span>Absent</span>
            </div>
            <div className="text-2xl font-bold text-rose-400 mt-1">{summary.absentCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Trigger parent alerts</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-amber-900/30">
            <div className="text-xs text-amber-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Late Entry</span>
            </div>
            <div className="text-2xl font-bold text-amber-400 mt-1">{summary.lateCount}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">After 09:15 AM cut-off</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
            <div className="text-xs text-slate-400">Overall Rate</div>
            <div className="text-2xl font-bold text-white mt-1">{summary.presentPercentage}%</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Campus Average Today</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-rose-900/40 bg-rose-950/10">
            <div className="text-xs text-rose-300 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>&lt; 75% Critical</span>
            </div>
            <div className="text-2xl font-bold text-rose-400 mt-1">{summary.belowThresholdCount}</div>
            <div className="text-[11px] text-rose-300 mt-0.5">Debarment warning zone</div>
          </div>
        </div>

        {/* Executive ERP Architecture Showcase */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Showcase */}
          <div className="lg:col-span-8 overflow-hidden rounded-2xl bg-slate-950 border border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Enterprise Academic Attendance Control</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-white">
                Battle-Tested Architecture for Higher Education Institutions
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                Replaces proxy-vulnerable paper registers with sub-second biometric and facial turnstiles, synchronized with automated WhatsApp alerts to parents and real-time AICTE debarment tracking.
              </p>
            </div>

            {/* Core Architecture Capabilities Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-emerald-500/40 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center font-bold mb-3 border border-emerald-500/20">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">Biometric &amp; Face AI Anti-Proxy</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Sub-second (0.3s) facial recognition turnstiles and RFID card readers eliminate proxy punching with dual geo-fence verification.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-rose-500/40 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center font-bold mb-3 border border-rose-500/20">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">AICTE &amp; UGC 75% Debarment Guard</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Continuous live calculation automatically flags students below 75% attendance weeks prior to semester examinations, preventing legal grievances.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-indigo-500/40 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center font-bold mb-3 border border-indigo-500/20">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">Multilingual Parent WhatsApp Gateway</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Instant real-time alerts in Odia, Hindi, and English dispatch directly to guardians upon absenteeism or late check-in.
                </p>
              </div>

              <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-amber-500/40 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold mb-3 border border-amber-500/20">
                  <Layers className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">Multi-Role Autonomous Governance</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Role-tailored dashboards for Principals, HODs, Faculty, Exam Controllers, and Accounts teams with end-to-end audit trails.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Implementation & Consultation Card */}
          <div className="lg:col-span-4 space-y-6">
            <div className="p-6 sm:p-7 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 shadow-xl">
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>AICTE &amp; UGC 75% Rule Compliance</span>
              </h4>
              <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
                Autonomous colleges across Odisha use Dhanexa ERP to automatically calculate eligibility lists before semester exams, preventing last-minute student grievances and administrative delays.
              </p>
              <ul className="mt-4 space-y-2 text-xs text-slate-400">
                <li className="flex items-center gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>On-premise or encrypted cloud deployment</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Hardware biometric turnstiles integration</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Full campus rollout within 14 business days</span>
                </li>
              </ul>

              <button
                onClick={onRequestDemo}
                className="mt-6 w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Request Campus Implementation Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
