import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  DoorOpen,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  History,
  Loader2,
  Lock,
  PlayCircle,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Undo2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { AdminActor } from '../../lib/adminService.ts';
import { toFriendlyHrError } from '../../lib/hrService.ts';
import {
  archiveResignationBySuperAdmin,
  downloadResignationLetter,
  fetchResignationInternalNotes,
  runOneTimeResignationMigration,
  saveResignationDetailsByHr,
  transitionResignationStatusByHr,
  uploadResignationLetterByHr,
} from '../../lib/employeeExtrasService.ts';
import {
  CanonicalResignationStatus,
  ResignationRequest,
} from '../../types/index.ts';
import {
  ACTIVE_RESIGNATION_STATUSES,
  addDaysToDateKey,
  canEditClearanceInStatus,
  canUploadLettersInStatus,
  CLEARANCE_ITEMS,
  CLOSED_RESIGNATION_STATUSES,
  computeClearanceProgress,
  diffDaysBetweenDateKeys,
  filterAndSortAdminResignations,
  getReasonCategoryLabel,
  isActiveResignationStatus,
  isFinalResignationStatus,
  isLwdNoticeOverrideMismatch,
  normalizeExitChecklist,
  NormalizedClearance,
  normalizeResignationStatus,
  RESIGNATION_STATUS_LABELS,
  validateArchiveAction,
  validateStatusTransition,
} from '../../utils/resignationWorkflowLogic.ts';
import { computeNoticePeriodCountdown } from '../../utils/employeePortalLogic.ts';
import { formatIstShortDate, formatIstTime, getIstDateKey } from '../../utils/hrLogic.ts';
import { HrEmptyState } from '../employee/EmployeeSharedUi.tsx';

interface AdminResignationsPanelProps {
  actor: AdminActor;
  actorDisplayName: string;
  resignations: ResignationRequest[];
  onOpenEmployeeProfile?: (employeeUid: string) => void;
  onNotify: (msg: string) => void;
}

type ActiveActionModal =
  | null
  | 'accept'
  | 'reject'
  | 'withdraw'
  | 'complete'
  | 'reopen'
  | 'archive'
  | 'unarchive';

function statusBadgeClasses(status: CanonicalResignationStatus): string {
  switch (status) {
    case 'submitted':
      return 'bg-amber-500/15 border-amber-500/35 text-amber-300';
    case 'under_review':
      return 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300';
    case 'notice_period':
      return 'bg-blue-500/15 border-blue-500/35 text-blue-300';
    case 'completed':
      return 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300';
    case 'rejected':
      return 'bg-rose-500/15 border-rose-500/35 text-rose-300';
    case 'withdrawn':
      return 'bg-slate-500/15 border-slate-500/35 text-slate-300';
  }
}

function formatHistoryTimestamp(iso?: string): string {
  if (!iso) return '—';
  const datePart = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return iso;
  return `${formatIstShortDate(datePart)} · ${formatIstTime(iso)}`;
}

