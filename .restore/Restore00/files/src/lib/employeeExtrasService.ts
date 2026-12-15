import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase.ts';
import { AdminActor, logAdminActivity } from './adminService.ts';
import { hrCorrectAttendance } from './hrService.ts';
import {
  AttendanceCorrectionRequest,
  CanonicalResignationStatus,
  CompanyHoliday,
  CompanyHolidayType,
  CompanyNotice,
  CompanyNoticePriority,
  DailyWorkReport,
  EmployeeDocumentCategory,
  EmployeeDocumentFileRecord,
  EmployeeDocumentRecord,
  EmployeeNoticeRead,
  EmployeeRecord,
  ExitChecklist,
  HrNotificationRecord,
  NoticeAttachmentChunk,
  NoticeAttachmentKind,
  NoticeAttachmentRecord,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationInternalNotesDoc,
  ResignationReasonCategory,
  ResignationRequest,
  ResignationStatusHistoryEntry,
} from '../types/index.ts';
import { canAccessHr } from '../utils/adminLogic.ts';
import { assertValidUploadFile } from '../utils/securityUtils.ts';
import {
  classifyEmployeeDocumentFile,
  classifyNoticeAttachment,
  computePayslipTotals,
  computeUploadProgressPercent,
  DEFAULT_COMPANY_HOLIDAYS_2026,
  detectEmployeeDocumentKind,
  detectNoticeAttachmentKind,
  isValidExternalDocumentUrl,
  resolveEmployeeDocumentDownloadFilename,
  resolveNoticeDownloadFilename,
  shouldOptimizeImageBeforeUpload,
  splitBase64IntoChunks,
  validateAttendanceCorrectionForm,
  validateDailyReportForm,
  validatePayslipForm,
  validateProfileUpdateForm,
} from '../utils/employeePortalLogic.ts';
import {
  analyzeResignationsForMigration,
  canEditClearanceInStatus,
  canUploadLettersInStatus,
  DEFAULT_NORMALIZED_CLEARANCE,
  isActiveResignationStatus,
  isFinalResignationStatus,
  normalizeExitChecklist,
  normalizeResignationRecord,
  normalizeResignationStatus,
  RESIGNATION_STATUS_LABELS,
  validateArchiveAction,
  validateOptimisticConcurrency,
  validateResignationSubmission,
  validateStatusTransition,
} from '../utils/resignationWorkflowLogic.ts';
import { getIstDateKey } from '../utils/hrLogic.ts';

function assertHrAccess(actor: AdminActor | null | undefined): asserts actor is AdminActor {
  if (!actor || !canAccessHr(actor.role)) {
    throw new Error('You do not have permission to manage HR records.');
  }
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/* ==================== PAYSLIPS ==================== */

export function subscribeMyPayslips(
  employeeUid: string,
  onData: (rows: PayslipRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'payslips'), where('employeeUid', '==', employeeUid), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as PayslipRecord), id: d.id }))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllPayslips(
  actor: AdminActor,
  onData: (rows: PayslipRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'payslips'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as PayslipRecord), id: d.id }))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || a.employeeName.localeCompare(b.employeeName));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function saveEmployeePayslip(
  actor: AdminActor,
  employee: EmployeeRecord,
  input: {
    monthKey: string;
    basicPay: number;
    hra: number;
    allowances: number;
    bonus: number;
    pfDeduction: number;
    taxDeduction: number;
    otherDeductions: number;
    paymentDate: string;
    paymentMode?: string;
    notes?: string;
    pdfUrl?: string;
    existingCreatedAt?: string;
  }
): Promise<PayslipRecord> {
  assertHrAccess(actor);
  const check = validatePayslipForm({
    employeeUid: employee.uid,
    monthKey: input.monthKey,
    paymentDate: input.paymentDate || '',
    basicPay: input.basicPay,
    hra: input.hra,
    allowances: input.allowances,
    bonus: input.bonus,
    pfDeduction: input.pfDeduction,
    taxDeduction: input.taxDeduction,
    otherDeductions: input.otherDeductions,
  });
  if (!check.isValid) {
    throw new Error(Object.values(check.errors)[0] || 'Please fix the highlighted payslip fields.');
  }

  const totals = computePayslipTotals(input);
  const now = new Date().toISOString();
  const id = `${employee.uid}_${input.monthKey.trim()}`;
  const payload: PayslipRecord = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    department: employee.department,
    designation: employee.designation,
    monthKey: input.monthKey.trim(),
    basicPay: Math.round(input.basicPay),
    hra: Math.round(input.hra),
    allowances: Math.round(input.allowances),
    bonus: Math.round(input.bonus),
    pfDeduction: Math.round(input.pfDeduction),
    taxDeduction: Math.round(input.taxDeduction),
    otherDeductions: Math.round(input.otherDeductions),
    grossPay: totals.grossPay,
    totalDeductions: totals.totalDeductions,
    netPay: totals.netPay,
    ...(input.paymentDate?.trim() ? { paymentDate: input.paymentDate.trim() } : {}),
    ...(input.paymentMode?.trim() ? { paymentMode: input.paymentMode.trim().slice(0, 80) } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 400) } : {}),
    ...(input.pdfUrl?.trim() ? { pdfUrl: input.pdfUrl.trim().slice(0, 1000) } : {}),
    createdAt: input.existingCreatedAt || now,
    updatedAt: now,
    createdByUid: actor.uid,
  };

  try {
    await setDoc(doc(db, 'payslips', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payslips/${id}`);
    throw err;
  }
}

export async function deleteEmployeePayslip(actor: AdminActor, payslipId: string): Promise<void> {
  assertHrAccess(actor);
  try {
    await deleteDoc(doc(db, 'payslips', payslipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `payslips/${payslipId}`);
  }
}

/* ==================== ATTENDANCE CORRECTION REQUESTS ==================== */

export function subscribeMyAttendanceCorrections(
  employeeUid: string,
  onData: (rows: AttendanceCorrectionRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'attendanceCorrections'),
    where('employeeUid', '==', employeeUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as AttendanceCorrectionRequest), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllAttendanceCorrections(
  actor: AdminActor,
  onData: (rows: AttendanceCorrectionRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'attendanceCorrections'), limit(400));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as AttendanceCorrectionRequest), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function submitAttendanceCorrection(
  employee: EmployeeRecord,
  input: {
    workDate: string;
    requestedPunchIn: string;
    requestedPunchOut: string;
    reason: string;
  }
): Promise<AttendanceCorrectionRequest> {
  const check = validateAttendanceCorrectionForm(input);
  if (!check.isValid) {
    throw new Error(Object.values(check.errors)[0] || 'Please check the attendance correction fields.');
  }
  const now = new Date().toISOString();
  const id = makeDocId('attcorr');
  const payload: AttendanceCorrectionRequest = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    workDate: input.workDate.trim(),
    requestedPunchIn: input.requestedPunchIn.trim(),
    requestedPunchOut: input.requestedPunchOut.trim(),
    reason: input.reason.trim(),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'attendanceCorrections', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendanceCorrections/${id}`);
    throw err;
  }
}

export async function cancelMyAttendanceCorrection(reqId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendanceCorrections', reqId), {
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendanceCorrections/${reqId}`);
  }
}

export async function reviewAttendanceCorrection(
  actor: AdminActor,
  request: AttendanceCorrectionRequest,
  decision: 'approved' | 'rejected',
  reviewNote: string,
  applyToAttendance: boolean = true
): Promise<void> {
  assertHrAccess(actor);
  const now = new Date().toISOString();
  const cleanNote = reviewNote.trim().slice(0, 400);

  if (decision === 'approved' && applyToAttendance) {
    const recordId = `${request.employeeUid}_${request.workDate}`;
    const existingSnap = await getDoc(doc(db, 'attendance', recordId));
    const existingCreatedAt =
      existingSnap.exists() && typeof existingSnap.data()?.createdAt === 'string'
        ? (existingSnap.data().createdAt as string)
        : undefined;

    await hrCorrectAttendance(actor, {
      employee: {
        uid: request.employeeUid,
        employeeId: request.employeeId,
        fullName: request.employeeName,
        email: '',
        phone: '',
        department: '',
        designation: '',
        joiningDate: request.workDate,
        active: true,
        createdAt: now,
        updatedAt: now,
        createdByUid: actor.uid,
      },
      workDate: request.workDate,
      punchInHHMM: request.requestedPunchIn,
      punchOutHHMM: request.requestedPunchOut || '',
      editNote: cleanNote || `Approved correction: ${request.reason.slice(0, 180)}`,
      existingRecord: existingCreatedAt
        ? {
            id: recordId,
            employeeUid: request.employeeUid,
            employeeId: request.employeeId,
            workDate: request.workDate,
            punchInAt: null,
            punchOutAt: null,
            createdAt: existingCreatedAt,
          }
        : null,
    });
  }

  try {
    await updateDoc(doc(db, 'attendanceCorrections', request.id), {
      status: decision,
      reviewedByUid: actor.uid,
      reviewedAt: now,
      reviewNote: cleanNote,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendanceCorrections/${request.id}`);
  }
}

