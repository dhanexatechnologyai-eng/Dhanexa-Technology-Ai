import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  FileBadge2,
  FileImage,
  FilePenLine,
  FileText,
  IndianRupee,
  Loader2,
  Megaphone,
  Paperclip,
  Pin,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AdminActor } from '../../lib/adminService.ts';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';
import { hrReviewLeaveApplication, toFriendlyHrError } from '../../lib/hrService.ts';
import {
  deleteCompanyHoliday,
  deleteCompanyNotice,
  deleteEmployeeDocumentRecord,
  deleteEmployeePayslip,
  downloadEmployeeDocument,
  reviewAttendanceCorrection,
  reviewProfileUpdateRequest,
  saveCompanyHoliday,
  saveCompanyNotice,
  saveEmployeeDocumentRecord,
  saveEmployeePayslip,
  seedDefaultHolidays2026,
  uploadEmployeeDocumentFileToFirestore,
  uploadNoticeAttachmentToFirestore,
} from '../../lib/employeeExtrasService.ts';
import {
  AttendanceCorrectionRequest,
  COMPANY_HOLIDAY_TYPES,
  CompanyHoliday,
  CompanyHolidayType,
  CompanyNotice,
  CompanyNoticePriority,
  DailyWorkReport,
  EMPLOYEE_DOCUMENT_CATEGORIES,
  EmployeeDocumentCategory,
  EmployeeDocumentRecord,
  EmployeeRecord,
  LeaveApplication,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationRequest,
} from '../../types/index.ts';
import {
  classifyEmployeeDocumentFile,
  classifyNoticeAttachment,
  computePayslipTotals,
  detectEmployeeDocumentKind,
  formatFileSizeBytes,
  formatInrCurrency,
  formatMonthKeyLabel,
  isValidExternalDocumentUrl,
  maskBankAccountNumber,
} from '../../utils/employeePortalLogic.ts';
import { computeActionNeededResignationCount } from '../../utils/resignationWorkflowLogic.ts';
import { formatIstDateLabel, formatIstShortDate, getIstMonthKey } from '../../utils/hrLogic.ts';
import { HrEmptyState, StatusChip } from '../employee/EmployeeSharedUi.tsx';
import { NoticeAttachmentPreview } from '../employee/NoticeAttachmentPreview.tsx';
import { AdminResignationsPanel } from './AdminResignationsPanel.tsx';

/* ==================== 1. UNIFIED HR APPROVAL QUEUE ==================== */

interface AdminHrApprovalsViewProps {
  actor: AdminActor;
  actorDisplayName?: string;
  leaves: LeaveApplication[];
  corrections: AttendanceCorrectionRequest[];
  resignations: ResignationRequest[];
  profileRequests: ProfileUpdateRequest[];
  dailyReports?: DailyWorkReport[];
  onOpenEmployeeProfile?: (employeeUid: string) => void;
  onNotify: (msg: string) => void;
}

