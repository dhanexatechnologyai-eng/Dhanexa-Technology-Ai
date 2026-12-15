import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthCalendarStrip,
  buildMonthlyAttendanceReport,
  calculateInclusiveLeaveDays,
  compareEmployeeIdsSerial,
  computeHrOverviewSummary,
  computeWorkedMinutes,
  countApprovedLeaveDaysInMonth,
  escapeFormulaSafeCsvCell,
  filterVisibleLeaveApplications,
  formatDurationMinutes,
  formatEmployeeMonthlyAttendanceCsv,
  formatMonthlyAttendanceCsv,
  getFirstName,
  getInitials,
  getIstDateKey,
  isDemoTestLeaveApplication,
  isMissingPunchOut,
  parseEmployeeResetUrlParams,
  sortEmployeesSerially,
  validateEmployeeForm,
  validateLeaveForm,
} from './hrLogic.ts';
import {
  canAccessAdminModule,
  canAccessHr,
  formatAdminRoleLabel,
  getDefaultAdminModule,
} from './adminLogic.ts';
import { AttendanceRecord, EmployeeRecord, LeaveApplication } from '../types/index.ts';

test('RBAC isolates hr_admin to hr-* modules only and grants super_admin full HR access', () => {
  assert.equal(canAccessHr('hr_admin'), true);
  assert.equal(canAccessHr('super_admin'), true);
  assert.equal(canAccessHr('sales_admin'), false);
  assert.equal(canAccessHr('content_admin'), false);

  assert.equal(canAccessAdminModule('hr_admin', 'hr-overview'), true);
  assert.equal(canAccessAdminModule('hr_admin', 'hr-employees'), true);
  assert.equal(canAccessAdminModule('hr_admin', 'hr-attendance'), true);
  assert.equal(canAccessAdminModule('hr_admin', 'hr-leaves'), true);

  assert.equal(canAccessAdminModule('hr_admin', 'dashboard'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'leads'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'users'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'partners'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'admins'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'visitors'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'reports'), false);
  assert.equal(canAccessAdminModule('hr_admin', 'activity-logs'), false);

  assert.equal(canAccessAdminModule('sales_admin', 'hr-overview'), false);
  assert.equal(canAccessAdminModule('content_admin', 'hr-employees'), false);
  assert.equal(canAccessAdminModule('super_admin', 'hr-overview'), true);
  assert.equal(canAccessAdminModule('super_admin', 'reports'), true);

  assert.equal(getDefaultAdminModule('hr_admin'), 'hr-overview');
  assert.equal(getDefaultAdminModule('super_admin'), 'dashboard');
  assert.equal(formatAdminRoleLabel('hr_admin'), 'HR Admin');
});

test('IST date conversion shifts UTC timestamps accurately to Asia/Kolkata (+05:30)', () => {
  // 2026-11-20 20:00 UTC is 2026-11-21 01:30 IST
  const utcEvening = new Date('2026-11-20T20:00:00.000Z');
  assert.equal(getIstDateKey(utcEvening), '2026-11-21');

  // 2026-11-20 18:00 UTC is 2026-11-20 23:30 IST
  const utcBeforeMidnightIst = new Date('2026-11-20T18:00:00.000Z');
  assert.equal(getIstDateKey(utcBeforeMidnightIst), '2026-11-20');
});

test('Worked duration, missing punch-out, and name/initials helpers behave accurately', () => {
  const mins = computeWorkedMinutes('2026-11-21T04:00:00.000Z', '2026-11-21T12:30:00.000Z');
  assert.equal(mins, 510);
  assert.equal(formatDurationMinutes(mins), '8h 30m');
  assert.equal(formatDurationMinutes(42), '42m');

  const pastOpenRec: AttendanceRecord = {
    id: 'u1_2026-11-20',
    employeeUid: 'u1',
    employeeId: 'DX-101',
    workDate: '2026-11-20',
    punchInAt: '2026-11-20T04:00:00.000Z',
    punchOutAt: null,
    createdAt: '2026-11-20T04:00:00.000Z',
  };
  assert.equal(isMissingPunchOut(pastOpenRec, '2026-11-21'), true);
  assert.equal(isMissingPunchOut(pastOpenRec, '2026-11-20'), false);

  assert.equal(getFirstName('Ananya Das'), 'Ananya');
  assert.equal(getInitials('Ananya Das'), 'AD');
});