/* ==================== COMPANY HOLIDAYS ==================== */

export function subscribeCompanyHolidays(
  onData: (rows: CompanyHoliday[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'companyHolidays'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as CompanyHoliday), id: d.id }))
        .sort((a, b) => a.date.localeCompare(b.date));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function saveCompanyHoliday(
  actor: AdminActor,
  input: {
    id?: string;
    date: string;
    name: string;
    type: CompanyHolidayType;
    description?: string;
    existingCreatedAt?: string;
  }
): Promise<CompanyHoliday> {
  assertHrAccess(actor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    throw new Error('Select a valid holiday date.');
  }
  if (input.name.trim().length < 2) {
    throw new Error('Enter a holiday name (at least 2 characters).');
  }
  const now = new Date().toISOString();
  const id = input.id || makeDocId(`hol_${input.date.trim()}`);
  const payload: CompanyHoliday = {
    id,
    date: input.date.trim(),
    name: input.name.trim().slice(0, 140),
    type: input.type,
    ...(input.description?.trim() ? { description: input.description.trim().slice(0, 300) } : {}),
    createdAt: input.existingCreatedAt || now,
    updatedAt: now,
    createdByUid: actor.uid,
  };
  try {
    await setDoc(doc(db, 'companyHolidays', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `companyHolidays/${id}`);
    throw err;
  }
}

export async function deleteCompanyHoliday(actor: AdminActor, holidayId: string): Promise<void> {
  assertHrAccess(actor);
  try {
    await deleteDoc(doc(db, 'companyHolidays', holidayId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `companyHolidays/${holidayId}`);
  }
}

export async function seedDefaultHolidays2026(
  actor: AdminActor,
  existingHolidays: CompanyHoliday[]
): Promise<number> {
  assertHrAccess(actor);
  const existingDates = new Set(existingHolidays.map((h) => h.date));
  let added = 0;
  for (const item of DEFAULT_COMPANY_HOLIDAYS_2026) {
    if (existingDates.has(item.date)) continue;
    await saveCompanyHoliday(actor, {
      id: `hol_${item.date}`,
      date: item.date,
      name: item.name,
      type: item.type,
      description: item.description,
    });
    added += 1;
  }
  return added;
}

/* ==================== COMPANY NOTICES & READ RECEIPTS ==================== */

export function subscribeCompanyNotices(
  onData: (rows: CompanyNotice[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'companyNotices'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as CompanyNotice), id: d.id }))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt);
        });
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeMyNoticeReads(
  employeeUid: string,
  onData: (readIds: Set<string>) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'employeeNoticeReads'),
    where('employeeUid', '==', employeeUid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const set = new Set<string>();
      for (const d of snap.docs) {
        const data = d.data() as EmployeeNoticeRead;
        if (data.noticeId) set.add(data.noticeId);
      }
      onData(set);
    },
    (err) => onError?.(err)
  );
}

