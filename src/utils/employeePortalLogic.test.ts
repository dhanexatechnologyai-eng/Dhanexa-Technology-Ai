import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmployeeNotifications,
  buildPrintablePayslipHtml,
  classifyEmployeeDocumentFile,
  classifyNoticeAttachment,
  computeExitChecklistProgress,
  computeLeaveBalances,
  computeNoticePeriodCountdown,
  computePayslipTotals,
  computeUploadProgressPercent,
  DEFAULT_ANNUAL_LEAVE_QUOTAS,
  DEFAULT_COMPANY_HOLIDAYS_2026,
  detectEmployeeDocumentKind,
  detectNoticeAttachmentKind,
  formatFileSizeBytes,
  getHolidayMapForMonth,
  getUpcomingHolidays,
  IMAGE_OPTIMIZE_THRESHOLD_BYTES,
  isLegacyTestResignationRecord,
  isValidExternalDocumentUrl,
  maskBankAccountNumber,
  MAX_EMPLOYEE_DOC_BYTES,
  MAX_NOTICE_ATTACHMENT_BYTES,
  MONTHLY_LEAVE_ACCRUAL,
  resolveEmployeeDocumentDownloadFilename,
  resolveEmployeeLeaveQuotas,
  resolveNoticeDownloadFilename,
  shouldOptimizeImageBeforeUpload,
  splitBase64IntoChunks,
  validateAttendanceCorrectionForm,
  validateDailyReportForm,
  validateEarnedLeaveGrantForm,
  validatePayslipForm,
  validateProfileUpdateForm,
  validateResignationForm,
} from './employeePortalLogic.ts';
import { CompanyHoliday, LeaveApplication, PayslipRecord } from '../types/index.ts';

test('computeLeaveBalances uses default quotas CL=48 (4/mo), SL=24 (2/mo), EL=0 (Total 72)', () => {
  assert.deepEqual(MONTHLY_LEAVE_ACCRUAL, { Casual: 4, Sick: 2, Other: 0 });
  assert.deepEqual(DEFAULT_ANNUAL_LEAVE_QUOTAS, { Casual: 48, Sick: 24, Other: 0 });

  const leaves: LeaveApplication[] = [
    {
      id: 'l1',
      employeeUid: 'u1',
      employeeId: '0005',
      employeeName: 'Anil',
      leaveType: 'Casual',
      startDate: '2026-11-26',
      endDate: '2026-11-27',
      days: 2,
      reason: 'Exam',
      status: 'approved',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'l2',
      employeeUid: 'u1',
      employeeId: '0005',
      employeeName: 'Anil',
      leaveType: 'Casual',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      days: 1,
      reason: 'Personal',
      status: 'pending',
      createdAt: '2026-11-21T00:00:00Z',
      updatedAt: '2026-11-21T00:00:00Z',
    },
    {
      id: 'l3',
      employeeUid: 'u1',
      employeeId: '0005',
      employeeName: 'Anil',
      leaveType: 'Sick',
      startDate: '2026-10-10',
      endDate: '2026-10-12',
      days: 3,
      reason: 'Fever',
      status: 'approved',
      createdAt: '2026-10-10T00:00:00Z',
      updatedAt: '2026-10-10T00:00:00Z',
    },
    {
      id: 'l4',
      employeeUid: 'u1',
      employeeId: '0005',
      employeeName: 'Anil',
      leaveType: 'Sick',
      startDate: '2025-09-10',
      endDate: '2025-09-10',
      days: 5,
      reason: 'Previous year',
      status: 'approved',
      createdAt: '2025-09-10T00:00:00Z',
      updatedAt: '2025-09-10T00:00:00Z',
    },
  ];

  const summary = computeLeaveBalances(leaves, 2026);
  assert.equal(summary.byType.Casual.allocated, 48);
  assert.equal(summary.byType.Casual.used, 2);
  assert.equal(summary.byType.Casual.pending, 1);
  assert.equal(summary.byType.Casual.remaining, 46);
  assert.equal(summary.byType.Sick.allocated, 24);
  assert.equal(summary.byType.Sick.used, 3);
  assert.equal(summary.byType.Sick.remaining, 21);
  assert.equal(summary.byType.Other.allocated, 0);
  assert.equal(summary.byType.Other.remaining, 0);
  assert.equal(summary.totalAllocated, 72);
  assert.equal(summary.totalUsed, 5);
  assert.equal(summary.totalPending, 1);
  assert.equal(summary.totalRemaining, 67);
});