test('Employee form validation normalizes phone, email, and employeeId and rejects invalid values', () => {
  const valid = validateEmployeeForm({
    employeeId: 'dx-104',
    fullName: 'Rohan Nayak',
    email: 'Rohan@Dhanexa.Site',
    phone: '9876543210',
    department: 'Engineering',
    designation: 'Frontend Engineer',
    joiningDate: '2026-11-01',
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.normalized?.employeeId, 'DX-104');
  assert.equal(valid.normalized?.email, 'rohan@dhanexa.site');
  assert.equal(valid.normalized?.phone, '+91 98765 43210');

  const invalid = validateEmployeeForm({
    employeeId: '!',
    fullName: 'A',
    email: 'bad-email',
    phone: '1234',
    department: '',
    designation: '',
    joiningDate: '',
  });
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.errors.employeeId);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);
});

test('Leave validation enforces endDate >= startDate and reason length', () => {
  assert.equal(calculateInclusiveLeaveDays('2026-11-10', '2026-11-12'), 3);
  assert.equal(calculateInclusiveLeaveDays('2026-11-12', '2026-11-10'), 0);

  const badRange = validateLeaveForm({
    leaveType: 'Casual',
    startDate: '2026-11-15',
    endDate: '2026-11-14',
    reason: 'Family function at home',
  });
  assert.equal(badRange.isValid, false);
  assert.ok(badRange.errors.endDate);

  const ok = validateLeaveForm({
    leaveType: 'Sick',
    startDate: '2026-11-14',
    endDate: '2026-11-15',
    reason: 'Recovering from seasonal fever',
  });
  assert.equal(ok.isValid, true);
  assert.equal(ok.days, 2);
});

test('Monthly report aggregation, overview summary, and CSV formula-injection neutralization work properly', () => {
  const employees: EmployeeRecord[] = [
    {
      uid: 'u1',
      employeeId: 'DX-001',
      fullName: '=HYPERLINK("http://evil")',
      email: 'a@dhanexa.site',
      phone: '+91 98765 43210',
      department: '+Engineering',
      designation: 'Developer',
      joiningDate: '2026-01-01',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      createdByUid: 'admin1',
    },
    {
      uid: 'u2',
      employeeId: 'DX-002',
      fullName: 'Priya Mohanty',
      email: 'p@dhanexa.site',
      phone: '+91 98765 43211',
      department: 'Operations',
      designation: 'Lead',
      joiningDate: '2026-02-01',
      active: true,
      createdAt: '2026-02-01T00:00:00Z',
      updatedAt: '2026-02-01T00:00:00Z',
      createdByUid: 'admin1',
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: 'u1_2026-11-21',
      employeeUid: 'u1',
      employeeId: 'DX-001',
      workDate: '2026-11-21',
      punchInAt: '2026-11-21T04:00:00.000Z',
      punchOutAt: '2026-11-21T12:00:00.000Z',
      createdAt: '2026-11-21T04:00:00.000Z',
    },
  ];

  const leaves: LeaveApplication[] = [
    {
      id: 'L1',
      employeeUid: 'u2',
      employeeId: 'DX-002',
      employeeName: 'Priya Mohanty',
      leaveType: 'Casual',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      days: 3,
      reason: 'Personal travel',
      status: 'approved',
      createdAt: '2026-11-18T00:00:00Z',
      updatedAt: '2026-11-19T00:00:00Z',
    },
    {
      id: 'L2',
      employeeUid: 'u1',
      employeeId: 'DX-001',
      employeeName: '=HYPERLINK("http://evil")',
      leaveType: 'Sick',
      startDate: '2026-11-25',
      endDate: '2026-11-25',
      days: 1,
      reason: 'Doctor checkup',
      status: 'pending',
      createdAt: '2026-11-21T00:00:00Z',
      updatedAt: '2026-11-21T00:00:00Z',
    },
  ];

  assert.equal(countApprovedLeaveDaysInMonth(leaves, 'u2', '2026-11'), 3);

  const report = buildMonthlyAttendanceReport(employees, attendance, leaves, '2026-11');
  assert.equal(report.length, 2);
  const u1Row = report.find((r) => r.employeeUid === 'u1')!;
  assert.equal(u1Row.daysPresent, 1);
  assert.equal(u1Row.totalHoursFormatted, '8h 0m');
  const u2Row = report.find((r) => r.employeeUid === 'u2')!;
  assert.equal(u2Row.approvedLeaveDays, 3);

  // Formula injection protection
  assert.equal(escapeFormulaSafeCsvCell('=1+1'), `"'=1+1"`);
  assert.equal(escapeFormulaSafeCsvCell('+SUM(A1)'), `"'+SUM(A1)"`);
  assert.equal(escapeFormulaSafeCsvCell('-2+3'), `"'-2+3"`);
  assert.equal(escapeFormulaSafeCsvCell('@cmd'), `"'@cmd"`);
  assert.equal(escapeFormulaSafeCsvCell('  =bad'), `"'  =bad"`);
  assert.equal(escapeFormulaSafeCsvCell('Normal Name'), `"Normal Name"`);

  const csv = formatMonthlyAttendanceCsv(report, '2026-11');
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"")"`));
  assert.ok(csv.includes(`"'+Engineering"`));

  const overview = computeHrOverviewSummary(employees, attendance, leaves, '2026-11-21');
  assert.equal(overview.totalActiveEmployees, 2);
  assert.equal(overview.presentTodayCount, 1);
  assert.equal(overview.onApprovedLeaveTodayCount, 1);
  assert.equal(overview.pendingLeavesCount, 1);
  assert.equal(overview.notYetInToday[0].onApprovedLeave, true);

  const strip = buildMonthCalendarStrip('2026-11', attendance, '2026-11-21');
  assert.equal(strip.length, 30);
  assert.equal(strip[20].isPresent, true);
  assert.equal(strip[20].isToday, true);
});