export async function markNoticeAsRead(employeeUid: string, noticeId: string): Promise<void> {
  const readId = `${employeeUid}_${noticeId}`;
  const payload: EmployeeNoticeRead = {
    id: readId,
    employeeUid,
    noticeId,
    readAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'employeeNoticeReads', readId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employeeNoticeReads/${readId}`);
  }
}

const CHUNK_BATCH_CONCURRENCY = 4;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Downscales & compresses large scans/camera photos (> 360 KB) into crisp web-ready images
 * so they upload in a single Firestore write (~250ms) instead of many chunks.
 * PDFs, GIFs, and already-small images are always returned untouched.
 */
async function maybeOptimizeImageBlob(
  file: File,
  mimeType: string,
  sanitizedName: string
): Promise<{ blob: Blob; mimeType: string; fileName: string; sizeBytes: number; wasOptimized: boolean }> {
  if (
    !shouldOptimizeImageBeforeUpload(mimeType, file.size) ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return { blob: file, mimeType, fileName: sanitizedName, sizeBytes: file.size, wasOptimized: false };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const maxEdge = 2000;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, mimeType, fileName: sanitizedName, sizeBytes: file.size, wasOptimized: false };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const targetMime = mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const optimizedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, 0.85)
    );

    if (
      optimizedBlob &&
      optimizedBlob.size > 0 &&
      optimizedBlob.size < file.size * 0.9 &&
      (optimizedBlob.type === 'image/jpeg' || optimizedBlob.type === 'image/webp' || optimizedBlob.type === 'image/png')
    ) {
      const ext = optimizedBlob.type === 'image/jpeg' ? 'jpg' : optimizedBlob.type === 'image/webp' ? 'webp' : 'png';
      const stem = sanitizedName.replace(/\.[^.]+$/, '') || 'document_image';
      return {
        blob: optimizedBlob,
        mimeType: optimizedBlob.type,
        fileName: `${stem}.${ext}`,
        sizeBytes: optimizedBlob.size,
        wasOptimized: true,
      };
    }
  } catch {
    // Gracefully keep original file if canvas optimization fails
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  return { blob: file, mimeType, fileName: sanitizedName, sizeBytes: file.size, wasOptimized: false };
}

async function writeChunksInParallel(
  parentCollection: 'noticeAttachments' | 'employeeDocumentFiles',
  parentId: string,
  chunks: string[],
  onChunkWritten?: (writtenCount: number) => void
): Promise<void> {
  let written = 0;
  for (let start = 0; start < chunks.length; start += CHUNK_BATCH_CONCURRENCY) {
    const batch = chunks.slice(start, start + CHUNK_BATCH_CONCURRENCY);
    await Promise.all(
      batch.map(async (chunkData, offset) => {
        const index = start + offset;
        const chunkPayload: NoticeAttachmentChunk = { index, data: chunkData };
        await setDoc(doc(db, parentCollection, parentId, 'chunks', `c_${index}`), chunkPayload);
        written += 1;
        onChunkWritten?.(written);
      })
    );
  }
}

async function readChunksInParallel(
  parentCollection: 'noticeAttachments' | 'employeeDocumentFiles',
  parentId: string,
  chunkCount: number
): Promise<string> {
  const parts = new Array<string>(chunkCount);
  for (let start = 0; start < chunkCount; start += CHUNK_BATCH_CONCURRENCY) {
    const end = Math.min(chunkCount, start + CHUNK_BATCH_CONCURRENCY);
    const indices: number[] = [];
    for (let i = start; i < end; i += 1) indices.push(i);
    await Promise.all(
      indices.map(async (index) => {
        const chunkSnap = await getDoc(
          doc(db, parentCollection, parentId, 'chunks', `c_${index}`)
        );
        if (!chunkSnap.exists()) {
          throw new Error('Stored file data is incomplete.');
        }
        const chunkData = chunkSnap.data() as NoticeAttachmentChunk;
        parts[index] = chunkData.data;
      })
    );
  }
  return parts.join('');
}

export async function uploadNoticeAttachmentToFirestore(
  actor: AdminActor,
  file: File
): Promise<{
  attachmentId: string;
  attachmentName: string;
  attachmentMimeType: string;
  attachmentKind: NoticeAttachmentKind;
  attachmentSize: number;
}> {
  assertHrAccess(actor);
  const check = classifyNoticeAttachment(file);
  if (!check.valid) {
    throw new Error(check.error);
  }
  await assertValidUploadFile(file, { allowPdf: true });

  const prepared = await maybeOptimizeImageBlob(file, check.mimeType, check.sanitizedName);
  const base64 = await blobToBase64(prepared.blob);
  if (!base64) {
    throw new Error('Selected file could not be encoded.');
  }

  const chunks = splitBase64IntoChunks(base64);
  if (chunks.length === 0 || chunks.length > 16) {
    throw new Error('File is too large to attach. Please keep files under 5 MB.');
  }

  const attachmentId = makeDocId('natt');
  const now = new Date().toISOString();
  const isSingleInline = chunks.length === 1;

  const metaPayload: NoticeAttachmentRecord = {
    id: attachmentId,
    fileName: prepared.fileName,
    mimeType: prepared.mimeType,
    kind: check.kind,
    sizeBytes: prepared.sizeBytes,
    chunkCount: chunks.length,
    ...(isSingleInline ? { inlineData: chunks[0] } : {}),
    createdAt: now,
    createdByUid: actor.uid,
  };

  try {
    await setDoc(doc(db, 'noticeAttachments', attachmentId), metaPayload);
    if (!isSingleInline) {
      await writeChunksInParallel('noticeAttachments', attachmentId, chunks);
    }
    return {
      attachmentId,
      attachmentName: prepared.fileName,
      attachmentMimeType: prepared.mimeType,
      attachmentKind: check.kind,
      attachmentSize: prepared.sizeBytes,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `noticeAttachments/${attachmentId}`);
    throw err;
  }
}

export async function fetchNoticeAttachmentBlob(
  notice: Pick<
    CompanyNotice,
    'attachmentId' | 'attachmentUrl' | 'attachmentMimeType' | 'attachmentKind' | 'attachmentName' | 'title'
  >
): Promise<{ blob: Blob; fileName: string; kind: NoticeAttachmentKind; mimeType: string }> {
  const fallbackKind = detectNoticeAttachmentKind(notice);
  const fallbackMime =
    notice.attachmentMimeType || (fallbackKind === 'pdf' ? 'application/pdf' : 'image/png');

  if (notice.attachmentId) {
    const metaSnap = await getDoc(doc(db, 'noticeAttachments', notice.attachmentId));
    if (!metaSnap.exists()) {
      throw new Error('Attachment file was not found or may have been removed.');
    }
    const meta = metaSnap.data() as NoticeAttachmentRecord;
    const base64 = meta.inlineData || (await readChunksInParallel('noticeAttachments', notice.attachmentId, meta.chunkCount));

    const mimeType = meta.mimeType || fallbackMime;
    const kind = meta.kind || detectNoticeAttachmentKind({ attachmentMimeType: mimeType, attachmentName: meta.fileName });
    const fileName = resolveNoticeDownloadFilename({
      attachmentName: meta.fileName || notice.attachmentName,
      attachmentMimeType: mimeType,
      attachmentKind: kind,
      noticeTitle: notice.title,
    });
    return {
      blob: base64ToBlob(base64, mimeType),
      fileName,
      kind,
      mimeType,
    };
  }

  if (notice.attachmentUrl) {
    const res = await fetch(notice.attachmentUrl);
    if (!res.ok) {
      throw new Error('Could not fetch the notice attachment file.');
    }
    const rawBlob = await res.blob();
    const mimeType = rawBlob.type || fallbackMime;
    const kind = detectNoticeAttachmentKind({
      attachmentKind: notice.attachmentKind,
      attachmentMimeType: mimeType,
      attachmentName: notice.attachmentName,
      attachmentUrl: notice.attachmentUrl,
    });
    const fileName = resolveNoticeDownloadFilename({
      attachmentName: notice.attachmentName,
      attachmentMimeType: mimeType,
      attachmentKind: kind,
      attachmentUrl: notice.attachmentUrl,
      noticeTitle: notice.title,
    });
    const typedBlob = rawBlob.type ? rawBlob : new Blob([rawBlob], { type: mimeType });
    return { blob: typedBlob, fileName, kind, mimeType };
  }

  throw new Error('This notice does not have an attached file.');
}

export async function downloadNoticeAttachment(
  notice: Pick<
    CompanyNotice,
    'attachmentId' | 'attachmentUrl' | 'attachmentMimeType' | 'attachmentKind' | 'attachmentName' | 'title'
  >
): Promise<{ fileName: string; kind: NoticeAttachmentKind }> {
  const kind = detectNoticeAttachmentKind(notice);
  const fallbackName = resolveNoticeDownloadFilename({
    attachmentName: notice.attachmentName,
    attachmentMimeType: notice.attachmentMimeType,
    attachmentKind: kind,
    attachmentUrl: notice.attachmentUrl,
    noticeTitle: notice.title,
  });

  try {
    const fetched = await fetchNoticeAttachmentBlob(notice);
    const blobUrl = URL.createObjectURL(fetched.blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = fetched.fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    return { fileName: fetched.fileName, kind: fetched.kind };
  } catch (err) {
    // Graceful fallback if external attachmentUrl blocks CORS fetch
    if (notice.attachmentUrl && !notice.attachmentId) {
      const anchor = document.createElement('a');
      anchor.href = notice.attachmentUrl;
      anchor.download = fallbackName;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { fileName: fallbackName, kind };
    }
    throw err;
  }
}

export async function deleteNoticeAttachmentFromFirestore(
  actor: AdminActor,
  attachmentId: string
): Promise<void> {
  assertHrAccess(actor);
  if (!attachmentId) return;
  try {
    const metaSnap = await getDoc(doc(db, 'noticeAttachments', attachmentId));
    if (metaSnap.exists()) {
      const meta = metaSnap.data() as NoticeAttachmentRecord;
      if (meta.chunkCount > 1) {
        for (let i = 0; i < meta.chunkCount; i += 1) {
          await deleteDoc(doc(db, 'noticeAttachments', attachmentId, 'chunks', `c_${i}`)).catch(() => {});
        }
      }
      await deleteDoc(doc(db, 'noticeAttachments', attachmentId));
    }
  } catch {
    // Best-effort cleanup
  }
}

export async function saveCompanyNotice(
  actor: AdminActor,
  input: {
    id?: string;
    title: string;
    body: string;
    category: string;
    priority: CompanyNoticePriority;
    pinned: boolean;
    createdByName?: string;
    existingCreatedAt?: string;
    attachmentId?: string;
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentMimeType?: string;
    attachmentKind?: NoticeAttachmentKind;
    attachmentSize?: number;
  }
): Promise<CompanyNotice> {
  assertHrAccess(actor);
  const hasAttachment = Boolean(input.attachmentId?.trim() || input.attachmentUrl?.trim());
  if (input.title.trim().length < 3) throw new Error('Notice title must be at least 3 characters.');
  if (!hasAttachment && input.body.trim().length < 5) {
    throw new Error('Notice message must be at least 5 characters (or attach an Image / PDF file).');
  }
  const now = new Date().toISOString();
  const id = input.id || makeDocId('notice');
  const payload: CompanyNotice = {
    id,
    title: input.title.trim().slice(0, 180),
    body: input.body.trim().slice(0, 3000),
    category: (input.category.trim() || 'General').slice(0, 60),
    priority: input.priority,
    pinned: Boolean(input.pinned),
    publishedAt: input.existingCreatedAt || now,
    createdAt: input.existingCreatedAt || now,
    updatedAt: now,
    createdByUid: actor.uid,
    ...(input.createdByName?.trim()
      ? { createdByName: input.createdByName.trim().slice(0, 160) }
      : {}),
    ...(input.attachmentId?.trim() ? { attachmentId: input.attachmentId.trim().slice(0, 128) } : {}),
    ...(input.attachmentUrl?.trim() ? { attachmentUrl: input.attachmentUrl.trim().slice(0, 1500) } : {}),
    ...(input.attachmentName?.trim() ? { attachmentName: input.attachmentName.trim().slice(0, 240) } : {}),
    ...(input.attachmentMimeType?.trim() ? { attachmentMimeType: input.attachmentMimeType.trim() } : {}),
    ...(input.attachmentKind ? { attachmentKind: input.attachmentKind } : {}),
    ...(typeof input.attachmentSize === 'number' && input.attachmentSize >= 0
      ? { attachmentSize: Math.round(input.attachmentSize) }
      : {}),
  };
  try {
    await setDoc(doc(db, 'companyNotices', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `companyNotices/${id}`);
    throw err;
  }
}

export async function deleteCompanyNotice(
  actor: AdminActor,
  noticeId: string,
  attachmentId?: string
): Promise<void> {
  assertHrAccess(actor);
  try {
    await deleteDoc(doc(db, 'companyNotices', noticeId));
    if (attachmentId) {
      await deleteNoticeAttachmentFromFirestore(actor, attachmentId);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `companyNotices/${noticeId}`);
  }
}

/* ==================== EMPLOYEE DOCUMENTS ==================== */

export function subscribeMyEmployeeDocuments(
  employeeUid: string,
  onData: (rows: EmployeeDocumentRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'employeeDocuments'),
    where('employeeUid', '==', employeeUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as EmployeeDocumentRecord), id: d.id }))
        .sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllEmployeeDocuments(
  actor: AdminActor,
  onData: (rows: EmployeeDocumentRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'employeeDocuments'), limit(400));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as EmployeeDocumentRecord), id: d.id }))
        .sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function uploadEmployeeDocumentFileToFirestore(
  actor: AdminActor,
  employeeUid: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{
  fileId: string;
  fileName: string;
  fileMimeType: string;
  fileKind: NoticeAttachmentKind;
  fileSize: number;
  wasOptimized: boolean;
}> {
  assertHrAccess(actor);
  if (!employeeUid.trim()) {
    throw new Error('Please select an employee before uploading a document.');
  }

  const check = classifyEmployeeDocumentFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }
  await assertValidUploadFile(file, { allowPdf: true });

  onProgress?.(10);
  const prepared = await maybeOptimizeImageBlob(file, check.mimeType, check.sanitizedName);
  onProgress?.(25);

  const base64 = await blobToBase64(prepared.blob);
  if (!base64) {
    throw new Error('Selected file could not be encoded.');
  }

  const chunks = splitBase64IntoChunks(base64);
  if (chunks.length === 0 || chunks.length > 16) {
    throw new Error('File is too large for database storage. Please keep files under 5 MB.');
  }

  const fileId = makeDocId('empfile');
  const now = new Date().toISOString();
  const isSingleInline = chunks.length === 1;
  const totalSteps = isSingleInline ? 1 : chunks.length + 1;

  const metaPayload: EmployeeDocumentFileRecord = {
    id: fileId,
    employeeUid: employeeUid.trim(),
    fileName: prepared.fileName,
    mimeType: prepared.mimeType,
    kind: check.kind,
    sizeBytes: prepared.sizeBytes,
    chunkCount: chunks.length,
    ...(isSingleInline ? { inlineData: chunks[0] } : {}),
    createdAt: now,
    createdByUid: actor.uid,
  };

  try {
    onProgress?.(35);
    await setDoc(doc(db, 'employeeDocumentFiles', fileId), metaPayload);
    if (!isSingleInline) {
      await writeChunksInParallel('employeeDocumentFiles', fileId, chunks, (written) => {
        const pct = 35 + Math.round((computeUploadProgressPercent(written, totalSteps) / 100) * 60);
        onProgress?.(Math.min(95, pct));
      });
    }
    onProgress?.(100);
    return {
      fileId,
      fileName: prepared.fileName,
      fileMimeType: prepared.mimeType,
      fileKind: check.kind,
      fileSize: prepared.sizeBytes,
      wasOptimized: prepared.wasOptimized,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `employeeDocumentFiles/${fileId}`);
    throw err;
  }
}

export async function fetchEmployeeDocumentBlob(
  docItem: Pick<
    EmployeeDocumentRecord,
    'fileId' | 'fileUrl' | 'fileMimeType' | 'fileKind' | 'fileName' | 'title'
  >
): Promise<{ blob: Blob; fileName: string; kind: NoticeAttachmentKind; mimeType: string }> {
  const fallbackKind = detectEmployeeDocumentKind(docItem);
  const fallbackMime =
    docItem.fileMimeType || (fallbackKind === 'pdf' ? 'application/pdf' : 'image/png');

  if (docItem.fileId) {
    try {
      const metaSnap = await getDoc(doc(db, 'employeeDocumentFiles', docItem.fileId));
      if (!metaSnap.exists()) {
        throw new Error('Document file was not found in the database or may have been removed.');
      }
      const meta = metaSnap.data() as EmployeeDocumentFileRecord;
      const base64 =
        meta.inlineData ||
        (await readChunksInParallel('employeeDocumentFiles', docItem.fileId, meta.chunkCount));

      const mimeType = meta.mimeType || fallbackMime;
      const kind =
        meta.kind ||
        detectEmployeeDocumentKind({ fileMimeType: mimeType, fileName: meta.fileName });
      const fileName = resolveEmployeeDocumentDownloadFilename({
        fileName: meta.fileName || docItem.fileName,
        fileMimeType: mimeType,
        fileKind: kind,
        title: docItem.title,
      });

      return {
        blob: base64ToBlob(base64, mimeType),
        fileName,
        kind,
        mimeType,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.GET, `employeeDocumentFiles/${docItem.fileId}`);
      throw err;
    }
  }

  if (docItem.fileUrl) {
    const res = await fetch(docItem.fileUrl);
    if (!res.ok) {
      throw new Error('Could not fetch the linked document file.');
    }
    const rawBlob = await res.blob();
    const mimeType = rawBlob.type || fallbackMime;
    const kind = detectEmployeeDocumentKind({
      fileKind: docItem.fileKind,
      fileMimeType: mimeType,
      fileName: docItem.fileName,
      fileUrl: docItem.fileUrl,
    });
    const fileName = resolveEmployeeDocumentDownloadFilename({
      fileName: docItem.fileName,
      fileMimeType: mimeType,
      fileKind: kind,
      fileUrl: docItem.fileUrl,
      title: docItem.title,
    });
    const typedBlob = rawBlob.type ? rawBlob : new Blob([rawBlob], { type: mimeType });
    return { blob: typedBlob, fileName, kind, mimeType };
  }

  throw new Error('This document does not have a stored file or valid link.');
}

export async function downloadEmployeeDocument(
  docItem: Pick<
    EmployeeDocumentRecord,
    'fileId' | 'fileUrl' | 'fileMimeType' | 'fileKind' | 'fileName' | 'title'
  >
): Promise<{ fileName: string; kind: NoticeAttachmentKind }> {
  const kind = detectEmployeeDocumentKind(docItem);
  const fallbackName = resolveEmployeeDocumentDownloadFilename(docItem);

  try {
    const fetched = await fetchEmployeeDocumentBlob(docItem);
    const blobUrl = URL.createObjectURL(fetched.blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = fetched.fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    return { fileName: fetched.fileName, kind: fetched.kind };
  } catch (err) {
    // Graceful fallback if an external fileUrl blocks CORS fetch
    if (docItem.fileUrl && !docItem.fileId) {
      const anchor = document.createElement('a');
      anchor.href = docItem.fileUrl;
      anchor.download = fallbackName;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { fileName: fallbackName, kind };
    }
    throw err;
  }
}

export async function deleteEmployeeDocumentFileFromFirestore(
  actor: AdminActor,
  fileId?: string
): Promise<void> {
  assertHrAccess(actor);
  if (!fileId) return;
  try {
    const metaSnap = await getDoc(doc(db, 'employeeDocumentFiles', fileId));
    if (metaSnap.exists()) {
      const meta = metaSnap.data() as EmployeeDocumentFileRecord;
      if (meta.chunkCount > 1) {
        const indices = Array.from({ length: meta.chunkCount }, (_, i) => i);
        await Promise.all(
          indices.map((i) =>
            deleteDoc(doc(db, 'employeeDocumentFiles', fileId, 'chunks', `c_${i}`)).catch(() => {})
          )
        );
      }
      await deleteDoc(doc(db, 'employeeDocumentFiles', fileId));
    }
  } catch {
    // Best-effort cleanup so orphaned chunks do not block metadata deletion
  }
}

export async function saveEmployeeDocumentRecord(
  actor: AdminActor,
  employee: EmployeeRecord,
  input: {
    category: EmployeeDocumentCategory;
    title: string;
    fileId?: string;
    fileUrl?: string;
    fileName?: string;
    fileMimeType?: string;
    fileKind?: NoticeAttachmentKind;
    fileSize?: number;
    notes?: string;
  }
): Promise<EmployeeDocumentRecord> {
  assertHrAccess(actor);
  if (input.title.trim().length < 2) throw new Error('Document title must be at least 2 characters.');
  const cleanFileId = input.fileId?.trim() || '';
  const cleanFileUrl = input.fileUrl?.trim() || '';
  if (!cleanFileId && !isValidExternalDocumentUrl(cleanFileUrl)) {
    throw new Error('Upload a PDF/Image file or provide a valid https:// document link.');
  }
  const now = new Date().toISOString();
  const id = makeDocId('empdoc');
  const payload: EmployeeDocumentRecord = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    category: input.category,
    title: input.title.trim().slice(0, 180),
    ...(cleanFileUrl ? { fileUrl: cleanFileUrl.slice(0, 1500) } : {}),
    ...(cleanFileId ? { fileId: cleanFileId.slice(0, 128) } : {}),
    ...(input.fileName?.trim() ? { fileName: input.fileName.trim().slice(0, 240) } : {}),
    ...(input.fileMimeType?.trim() ? { fileMimeType: input.fileMimeType.trim() } : {}),
    ...(input.fileKind ? { fileKind: input.fileKind } : {}),
    ...(typeof input.fileSize === 'number' && input.fileSize >= 0
      ? { fileSize: Math.round(input.fileSize) }
      : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 400) } : {}),
    uploadedAt: now,
    createdAt: now,
    updatedAt: now,
    uploadedByUid: actor.uid,
  };
  try {
    await setDoc(doc(db, 'employeeDocuments', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `employeeDocuments/${id}`);
    throw err;
  }
}

export async function deleteEmployeeDocumentRecord(
  actor: AdminActor,
  docId: string,
  fileId?: string
): Promise<void> {
  assertHrAccess(actor);
  try {
    await deleteDoc(doc(db, 'employeeDocuments', docId));
    if (fileId) {
      await deleteEmployeeDocumentFileFromFirestore(actor, fileId);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employeeDocuments/${docId}`);
  }
}