test('resolveEmployeeLeaveQuotas incorporates HR-granted Earned Leave into EL and total balance', () => {
  const defaultQuotas = resolveEmployeeLeaveQuotas(null);
  assert.deepEqual(defaultQuotas, { Casual: 48, Sick: 24, Other: 0 });

  const bonusQuotas = resolveEmployeeLeaveQuotas({ earnedLeaveBonus: 5 });
  assert.deepEqual(bonusQuotas, { Casual: 48, Sick: 24, Other: 5 });

  const leaves: LeaveApplication[] = [
    {
      id: 'el1',
      employeeUid: 'u1',
      employeeId: '0005',
      employeeName: 'Anil',
      leaveType: 'Other',
      startDate: '2026-11-15',
      endDate: '2026-11-16',
      days: 2,
      reason: 'Family vacation',
      status: 'approved',
      createdAt: '2026-11-10T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
    },
  ];

  const summary = computeLeaveBalances(leaves, 2026, bonusQuotas);
  assert.equal(summary.byType.Other.allocated, 5);
  assert.equal(summary.byType.Other.used, 2);
  assert.equal(summary.byType.Other.remaining, 3);
  assert.equal(summary.totalAllocated, 77);
  assert.equal(summary.totalRemaining, 75);
});

test('validateEarnedLeaveGrantForm validates add and set modes cleanly', () => {
  const validAdd = validateEarnedLeaveGrantForm({
    employeeUid: 'emp-1',
    mode: 'add',
    currentEarnedLeave: 2,
    daysInput: '4',
    category: 'Performance',
    reason: 'Q4 Top Performer Award',
  });
  assert.equal(validAdd.isValid, true);
  assert.equal(validAdd.daysDelta, 4);
  assert.equal(validAdd.resultingEarnedLeave, 6);

  const validSet = validateEarnedLeaveGrantForm({
    employeeUid: 'emp-1',
    mode: 'set',
    currentEarnedLeave: 6,
    daysInput: 3,
    category: 'Adjustment',
    reason: 'Corrected duplicate grant',
  });
  assert.equal(validSet.isValid, true);
  assert.equal(validSet.daysDelta, -3);
  assert.equal(validSet.resultingEarnedLeave, 3);

  const invalidZeroAdd = validateEarnedLeaveGrantForm({
    employeeUid: 'emp-1',
    mode: 'add',
    currentEarnedLeave: 0,
    daysInput: '0',
    category: 'Performance',
    reason: 'Bonus',
  });
  assert.equal(invalidZeroAdd.isValid, false);
  assert.ok(invalidZeroAdd.errors.days);

  const invalidNoChangeSet = validateEarnedLeaveGrantForm({
    employeeUid: 'emp-1',
    mode: 'set',
    currentEarnedLeave: 5,
    daysInput: '5',
    category: 'Special Term',
    reason: 'No change',
  });
  assert.equal(invalidNoChangeSet.isValid, false);
  assert.ok(invalidNoChangeSet.errors.days);

  const invalidReason = validateEarnedLeaveGrantForm({
    employeeUid: 'emp-1',
    mode: 'add',
    currentEarnedLeave: 0,
    daysInput: '2',
    category: 'Performance',
    reason: 'ok',
  });
  assert.equal(invalidReason.isValid, false);
  assert.ok(invalidReason.errors.reason);
});