test('Serial Employee ID sorting arranges numeric and prefixed IDs in ascending order (0004 to 0007+)', () => {
  assert.ok(compareEmployeeIdsSerial('0004', '0005') < 0);
  assert.ok(compareEmployeeIdsSerial('0007', '0010') < 0);
  assert.ok(compareEmployeeIdsSerial('DX-004', 'DX-010') < 0);

  const unsorted = [
    { employeeId: '0005', fullName: 'Anil Kumar Nayak' },
    { employeeId: '0004', fullName: 'Annada Prasad Nayak' },
    { employeeId: '0007', fullName: 'Kashish Agarwal' },
    { employeeId: '0006', fullName: 'Nihar Ranjan Sahoo' },
    { employeeId: '0010', fullName: 'Rohan Das' },
    { employeeId: '0008', fullName: 'Sneha Panda' },
  ];
  const sorted = sortEmployeesSerially(unsorted);
  assert.deepEqual(
    sorted.map((e) => e.employeeId),
    ['0004', '0005', '0006', '0007', '0008', '0010']
  );
});

test('Password reset URL parser extracts Firebase oobCode and verified redirect params', () => {
  const oobParsed = parseEmployeeResetUrlParams('?mode=resetPassword&oobCode=ABC123XYZ');
  assert.equal(oobParsed.oobCode, 'ABC123XYZ');
  assert.equal(oobParsed.resetVerified, false);

  const verifiedParsed = parseEmployeeResetUrlParams(
    '?resetVerified=1&email=AnnadaPr.Nayak%40gmail.com'
  );
  assert.equal(verifiedParsed.oobCode, null);
  assert.equal(verifiedParsed.resetVerified, true);
  assert.equal(verifiedParsed.email, 'annadapr.nayak@gmail.com');

  const emptyParsed = parseEmployeeResetUrlParams('');
  assert.equal(emptyParsed.oobCode, null);
  assert.equal(emptyParsed.resetVerified, false);
  assert.equal(emptyParsed.email, '');
});