export const AdminHrApprovalsView: React.FC<AdminHrApprovalsViewProps> = ({
  actor,
  actorDisplayName,
  leaves,
  corrections,
  resignations,
  profileRequests,
  dailyReports = [],
  onOpenEmployeeProfile,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<
    'corrections' | 'resignations' | 'profile' | 'leaves' | 'daily-reports'
  >('corrections');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pendingCounts = useMemo(
    () => ({
      corrections: corrections.filter((c) => c.status === 'pending').length,
      resignations: computeActionNeededResignationCount(resignations),
      profile: profileRequests.filter((p) => p.status === 'pending').length,
      leaves: leaves.filter((l) => l.status === 'pending').length,
    }),
    [corrections, resignations, profileRequests, leaves]
  );

  const handleReviewCorrection = async (
    req: AttendanceCorrectionRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await reviewAttendanceCorrection(actor, req, decision, notesById[req.id] || '', true);
      onNotify(
        decision === 'approved'
          ? `Approved & updated attendance for ${req.employeeName} (${formatIstShortDate(req.workDate)}).`
          : `Rejected attendance correction for ${req.employeeName}.`
      );
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not process correction request.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewProfile = async (
    req: ProfileUpdateRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await reviewProfileUpdateRequest(actor, req, decision, notesById[req.id] || '');
      onNotify(
        decision === 'approved'
          ? `Approved & applied profile update for ${req.employeeName}.`
          : `Rejected profile update for ${req.employeeName}.`
      );
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not review profile update.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewLeave = async (
    leave: LeaveApplication,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(leave.id);
    setErrorMsg(null);
    try {
      await hrReviewLeaveApplication(actor, leave.id, decision, notesById[leave.id] || '');
      onNotify(`${decision === 'approved' ? 'Approved' : 'Rejected'} leave for ${leave.employeeName}.`);
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not update leave request.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white">HR Approval Queue</h2>
          <p className="text-xs text-slate-400 mt-1">
            Review employee attendance corrections, resignations, profile/bank updates, and pending leaves in one queue.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Segmented Queue Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'corrections', label: 'Attendance Corrections', count: pendingCounts.corrections },
            { id: 'resignations', label: 'Resignations & Exit', count: pendingCounts.resignations },
            { id: 'profile', label: 'Profile / Bank Updates', count: pendingCounts.profile },
            { id: 'leaves', label: 'Pending Leaves', count: pendingCounts.leaves },
            { id: 'daily-reports', label: 'Daily Reports', count: dailyReports.length },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-2 ${
                active
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-800 text-amber-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Attendance Corrections Queue */}
      {subTab === 'corrections' &&
        (corrections.length === 0 ? (
          <HrEmptyState
            icon={ClipboardCheck}
            title="No attendance correction requests"
            hint="When an employee submits a missed punch correction from the Employee Portal, it will appear here for one-click approval."
          />
        ) : (
          <div className="space-y-3">
            {corrections.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{req.employeeName}</span>
                      <span className="text-xs font-mono text-slate-400">ID {req.employeeId}</span>
                      <StatusChip status={req.status} />
                    </div>
                    <p className="text-xs text-slate-300 mt-1 tabular-nums">
                      Date: <strong>{formatIstDateLabel(req.workDate)}</strong> · Requested In:{' '}
                      <strong className="text-emerald-400">{req.requestedPunchIn}</strong>
                      {req.requestedPunchOut ? (
                        <>
                          {' '}
                          · Out:{' '}
                          <strong className="text-blue-400">{req.requestedPunchOut}</strong>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Requested {formatIstShortDate(req.createdAt.slice(0, 10))}
                  </span>
                </div>

                <p className="text-xs text-slate-300 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5">
                  {req.reason}
                </p>

                {req.status === 'pending' ? (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={notesById[req.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional HR review note..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReviewCorrection(req, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Apply</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReviewCorrection(req, 'rejected')}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : req.reviewNote ? (
                  <p className="text-xs text-slate-400">HR note: {req.reviewNote}</p>
                ) : null}
              </div>
            ))}
          </div>
        ))}

      {/* Resignations & Exit Management */}
      {subTab === 'resignations' && (
        <AdminResignationsPanel
          actor={actor}
          actorDisplayName={actorDisplayName || actor.email}
          resignations={resignations}
          onOpenEmployeeProfile={onOpenEmployeeProfile}
          onNotify={onNotify}
        />
      )}

      {/* Profile / Bank Updates Queue */}
      {subTab === 'profile' &&
        (profileRequests.length === 0 ? (
          <HrEmptyState
            icon={UserCheck}
            title="No profile update requests"
            hint="When employees submit phone, address, emergency contact, or salary bank detail updates, approve them here to sync automatically."
          />
        ) : (
          <div className="space-y-3">
            {profileRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{req.employeeName}</span>
                    <span className="text-xs font-mono text-slate-400">ID {req.employeeId}</span>
                    <StatusChip status={req.status} />
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {formatIstShortDate(req.createdAt.slice(0, 10))}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                  {req.phone && (
                    <div>
                      <span className="text-slate-400">Phone:</span>{' '}
                      <strong className="text-white">{req.phone}</strong>
                    </div>
                  )}
                  {req.address && (
                    <div>
                      <span className="text-slate-400">Address:</span>{' '}
                      <strong className="text-white">{req.address}</strong>
                    </div>
                  )}
                  {req.emergencyContactName && (
                    <div>
                      <span className="text-slate-400">Emergency Contact:</span>{' '}
                      <strong className="text-white">
                        {req.emergencyContactName}
                        {req.emergencyContactPhone ? ` (${req.emergencyContactPhone})` : ''}
                      </strong>
                    </div>
                  )}
                  {req.bankAccountHolder && (
                    <div>
                      <span className="text-slate-400">Account Holder:</span>{' '}
                      <strong className="text-white">{req.bankAccountHolder}</strong>
                    </div>
                  )}
                  {req.bankName && (
                    <div>
                      <span className="text-slate-400">Bank:</span>{' '}
                      <strong className="text-white">{req.bankName}</strong>
                    </div>
                  )}
                  {req.bankAccountNumber && (
                    <div>
                      <span className="text-slate-400">Account No.:</span>{' '}
                      <strong className="text-white font-mono">
                        {maskBankAccountNumber(req.bankAccountNumber)}
                      </strong>
                    </div>
                  )}
                  {req.bankIfsc && (
                    <div>
                      <span className="text-slate-400">IFSC:</span>{' '}
                      <strong className="text-white font-mono">{req.bankIfsc}</strong>
                    </div>
                  )}
                  <div className="sm:col-span-2 pt-1 border-t border-slate-800/80 text-slate-300">
                    Note: {req.note}
                  </div>
                </div>

                {req.status === 'pending' && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesById[req.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional HR review note..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReviewProfile(req, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Update Profile</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReviewProfile(req, 'rejected')}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}

      {/* Pending Leaves Quick Queue */}
      {subTab === 'leaves' &&
        (() => {
          const pendingLeaves = leaves.filter((l) => l.status === 'pending');
          if (pendingLeaves.length === 0) {
            return (
              <HrEmptyState
                icon={CheckCircle2}
                title="No pending leave requests"
                hint="All employee leave applications have been reviewed."
              />
            );
          }
          return (
            <div className="space-y-3">
              {pendingLeaves.map((leave) => (
                <div
                  key={leave.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{leave.employeeName}</span>
                      <span className="text-xs font-mono text-slate-400">
                        ID {leave.employeeId}
                      </span>
                      <span className="text-xs font-semibold text-blue-400">
                        {leave.leaveType} Leave ({leave.days} {leave.days === 1 ? 'day' : 'days'})
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {formatIstShortDate(leave.startDate)}
                      {leave.endDate !== leave.startDate
                        ? ` – ${formatIstShortDate(leave.endDate)}`
                        : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{leave.reason}</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesById[leave.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [leave.id]: e.target.value }))
                      }
                      placeholder="Optional HR note..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === leave.id}
                        onClick={() => handleReviewLeave(leave, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === leave.id}
                        onClick={() => handleReviewLeave(leave, 'rejected')}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

      {/* Employee Daily Work Reports */}
      {subTab === 'daily-reports' &&
        (dailyReports.length === 0 ? (
          <HrEmptyState
            icon={FilePenLine}
            title="No daily reports submitted yet"
            hint="Daily work summaries submitted by employees from the Employee Portal Quick Actions sidebar will appear here."
          />
        ) : (
          <div className="space-y-3">
            {dailyReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{rep.employeeName}</span>
                    <span className="text-xs font-mono text-slate-400">ID {rep.employeeId}</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 tabular-nums">
                      {rep.hoursWorked} hrs
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-slate-400 tabular-nums">
                    {formatIstDateLabel(rep.reportDate)}
                  </span>
                </div>
                <p className="text-xs text-slate-200 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 whitespace-pre-line leading-relaxed">
                  {rep.summary}
                </p>
                {(rep.blockers || rep.nextPlan) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {rep.blockers ? (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-amber-200">
                        <span className="font-bold">Blockers:</span> {rep.blockers}
                      </div>
                    ) : null}
                    {rep.nextPlan ? (
                      <div className="rounded-xl bg-blue-500/10 border border-blue-500/25 px-3 py-2 text-blue-200">
                        <span className="font-bold">Next Plan:</span> {rep.nextPlan}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
    </div>
  );
};

/* ==================== 2. PAYSLIPS & DOCUMENTS MANAGER ==================== */

interface AdminHrPayrollDocsViewProps {
  actor: AdminActor;
  employees: EmployeeRecord[];
  payslips: PayslipRecord[];
  documents: EmployeeDocumentRecord[];
  onNotify: (msg: string) => void;
}

export const AdminHrPayrollDocsView: React.FC<AdminHrPayrollDocsViewProps> = ({
  actor,
  employees,
  payslips,
  documents,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'payslips' | 'documents'>('payslips');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Payslip form
  const [empUid, setEmpUid] = useState<string>(employees[0]?.uid || '');
  const [monthKey, setMonthKey] = useState<string>(() => getIstMonthKey());
  const [basicPay, setBasicPay] = useState<string>('25000');
  const [hra, setHra] = useState<string>('8000');
  const [allowances, setAllowances] = useState<string>('2000');
  const [bonus, setBonus] = useState<string>('0');
  const [pfDeduction, setPfDeduction] = useState<string>('1800');
  const [taxDeduction, setTaxDeduction] = useState<string>('0');
  const [otherDeductions, setOtherDeductions] = useState<string>('0');
  const [paymentDate, setPaymentDate] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<string>('Bank Transfer (NEFT)');
  const [notes, setNotes] = useState<string>('');

  // Document form (fast Firestore upload with instant local staging & progress)
  const [docEmpUid, setDocEmpUid] = useState<string>(employees[0]?.uid || '');
  const [docCategory, setDocCategory] = useState<EmployeeDocumentCategory>('Offer Letter');
  const [docTitle, setDocTitle] = useState<string>('');
  const [docFileUrl, setDocFileUrl] = useState<string>('');
  const [docNotes, setDocNotes] = useState<string>('');
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [selectedDocFileMeta, setSelectedDocFileMeta] = useState<{
    kind: 'image' | 'pdf';
    mimeType: string;
    sanitizedName: string;
    previewUrl: string | null;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (selectedDocFileMeta?.previewUrl) {
        URL.revokeObjectURL(selectedDocFileMeta.previewUrl);
      }
    };
  }, [selectedDocFileMeta?.previewUrl]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.uid === empUid) || employees[0] || null,
    [employees, empUid]
  );

  const selectedDocEmployee = useMemo(
    () => employees.find((e) => e.uid === docEmpUid) || employees[0] || null,
    [employees, docEmpUid]
  );

  const liveTotals = useMemo(
    () =>
      computePayslipTotals({
        basicPay: Number(basicPay) || 0,
        hra: Number(hra) || 0,
        allowances: Number(allowances) || 0,
        bonus: Number(bonus) || 0,
        pfDeduction: Number(pfDeduction) || 0,
        taxDeduction: Number(taxDeduction) || 0,
        otherDeductions: Number(otherDeductions) || 0,
      }),
    [basicPay, hra, allowances, bonus, pfDeduction, taxDeduction, otherDeductions]
  );

  const clearSelectedDocFile = () => {
    if (selectedDocFileMeta?.previewUrl) {
      URL.revokeObjectURL(selectedDocFileMeta.previewUrl);
    }
    setSelectedDocFile(null);
    setSelectedDocFileMeta(null);
    setUploadProgress(0);
    if (docFileInputRef.current) {
      docFileInputRef.current.value = '';
    }
  };

  const stageDocumentFile = (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg(null);
    const check = classifyEmployeeDocumentFile(file);
    if (!check.valid) {
      setErrorMsg(check.error);
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      return;
    }

    if (selectedDocFileMeta?.previewUrl) {
      URL.revokeObjectURL(selectedDocFileMeta.previewUrl);
    }

    const previewUrl = check.kind === 'image' ? URL.createObjectURL(file) : null;
    setSelectedDocFile(file);
    setSelectedDocFileMeta({
      kind: check.kind,
      mimeType: check.mimeType,
      sanitizedName: check.sanitizedName,
      previewUrl,
    });
    if (!docTitle.trim() && selectedDocEmployee) {
      setDocTitle(`${docCategory} — ${selectedDocEmployee.fullName}`);
    }
  };

  const handleCreatePayslip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) {
      setErrorMsg('Please select an active employee first.');
      return;
    }
    if (!paymentDate.trim()) {
      setErrorMsg('Please select a payment date.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const existing = payslips.find(
        (p) => p.employeeUid === selectedEmployee.uid && p.monthKey === monthKey
      );
      await saveEmployeePayslip(actor, selectedEmployee, {
        monthKey,
        basicPay: Number(basicPay) || 0,
        hra: Number(hra) || 0,
        allowances: Number(allowances) || 0,
        bonus: Number(bonus) || 0,
        pfDeduction: Number(pfDeduction) || 0,
        taxDeduction: Number(taxDeduction) || 0,
        otherDeductions: Number(otherDeductions) || 0,
        paymentDate: paymentDate.trim(),
        paymentMode: paymentMode || undefined,
        notes: notes || undefined,
        existingCreatedAt: existing?.createdAt,
      });
      onNotify(
        `Published ${formatMonthKeyLabel(monthKey)} payslip for ${selectedEmployee.fullName}.`
      );
      setNotes('');
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not publish payslip.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSelectDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    stageDocumentFile(e.target.files?.[0]);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocEmployee) {
      setErrorMsg('Please select an employee.');
      return;
    }
    const trimmedUrl = docFileUrl.trim();
    if (!selectedDocFile && !isValidExternalDocumentUrl(trimmedUrl)) {
      setErrorMsg('Please attach a PDF / Image file or paste a valid https:// document link.');
      return;
    }

    setErrorMsg(null);
    setSaving(true);
    setUploadProgress(selectedDocFile ? 8 : 0);
    try {
      let uploadedFile:
        | {
            fileId: string;
            fileName: string;
            fileMimeType: string;
            fileKind: 'image' | 'pdf';
            fileSize: number;
            wasOptimized: boolean;
          }
        | undefined;

      if (selectedDocFile) {
        uploadedFile = await uploadEmployeeDocumentFileToFirestore(
          actor,
          selectedDocEmployee.uid,
          selectedDocFile,
          (pct) => setUploadProgress(pct)
        );
      }

      await saveEmployeeDocumentRecord(actor, selectedDocEmployee, {
        category: docCategory,
        title: docTitle.trim() || `${docCategory} — ${selectedDocEmployee.fullName}`,
        fileId: uploadedFile?.fileId,
        fileUrl: trimmedUrl || undefined,
        fileName: uploadedFile?.fileName,
        fileMimeType: uploadedFile?.fileMimeType,
        fileKind: uploadedFile?.fileKind,
        fileSize: uploadedFile?.fileSize,
        notes: docNotes || undefined,
      });

      onNotify(
        uploadedFile
          ? `Saved ${uploadedFile.fileName} (${formatFileSizeBytes(uploadedFile.fileSize)}) to Firebase Database and assigned to ${selectedDocEmployee.fullName}.`
          : `Assigned ${docCategory} link to ${selectedDocEmployee.fullName}.`
      );
      setDocTitle('');
      setDocFileUrl('');
      setDocNotes('');
      clearSelectedDocFile();
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not save employee document to Firebase Database.'));
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const handleAdminDownloadDoc = async (docItem: EmployeeDocumentRecord) => {
    setDownloadingDocId(docItem.id);
    setErrorMsg(null);
    try {
      const result = await downloadEmployeeDocument(docItem);
      onNotify(`Downloaded ${result.fileName}.`);
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not download employee document.'));
    } finally {
      setDownloadingDocId(null);
    }
  };

  const canSubmitDocument =
    Boolean(selectedDocEmployee) &&
    !saving &&
    (Boolean(selectedDocFile) || isValidExternalDocumentUrl(docFileUrl));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white">Payslips &amp; Employee Documents</h2>
          <p className="text-xs text-slate-400 mt-1">
            Publish private monthly salary slips and assign Offer Letters, ID Cards, or Experience Letters.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('payslips')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'payslips' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Payslips ({payslips.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('documents')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'documents' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Documents ({documents.length})
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {subTab === 'payslips' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreatePayslip}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-emerald-400" />
              <span>Generate / Update Monthly Payslip</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Employee</label>
                <select
                  value={selectedEmployee?.uid || ''}
                  onChange={(e) => setEmpUid(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.uid} value={emp.uid}>
                      {emp.employeeId} — {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Salary Month
                </label>
                <input
                  type="month"
                  value={monthKey}
                  onChange={(e) => setMonthKey(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="payslip-payment-date"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Payment Date
                </label>
                <input
                  id="payslip-payment-date"
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['Basic Pay (₹)', basicPay, setBasicPay],
                  ['HRA (₹)', hra, setHra],
                  ['Allowances (₹)', allowances, setAllowances],
                  ['Bonus (₹)', bonus, setBonus],
                  ['PF Deduction (₹)', pfDeduction, setPfDeduction],
                  ['Tax Deduction (₹)', taxDeduction, setTaxDeduction],
                  ['Other Deductions (₹)', otherDeductions, setOtherDeductions],
                ] as const
              ).map(([label, val, setter]) => (
                <div key={label}>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={val}
                    onChange={(e) => setter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white tabular-nums"
                  />
                </div>
              ))}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Payment Mode
                </label>
                <input
                  type="text"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs">
              <div>
                <span className="text-slate-400">Gross Earnings:</span>{' '}
                <strong className="text-white tabular-nums">
                  {formatInrCurrency(liveTotals.grossPay)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Total Deductions:</span>{' '}
                <strong className="text-rose-400 tabular-nums">
                  {formatInrCurrency(liveTotals.totalDeductions)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Net Payable:</span>{' '}
                <strong className="text-emerald-400 tabular-nums text-sm">
                  {formatInrCurrency(liveTotals.netPay)}
                </strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g., Credited to SBI account)"
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                disabled={saving || !selectedEmployee}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'Publishing...' : 'Publish Payslip'}</span>
              </button>
            </div>
          </form>

          {/* Published Payslips Table */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Published Payslips</h3>
              <span className="text-xs text-slate-400 tabular-nums">{payslips.length} total</span>
            </div>
            {payslips.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No payslips published yet. Create one using the form above.
              </div>
            ) : (
              <ResponsiveTableWrapper ariaLabel="Published payslips table">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Employee</th>
                      <th className="px-4 py-3 whitespace-nowrap">Month</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Gross</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Deductions</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Net Pay</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {payslips.map((slip) => (
                      <tr key={slip.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-bold text-white">{slip.employeeName}</div>
                          <div className="text-[11px] text-slate-400">
                            ID {slip.employeeId} · {slip.designation}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-200 whitespace-nowrap">
                          {formatMonthKeyLabel(slip.monthKey)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-300 whitespace-nowrap">
                          {formatInrCurrency(slip.grossPay)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-rose-300 whitespace-nowrap">
                          {formatInrCurrency(slip.totalDeductions)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-bold text-emerald-400 whitespace-nowrap">
                          {formatInrCurrency(slip.netPay)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteEmployeePayslip(actor, slip.id);
                              onNotify(`Deleted payslip for ${slip.employeeName}.`);
                            }}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                            title="Delete payslip"
                            aria-label={`Delete payslip for ${slip.employeeName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTableWrapper>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveDocument}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileBadge2 className="w-4 h-4 text-blue-400" />
              <span>Assign Official Document to Employee</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Employee</label>
                <select
                  value={selectedDocEmployee?.uid || ''}
                  onChange={(e) => setDocEmpUid(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.uid} value={emp.uid}>
                      {emp.employeeId} — {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as EmployeeDocumentCategory)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {EMPLOYEE_DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Official Offer Letter 2026"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-300">
                    Upload File (PDF / Image · Max 5 MB)
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                    <Database className="w-3 h-3" />
                    Direct Firebase DB
                  </span>
                </div>

                {selectedDocFile && selectedDocFileMeta ? (
                  <div className="rounded-xl bg-slate-950 border border-emerald-500/40 px-3 py-2 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {selectedDocFileMeta.previewUrl ? (
                        <img
                          src={selectedDocFileMeta.previewUrl}
                          alt={selectedDocFileMeta.sanitizedName}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {selectedDocFileMeta.sanitizedName}
                        </p>
                        <p className="text-[11px] text-emerald-400">
                          {selectedDocFileMeta.kind === 'pdf' ? 'PDF' : 'Image'} ·{' '}
                          {formatFileSizeBytes(selectedDocFile.size)} · Ready to save
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={clearSelectedDocFile}
                      aria-label="Remove selected file"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      stageDocumentFile(e.dataTransfer.files?.[0]);
                    }}
                    className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 border border-dashed text-xs font-semibold cursor-pointer transition-colors ${
                      isDraggingFile
                        ? 'border-blue-400 bg-blue-500/10 text-blue-300'
                        : 'border-slate-700 hover:border-blue-500/60 text-slate-300'
                    }`}
                  >
                    <Upload className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>
                      {isDraggingFile
                        ? 'Drop PDF or Image here'
                        : 'Choose or drop PDF / Image file'}
                    </span>
                    <input
                      ref={docFileInputRef}
                      type="file"
                      accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleSelectDocFile}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Or Direct Secure Document URL (Optional)
                </label>
                <input
                  type="url"
                  value={docFileUrl}
                  onChange={(e) => setDocFileUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            {saving && uploadProgress > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-blue-300 inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving securely to Firebase Firestore database...
                  </span>
                  <span className="text-slate-300 tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="Optional note for employee..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                disabled={!canSubmitDocument}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>
                  {saving
                    ? uploadProgress > 0
                      ? `Saving (${uploadProgress}%)...`
                      : 'Assigning...'
                    : 'Assign Document'}
                </span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Assigned Employee Documents</h3>
              <span className="text-xs text-slate-400 tabular-nums">{documents.length} total</span>
            </div>
            {documents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No documents assigned yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {documents.map((d) => {
                  const docKind = detectEmployeeDocumentKind(d);
                  const sizeLabel = formatFileSizeBytes(d.fileSize);
                  const isDbStored = Boolean(d.fileId);
                  const isDownloading = downloadingDocId === d.id;
                  return (
                    <div
                      key={d.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white">{d.title}</span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/35 text-[10px] font-bold text-blue-300">
                            {d.category}
                          </span>
                          {isDbStored ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 inline-flex items-center gap-1">
                              <Database className="w-2.5 h-2.5" />
                              {docKind === 'pdf' ? 'PDF' : 'Image'}
                              {sizeLabel ? ` · ${sizeLabel}` : ''}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300">
                              External Link
                            </span>
                          )}
                        </div>
                        <p className="text-slate-400 mt-0.5">
                          {d.employeeName} (ID {d.employeeId}) · Uploaded{' '}
                          {formatIstShortDate(d.uploadedAt.slice(0, 10))}
                          {d.fileName ? ` · ${d.fileName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleAdminDownloadDoc(d)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{isDownloading ? 'Saving...' : 'Download'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteEmployeeDocumentRecord(actor, d.id, d.fileId);
                            onNotify(`Removed document "${d.title}" from Firebase Database.`);
                          }}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                          title="Delete document"
                          aria-label={`Delete document ${d.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 3. COMPANY NOTICES & HOLIDAYS MANAGER ==================== */

interface AdminHrNoticesHolidaysViewProps {
  actor: AdminActor;
  notices: CompanyNotice[];
  holidays: CompanyHoliday[];
  onNotify: (msg: string) => void;
}

export const AdminHrNoticesHolidaysView: React.FC<AdminHrNoticesHolidaysViewProps> = ({
  actor,
  notices,
  holidays,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'notices' | 'holidays'>('notices');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeCategory, setNoticeCategory] = useState('HR Announcement');
  const [noticePriority, setNoticePriority] = useState<CompanyNoticePriority>('normal');
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeFile, setNoticeFile] = useState<File | null>(null);
  const [noticeFilePreviewUrl, setNoticeFilePreviewUrl] = useState<string | null>(null);
  const [noticeFileKind, setNoticeFileKind] = useState<'image' | 'pdf' | null>(null);
  const noticeFileInputRef = useRef<HTMLInputElement | null>(null);

  // Holiday form
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holType, setHolType] = useState<CompanyHolidayType>('National');
  const [holDesc, setHolDesc] = useState('');

  useEffect(() => {
    return () => {
      if (noticeFilePreviewUrl) {
        URL.revokeObjectURL(noticeFilePreviewUrl);
      }
    };
  }, [noticeFilePreviewUrl]);

  const clearSelectedNoticeFile = () => {
    if (noticeFilePreviewUrl) {
      URL.revokeObjectURL(noticeFilePreviewUrl);
    }
    setNoticeFile(null);
    setNoticeFilePreviewUrl(null);
    setNoticeFileKind(null);
    if (noticeFileInputRef.current) {
      noticeFileInputRef.current.value = '';
    }
  };

  const handleSelectNoticeFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const check = classifyNoticeAttachment(file);
    if (!check.valid) {
      setErrorMsg(check.error);
      if (noticeFileInputRef.current) noticeFileInputRef.current.value = '';
      return;
    }
    if (noticeFilePreviewUrl) {
      URL.revokeObjectURL(noticeFilePreviewUrl);
    }
    setNoticeFile(file);
    setNoticeFileKind(check.kind);
    if (check.kind === 'image') {
      setNoticeFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setNoticeFilePreviewUrl(null);
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      let attachmentMeta:
        | {
            attachmentId: string;
            attachmentName: string;
            attachmentMimeType: string;
            attachmentKind: 'image' | 'pdf';
            attachmentSize: number;
          }
        | undefined;

      if (noticeFile) {
        attachmentMeta = await uploadNoticeAttachmentToFirestore(actor, noticeFile);
      }

      await saveCompanyNotice(actor, {
        title: noticeTitle,
        body: noticeBody,
        category: noticeCategory,
        priority: noticePriority,
        pinned: noticePinned,
        createdByName: actor.email,
        ...(attachmentMeta || {}),
      });
      onNotify(
        attachmentMeta
          ? `Company notice with ${attachmentMeta.attachmentKind === 'pdf' ? 'PDF' : 'Image'} attachment published to all active employees.`
          : 'Company notice published to all active employees.'
      );
      setNoticeTitle('');
      setNoticeBody('');
      setNoticePinned(false);
      clearSelectedNoticeFile();
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not publish notice.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await saveCompanyHoliday(actor, {
        date: holDate,
        name: holName,
        type: holType,
        description: holDesc || undefined,
      });
      onNotify(`Added holiday "${holName}" to the company calendar.`);
      setHolDate('');
      setHolName('');
      setHolDesc('');
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not add holiday.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSeedHolidays = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const added = await seedDefaultHolidays2026(actor, holidays);
      onNotify(
        added > 0
          ? `Added ${added} official 2026 India & Odisha holidays to Firestore.`
          : 'All default 2026 India & Odisha holidays are already in the calendar.'
      );
    } catch (err) {
      setErrorMsg(toFriendlyHrError(err, 'Could not seed default holidays.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white">Company Notices &amp; Holidays</h2>
          <p className="text-xs text-slate-400 mt-1">
            Broadcast HR announcements (with employee read-tracking) and manage the official holiday calendar.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('notices')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'notices' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Notices ({notices.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('holidays')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              subTab === 'holidays' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Holidays ({holidays.length})
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {subTab === 'notices' ? (
        <div className="space-y-6">
          <form
            onSubmit={handlePublishNotice}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-blue-400" />
              <span>Publish Company Notice</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">Title *</label>
                <input
                  type="text"
                  maxLength={180}
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g., Q4 Office Timings & Holiday Schedule"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                <input
                  type="text"
                  maxLength={60}
                  value={noticeCategory}
                  onChange={(e) => setNoticeCategory(e.target.value)}
                  placeholder="HR / Policy / Event"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-300">Priority:</span>
                {(['normal', 'important', 'urgent'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setNoticePriority(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                      noticePriority === p
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noticePinned}
                  onChange={(e) => setNoticePinned(e.target.checked)}
                  className="accent-blue-500"
                />
                <span>Pin to top</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Message {noticeFile ? '(Optional when file attached)' : '*'}
              </label>
              <textarea
                rows={4}
                maxLength={3000}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write the full announcement for Dhanexa team members..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none"
              />
            </div>

            {/* Image or PDF Attachment Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-notice-file-input"
                  className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5 text-blue-400" />
                  <span>Attach Notice File (Image or PDF · Max 5 MB)</span>
                </label>
                {noticeFile && (
                  <button
                    type="button"
                    onClick={clearSelectedNoticeFile}
                    className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Remove file</span>
                  </button>
                )}
              </div>

              <input
                ref={noticeFileInputRef}
                id="admin-notice-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf"
                onChange={handleSelectNoticeFile}
                className="sr-only"
              />

              {!noticeFile ? (
                <label
                  htmlFor="admin-notice-file-input"
                  className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-blue-500/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">
                        Upload Notice Image or PDF
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Supports PNG, JPG, WEBP, GIF, and PDF up to 5 MB. Employees can view &amp; download directly.
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0">
                    Choose File
                  </span>
                </label>
              ) : (
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-3">
                  {noticeFileKind === 'image' && noticeFilePreviewUrl && (
                    <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                      <img
                        src={noticeFilePreviewUrl}
                        alt={noticeFile.name}
                        className="w-full max-h-52 object-contain"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                          noticeFileKind === 'pdf'
                            ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                            : 'bg-blue-500/15 border-blue-500/35 text-blue-400'
                        }`}
                      >
                        {noticeFileKind === 'pdf' ? (
                          <FileText className="w-4 h-4" />
                        ) : (
                          <FileImage className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{noticeFile.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {noticeFileKind === 'pdf' ? 'PDF Document' : 'Image File'} ·{' '}
                          {formatFileSizeBytes(noticeFile.size)}
                        </p>
                      </div>
                    </div>
                    <label
                      htmlFor="admin-notice-file-input"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      Replace
                    </label>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{saving ? 'Publishing...' : 'Publish Notice'}</span>
            </button>
          </form>

          <div className="space-y-3">
            {notices.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {n.pinned && <Pin className="w-3.5 h-3.5 text-amber-400" />}
                    <span className="text-sm font-bold text-white">{n.title}</span>
                    <span className="text-[11px] font-semibold text-blue-400">{n.category}</span>
                    <span className="text-[11px] text-slate-400 capitalize">({n.priority})</span>
                  </div>
                  {n.body ? (
                    <p className="text-xs text-slate-300 whitespace-pre-line">{n.body}</p>
                  ) : null}
                  <NoticeAttachmentPreview
                    notice={n}
                    compact
                    onNotify={(title, _v, desc) =>
                      onNotify(desc ? `${title}: ${desc}` : title)
                    }
                  />
                  <p className="text-[11px] text-slate-500">
                    Published {formatIstShortDate((n.publishedAt || n.createdAt).slice(0, 10))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCompanyNotice(actor, n.id, n.attachmentId);
                    onNotify(`Deleted notice "${n.title}".`);
                  }}
                  className="p-2 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer shrink-0"
                  title="Delete notice"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div className="text-xs text-slate-300">
              Need a quick start? Load the standard 2026 India &amp; Odisha holiday calendar in one click.
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSeedHolidays}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load 2026 India &amp; Odisha Holidays</span>
            </button>
          </div>

          <form
            onSubmit={handleAddHoliday}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-400" />
              <span>Add Company Holiday</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Date *</label>
                <input
                  type="date"
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Holiday Name *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={holName}
                  onChange={(e) => setHolName(e.target.value)}
                  placeholder="e.g., Rath Yatra"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Type</label>
                <select
                  value={holType}
                  onChange={(e) => setHolType(e.target.value as CompanyHolidayType)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {COMPANY_HOLIDAY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                maxLength={300}
                value={holDesc}
                onChange={(e) => setHolDesc(e.target.value)}
                placeholder="Optional description..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Holiday</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 divide-y divide-slate-800">
            {holidays.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No holidays added yet. Click &ldquo;Load 2026 India &amp; Odisha Holidays&rdquo; or add one above.
              </div>
            ) : (
              holidays.map((h) => (
                <div
                  key={h.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white">{h.name}</span>
                    <span className="text-slate-400 ml-2">({h.type})</span>
                    {h.description ? (
                      <p className="text-[11px] text-slate-400 mt-0.5">{h.description}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-slate-300 tabular-nums">{formatIstDateLabel(h.date)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCompanyHoliday(actor, h.id);
                        onNotify(`Removed holiday "${h.name}".`);
                      }}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                      title="Delete holiday"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