/* ==================== RESIGNATION & EXIT WORKFLOW ==================== */

function assertSuperAdminAccess(actor: AdminActor | null | undefined): asserts actor is AdminActor {
  if (!actor || actor.role !== 'super_admin') {
    throw new Error('Only a Super Admin can perform this action.');
  }
}

async function createHrNotificationDoc(input: {
  recipientType: 'employee' | 'hr';
  recipientUid: string;
  title: string;
  message: string;
  resignationId?: string;
  createdByUid: string;
}): Promise<void> {
  const id = makeDocId('notif');
  const payload: HrNotificationRecord = {
    id,
    recipientType: input.recipientType,
    recipientUid: input.recipientUid,
    title: input.title.trim().slice(0, 140),
    message: input.message.trim().slice(0, 500),
    ...(input.resignationId ? { resignationId: input.resignationId.slice(0, 128) } : {}),
    read: false,
    createdAt: new Date().toISOString(),
    createdByUid: input.createdByUid,
  };
  try {
    await setDoc(doc(db, 'hrNotifications', id), payload);
  } catch (err) {
    console.warn('[hrNotifications] Could not create in-app notification:', err);
  }
}

export function subscribeMyHrNotifications(
  employeeUid: string,
  onData: (rows: HrNotificationRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'hrNotifications'),
    where('recipientType', '==', 'employee'),
    where('recipientUid', '==', employeeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as HrNotificationRecord), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAdminHrNotifications(
  actor: AdminActor,
  onData: (rows: HrNotificationRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(
    collection(db, 'hrNotifications'),
    where('recipientType', '==', 'hr'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as HrNotificationRecord), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function markHrNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'hrNotifications', notifId), { read: true });
  } catch (err) {
    console.warn('[hrNotifications] Could not mark notification read:', err);
  }
}