test('Demo/test leave filter removes the 4 test leaves while strictly preserving 0005 Anil Kumar Nayak and real future leaves', () => {
  const sampleLeaves: LeaveApplication[] = [
    {
      id: 'L-kashish-1',
      employeeUid: 'u7',
      employeeId: '0007',
      employeeName: 'Kashish Agarwal',
      leaveType: 'Casual',
      startDate: '2026-11-24',
      endDate: '2026-11-24',
      days: 1,
      reason: 'mood nehi hey',
      status: 'approved',
      createdAt: '2026-11-24T00:00:00Z',
      updatedAt: '2026-11-24T00:00:00Z',
    },
    {
      id: 'L-kashish-2',
      employeeUid: 'u7',
      employeeId: '0007',
      employeeName: 'Kashish Agarwal',
      leaveType: 'Sick',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      days: 1,
      reason: 'pls0 approve it sirrr',
      status: 'approved',
      reviewNote: 'pls came early',
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'L-annada-test',
      employeeUid: 'u4',
      employeeId: '0004',
      employeeName: 'Annada Prasad Nayak',
      leaveType: 'Casual',
      startDate: '2026-11-26',
      endDate: '2026-11-26',
      days: 1,
      reason: 'bkl mere ko chuti de nehi to tere mamm........',
      status: 'rejected',
      createdAt: '2026-11-26T00:00:00Z',
      updatedAt: '2026-11-26T00:00:00Z',
    },
    {
      id: 'L-anil-real',
      employeeUid: 'u5',
      employeeId: '0005',
      employeeName: 'Anil Kumar Nayak',
      leaveType: 'Casual',
      startDate: '2026-11-26',
      endDate: '2026-11-26',
      days: 1,
      reason:
        'Dear Sir, I have my semester exam on 26th November so, I have to attend my exam. If you grant a leave on that day I shall be grateful to you. Thank You',
      status: 'approved',
      createdAt: '2026-11-26T00:00:00Z',
      updatedAt: '2026-11-26T00:00:00Z',
    },
    {
      id: 'L-nihar-test',
      employeeUid: 'u6',
      employeeId: '0006',
      employeeName: 'Nihar Ranjan Sahoo',
      leaveType: 'Casual',
      startDate: '2026-11-26',
      endDate: '2026-11-26',
      days: 1,
      reason: 'Sir i love U S(emester Exam)',
      status: 'approved',
      createdAt: '2026-11-26T00:00:00Z',
      updatedAt: '2026-11-26T00:00:00Z',
    },
    {
      id: 'L-kashish-real-future',
      employeeUid: 'u7',
      employeeId: '0007',
      employeeName: 'Kashish Agarwal',
      leaveType: 'Casual',
      startDate: '2026-12-05',
      endDate: '2026-12-05',
      days: 1,
      reason: 'Attending family function in home town.',
      status: 'pending',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  assert.equal(isDemoTestLeaveApplication(sampleLeaves[0]), true);
  assert.equal(isDemoTestLeaveApplication(sampleLeaves[1]), true);
  assert.equal(isDemoTestLeaveApplication(sampleLeaves[2]), true);
  assert.equal(isDemoTestLeaveApplication(sampleLeaves[3]), false);
  assert.equal(isDemoTestLeaveApplication(sampleLeaves[4]), true);
  assert.equal(isDemoTestLeaveApplication(sampleLeaves[5]), false);

  const visible = filterVisibleLeaveApplications(sampleLeaves);
  assert.deepEqual(
    visible.map((l) => l.id),
    ['L-anil-real', 'L-kashish-real-future']
  );
});

test('Monthly report and CSV include chronological IST Date & Time logs for all employees and per-employee export', () => {
  const employees: EmployeeRecord[] = [
    {
      uid: 'u4',
      employeeId: '0004',
      fullName: 'Annada Prasad Nayak',
      email: 'annada@dhanexa.site',
      phone: '+91 98765 43210',
      department: 'Engineering',
      designation: 'Software Engineer',
      joiningDate: '2026-01-01',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      createdByUid: 'admin1',
    },
    {
      uid: 'u5',
      employeeId: '0005',
      fullName: 'Anil Kumar Nayak',
      email: 'anil@dhanexa.site',
      phone: '+91 98765 43211',
      department: 'Engineering',
      designation: 'Developer',
      joiningDate: '2026-01-01',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      createdByUid: 'admin1',
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: 'u4_2026-11-12',
      employeeUid: 'u4',
      employeeId: '0004',
      workDate: '2026-11-12',
      // 04:00 UTC = 09:30 AM IST, 12:15 UTC = 05:45 PM IST
      punchInAt: '2026-11-12T04:00:00.000Z',
      punchOutAt: '2026-11-12T12:15:00.000Z',
      createdAt: '2026-11-12T04:00:00.000Z',
      editNote: 'Verified shift',
    },
    {
      id: 'u4_2026-11-10',
      employeeUid: 'u4',
      employeeId: '0004',
      workDate: '2026-11-10',
      // Missing punch-out on past date
      punchInAt: '2026-11-10T04:30:00.000Z',
      punchOutAt: null,
      createdAt: '2026-11-10T04:30:00.000Z',
    },
  ];

  const leaves: LeaveApplication[] = [
    {
      id: 'LV-1',
      employeeUid: 'u4',
      employeeId: '0004',
      employeeName: 'Annada Prasad Nayak',
      leaveType: 'Casual',
      startDate: '2026-11-11',
      endDate: '2026-11-11',
      days: 1,
      reason: 'Personal work',
      status: 'approved',
      createdAt: '2026-11-09T00:00:00Z',
      updatedAt: '2026-11-09T00:00:00Z',
    },
  ];

  const report = buildMonthlyAttendanceReport(employees, attendance, leaves, '2026-11', '2026-11-30');
  assert.equal(report.length, 2);

  const annada = report[0];
  assert.equal(annada.employeeId, '0004');
  assert.equal(annada.daysPresent, 2);
  assert.equal(annada.approvedLeaveDays, 1);
  assert.equal(annada.dailyLogs.length, 3);
  // Sorted chronologically: Nov 10 -> Nov 11 (Leave) -> Nov 12
  assert.deepEqual(
    annada.dailyLogs.map((d) => d.workDate),
    ['2026-11-10', '2026-11-11', '2026-11-12']
  );
  assert.equal(annada.dailyLogs[0].status, 'Missing Punch-Out');
  assert.equal(annada.dailyLogs[1].status, 'Approved Leave');
  assert.equal(annada.dailyLogs[2].status, 'Present');
  assert.equal(annada.dailyLogs[2].workedHoursFormatted, '8h 15m');
  assert.match(annada.dailyLogs[2].punchInTime, /9:30\s?am/i);
  assert.match(annada.dailyLogs[2].punchOutTime, /5:45\s?pm/i);
  assert.equal(annada.dailyLogs[2].note, 'Verified shift');

  const anil = report[1];
  assert.equal(anil.dailyLogs.length, 0);

  // Full monthly CSV contains both summary and Date & Time breakdown for all employees
  const monthlyCsv = formatMonthlyAttendanceCsv(report, '2026-11');
  assert.ok(monthlyCsv.startsWith('\uFEFF'));
  assert.ok(monthlyCsv.includes('Monthly Attendance Summary (2026-11)'));
  assert.ok(monthlyCsv.includes('Daily Attendance Breakdown - Date & Time IST (2026-11)'));
  assert.ok(monthlyCsv.includes('"Date","Day","Punch In (IST)","Punch Out (IST)","Worked Hours","Status","Note"'));
  assert.ok(monthlyCsv.includes('"12 Nov 2026"'));
  assert.ok(monthlyCsv.includes('"8h 15m"'));
  assert.ok(monthlyCsv.includes('"Approved Leave"'));
  assert.ok(monthlyCsv.includes('"No Attendance Recorded"'));

  // Per-employee CSV contains summary + that employee's daily Date & Time logs only
  const empCsv = formatEmployeeMonthlyAttendanceCsv(annada, '2026-11');
  assert.ok(empCsv.startsWith('\uFEFF'));
  assert.ok(empCsv.includes('Monthly Attendance Summary (2026-11)'));
  assert.ok(empCsv.includes('Daily Attendance Breakdown - Date & Time IST (2026-11)'));
  assert.ok(empCsv.includes('"Annada Prasad Nayak"'));
  assert.ok(empCsv.includes('"12 Nov 2026"'));
  assert.ok(!empCsv.includes('Anil Kumar Nayak'));
});