test('computePayslipTotals and validatePayslipForm enforce accurate earnings and deductions', () => {
  const totals = computePayslipTotals({
    basicPay: 30000,
    hra: 12000,
    allowances: 5000,
    bonus: 3000,
    pfDeduction: 1800,
    taxDeduction: 200,
    otherDeductions: 500,
  });
  assert.equal(totals.grossPay, 50000);
  assert.equal(totals.totalDeductions, 2500);
  assert.equal(totals.netPay, 47500);

  const valid = validatePayslipForm({
    employeeUid: 'u1',
    monthKey: '2026-11',
    paymentDate: '2026-11-30',
    basicPay: 30000,
    hra: 12000,
    allowances: 5000,
    bonus: 3000,
    pfDeduction: 1800,
    taxDeduction: 200,
    otherDeductions: 500,
  });
  assert.equal(valid.isValid, true);

  const missingDate = validatePayslipForm({
    employeeUid: 'u1',
    monthKey: '2026-11',
    paymentDate: '',
    basicPay: 30000,
    hra: 0,
    allowances: 0,
    bonus: 0,
    pfDeduction: 0,
    taxDeduction: 0,
    otherDeductions: 0,
  });
  assert.equal(missingDate.isValid, false);
  assert.ok(missingDate.errors.paymentDate);

  const invalid = validatePayslipForm({
    employeeUid: 'u1',
    monthKey: '2026-11',
    paymentDate: '2026-11-30',
    basicPay: 10000,
    hra: 0,
    allowances: 0,
    bonus: 0,
    pfDeduction: 9000,
    taxDeduction: 2000,
    otherDeductions: 0,
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.otherDeductions);
});

test('validateAttendanceCorrectionForm rejects punch-out earlier than punch-in', () => {
  const bad = validateAttendanceCorrectionForm({
    workDate: '2026-11-20',
    requestedPunchIn: '10:30',
    requestedPunchOut: '09:00',
    reason: 'Forgot to punch out on Friday',
  });
  assert.equal(bad.isValid, false);
  assert.ok(bad.errors.requestedPunchOut);

  const ok = validateAttendanceCorrectionForm({
    workDate: '2026-11-20',
    requestedPunchIn: '09:45',
    requestedPunchOut: '18:30',
    reason: 'Biometric / browser session logged out before punch out',
  });
  assert.equal(ok.isValid, true);
});

test('resignation validation, notice period countdown, and exit checklist progress', () => {
  const invalid = validateResignationForm({
    proposedLastWorkingDay: '2026-11-20',
    noticePeriodDays: 30,
    reason: 'Too short',
    todayDateKey: '2026-11-23',
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.proposedLastWorkingDay);
  assert.ok(invalid.errors.reason);

  const countdown = computeNoticePeriodCountdown('2026-12-23', '2026-11-23');
  assert.equal(countdown.daysRemaining, 30);
  assert.equal(countdown.isCompleted, false);

  const progress = computeExitChecklistProgress({
    laptopReturned: true,
    idCardReturned: true,
    noDuesCleared: false,
    experienceLetterIssued: false,
  });
  assert.equal(progress.completedCount, 2);
  assert.equal(progress.percent, 50);

  assert.equal(
    isLegacyTestResignationRecord({
      employeeId: '0007',
      submittedDate: '2026-11-24',
      status: 'withdrawn',
      reason: 'The company is very high leavel but my education is too down to earth as like as under ground',
    }),
    true
  );
  assert.equal(
    isLegacyTestResignationRecord({
      employeeId: '0007',
      submittedDate: '2026-12-04',
      status: 'submitted',
      reason: 'Relocating to another city for family reasons.',
    }),
    false
  );
});

test('profile update validation and bank account masking work safely', () => {
  assert.equal(maskBankAccountNumber('123456789012'), '••••••••9012');
  assert.equal(maskBankAccountNumber(''), 'Not provided');

  const bad = validateProfileUpdateForm({
    bankIfsc: 'BAD',
    bankAccountNumber: '123',
    note: 'Updating bank details',
  });
  assert.equal(bad.isValid, false);
  assert.ok(bad.errors.bankIfsc);
  assert.ok(bad.errors.bankAccountNumber);

  const ok = validateProfileUpdateForm({
    bankAccountHolder: 'Anil Kumar Nayak',
    bankName: 'State Bank of India',
    bankAccountNumber: '123456789012',
    bankIfsc: 'SBIN0001234',
    note: 'Updated primary salary account',
  });
  assert.equal(ok.isValid, true);
});

test('holiday helpers and printable payslip HTML escape XSS and omit raw UIDs', () => {
  const holidays: CompanyHoliday[] = DEFAULT_COMPANY_HOLIDAYS_2026.map((h, i) => ({
    id: `h-${i}`,
    ...h,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    createdByUid: 'admin1',
  }));
  const novMap = getHolidayMapForMonth(holidays, '2026-11');
  assert.equal(novMap['2026-11-08']?.name, 'Diwali / Deepavali');

  const upcoming = getUpcomingHolidays(holidays, '2026-11-23', 4);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].name, 'Christmas Day');

  const slip: PayslipRecord = {
    id: 'uid_secret_123_2026-11',
    employeeUid: 'uid_secret_123',
    employeeId: '0005',
    employeeName: 'Anil <script>alert(1)</script>',
    department: 'Engineering',
    designation: 'Software Developer',
    monthKey: '2026-11',
    basicPay: 30000,
    hra: 10000,
    allowances: 5000,
    bonus: 0,
    pfDeduction: 1800,
    taxDeduction: 0,
    otherDeductions: 0,
    grossPay: 45000,
    totalDeductions: 1800,
    netPay: 43200,
    createdAt: '2026-11-23T00:00:00Z',
    updatedAt: '2026-11-23T00:00:00Z',
    createdByUid: 'admin1',
  };
  const html = buildPrintablePayslipHtml(
    slip,
    {
      fullName: slip.employeeName,
      employeeId: '0005',
      department: 'Engineering',
      designation: 'Software Developer',
      joiningDate: '2026-11-03',
      bankName: 'SBI',
      bankAccountNumber: '987654321012',
    },
    { siteName: 'Dhanexa Technologies' }
  );
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('uid_secret_123'), false);
  assert.ok(html.includes('••••••••1012'));
  assert.ok(html.includes('43,200'));
});