export function subscribeMyResignations(
  employeeUid: string,
  onData: (rows: ResignationRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'resignationRequests'),
    where('employeeUid', '==', employeeUid),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizeResignationRecord({ ...(d.data() as ResignationRequest), id: d.id }))
        .filter((row) => !row.archived)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllResignations(
  actor: AdminActor,
  onData: (rows: ResignationRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'resignationRequests'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => normalizeResignationRecord({ ...(d.data() as ResignationRequest), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

let resignationMigrationRanInSession = false;

/**
 * One-time per-session safe migration & audit for HR/Super Admin:
 * - Maps legacy statuses ("Accepted" -> notice_period, title-cased -> snake_case) and backfills missing defaults.
 * - Flags duplicate active resignations and junk-text test records in the console ONLY (never deletes anything).
 */
export async function runOneTimeResignationMigration(
  actor: AdminActor,
  rawRecords: ResignationRequest[]
): Promise<{ migratedCount: number }> {
  assertHrAccess(actor);
  if (resignationMigrationRanInSession || rawRecords.length === 0) {
    return { migratedCount: 0 };
  }
  resignationMigrationRanInSession = true;

  const audit = analyzeResignationsForMigration(rawRecords);
  if (audit.duplicateActiveEmployees.length > 0) {
    console.warn(
      '[Resignation Migration Audit] Duplicate active resignations detected (no records deleted):',
      audit.duplicateActiveEmployees
    );
  }
  if (audit.junkTestRecords.length > 0) {
    console.warn(
      '[Resignation Migration Audit] Possible test/junk resignation records detected (no records deleted):',
      audit.junkTestRecords
    );
  }

  let migratedCount = 0;
  const now = new Date().toISOString();
  for (const item of audit.recordsNeedingMigration) {
    try {
      const updatePayload: Record<string, unknown> = {
        ...item.patch,
        reviewedByUid: actor.uid,
        reviewedAt: now,
        updatedAt: now,
      };
      await updateDoc(doc(db, 'resignationRequests', item.id), updatePayload);
      migratedCount += 1;
    } catch (err) {
      console.warn(`[Resignation Migration] Skipped ${item.id}:`, err);
    }
  }

  return { migratedCount };
}

export async function submitResignationRequest(
  employee: EmployeeRecord,
  input: {
    reasonCategory: ResignationReasonCategory;
    proposedLastWorkingDay: string;
    reason: string;
  }
): Promise<ResignationRequest> {
  const today = getIstDateKey();

  // Enforce one-active resignation per employee against live Firestore records first
  const existingSnap = await getDocs(
    query(
      collection(db, 'resignationRequests'),
      where('employeeUid', '==', employee.uid),
      limit(25)
    )
  );
  const existingRows = existingSnap.docs.map((d) => ({
    ...(d.data() as ResignationRequest),
    id: d.id,
  }));

  const check = validateResignationSubmission({
    reasonCategory: input.reasonCategory,
    reason: input.reason,
    proposedLastWorkingDay: input.proposedLastWorkingDay,
    existingResignations: existingRows,
    todayDateKey: today,
  });
  if (!check.isValid) {
    throw new Error(
      Object.values(check.errors)[0] || 'Please fix the highlighted resignation fields.'
    );
  }

  const now = new Date().toISOString();
  const id = makeDocId('resign');
  const initialHistory: ResignationStatusHistoryEntry[] = [
    {
      from: null,
      to: 'submitted',
      by: employee.uid,
      byName: employee.fullName,
      role: 'employee',
      at: now,
      note: 'Resignation submitted by employee',
    },
  ];

  const payload: ResignationRequest = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    department: employee.department,
    designation: employee.designation,
    reasonCategory: input.reasonCategory,
    submittedDate: today,
    proposedLastWorkingDay: input.proposedLastWorkingDay.trim(),
    noticePeriodDays: 30,
    reason: input.reason.trim().slice(0, 1000),
    status: 'submitted',
    exitChecklist: { ...DEFAULT_NORMALIZED_CLEARANCE },
    archived: false,
    statusHistory: initialHistory,
    createdAt: now,
    updatedAt: now,
  };

  const resignRef = doc(db, 'resignationRequests', id);
  const lockRef = doc(db, 'resignationActiveLocks', employee.uid);

  try {
    await runTransaction(db, async (tx) => {
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        throw new Error(
          'You already have an active resignation request. Withdraw it first before submitting a new one.'
        );
      }
      tx.set(resignRef, payload);
      tx.set(lockRef, {
        employeeUid: employee.uid,
        activeResignationId: id,
        updatedAt: now,
      });
    });

    await createHrNotificationDoc({
      recipientType: 'hr',
      recipientUid: 'hr_team',
      title: `New Resignation · ${employee.fullName}`,
      message: `${employee.fullName} (ID ${employee.employeeId}) submitted a resignation with proposed LWD ${payload.proposedLastWorkingDay}.`,
      resignationId: id,
      createdByUid: employee.uid,
    });

    return payload;
  } catch (err) {
    if (err instanceof Error && err.message.includes('already have an active resignation')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `resignationRequests/${id}`);
    throw err;
  }
}

export async function withdrawMyResignation(
  employee: EmployeeRecord,
  reqId: string,
  expectedUpdatedAt?: string,
  withdrawnNote?: string
): Promise<void> {
  const resignRef = doc(db, 'resignationRequests', reqId);
  const lockRef = doc(db, 'resignationActiveLocks', employee.uid);
  const now = new Date().toISOString();
  const cleanNote = (withdrawnNote || '').trim().slice(0, 600);

  try {
    await runTransaction(db, async (tx) => {
      const [snap, lockSnap] = await Promise.all([tx.get(resignRef), tx.get(lockRef)]);
      if (!snap.exists()) {
        throw new Error('Resignation request was not found.');
      }
      const current = normalizeResignationRecord({
        ...(snap.data() as ResignationRequest),
        id: snap.id,
      });

      const conc = validateOptimisticConcurrency(current.updatedAt, expectedUpdatedAt);
      if (!conc.ok) {
        throw new Error(conc.error);
      }

      const check = validateStatusTransition({
        currentStatus: current.status,
        targetStatus: 'withdrawn',
        actorRole: 'employee',
      });
      if (!check.valid) {
        throw new Error(check.error || 'This resignation can no longer be withdrawn.');
      }

      const nextHistory: ResignationStatusHistoryEntry[] = [
        ...(current.statusHistory || []).slice(-39),
        {
          from: normalizeResignationStatus(current.status),
          to: 'withdrawn',
          by: employee.uid,
          byName: employee.fullName,
          role: 'employee',
          at: now,
          note: cleanNote || 'Withdrawn by employee',
        },
      ];

      tx.update(resignRef, {
        status: 'withdrawn',
        withdrawnBy: 'employee',
        withdrawnNote: cleanNote,
        statusHistory: nextHistory,
        updatedAt: now,
      });

      if (lockSnap.exists()) {
        tx.delete(lockRef);
      }
    });

    await createHrNotificationDoc({
      recipientType: 'hr',
      recipientUid: 'hr_team',
      title: `Resignation Withdrawn · ${employee.fullName}`,
      message: `${employee.fullName} (ID ${employee.employeeId}) withdrew their resignation request.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
      resignationId: reqId,
      createdByUid: employee.uid,
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resignationRequests/${reqId}`);
    throw err;
  }
}

export async function transitionResignationStatusByHr(
  actor: AdminActor,
  actorDisplayName: string,
  resignation: ResignationRequest,
  input: {
    to: CanonicalResignationStatus;
    approvedLastWorkingDay?: string;
    noticePeriodDays?: number;
    baseDateKey?: string;
    rejectionReason?: string;
    note?: string;
    isReopen?: boolean;
  }
): Promise<void> {
  assertHrAccess(actor);
  if (input.isReopen) {
    assertSuperAdminAccess(actor);
  }

  const resignRef = doc(db, 'resignationRequests', resignation.id);
  const lockRef = doc(db, 'resignationActiveLocks', resignation.employeeUid);
  const todayIst = getIstDateKey();
  const now = new Date().toISOString();
  const actorName = (actorDisplayName || actor.email || 'HR Admin').trim().slice(0, 160);
  const cleanNote = (input.note || '').trim().slice(0, 500);
  const cleanReject = (input.rejectionReason || '').trim().slice(0, 600);

  let previousStatus: CanonicalResignationStatus = normalizeResignationStatus(resignation.status);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(resignRef);
      if (!snap.exists()) {
        throw new Error('Resignation request was not found.');
      }
      const current = normalizeResignationRecord({
        ...(snap.data() as ResignationRequest),
        id: snap.id,
      });
      previousStatus = normalizeResignationStatus(current.status);

      const conc = validateOptimisticConcurrency(current.updatedAt, resignation.updatedAt);
      if (!conc.ok) {
        throw new Error(conc.error);
      }

      const effectiveLwd = (
        input.approvedLastWorkingDay ??
        current.approvedLastWorkingDay ??
        ''
      ).trim();
      const effectiveNoticeDays =
        typeof input.noticePeriodDays === 'number'
          ? Math.max(0, Math.min(180, Math.round(input.noticePeriodDays)))
          : current.noticePeriodDays;

      const check = validateStatusTransition({
        currentStatus: current.status,
        targetStatus: input.to,
        actorRole: actor.role === 'super_admin' ? 'super_admin' : 'hr_admin',
        approvedLastWorkingDay: effectiveLwd,
        noticePeriodDays: effectiveNoticeDays,
        baseDateKey: input.baseDateKey || todayIst,
        rejectionReason: cleanReject,
        note: cleanNote,
        clearance: current.exitChecklist,
        todayDateKey: todayIst,
        isReopen: input.isReopen,
      });
      if (!check.valid) {
        throw new Error(check.error || 'Status transition is not allowed.');
      }

      const lockSnap = await tx.get(lockRef);

      if (input.isReopen && lockSnap.exists()) {
        const lockData = lockSnap.data() as { activeResignationId?: string };
        if (lockData.activeResignationId && lockData.activeResignationId !== resignation.id) {
          throw new Error(
            'Cannot reopen because this employee already has another active resignation request.'
          );
        }
      }

      const nextHistory: ResignationStatusHistoryEntry[] = [
        ...(current.statusHistory || []).slice(-39),
        {
          from: previousStatus,
          to: input.to,
          by: actor.uid,
          byName: actorName,
          role: actor.role,
          at: now,
          note:
            input.isReopen
              ? `Reopened by Super Admin: ${cleanNote}`
              : input.to === 'rejected'
              ? cleanReject
              : cleanNote || `Moved to ${RESIGNATION_STATUS_LABELS[input.to]}`,
        },
      ];

      if (input.isReopen) {
        tx.update(resignRef, {
          status: 'under_review',
          statusHistory: nextHistory,
          reviewedByUid: actor.uid,
          reviewedAt: now,
          updatedAt: now,
        });
        tx.set(lockRef, {
          employeeUid: current.employeeUid,
          activeResignationId: current.id,
          updatedAt: now,
        });
        return;
      }

      const updatePatch: Record<string, unknown> = {
        status: input.to,
        statusHistory: nextHistory,
        reviewedByUid: actor.uid,
        reviewedAt: now,
        updatedAt: now,
      };

      if (input.to === 'notice_period') {
        updatePatch.approvedLastWorkingDay = effectiveLwd;
        updatePatch.noticePeriodDays = effectiveNoticeDays;
      } else if (input.to === 'rejected') {
        updatePatch.rejectionReason = cleanReject;
      } else if (input.to === 'withdrawn') {
        updatePatch.withdrawnBy = 'hr';
        updatePatch.withdrawnNote = cleanNote;
      }

      tx.update(resignRef, updatePatch);

      if (isFinalResignationStatus(input.to) && lockSnap.exists()) {
        tx.delete(lockRef);
      } else if (isActiveResignationStatus(input.to) && !lockSnap.exists()) {
        tx.set(lockRef, {
          employeeUid: current.employeeUid,
          activeResignationId: current.id,
          updatedAt: now,
        });
      }
    });

    const actionVerb = input.isReopen
      ? 'resignation_reopened'
      : `resignation_status_${input.to}`;
    await logAdminActivity(actor, {
      action: actionVerb,
      targetCollection: 'resignationRequests',
      targetId: resignation.id,
      targetLabel: `${resignation.employeeName} (ID ${resignation.employeeId})`,
      details: `${actorName} changed resignation status from ${RESIGNATION_STATUS_LABELS[previousStatus]} to ${RESIGNATION_STATUS_LABELS[input.to]}${
        input.to === 'notice_period' && input.approvedLastWorkingDay
          ? ` (Approved LWD: ${input.approvedLastWorkingDay}, Notice: ${input.noticePeriodDays ?? resignation.noticePeriodDays}d)`
          : ''
      }${cleanReject ? ` · Reason: ${cleanReject}` : ''}${cleanNote ? ` · Note: ${cleanNote}` : ''}`,
    });

    await createHrNotificationDoc({
      recipientType: 'employee',
      recipientUid: resignation.employeeUid,
      title: `Resignation Status: ${RESIGNATION_STATUS_LABELS[input.to]}`,
      message: input.isReopen
        ? `Your resignation was reopened by HR administration and is now Under Review.`
        : input.to === 'notice_period'
        ? `Your resignation was accepted. Approved Last Working Day: ${input.approvedLastWorkingDay || resignation.approvedLastWorkingDay || resignation.proposedLastWorkingDay}.`
        : input.to === 'rejected'
        ? `Your resignation request was rejected. Reason: ${cleanReject}`
        : input.to === 'completed'
        ? `Your exit process has been marked Completed. Check your Resignation page for exit letters.`
        : `Your resignation status is now ${RESIGNATION_STATUS_LABELS[input.to]}.`,
      resignationId: resignation.id,
      createdByUid: actor.uid,
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resignationRequests/${resignation.id}`);
    throw err;
  }
}

export async function fetchResignationInternalNotes(
  actor: AdminActor,
  reqId: string
): Promise<string> {
  assertHrAccess(actor);
  try {
    const snap = await getDoc(doc(db, 'resignationRequests', reqId, 'hrPrivate', 'notes'));
    if (!snap.exists()) return '';
    const data = snap.data() as ResignationInternalNotesDoc;
    return typeof data.internalNotes === 'string' ? data.internalNotes : '';
  } catch {
    return '';
  }
}

export async function saveResignationDetailsByHr(
  actor: AdminActor,
  actorDisplayName: string,
  resignation: ResignationRequest,
  patch: {
    hrRemarks?: string;
    internalNotes?: string;
    internalNotesChanged?: boolean;
    exitChecklist?: ExitChecklist;
    exitFeedback?: string;
    approvedLastWorkingDay?: string;
    noticePeriodDays?: number;
  }
): Promise<void> {
  assertHrAccess(actor);
  const now = new Date().toISOString();
  const actorName = (actorDisplayName || actor.email || 'HR Admin').trim().slice(0, 160);
  const resignRef = doc(db, 'resignationRequests', resignation.id);

  let remarksChanged = false;
  const changedSummary: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(resignRef);
      if (!snap.exists()) {
        throw new Error('Resignation request was not found.');
      }
      const current = normalizeResignationRecord({
        ...(snap.data() as ResignationRequest),
        id: snap.id,
      });

      const conc = validateOptimisticConcurrency(current.updatedAt, resignation.updatedAt);
      if (!conc.ok) {
        throw new Error(conc.error);
      }

      const updateFields: Record<string, unknown> = {
        reviewedByUid: actor.uid,
        reviewedAt: now,
        updatedAt: now,
      };

      if (typeof patch.hrRemarks === 'string') {
        const cleanRemarks = patch.hrRemarks.trim().slice(0, 600);
        if (cleanRemarks !== (current.hrRemarks || '').trim()) {
          updateFields.hrRemarks = cleanRemarks;
          remarksChanged = Boolean(cleanRemarks);
          changedSummary.push('employee remarks');
        }
      }

      if (typeof patch.exitFeedback === 'string') {
        const cleanFeedback = patch.exitFeedback.trim().slice(0, 600);
        if (cleanFeedback !== (current.exitFeedback || '').trim()) {
          updateFields.exitFeedback = cleanFeedback;
          changedSummary.push('exit feedback');
        }
      }

      if (patch.exitChecklist) {
        const nextCl = normalizeExitChecklist(patch.exitChecklist);
        const curCl = normalizeExitChecklist(current.exitChecklist);
        const clChanged =
          nextCl.laptopReturned !== curCl.laptopReturned ||
          nextCl.idCardReturned !== curCl.idCardReturned ||
          nextCl.accessRevoked !== curCl.accessRevoked ||
          nextCl.handoverDone !== curCl.handoverDone ||
          nextCl.noDuesCleared !== curCl.noDuesCleared;
        if (clChanged) {
          if (!canEditClearanceInStatus(current.status)) {
            throw new Error('Clearance checklist can only be edited during Notice Period.');
          }
          updateFields.exitChecklist = nextCl;
          changedSummary.push('exit clearance checklist');
        }
      }

      if (
        typeof patch.approvedLastWorkingDay === 'string' &&
        patch.approvedLastWorkingDay.trim() &&
        patch.approvedLastWorkingDay.trim() !== (current.approvedLastWorkingDay || '')
      ) {
        if (normalizeResignationStatus(current.status) !== 'notice_period') {
          throw new Error('Approved LWD can only be adjusted during Notice Period.');
        }
        updateFields.approvedLastWorkingDay = patch.approvedLastWorkingDay.trim();
        changedSummary.push(`approved LWD (${patch.approvedLastWorkingDay.trim()})`);
      }

      if (
        typeof patch.noticePeriodDays === 'number' &&
        Math.round(patch.noticePeriodDays) !== current.noticePeriodDays
      ) {
        if (normalizeResignationStatus(current.status) !== 'notice_period') {
          throw new Error('Notice period days can only be edited by HR during active review/notice.');
        }
        const safeDays = Math.max(0, Math.min(180, Math.round(patch.noticePeriodDays)));
        updateFields.noticePeriodDays = safeDays;
        changedSummary.push(`notice period (${safeDays}d)`);
      }

      if (changedSummary.length > 0) {
        tx.update(resignRef, updateFields);
      }
    });

    // Save HR-only internal notes exclusively in isolated hrPrivate/notes subcollection
    if (patch.internalNotesChanged && typeof patch.internalNotes === 'string') {
      const notesPayload: ResignationInternalNotesDoc = {
        resignationId: resignation.id,
        internalNotes: patch.internalNotes.trim().slice(0, 2000),
        updatedAt: now,
        updatedByUid: actor.uid,
        updatedByName: actorName,
      };
      await setDoc(doc(db, 'resignationRequests', resignation.id, 'hrPrivate', 'notes'), notesPayload);
      changedSummary.push('internal HR notes');
    }

    if (changedSummary.length > 0) {
      await logAdminActivity(actor, {
        action: 'resignation_updated',
        targetCollection: 'resignationRequests',
        targetId: resignation.id,
        targetLabel: `${resignation.employeeName} (ID ${resignation.employeeId})`,
        details: `${actorName} updated ${changedSummary.join(', ')}.`,
      });
    }

    if (remarksChanged) {
      await createHrNotificationDoc({
        recipientType: 'employee',
        recipientUid: resignation.employeeUid,
        title: 'New HR Remarks on Resignation',
        message: `HR added remarks on your resignation: "${(patch.hrRemarks || '').trim().slice(0, 180)}"`,
        resignationId: resignation.id,
        createdByUid: actor.uid,
      });
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resignationRequests/${resignation.id}`);
    throw err;
  }
}

export async function uploadResignationLetterByHr(
  actor: AdminActor,
  actorDisplayName: string,
  resignation: ResignationRequest,
  letterType: 'relieving' | 'experience',
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ fileId: string; fileName: string }> {
  assertHrAccess(actor);
  if (!canUploadLettersInStatus(resignation.status)) {
    throw new Error('Exit letters can only be uploaded once the resignation status is Completed.');
  }

  const uploaded = await uploadEmployeeDocumentFileToFirestore(
    actor,
    resignation.employeeUid,
    file,
    onProgress
  );

  const now = new Date().toISOString();
  const actorName = (actorDisplayName || actor.email || 'HR Admin').trim().slice(0, 160);
  const resignRef = doc(db, 'resignationRequests', resignation.id);
  const oldFileId =
    letterType === 'relieving'
      ? resignation.relievingLetterFileId
      : resignation.experienceLetterFileId;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(resignRef);
      if (!snap.exists()) throw new Error('Resignation record not found.');
      const current = normalizeResignationRecord({
        ...(snap.data() as ResignationRequest),
        id: snap.id,
      });
      if (!canUploadLettersInStatus(current.status)) {
        throw new Error('Exit letters can only be uploaded when status is Completed.');
      }
      const conc = validateOptimisticConcurrency(current.updatedAt, resignation.updatedAt);
      if (!conc.ok) throw new Error(conc.error);

      const patch =
        letterType === 'relieving'
          ? {
              relievingLetterFileId: uploaded.fileId,
              relievingLetterName: uploaded.fileName,
              reviewedByUid: actor.uid,
              reviewedAt: now,
              updatedAt: now,
            }
          : {
              experienceLetterFileId: uploaded.fileId,
              experienceLetterName: uploaded.fileName,
              reviewedByUid: actor.uid,
              reviewedAt: now,
              updatedAt: now,
            };
      tx.update(resignRef, patch);
    });

    if (oldFileId && oldFileId !== uploaded.fileId) {
      await deleteEmployeeDocumentFileFromFirestore(actor, oldFileId).catch(() => {});
    }

    const label = letterType === 'relieving' ? 'Relieving Letter' : 'Experience Letter';
    await logAdminActivity(actor, {
      action: `resignation_${letterType}_letter_uploaded`,
      targetCollection: 'resignationRequests',
      targetId: resignation.id,
      targetLabel: `${resignation.employeeName} (ID ${resignation.employeeId})`,
      details: `${actorName} uploaded ${label} (${uploaded.fileName}).`,
    });

    await createHrNotificationDoc({
      recipientType: 'employee',
      recipientUid: resignation.employeeUid,
      title: `${label} Shared`,
      message: `HR uploaded your ${label} (${uploaded.fileName}). You can download it from the Resignation section.`,
      resignationId: resignation.id,
      createdByUid: actor.uid,
    });

    return { fileId: uploaded.fileId, fileName: uploaded.fileName };
  } catch (err) {
    await deleteEmployeeDocumentFileFromFirestore(actor, uploaded.fileId).catch(() => {});
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resignationRequests/${resignation.id}`);
    throw err;
  }
}

export async function downloadResignationLetter(meta: {
  fileId?: string;
  fileUrl?: string;
  fileName?: string;
  title: string;
}): Promise<{ fileName: string }> {
  return downloadEmployeeDocument({
    fileId: meta.fileId,
    fileUrl: meta.fileUrl,
    fileName: meta.fileName,
    title: meta.title,
  });
}

export async function archiveResignationBySuperAdmin(
  actor: AdminActor,
  actorDisplayName: string,
  resignation: ResignationRequest,
  archiveReason: string,
  archived: boolean = true
): Promise<void> {
  assertSuperAdminAccess(actor);
  const check = validateArchiveAction({ actorRole: actor.role, archiveReason });
  if (!check.valid) {
    throw new Error(check.error || 'Archive reason is required.');
  }

  const now = new Date().toISOString();
  const actorName = (actorDisplayName || actor.email || 'Super Admin').trim().slice(0, 160);
  const cleanReason = archiveReason.trim().slice(0, 400);
  const resignRef = doc(db, 'resignationRequests', resignation.id);
  const lockRef = doc(db, 'resignationActiveLocks', resignation.employeeUid);

  try {
    await runTransaction(db, async (tx) => {
      const [snap, lockSnap] = await Promise.all([tx.get(resignRef), tx.get(lockRef)]);
      if (!snap.exists()) throw new Error('Resignation request was not found.');
      const current = normalizeResignationRecord({
        ...(snap.data() as ResignationRequest),
        id: snap.id,
      });
      const conc = validateOptimisticConcurrency(current.updatedAt, resignation.updatedAt);
      if (!conc.ok) throw new Error(conc.error);

      tx.update(resignRef, {
        archived,
        archivedByUid: actor.uid,
        archivedByName: actorName,
        archivedAt: now,
        archiveReason: cleanReason,
        updatedAt: now,
      });

      if (archived && lockSnap.exists()) {
        const lockData = lockSnap.data() as { activeResignationId?: string };
        if (lockData.activeResignationId === resignation.id) {
          tx.delete(lockRef);
        }
      }
    });

    await logAdminActivity(actor, {
      action: archived ? 'resignation_archived' : 'resignation_unarchived',
      targetCollection: 'resignationRequests',
      targetId: resignation.id,
      targetLabel: `${resignation.employeeName} (ID ${resignation.employeeId})`,
      details: `${actorName} ${archived ? 'archived' : 'restored from archive'} resignation for ${resignation.employeeName} · Reason: ${cleanReason}`,
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resignationRequests/${resignation.id}`);
    throw err;
  }
}

