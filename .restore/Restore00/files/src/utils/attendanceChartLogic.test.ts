import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyAttendanceChartData,
  getDaysInMonth,
} from './attendanceChartLogic.ts';
import { AttendanceRecord } from '../types/index.ts';

test('getDaysInMonth returns accurate day counts including leap years', () => {
  assert.equal(getDaysInMonth('2026-11'), 30);
  assert.equal(getDaysInMonth('2026-12'), 31);
  assert.equal(getDaysInMonth('2026-02'), 28);
  assert.equal(getDaysInMonth('2024-02'), 29);
});

test('buildMonthlyAttendanceChartData computes daily hours, shift status, and punch consistency accurately', () => {
  const records: AttendanceRecord[] = [
    {
      id: 'emp1_2026-11-02',
      employeeUid: 'emp1',
      employeeId: '0004',
      workDate: '2026-11-02',
      punchInAt: '2026-11-02T03:30:00.000Z', // 09:00 IST
      punchOutAt: '2026-11-02T12:00:00.000Z', // 17:30 IST -> 8.5h
      createdAt: '2026-11-02T03:30:00.000Z',
    },
    {
      id: 'emp1_2026-11-03',
      employeeUid: 'emp1',
      employeeId: '0004',
      workDate: '2026-11-03',
      punchInAt: '2026-11-03T04:00:00.000Z', // 09:30 IST
      punchOutAt: '2026-11-03T10:30:00.000Z', // 16:00 IST -> 6.5h
      createdAt: '2026-11-03T04:00:00.000Z',
    },
    {
      id: 'emp1_2026-11-04',
      employeeUid: 'emp1',
      employeeId: '0004',
      workDate: '2026-11-04',
      punchInAt: '2026-11-04T03:45:00.000Z',
      punchOutAt: null, // past date -> missing punch out
      createdAt: '2026-11-04T03:45:00.000Z',
    },
    {
      id: 'emp1_2026-11-22',
      employeeUid: 'emp1',
      employeeId: '0004',
      workDate: '2026-11-22',
      punchInAt: '2026-11-22T04:00:00.000Z',
      punchOutAt: null, // today -> in progress
      createdAt: '2026-11-22T04:00:00.000Z',
    },
    {
      // Different month should be ignored
      id: 'emp1_2026-10-15',
      employeeUid: 'emp1',
      employeeId: '0004',
      workDate: '2026-10-15',
      punchInAt: '2026-10-15T03:30:00.000Z',
      punchOutAt: '2026-10-15T12:30:00.000Z',
      createdAt: '2026-10-15T03:30:00.000Z',
    },
  ];

  const summary = buildMonthlyAttendanceChartData(records, '2026-11', '2026-11-22');

  assert.equal(summary.daysInMonth, 30);
  assert.equal(summary.points.length, 30);
  assert.equal(summary.daysPresent, 4);
  assert.equal(summary.completePunches, 2);
  assert.equal(summary.missingPunchOuts, 1);
  assert.equal(summary.inProgressDays, 1);
  assert.equal(summary.fullShiftDays, 1);
  assert.equal(summary.totalMinutes, 15 * 60);
  assert.equal(summary.totalHoursFormatted, '15h 0m');
  assert.equal(summary.avgDailyHours, 7.5);
  // 2 complete out of (2 complete + 1 missing) = 67%
  assert.equal(summary.punchConsistencyPct, 67);

  assert.equal(summary.points[0].status, 'no_record');
  assert.equal(summary.points[1].status, 'full_shift');
  assert.equal(summary.points[1].hours, 8.5);
  assert.equal(summary.points[2].status, 'partial_shift');
  assert.equal(summary.points[2].hours, 6.5);
  assert.equal(summary.points[3].status, 'missing_out');
  assert.equal(summary.points[3].hours, 0);
  assert.equal(summary.points[21].status, 'in_progress');
});

test('buildMonthlyAttendanceChartData handles empty month cleanly', () => {
  const summary = buildMonthlyAttendanceChartData([], '2026-11', '2026-11-22');
  assert.equal(summary.daysPresent, 0);
  assert.equal(summary.punchConsistencyPct, 0);
  assert.equal(summary.avgDailyHours, 0);
  assert.equal(summary.totalHoursFormatted, '0m');
  assert.equal(summary.points.length, 30);
});