test('buildEmployeeNotifications prioritizes unread notices and computes unreadCount', () => {
  const res = buildEmployeeNotifications({
    leaves: [],
    corrections: [],
    payslips: [],
    documents: [],
    notices: [
      {
        id: 'n1',
        title: 'Diwali Office Schedule',
        body: 'Office closed on Nov 8',
        category: 'Holiday',
        priority: 'important',
        pinned: true,
        publishedAt: '2026-11-01T10:00:00Z',
        createdAt: '2026-11-01T10:00:00Z',
        updatedAt: '2026-11-01T10:00:00Z',
        createdByUid: 'admin1',
      },
      {
        id: 'n2',
        title: 'Security Policy Update',
        body: 'Please enable 2FA',
        category: 'Policy',
        priority: 'normal',
        pinned: false,
        publishedAt: '2026-11-10T10:00:00Z',
        createdAt: '2026-11-10T10:00:00Z',
        updatedAt: '2026-11-10T10:00:00Z',
        createdByUid: 'admin1',
      },
    ],
    readNoticeIds: new Set(['n2']),
    resignations: [],
    profileRequests: [],
  });
  assert.equal(res.unreadCount, 1);
  assert.equal(res.items[0].id, 'notice-n1');
  assert.equal(res.items[0].unread, true);
});

test('classifyNoticeAttachment validates image and PDF uploads and rejects unsupported/oversized files', () => {
  const pdf = classifyNoticeAttachment({
    name: 'Holiday Circular 2026.pdf',
    type: 'application/pdf',
    size: 240_000,
  });
  assert.equal(pdf.valid, true);
  if (pdf.valid) {
    assert.equal(pdf.kind, 'pdf');
    assert.equal(pdf.mimeType, 'application/pdf');
    assert.equal(pdf.sanitizedName, 'Holiday_Circular_2026.pdf');
  }

  const img = classifyNoticeAttachment({
    name: 'Office Poster.PNG',
    type: '',
    size: 120_000,
  });
  assert.equal(img.valid, true);
  if (img.valid) {
    assert.equal(img.kind, 'image');
    assert.equal(img.mimeType, 'image/png');
    assert.equal(img.sanitizedName, 'Office_Poster.png');
  }

  const badType = classifyNoticeAttachment({
    name: 'script.exe',
    type: 'application/octet-stream',
    size: 5000,
  });
  assert.equal(badType.valid, false);

  const tooBig = classifyNoticeAttachment({
    name: 'huge.pdf',
    type: 'application/pdf',
    size: MAX_NOTICE_ATTACHMENT_BYTES + 1,
  });
  assert.equal(tooBig.valid, false);
});

test('resolveNoticeDownloadFilename preserves exact image or PDF extensions automatically', () => {
  assert.equal(
    resolveNoticeDownloadFilename({
      attachmentName: 'Q4_Notice',
      attachmentKind: 'pdf',
      attachmentMimeType: 'application/pdf',
    }),
    'Q4_Notice.pdf'
  );
  assert.equal(
    resolveNoticeDownloadFilename({
      attachmentName: 'campus_banner.webp',
      attachmentKind: 'image',
      attachmentMimeType: 'image/webp',
    }),
    'campus_banner.webp'
  );
  assert.equal(
    detectNoticeAttachmentKind({ attachmentUrl: 'https://example.com/files/memo.pdf?alt=media' }),
    'pdf'
  );
  assert.equal(formatFileSizeBytes(1536 * 1024), '1.50 MB');
  const chunks = splitBase64IntoChunks('A'.repeat(25_000), 10_000);
  assert.equal(chunks.length, 3);
  assert.equal(chunks.join('').length, 25_000);
});