/* ==================== PROFILE & BANK UPDATE REQUESTS ==================== */

export function subscribeMyProfileUpdateRequests(
  employeeUid: string,
  onData: (rows: ProfileUpdateRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'profileUpdateRequests'),
    where('employeeUid', '==', employeeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as ProfileUpdateRequest), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllProfileUpdateRequests(
  actor: AdminActor,
  onData: (rows: ProfileUpdateRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'profileUpdateRequests'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as ProfileUpdateRequest), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function submitProfileUpdateRequest(
  employee: EmployeeRecord,
  input: {
    phone?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    bankAccountHolder?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    note: string;
  }
): Promise<ProfileUpdateRequest> {
  const check = validateProfileUpdateForm(input);
  if (!check.isValid) {
    throw new Error(Object.values(check.errors)[0] || 'Please check the update fields.');
  }
  const now = new Date().toISOString();
  const id = makeDocId('profupd');
  const payload: ProfileUpdateRequest = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    ...(input.phone?.trim() ? { phone: input.phone.trim().slice(0, 20) } : {}),
    ...(input.address?.trim() ? { address: input.address.trim().slice(0, 400) } : {}),
    ...(input.emergencyContactName?.trim()
      ? { emergencyContactName: input.emergencyContactName.trim().slice(0, 120) }
      : {}),
    ...(input.emergencyContactPhone?.trim()
      ? { emergencyContactPhone: input.emergencyContactPhone.trim().slice(0, 20) }
      : {}),
    ...(input.bankAccountHolder?.trim()
      ? { bankAccountHolder: input.bankAccountHolder.trim().slice(0, 160) }
      : {}),
    ...(input.bankName?.trim() ? { bankName: input.bankName.trim().slice(0, 120) } : {}),
    ...(input.bankAccountNumber?.trim()
      ? { bankAccountNumber: input.bankAccountNumber.replace(/\s+/g, '').slice(0, 24) }
      : {}),
    ...(input.bankIfsc?.trim() ? { bankIfsc: input.bankIfsc.trim().toUpperCase().slice(0, 20) } : {}),
    note: input.note.trim().slice(0, 400),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'profileUpdateRequests', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `profileUpdateRequests/${id}`);
    throw err;
  }
}