interface AdminResignationCardProps {
  actor: AdminActor;
  actorDisplayName: string;
  resignation: ResignationRequest;
  todayIst: string;
  onOpenEmployeeProfile?: (employeeUid: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const AdminResignationCard: React.FC<AdminResignationCardProps> = ({
  actor,
  actorDisplayName,
  resignation: req,
  todayIst,
  onOpenEmployeeProfile,
  onNotify,
  onError,
}) => {
  const isSuperAdmin = actor.role === 'super_admin';
  const status = normalizeResignationStatus(req.status);
  const isFinal = isFinalResignationStatus(status);
  const canEditClearance = canEditClearanceInStatus(status) && !req.archived;
  const canUploadLetters = canUploadLettersInStatus(status) && !req.archived;

  // Baseline server values
  const serverClearance = useMemo(
    () => normalizeExitChecklist(req.exitChecklist),
    [req.exitChecklist]
  );
  const serverRemarks = req.hrRemarks || '';
  const serverFeedback = req.exitFeedback || '';
  const serverApprovedLwd = req.approvedLastWorkingDay || '';
  const serverNoticeDays = req.noticePeriodDays ?? 30;

  // Editable draft fields (dirty-state tracked)
  const [hrRemarks, setHrRemarks] = useState<string>(serverRemarks);
  const [exitFeedback, setExitFeedback] = useState<string>(serverFeedback);
  const [checklist, setChecklist] = useState<NormalizedClearance>(serverClearance);
  const [noticeLwdDraft, setNoticeLwdDraft] = useState<string>(serverApprovedLwd);
  const [noticeDaysDraft, setNoticeDaysDraft] = useState<number>(serverNoticeDays);

  // HR-only private internal notes (stored in hrPrivate/notes subcollection)
  const [serverInternalNotes, setServerInternalNotes] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [notesLoading, setNotesLoading] = useState<boolean>(true);

  // Action modal & local UI states
  const [activeAction, setActiveAction] = useState<ActiveActionModal>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

  // Accept modal inputs (synced noticePeriodDays <-> approvedLwd)
  const [acceptNoticeDays, setAcceptNoticeDays] = useState<number>(serverNoticeDays || 30);
  const [acceptApprovedLwd, setAcceptApprovedLwd] = useState<string>(() =>
    addDaysToDateKey(todayIst, serverNoticeDays || 30)
  );
  const [acceptNote, setAcceptNote] = useState<string>('');

  // Reject / Withdraw / Reopen / Archive modal inputs
  const [modalReason, setModalReason] = useState<string>('');

  // Letter upload / download states
  const [uploadingLetter, setUploadingLetter] = useState<'relieving' | 'experience' | null>(null);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [downloadingLetter, setDownloadingLetter] = useState<'relieving' | 'experience' | null>(null);
  const relievingInputRef = useRef<HTMLInputElement | null>(null);
  const experienceInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft when server record updates
  useEffect(() => {
    setHrRemarks(serverRemarks);
    setExitFeedback(serverFeedback);
    setChecklist(serverClearance);
    setNoticeLwdDraft(serverApprovedLwd);
    setNoticeDaysDraft(serverNoticeDays);
  }, [req.updatedAt, serverRemarks, serverFeedback, serverClearance, serverApprovedLwd, serverNoticeDays]);

  // Load private internal notes from isolated subcollection hrPrivate/notes
  useEffect(() => {
    let active = true;
    setNotesLoading(true);
    fetchResignationInternalNotes(actor, req.id)
      .then((text) => {
        if (!active) return;
        setServerInternalNotes(text);
        setInternalNotes(text);
      })
      .finally(() => {
        if (active) setNotesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [actor.uid, req.id]);

  // Dirty check for Save button visibility
  const clearanceDirty =
    canEditClearance &&
    (checklist.laptopReturned !== serverClearance.laptopReturned ||
      checklist.idCardReturned !== serverClearance.idCardReturned ||
      checklist.accessRevoked !== serverClearance.accessRevoked ||
      checklist.handoverDone !== serverClearance.handoverDone ||
      checklist.noDuesCleared !== serverClearance.noDuesCleared);

  const remarksDirty = hrRemarks.trim() !== serverRemarks.trim();
  const feedbackDirty = exitFeedback.trim() !== serverFeedback.trim();
  const internalNotesDirty = !notesLoading && internalNotes.trim() !== serverInternalNotes.trim();
  const noticeDateDirty =
    status === 'notice_period' &&
    !req.archived &&
    (noticeLwdDraft.trim() !== serverApprovedLwd.trim() ||
      noticeDaysDraft !== serverNoticeDays);

  const isDirty =
    !req.archived &&
    (clearanceDirty || remarksDirty || feedbackDirty || internalNotesDirty || noticeDateDirty);

  const clearanceProgress = useMemo(() => computeClearanceProgress(checklist), [checklist]);

  // Completion readiness check (against saved server state so user saves clearance first)
  const completionCheck = useMemo(
    () =>
      validateStatusTransition({
        currentStatus: status,
        targetStatus: 'completed',
        actorRole: isSuperAdmin ? 'super_admin' : 'hr_admin',
        approvedLastWorkingDay: req.approvedLastWorkingDay || '',
        clearance: serverClearance,
        todayDateKey: todayIst,
      }),
    [status, isSuperAdmin, req.approvedLastWorkingDay, serverClearance, todayIst]
  );

  const acceptOverrideRequired = useMemo(
    () =>
      isLwdNoticeOverrideMismatch({
        baseDateKey: todayIst,
        approvedLastWorkingDay: acceptApprovedLwd,
        noticePeriodDays: acceptNoticeDays,
      }),
    [todayIst, acceptApprovedLwd, acceptNoticeDays]
  );

  const openActionModal = (action: ActiveActionModal) => {
    setActionError(null);
    setModalReason('');
    if (action === 'accept') {
      const defaultDays = req.noticePeriodDays >= 0 ? req.noticePeriodDays : 30;
      setAcceptNoticeDays(defaultDays);
      setAcceptApprovedLwd(addDaysToDateKey(todayIst, defaultDays));
      setAcceptNote('');
    }
    setActiveAction(action);
  };

  const handleDiscardDraft = () => {
    setHrRemarks(serverRemarks);
    setExitFeedback(serverFeedback);
    setChecklist(serverClearance);
    setInternalNotes(serverInternalNotes);
    setNoticeLwdDraft(serverApprovedLwd);
    setNoticeDaysDraft(serverNoticeDays);
    setActionError(null);
  };

  const handleSaveDetails = async () => {
    if (!isDirty) return;
    setBusy(true);
    setActionError(null);
    onError(null);
    try {
      await saveResignationDetailsByHr(actor, actorDisplayName, req, {
        hrRemarks,
        exitFeedback,
        exitChecklist: canEditClearance ? checklist : undefined,
        approvedLastWorkingDay: status === 'notice_period' ? noticeLwdDraft : undefined,
        noticePeriodDays: status === 'notice_period' ? noticeDaysDraft : undefined,
        internalNotes,
        internalNotesChanged: internalNotesDirty,
      });
      if (internalNotesDirty) {
        setServerInternalNotes(internalNotes.trim());
      }
      onNotify(`Saved updates for ${req.employeeName}'s resignation.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not save resignation changes.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleStartReview = async () => {
    setBusy(true);
    setActionError(null);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'under_review',
        note: 'Started HR review',
      });
      onNotify(`Moved ${req.employeeName}'s resignation to Under Review.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not move resignation to Under Review.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAccept = async () => {
    setActionError(null);
    const check = validateStatusTransition({
      currentStatus: status,
      targetStatus: 'notice_period',
      actorRole: isSuperAdmin ? 'super_admin' : 'hr_admin',
      approvedLastWorkingDay: acceptApprovedLwd,
      noticePeriodDays: acceptNoticeDays,
      baseDateKey: todayIst,
      note: acceptNote,
      todayDateKey: todayIst,
    });
    if (!check.valid) {
      setActionError(check.error || 'Please verify Approved LWD and Notice Period.');
      return;
    }

    setBusy(true);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'notice_period',
        approvedLastWorkingDay: acceptApprovedLwd,
        noticePeriodDays: acceptNoticeDays,
        baseDateKey: todayIst,
        note: acceptNote || `Accepted with Approved LWD ${acceptApprovedLwd}`,
      });
      setActiveAction(null);
      onNotify(
        `Accepted ${req.employeeName}'s resignation. Notice period active until ${formatIstShortDate(
          acceptApprovedLwd
        )}.`
      );
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not accept resignation.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = async () => {
    setActionError(null);
    if (modalReason.trim().length < 5) {
      setActionError('Please enter a rejection reason (minimum 5 characters).');
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'rejected',
        rejectionReason: modalReason.trim(),
      });
      setActiveAction(null);
      onNotify(`Rejected resignation request for ${req.employeeName}.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not reject resignation.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    setActionError(null);
    setBusy(true);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'withdrawn',
        note: modalReason.trim() || 'Withdrawn by HR',
      });
      setActiveAction(null);
      onNotify(`Marked ${req.employeeName}'s resignation as Withdrawn (by HR).`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not withdraw resignation.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmComplete = async () => {
    setActionError(null);
    if (isDirty) {
      setActionError('Please save your unsaved clearance/remarks changes first before completing.');
      return;
    }
    if (!completionCheck.valid) {
      setActionError(completionCheck.error || 'Clearance or LWD requirements are not yet met.');
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'completed',
        note: modalReason.trim() || 'All clearance items verified and exit completed',
      });
      setActiveAction(null);
      onNotify(`Marked ${req.employeeName}'s exit as Completed. Exit letters can now be uploaded.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not complete resignation.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReopen = async () => {
    setActionError(null);
    if (modalReason.trim().length < 5) {
      setActionError('Please enter a mandatory reason (minimum 5 characters) to reopen.');
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await transitionResignationStatusByHr(actor, actorDisplayName, req, {
        to: 'under_review',
        note: modalReason.trim(),
        isReopen: true,
      });
      setActiveAction(null);
      onNotify(`Reopened ${req.employeeName}'s resignation to Under Review.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not reopen resignation.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmArchiveToggle = async (targetArchived: boolean) => {
    setActionError(null);
    const check = validateArchiveAction({ actorRole: actor.role, archiveReason: modalReason });
    if (!check.valid) {
      setActionError(check.error || 'Archive reason is required.');
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await archiveResignationBySuperAdmin(
        actor,
        actorDisplayName,
        req,
        modalReason.trim(),
        targetArchived
      );
      setActiveAction(null);
      onNotify(
        targetArchived
          ? `Archived resignation record for ${req.employeeName}.`
          : `Restored resignation record for ${req.employeeName} from archive.`
      );
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not update archive status.');
      setActionError(msg);
      onError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadLetter = async (
    letterType: 'relieving' | 'experience',
    file: File | undefined | null
  ) => {
    if (!file) return;
    setUploadingLetter(letterType);
    setUploadPct(10);
    setActionError(null);
    onError(null);
    try {
      const res = await uploadResignationLetterByHr(
        actor,
        actorDisplayName,
        req,
        letterType,
        file,
        (pct) => setUploadPct(pct)
      );
      onNotify(
        `Uploaded ${letterType === 'relieving' ? 'Relieving Letter' : 'Experience Letter'} (${
          res.fileName
        }) for ${req.employeeName}.`
      );
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not upload exit letter.');
      setActionError(msg);
      onError(msg);
    } finally {
      setUploadingLetter(null);
      setUploadPct(0);
      if (relievingInputRef.current) relievingInputRef.current.value = '';
      if (experienceInputRef.current) experienceInputRef.current.value = '';
    }
  };

  const handleDownloadLetter = async (letterType: 'relieving' | 'experience') => {
    const fileId =
      letterType === 'relieving' ? req.relievingLetterFileId : req.experienceLetterFileId;
    const fileUrl =
      letterType === 'relieving' ? req.relievingLetterUrl : req.experienceLetterUrl;
    const fileName =
      letterType === 'relieving' ? req.relievingLetterName : req.experienceLetterName;
    if (!fileId && !fileUrl) return;

    setDownloadingLetter(letterType);
    try {
      const res = await downloadResignationLetter({
        fileId,
        fileUrl,
        fileName,
        title: `${letterType === 'relieving' ? 'Relieving_Letter' : 'Experience_Letter'}_${req.employeeName}`,
      });
      onNotify(`Downloaded ${res.fileName}.`);
    } catch (err) {
      const msg = toFriendlyHrError(err, 'Could not download letter.');
      setActionError(msg);
      onError(msg);
    } finally {
      setDownloadingLetter(null);
    }
  };

  const countdown = useMemo(() => {
    if (status !== 'notice_period') return null;
    const target = req.approvedLastWorkingDay || req.proposedLastWorkingDay;
    if (!target) return null;
    return computeNoticePeriodCountdown(target, todayIst);
  }, [status, req.approvedLastWorkingDay, req.proposedLastWorkingDay, todayIst]);

  const sortedHistory = useMemo(
    () => [...(req.statusHistory || [])].reverse(),
    [req.statusHistory]
  );

  return (
    <div
      data-testid={`resignation-card-${req.id}`}
      className={`rounded-2xl bg-slate-900 border p-5 space-y-4 ${
        req.archived ? 'border-amber-500/40 opacity-85' : 'border-slate-800'
      }`}
    >
      {/* Top Row: Identity, Single Status Badge, Dates & Super Admin Archive */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenEmployeeProfile ? (
              <button
                type="button"
                onClick={() => onOpenEmployeeProfile(req.employeeUid)}
                className="text-sm font-bold text-white hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Open employee directory"
              >
                <span>{req.employeeName}</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </button>
            ) : (
              <span className="text-sm font-bold text-white">{req.employeeName}</span>
            )}
            <span className="text-xs font-mono text-slate-400">ID {req.employeeId}</span>
            <span
              data-testid={`resignation-status-badge-${req.id}`}
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusBadgeClasses(
                status
              )}`}
            >
              {RESIGNATION_STATUS_LABELS[status]}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[11px] font-medium text-slate-300">
              {getReasonCategoryLabel(req.reasonCategory)}
            </span>
            {req.archived && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[11px] font-bold text-amber-300">
                Archived
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {req.designation} · {req.department} · Submitted {formatIstShortDate(req.submittedDate)}
          </p>
          {req.archived && req.archiveReason && (
            <p className="text-[11px] text-amber-300/90">
              Archived by {req.archivedByName || 'Super Admin'}: {req.archiveReason}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 tabular-nums">
              Requested LWD: <strong className="text-white">{formatIstShortDate(req.proposedLastWorkingDay)}</strong>
            </span>
            {req.approvedLastWorkingDay && (
              <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-300 tabular-nums">
                Approved LWD: <strong className="text-white">{formatIstShortDate(req.approvedLastWorkingDay)}</strong>
              </span>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 tabular-nums">
              Notice: <strong className="text-white">{req.noticePeriodDays}d</strong>
            </span>
            {countdown && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold tabular-nums inline-flex items-center gap-1">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>{countdown.label}</span>
              </span>
            )}
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              disabled={busy}
              data-testid={`resignation-archive-btn-${req.id}`}
              onClick={() => openActionModal(req.archived ? 'unarchive' : 'archive')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {req.archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5 text-amber-400" />
                  <span>Unarchive</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5 text-amber-400" />
                  <span>Archive</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Employee Reason */}
      <div className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Employee Resignation Details
        </p>
        <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">{req.reason}</p>
      </div>

      {/* Rejection / Withdrawal Info Callouts */}
      {status === 'rejected' && req.rejectionReason && (
        <div className="rounded-xl bg-rose-950/35 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-200">
          <strong className="text-rose-300">Rejection Reason:</strong> {req.rejectionReason}
        </div>
      )}

      {status === 'withdrawn' && (
        <div className="rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-slate-300">
          <strong>Withdrawn by {req.withdrawnBy === 'hr' ? 'HR' : 'Employee'}</strong>
          {req.withdrawnNote ? ` — ${req.withdrawnNote}` : ''}
        </div>
      )}

      {/* Explicit Workflow Action Bar (NO free dropdown) */}
      {!req.archived && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {status === 'submitted' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  data-testid={`resignation-start-review-${req.id}`}
                  onClick={handleStartReview}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Start Review</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openActionModal('reject')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openActionModal('withdraw')}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Withdraw (HR)</span>
                </button>
              </>
            )}

            {status === 'under_review' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  data-testid={`resignation-accept-btn-${req.id}`}
                  onClick={() => openActionModal('accept')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Accept &amp; Set LWD</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openActionModal('reject')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openActionModal('withdraw')}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Withdraw (HR)</span>
                </button>
              </>
            )}

            {status === 'notice_period' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  data-testid={`resignation-complete-btn-${req.id}`}
                  onClick={() => openActionModal('complete')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    completionCheck.valid && !isDirty
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200'
                  }`}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Mark Completed</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openActionModal('withdraw')}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Withdraw (HR)</span>
                </button>
              </>
            )}

            {isFinal && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Final status ({RESIGNATION_STATUS_LABELS[status]}) — workflow locked</span>
                </span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    data-testid={`resignation-reopen-btn-${req.id}`}
                    onClick={() => openActionModal('reopen')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reopen (Super Admin)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inline Action Confirmation Panels */}
      {actionError && (
        <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {activeAction === 'accept' && (
        <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-emerald-300">
              Accept Resignation &amp; Set Approved Last Working Day
            </h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close accept panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Notice Period (Days)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                value={acceptNoticeDays}
                onChange={(e) => {
                  const days = Math.max(0, Math.min(180, Math.round(Number(e.target.value) || 0)));
                  setAcceptNoticeDays(days);
                  setAcceptApprovedLwd(addDaysToDateKey(todayIst, days));
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Approved Last Working Day
              </label>
              <input
                type="date"
                value={acceptApprovedLwd}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setAcceptApprovedLwd(nextDate);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                    const diff = Math.max(0, Math.min(180, diffDaysBetweenDateKeys(todayIst, nextDate)));
                    setAcceptNoticeDays(diff);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {acceptOverrideRequired
                ? 'Override Note (required because LWD differs from calculated notice date)'
                : 'Acceptance Note (optional)'}
            </label>
            <input
              type="text"
              value={acceptNote}
              onChange={(e) => setAcceptNote(e.target.value)}
              placeholder={
                acceptOverrideRequired
                  ? 'Explain why LWD was adjusted from notice period...'
                  : 'e.g., Notice period confirmed with team handover schedule'
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmAccept}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Accept &amp; Start Notice Period</span>
            </button>
          </div>
        </div>
      )}

      {activeAction === 'reject' && (
        <div className="rounded-xl bg-rose-950/30 border border-rose-500/35 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-rose-300">Reject Resignation Request</h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-300">
            This sets the resignation status to <strong>Rejected</strong> (final) and shares the
            rejection reason with {req.employeeName}.
          </p>
          <textarea
            rows={2}
            value={modalReason}
            onChange={(e) => setModalReason(e.target.value)}
            placeholder="Mandatory rejection reason (minimum 5 characters)..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || modalReason.trim().length < 5}
              onClick={handleConfirmReject}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Reject</span>
            </button>
          </div>
        </div>
      )}

      {activeAction === 'withdraw' && (
        <div className="rounded-xl bg-amber-950/30 border border-amber-500/35 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-amber-300">Withdraw Resignation (HR Action)</h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-300">
            Confirm withdrawing {req.employeeName}&apos;s resignation on HR&apos;s behalf (e.g., employee
            retained). This closes the active resignation request.
          </p>
          <input
            type="text"
            value={modalReason}
            onChange={(e) => setModalReason(e.target.value)}
            placeholder="Optional withdrawal note (e.g., Retained after HR discussion)..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmWithdraw}
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Withdraw</span>
            </button>
          </div>
        </div>
      )}

      {activeAction === 'complete' && (
        <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-emerald-300">Mark Exit as Completed</h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isDirty ? (
            <div className="rounded-lg bg-amber-950/40 border border-amber-500/35 p-3 text-amber-200">
              You have unsaved edits on this card. Click <strong>Save Changes</strong> first so all
              clearance flags are persisted before marking Completed.
            </div>
          ) : !completionCheck.valid ? (
            <div className="space-y-2">
              <p className="text-amber-200 font-semibold">
                Cannot mark as Completed yet. Resolve these pending items first:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-rose-200">
                {(completionCheck.blockers || [completionCheck.error || 'Requirements not met']).map(
                  (b) => (
                    <li key={b}>{b}</li>
                  )
                )}
              </ul>
            </div>
          ) : (
            <>
              <p className="text-slate-300">
                All 5 clearance items are complete and Approved LWD (
                <strong>{formatIstShortDate(req.approvedLastWorkingDay || '')}</strong>) has been
                reached. Marking Completed locks the workflow and unlocks Relieving &amp; Experience
                Letter uploads.
              </p>
              <input
                type="text"
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                placeholder="Optional completion note..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Close
            </button>
            {completionCheck.valid && !isDirty && (
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmComplete}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Mark Completed</span>
              </button>
            )}
          </div>
        </div>
      )}

      {activeAction === 'reopen' && isSuperAdmin && (
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/40 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Super Admin: Reopen Closed Resignation</span>
            </h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-300">
            Reopening moves this resignation from{' '}
            <strong>{RESIGNATION_STATUS_LABELS[status]}</strong> back to{' '}
            <strong>Under Review</strong> and logs the reason in the audit trail.
          </p>
          <textarea
            rows={2}
            value={modalReason}
            onChange={(e) => setModalReason(e.target.value)}
            placeholder="Mandatory reason for reopening (minimum 5 characters)..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || modalReason.trim().length < 5}
              onClick={handleConfirmReopen}
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Reopen</span>
            </button>
          </div>
        </div>
      )}

      {(activeAction === 'archive' || activeAction === 'unarchive') && isSuperAdmin && (
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/40 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-amber-300">
              {activeAction === 'archive'
                ? 'Archive Resignation Record (Super Admin)'
                : 'Restore Resignation from Archive (Super Admin)'}
            </h4>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-300">
            {activeAction === 'archive'
              ? 'Archiving hides this record from normal queues and the employee portal without permanently deleting audit data.'
              : 'Restoring makes this resignation visible in the normal queue again.'}
          </p>
          <input
            type="text"
            value={modalReason}
            onChange={(e) => setModalReason(e.target.value)}
            placeholder="Mandatory reason (minimum 5 characters, e.g., Duplicate test record)..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveAction(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || modalReason.trim().length < 5}
              onClick={() => handleConfirmArchiveToggle(activeAction === 'archive')}
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{activeAction === 'archive' ? 'Confirm Archive' : 'Confirm Restore'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Notice Period Date Adjustment (Editable ONLY during Notice Period) */}
      {status === 'notice_period' && !req.archived && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Approved Last Working Day
            </label>
            <input
              type="date"
              value={noticeLwdDraft}
              onChange={(e) => setNoticeLwdDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Notice Period (Days · HR Editable)
            </label>
            <input
              type="number"
              min={0}
              max={180}
              value={noticeDaysDraft}
              onChange={(e) =>
                setNoticeDaysDraft(Math.max(0, Math.min(180, Math.round(Number(e.target.value) || 0))))
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white tabular-nums"
            />
          </div>
        </div>
      )}

      {/* 5-Item Exit Clearance Checklist (Editable ONLY during Notice Period) */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Exit Clearance Checklist
            </p>
            {!canEditClearance && (
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-md">
                <Lock className="w-3 h-3" />
                <span>
                  {status === 'completed'
                    ? 'Locked (Completed)'
                    : 'Editable only during Notice Period'}
                </span>
              </span>
            )}
          </div>
          <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
            {clearanceProgress.completedCount}/{clearanceProgress.totalCount} (
            {clearanceProgress.percent}%)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {CLEARANCE_ITEMS.map((item) => {
            const checked = checklist[item.key];
            return (
              <label
                key={item.key}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
                  checked
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-300'
                } ${canEditClearance ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!canEditClearance || busy}
                  onChange={(e) =>
                    setChecklist((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="rounded accent-emerald-500"
                />
                <span className="leading-snug">{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Remarks to Employee + Private HR Internal Notes + Optional Exit Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-300">
            Remarks to Employee <span className="text-blue-400">(Visible to Employee)</span>
          </label>
          <textarea
            rows={2}
            maxLength={600}
            disabled={req.archived || busy}
            value={hrRemarks}
            onChange={(e) => setHrRemarks(e.target.value)}
            placeholder="Share handover instructions, clearance updates, or official HR remarks..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none disabled:opacity-60"
          />
        </div>

        <div className="space-y-1">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Internal Notes (HR Only · Private)</span>
            </span>
            {notesLoading && <span className="text-[10px] text-slate-400">Loading...</span>}
          </label>
          <textarea
            rows={2}
            maxLength={2000}
            disabled={req.archived || busy || notesLoading}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Private HR notes — stored separately and never visible to employees..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/30 text-xs text-white resize-none disabled:opacity-60"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="block text-[11px] font-semibold text-slate-400">
            Exit Feedback (Optional)
          </label>
          <input
            type="text"
            maxLength={600}
            disabled={req.archived || busy}
            value={exitFeedback}
            onChange={(e) => setExitFeedback(e.target.value)}
            placeholder="Optional exit discussion / handover summary..."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white disabled:opacity-60"
          />
        </div>
      </div>

      {/* Dirty-State Save Bar — Appears ONLY when there are unsaved changes */}
      {isDirty && (
        <div className="rounded-xl bg-blue-950/35 border border-blue-500/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-blue-200 font-semibold">
            You have unsaved changes on this resignation card.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleDiscardDraft}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={busy}
              data-testid={`resignation-save-btn-${req.id}`}
              onClick={handleSaveDetails}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{busy ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Relieving & Experience Letter Upload Slots (Enabled ONLY when Completed) */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Exit Letters (Relieving &amp; Experience)
          </p>
          {!canUploadLetters && (
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <Lock className="w-3 h-3" />
              <span>Upload enabled once status is Completed</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                key: 'relieving' as const,
                label: 'Relieving Letter',
                fileId: req.relievingLetterFileId,
                fileUrl: req.relievingLetterUrl,
                fileName: req.relievingLetterName,
                inputRef: relievingInputRef,
              },
              {
                key: 'experience' as const,
                label: 'Experience Letter',
                fileId: req.experienceLetterFileId,
                fileUrl: req.experienceLetterUrl,
                fileName: req.experienceLetterName,
                inputRef: experienceInputRef,
              },
            ] as const
          ).map((slot) => {
            const hasFile = Boolean(slot.fileId || slot.fileUrl);
            const isUploading = uploadingLetter === slot.key;
            const isDownloading = downloadingLetter === slot.key;

            return (
              <div
                key={slot.key}
                className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>{slot.label}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {isUploading
                      ? `Uploading... ${uploadPct}%`
                      : hasFile
                      ? slot.fileName || 'Uploaded letter'
                      : 'Not uploaded yet'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {hasFile && (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => handleDownloadLetter(slot.key)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isDownloading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3 text-emerald-400" />
                      )}
                      <span>Download</span>
                    </button>
                  )}

                  <input
                    ref={slot.inputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleUploadLetter(slot.key, e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={!canUploadLetters || isUploading || busy}
                    onClick={() => slot.inputRef.current?.click()}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                      canUploadLetters
                        ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                        : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isUploading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Upload className="w-3 h-3" />
                    )}
                    <span>{hasFile ? 'Replace' : 'Upload'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsible Status History Timeline */}
      <div className="pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => setHistoryOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white cursor-pointer py-1"
        >
          <span className="inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-400" />
            <span>Status History ({sortedHistory.length})</span>
          </span>
          {historyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {historyOpen && (
          <div className="mt-2 space-y-2">
            {sortedHistory.map((entry, idx) => (
              <div
                key={`${entry.at}-${idx}`}
                className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-1.5"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-white">
                    {entry.from
                      ? `${RESIGNATION_STATUS_LABELS[entry.from]} → ${RESIGNATION_STATUS_LABELS[entry.to]}`
                      : RESIGNATION_STATUS_LABELS[entry.to]}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    By {entry.byName} ({entry.role.replace(/_/g, ' ')})
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums shrink-0 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{formatHistoryTimestamp(entry.at)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminResignationsPanel: React.FC<AdminResignationsPanelProps> = ({
  actor,
  actorDisplayName,
  resignations,
  onOpenEmployeeProfile,
  onNotify,
}) => {
  const isSuperAdmin = actor.role === 'super_admin';
  const todayIst = getIstDateKey();

  const [groupTab, setGroupTab] = useState<'active' | 'closed'>('active');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | CanonicalResignationStatus>('all');
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  // One-time safe legacy migration + console audit (never deletes anything)
  useEffect(() => {
    if (resignations.length === 0) return;
    runOneTimeResignationMigration(actor, resignations).catch(() => {});
  }, [actor.uid, resignations.length]);

  // Reset status filter when switching Active <-> Closed sub-tabs
  useEffect(() => {
    setStatusFilter('all');
  }, [groupTab]);

  const counts = useMemo(() => {
    const visible = resignations.filter((r) => (isSuperAdmin && showArchived ? true : !r.archived));
    let active = 0;
    let closed = 0;
    for (const r of visible) {
      if (isActiveResignationStatus(r.status)) active += 1;
      else closed += 1;
    }
    return { active, closed };
  }, [resignations, isSuperAdmin, showArchived]);

  const filteredList = useMemo(
    () =>
      filterAndSortAdminResignations(resignations, {
        group: groupTab,
        searchQuery,
        statusFilter,
        showArchived: isSuperAdmin && showArchived,
      }),
    [resignations, groupTab, searchQuery, statusFilter, isSuperAdmin, showArchived]
  );

  const statusFilterOptions =
    groupTab === 'active' ? ACTIVE_RESIGNATION_STATUSES : CLOSED_RESIGNATION_STATUSES;

  return (
    <div className="space-y-4">
      {panelError && (
        <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{panelError}</span>
          <button
            type="button"
            onClick={() => setPanelError(null)}
            className="text-rose-300 hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active / Closed Sub-tabs + Search, Status Filter, Super Admin Show Archived */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 self-start">
          <button
            type="button"
            data-testid="resignations-subtab-active"
            onClick={() => setGroupTab('active')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
              groupTab === 'active'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>Active</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                groupTab === 'active' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {counts.active}
            </span>
          </button>
          <button
            type="button"
            data-testid="resignations-subtab-closed"
            onClick={() => setGroupTab('closed')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
              groupTab === 'closed'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>Closed</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                groupTab === 'closed' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {counts.closed}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, or department..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>

          <select
            aria-label="Filter resignations by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | CanonicalResignationStatus)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          >
            <option value="all">
              {groupTab === 'active' ? 'All Active Statuses' : 'All Closed Statuses'}
            </option>
            {statusFilterOptions.map((st) => (
              <option key={st} value={st}>
                {RESIGNATION_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          {isSuperAdmin && (
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded accent-amber-500"
              />
              <span>Show archived</span>
            </label>
          )}
        </div>
      </div>

      {/* Cards List */}
      {filteredList.length === 0 ? (
        <HrEmptyState
          icon={DoorOpen}
          title={
            groupTab === 'active'
              ? 'No active resignation requests'
              : 'No closed resignation records'
          }
          hint={
            searchQuery || statusFilter !== 'all'
              ? 'Try clearing your search or status filter to view matching resignations.'
              : groupTab === 'active'
              ? 'New resignation submissions and notice period exits will appear here sorted by nearest Last Working Day.'
              : 'Completed, rejected, and withdrawn resignations will appear here.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredList.map((req) => (
            <AdminResignationCard
              key={req.id}
              actor={actor}
              actorDisplayName={actorDisplayName}
              resignation={req}
              todayIst={todayIst}
              onOpenEmployeeProfile={onOpenEmployeeProfile}
              onNotify={onNotify}
              onError={setPanelError}
            />
          ))}
        </div>
      )}
    </div>
  );
};