test('validateDailyReportForm enforces valid date, summary, and work hours', () => {
  const invalid = validateDailyReportForm({
    reportDate: 'bad-date',
    summary: 'Hi',
    hoursWorked: 30,
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.reportDate);
  assert.ok(invalid.errors.summary);
  assert.ok(invalid.errors.hoursWorked);

  const valid = validateDailyReportForm({
    reportDate: '2026-11-24',
    summary: 'Completed ERP attendance chart polish and fixed Firestore rules.',
    blockers: 'None',
    nextPlan: 'Deploy HR notice attachment feature.',
    hoursWorked: 8.5,
  });
  assert.equal(valid.isValid, true);
});

test('classifyEmployeeDocumentFile validates PDF/Image files and enforces 5MB ceiling', () => {
  const offerPdf = classifyEmployeeDocumentFile({
    name: 'Offer Letter - Annada Prasad.pdf',
    type: 'application/pdf',
    size: 412_000,
  });
  assert.equal(offerPdf.valid, true);
  if (offerPdf.valid) {
    assert.equal(offerPdf.kind, 'pdf');
    assert.equal(offerPdf.mimeType, 'application/pdf');
    assert.equal(offerPdf.sanitizedName, 'Offer_Letter_-_Annada_Prasad.pdf');
  }

  const idCard = classifyEmployeeDocumentFile({
    name: 'Company ID Front.jpeg',
    type: 'image/jpg',
    size: 205_000,
  });
  assert.equal(idCard.valid, true);
  if (idCard.valid) {
    assert.equal(idCard.kind, 'image');
    assert.equal(idCard.mimeType, 'image/jpeg');
    assert.equal(idCard.sanitizedName, 'Company_ID_Front.jpeg');
  }

  const badExt = classifyEmployeeDocumentFile({
    name: 'macros.docm',
    type: 'application/vnd.ms-word.document.macroEnabled.12',
    size: 12_000,
  });
  assert.equal(badExt.valid, false);

  const emptyFile = classifyEmployeeDocumentFile({
    name: 'blank.pdf',
    type: 'application/pdf',
    size: 0,
  });
  assert.equal(emptyFile.valid, false);

  const oversized = classifyEmployeeDocumentFile({
    name: 'huge_scan.pdf',
    type: 'application/pdf',
    size: MAX_EMPLOYEE_DOC_BYTES + 1,
  });
  assert.equal(oversized.valid, false);
});

test('employee document helpers resolve filenames, optimization thresholds, URLs, and upload progress', () => {
  assert.equal(
    detectEmployeeDocumentKind({ fileKind: 'pdf', fileName: 'Offer_Letter' }),
    'pdf'
  );
  assert.equal(
    resolveEmployeeDocumentDownloadFilename({
      title: 'Offer Letter — Annada Prasad',
      fileKind: 'pdf',
      fileMimeType: 'application/pdf',
    }),
    'Offer_Letter_Annada_Prasad.pdf'
  );
  assert.equal(
    resolveEmployeeDocumentDownloadFilename({
      fileName: 'id_card_0004.png',
      fileKind: 'image',
      fileMimeType: 'image/png',
    }),
    'id_card_0004.png'
  );

  // Large photos/PNGs optimize; PDFs, GIFs, and small images stay untouched
  assert.equal(shouldOptimizeImageBeforeUpload('image/jpeg', IMAGE_OPTIMIZE_THRESHOLD_BYTES + 100), true);
  assert.equal(shouldOptimizeImageBeforeUpload('image/png', 150_000), false);
  assert.equal(shouldOptimizeImageBeforeUpload('image/gif', 1_000_000), false);
  assert.equal(shouldOptimizeImageBeforeUpload('application/pdf', 2_000_000), false);

  // External URL validation
  assert.equal(isValidExternalDocumentUrl('https://drive.google.com/file/d/abc123/view'), true);
  assert.equal(isValidExternalDocumentUrl('javascript:alert(1)'), false);
  assert.equal(isValidExternalDocumentUrl('not-a-url'), false);

  // Progress clamping
  assert.equal(computeUploadProgressPercent(0, 4), 0);
  assert.equal(computeUploadProgressPercent(2, 4), 50);
  assert.equal(computeUploadProgressPercent(7, 4), 100);
});