export async function cancelMyProfileUpdateRequest(reqId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'profileUpdateRequests', reqId), {
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profileUpdateRequests/${reqId}`);
  }
}

export async function reviewProfileUpdateRequest(
  actor: AdminActor,
  request: ProfileUpdateRequest,
  decision: 'approved' | 'rejected',
  reviewNote: string
): Promise<void> {
  assertHrAccess(actor);
  const now = new Date().toISOString();
  const cleanNote = reviewNote.trim().slice(0, 400);

  if (decision === 'approved') {
    const empPatch: Record<string, string> = { updatedAt: now };
    if (request.phone) {
      const digits = request.phone.replace(/\D/g, '').slice(-10);
      if (digits.length === 10) {
        empPatch.phone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
      }
    }
    if (request.address) empPatch.address = request.address;
    if (request.emergencyContactName) empPatch.emergencyContactName = request.emergencyContactName;
    if (request.emergencyContactPhone) empPatch.emergencyContactPhone = request.emergencyContactPhone;
    if (request.bankAccountHolder) empPatch.bankAccountHolder = request.bankAccountHolder;
    if (request.bankName) empPatch.bankName = request.bankName;
    if (request.bankAccountNumber) empPatch.bankAccountNumber = request.bankAccountNumber;
    if (request.bankIfsc) empPatch.bankIfsc = request.bankIfsc;

    try {
      await updateDoc(doc(db, 'employees', request.employeeUid), empPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${request.employeeUid}`);
    }
  }

  try {
    await updateDoc(doc(db, 'profileUpdateRequests', request.id), {
      status: decision,
      reviewedByUid: actor.uid,
      reviewedAt: now,
      reviewNote: cleanNote,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profileUpdateRequests/${request.id}`);
  }
}

/* ==================== DAILY WORK REPORTS (QUICK ACTIONS) ==================== */

export function subscribeMyDailyReports(
  employeeUid: string,
  onData: (rows: DailyWorkReport[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'dailyReports'),
    where('employeeUid', '==', employeeUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as DailyWorkReport), id: d.id }))
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllDailyReports(
  actor: AdminActor,
  onData: (rows: DailyWorkReport[]) => void,
  onError?: (err: Error) => void
): () => void {
  assertHrAccess(actor);
  const q = query(collection(db, 'dailyReports'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ ...(d.data() as DailyWorkReport), id: d.id }))
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(rows);
    },
    (err) => onError?.(err)
  );
}

export async function submitDailyWorkReport(
  employee: EmployeeRecord,
  input: {
    reportDate: string;
    summary: string;
    blockers?: string;
    nextPlan?: string;
    hoursWorked: number;
  }
): Promise<{ report: DailyWorkReport; isUpdate: boolean }> {
  const check = validateDailyReportForm(input);
  if (!check.isValid) {
    throw new Error(Object.values(check.errors)[0] || 'Please fix the highlighted daily report fields.');
  }

  const reportDate = input.reportDate.trim();
  const id = `${employee.uid}_${reportDate}`;
  const now = new Date().toISOString();
  const docRef = doc(db, 'dailyReports', id);

  try {
    const existingSnap = await getDoc(docRef);
    const isUpdate = existingSnap.exists();
    const cleanSummary = input.summary.trim().slice(0, 1500);
    const cleanBlockers = (input.blockers || '').trim().slice(0, 600);
    const cleanNextPlan = (input.nextPlan || '').trim().slice(0, 600);
    const cleanHours = Math.round(input.hoursWorked * 10) / 10;

    if (isUpdate) {
      const prev = existingSnap.data() as DailyWorkReport;
      await updateDoc(docRef, {
        summary: cleanSummary,
        blockers: cleanBlockers,
        nextPlan: cleanNextPlan,
        hoursWorked: cleanHours,
        updatedAt: now,
      });
      return {
        isUpdate: true,
        report: {
          ...prev,
          id,
          summary: cleanSummary,
          blockers: cleanBlockers,
          nextPlan: cleanNextPlan,
          hoursWorked: cleanHours,
          updatedAt: now,
        },
      };
    }

    const payload: DailyWorkReport = {
      id,
      employeeUid: employee.uid,
      employeeId: employee.employeeId,
      employeeName: employee.fullName,
      department: employee.department,
      designation: employee.designation,
      reportDate,
      summary: cleanSummary,
      blockers: cleanBlockers,
      nextPlan: cleanNextPlan,
      hoursWorked: cleanHours,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(docRef, payload);
    return { isUpdate: false, report: payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dailyReports/${id}`);
    throw err;
  }
}
