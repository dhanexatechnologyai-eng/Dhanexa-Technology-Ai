export type ServiceId =
  | 'college-erp'
  | 'ai-chatbots'
  | 'custom-software'
  | 'web-development'
  | 'app-development'
  | 'social-media'
  | 'seo-services'
  | 'digital-marketing'
  | string;

export type AdminRole =
  | 'super_admin'
  | 'sales_admin'
  | 'content_admin'
  | 'hr_admin'
  | 'employee_staff';

export type AdminModuleId =
  | 'dashboard'
  | 'leads'
  | 'demos'
  | 'partners'
  | 'services'
  | 'portfolio'
  | 'users'
  | 'visitors'
  | 'admins'
  | 'reports'
  | 'activity-logs'
  | 'hr-overview'
  | 'hr-employees'
  | 'hr-attendance'
  | 'hr-leaves'
  | 'hr-approvals'
  | 'hr-payroll'
  | 'hr-notices';

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'demo_scheduled'
  | 'in_discussion'
  | 'closed';

export const LEAD_STATUS_LIST: LeadStatus[] = [
  'new',
  'contacted',
  'demo_scheduled',
  'in_discussion',
  'closed',
];

export type LeadPriority = 'high' | 'medium' | 'low';

export const LEAD_PRIORITY_LIST: LeadPriority[] = ['high', 'medium', 'low'];

export const PARTNER_STATUS_LIST = [
  'new',
  'reviewed',
  'shortlisted',
  'partnered',
  'archived',
] as const;

export interface ServiceDetail {
  id: ServiceId;
  title: string;
  tagline: string;
  category:
    | 'Educational Technology'
    | 'Core Engineering'
    | 'Growth & Marketing'
    | 'Artificial Intelligence';
  audience: string;
  overview: string;
  benefits: string[];
  keyFeatures: { title: string; desc: string }[];
  process: string[];
  recommendedFor: string[];
  iconName: string;
  order?: number;
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface StudentAttendanceRecord {
  id: string;
  rollNo: string;
  name: string;
  department: string;
  semester: string;
  status: 'present' | 'absent' | 'late';
  checkInTime: string;
  method: 'Biometric Face Scan' | 'RFID Card' | 'Mobile GPS Geofence' | 'Faculty Portal';
  attendanceRate: number;
  parentPhone: string;
  parentName: string;
  lastAlertSent?: string;
}

export interface EnquirySubmission {
  id: string;
  createdAt: string;
  updatedAt?: string;
  name: string;
  phone: string;
  email: string;
  organization: string;
  serviceId: ServiceId;
  serviceName: string;
  message: string;
  status: LeadStatus;
  priority?: LeadPriority;
  type: 'general_enquiry' | 'demo_request';
  preferredDate?: string;
  preferredTime?: string;
  institutionType?: string;
  caseStudyId?: string;
  caseStudyTitle?: string;
  projectScale?: string;
  userId?: string;
  userEmail?: string;
  adminNotes?: string;
  assignedToUid?: string;
  assignedToEmail?: string;
  followUpDate?: string;
  deletedAt?: string | null;
  consentGiven?: boolean;
  consentTimestamp?: string;
  privacyNoticeVersion?: string;
  consentPurpose?: string;
  syncStatus?: 'synced' | 'pending' | 'failed';
  syncError?: string;
}

export interface CaseStudy {
  id: string;
  serviceId: ServiceId;
  title: string;
  client: string;
  location: string;
  category: string;
  summary: string;
  metrics: { label: string; value: string }[];
  technologies: string[];
  image: string;
  order?: number;
  published?: boolean;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export type PartnerCategory =
  | 'academic_college'
  | 'enterprise_solution'
  | 'ai_nlp_researcher'
  | 'engineering_talent'
  | 'investor_ecosystem'
  | 'channel_distributor';

export interface PartnerSubmission {
  id: string;
  createdAt: string;
  updatedAt?: string;
  fullName: string;
  designation?: string;
  organization: string;
  email: string;
  phone: string;
  category: PartnerCategory;
  city: string;
  website?: string;
  timeline: 'immediate' | '1_month' | 'exploring';
  collaborationProposal: string;
  status: 'new' | 'reviewed' | 'shortlisted' | 'partnered' | 'archived';
  userId?: string;
  userEmail?: string;
  adminNotes?: string;
  assignedToUid?: string;
  followUpDate?: string;
  deletedAt?: string | null;
  consentGiven?: boolean;
  consentTimestamp?: string;
  privacyNoticeVersion?: string;
  consentPurpose?: string;
  syncStatus?: 'synced' | 'pending' | 'failed';
  syncError?: string;
}

export interface UserSettings {
  language: 'odia' | 'english' | 'hindi';
  theme: 'dark' | 'light';
  emailNotifications: boolean;
  whatsappAlerts: boolean;
  productUpdates: boolean;
  timezone: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phone?: string;
  organization?: string;
  designation?: string;
  role: 'user';
  active?: boolean;
  isOnline?: boolean;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
  lastLogoutAt?: string;
  loginHistory?: string[];
  logoutHistory?: string[];
  deletedAt?: string | null;
  consentWithdrawnAt?: string;
  settings?: UserSettings;
}

export type DataPrivacyRequestType =
  | 'erasure'
  | 'consent_withdrawal'
  | 'correction'
  | 'data_access'
  | 'grievance';

export type DataPrivacyRequestStatus =
  | 'open'
  | 'in_progress'
  | 'completed'
  | 'rejected';

export interface DataPrivacyRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  requestType: DataPrivacyRequestType;
  details?: string;
  status: DataPrivacyRequestStatus;
  resolutionNote?: string;
  resolvedByUid?: string;
  resolvedAt?: string;
  privacyNoticeVersion?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMember {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  isOnline?: boolean;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
  lastLogoutAt?: string;
  loginHistory?: string[];
  logoutHistory?: string[];
  createdBy?: string;
}

export interface VisitorDailyRecord {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface VisitorStatsSnapshot {
  todayDateKey: string;
  todayVisitors: number;
  totalVisitors: number;
  daily: VisitorDailyRecord[];
}

export interface AnnouncementBannerConfig {
  enabled: boolean;
  message: string;
  variant: 'info' | 'promo' | 'alert';
  ctaLabel?: string;
  ctaSection?: string;
}

export interface SiteSeoConfig {
  title: string;
  description: string;
  keywords: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogSiteName?: string;
  ogType?: 'website' | 'article' | 'organization';
  ogUrl?: string;
  twitterCard?: 'summary_large_image' | 'summary';
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  canonicalUrl?: string;
}

export interface SiteSettings {
  id: 'site';
  siteName: string;
  tagline: string;
  logoUrl: string;
  primaryPhone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  officeHours: string;
  footerText: string;
  socialLinks: {
    linkedin?: string;
    instagram?: string;
    facebook?: string;
    youtube?: string;
    x?: string;
  };
  seo: SiteSeoConfig;
  announcementBanner?: AnnouncementBannerConfig;
  bookingsPaused?: boolean;
  bookingsPausedMessage?: string;
  updatedAt: string;
  updatedBy?: string;
}

export type EmailTemplateKey = 'new' | 'reviewed' | 'demo_scheduled';

export interface EmailTemplateItem {
  id: EmailTemplateKey;
  label: string;
  statusTrigger: string;
  subject: string;
  body: string;
}

export interface EmailTemplatesConfig {
  id: 'email_templates';
  templates: {
    new: EmailTemplateItem;
    reviewed: EmailTemplateItem;
    demo_scheduled: EmailTemplateItem;
  };
  updatedAt: string;
  updatedBy?: string;
}

export interface ActivityLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  targetCollection: string;
  targetId?: string;
  targetLabel?: string;
  details?: string;
  createdAt: string;
}

export interface BackupSnapshot {
  version: string;
  exportedAt: string;
  exportedBy: string;
  collections: {
    services: ServiceDetail[];
    portfolio: CaseStudy[];
    settings: {
      site?: SiteSettings | null;
    };
    leads: EnquirySubmission[];
    partners: PartnerSubmission[];
  };
}

/* ==================== HR & EMPLOYEE PORTAL TYPES ==================== */

export interface EmployeeRecord {
  uid: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joiningDate: string; // YYYY-MM-DD
  active: boolean;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  earnedLeaveBonus?: number;
  earnedLeaveBonusNote?: string;
  earnedLeaveUpdatedAt?: string;
  earnedLeaveUpdatedByUid?: string;
  createdAt: string;
  updatedAt: string;
  createdByUid: string;
}

export interface EmployeeInviteRecord {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joiningDate: string; // YYYY-MM-DD
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdByUid: string;
}

export type AttendanceDayType = 'full_day' | 'half_day';

export interface AttendanceRecord {
  id: string; // {employeeUid}_{YYYY-MM-DD}
  employeeUid: string;
  employeeId: string;
  workDate: string; // YYYY-MM-DD in Asia/Kolkata
  punchInAt: string | null; // ISO string normalized from Firestore Timestamp
  punchOutAt: string | null; // ISO string or null until punch out
  attendanceType?: AttendanceDayType;
  dayValue?: number; // 1 for Full Day, 0.5 for Half Day (punch-in >= 12:00 PM IST)
  createdAt: string;
  editedByUid?: string;
  editedAt?: string;
  editNote?: string;
}

export type LeaveType = 'Casual' | 'Sick' | 'Other';

export const LEAVE_TYPE_LIST: LeaveType[] = ['Casual', 'Sick', 'Other'];

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveApplication {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  days: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  updatedAt: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export type EarnedLeaveGrantCategory = 'Performance' | 'Special Term' | 'Adjustment';

export const EARNED_LEAVE_GRANT_CATEGORIES: EarnedLeaveGrantCategory[] = [
  'Performance',
  'Special Term',
  'Adjustment',
];

export interface LeaveQuotaGrant {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  daysDelta: number;
  resultingEarnedLeave: number;
  category: EarnedLeaveGrantCategory;
  reason: string;
  year: number;
  grantedAt: string;
  grantedByUid: string;
  grantedByName?: string;
}

export interface MonthlyAttendanceDailyEntry {
  workDate: string; // YYYY-MM-DD (IST)
  dateFormatted: string; // e.g. 3 Nov 2026
  weekday: string; // e.g. Tue
  punchInAt: string | null;
  punchOutAt: string | null;
  punchInTime: string; // e.g. 10:04 AM or —
  punchOutTime: string; // e.g. 6:30 PM or —
  workedMinutes: number;
  workedHoursFormatted: string; // e.g. 8h 26m, Working, or —
  attendanceType?: AttendanceDayType;
  dayValue?: number;
  status: 'Present' | 'Half Day' | 'Working' | 'Missing Punch-Out' | 'Approved Leave';
  note: string;
}

export interface MonthlyAttendanceReportRow {
  employeeUid: string;
  employeeId: string;
  fullName: string;
  department: string;
  daysPresent: number;
  fullDaysCount?: number;
  halfDaysCount?: number;
  totalMinutes: number;
  totalHoursFormatted: string;
  approvedLeaveDays: number;
  dailyLogs: MonthlyAttendanceDailyEntry[];
}

export interface PayslipRecord {
  id: string; // {employeeUid}_{YYYY-MM}
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  monthKey: string; // YYYY-MM
  basicPay: number;
  hra: number;
  allowances: number;
  bonus: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  paymentDate?: string; // YYYY-MM-DD
  paymentMode?: string;
  notes?: string;
  pdfUrl?: string;
  createdAt: string;
  updatedAt: string;
  createdByUid: string;
}

export type AttendanceCorrectionStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface AttendanceCorrectionRequest {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  workDate: string; // YYYY-MM-DD
  requestedPunchIn: string; // HH:MM (24h)
  requestedPunchOut: string; // HH:MM (24h) or empty
  reason: string;
  status: AttendanceCorrectionStatus;
  createdAt: string;
  updatedAt: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export type CompanyHolidayType = 'National' | 'State' | 'Company' | 'Optional';

export const COMPANY_HOLIDAY_TYPES: CompanyHolidayType[] = [
  'National',
  'State',
  'Company',
  'Optional',
];

export interface CompanyHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: CompanyHolidayType;
  description?: string;
  createdAt: string;
  updatedAt: string;
  createdByUid: string;
}

export type CompanyNoticePriority = 'normal' | 'important' | 'urgent';

export type NoticeAttachmentKind = 'image' | 'pdf';

export interface CompanyNotice {
  id: string;
  title: string;
  body: string;
  category: string;
  priority: CompanyNoticePriority;
  pinned: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  createdByUid: string;
  createdByName?: string;
  attachmentId?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentKind?: NoticeAttachmentKind;
  attachmentSize?: number;
}

export interface NoticeAttachmentRecord {
  id: string;
  fileName: string;
  mimeType: string;
  kind: NoticeAttachmentKind;
  sizeBytes: number;
  chunkCount: number;
  inlineData?: string;
  createdAt: string;
  createdByUid: string;
}

export interface NoticeAttachmentChunk {
  index: number;
  data: string;
}

export interface EmployeeNoticeRead {
  id: string; // {employeeUid}_{noticeId}
  employeeUid: string;
  noticeId: string;
  readAt: string;
}

export type EmployeeDocumentCategory =
  | 'Offer Letter'
  | 'Appointment Letter'
  | 'ID Card'
  | 'Experience Letter'
  | 'Salary Certificate'
  | 'Policy'
  | 'Other';

export const EMPLOYEE_DOCUMENT_CATEGORIES: EmployeeDocumentCategory[] = [
  'Offer Letter',
  'Appointment Letter',
  'ID Card',
  'Experience Letter',
  'Salary Certificate',
  'Policy',
  'Other',
];

export interface EmployeeDocumentRecord {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  category: EmployeeDocumentCategory;
  title: string;
  fileUrl?: string;
  fileId?: string;
  fileName?: string;
  fileMimeType?: string;
  fileKind?: NoticeAttachmentKind;
  fileSize?: number;
  notes?: string;
  uploadedAt: string;
  createdAt: string;
  updatedAt: string;
  uploadedByUid: string;
}

export interface EmployeeDocumentFileRecord {
  id: string;
  employeeUid: string;
  fileName: string;
  mimeType: string;
  kind: NoticeAttachmentKind;
  sizeBytes: number;
  chunkCount: number;
  inlineData?: string;
  createdAt: string;
  createdByUid: string;
}

export interface EmployeeDocumentFileChunk {
  index: number;
  data: string;
}

export type ResignationStatus =
  | 'submitted'
  | 'under_review'
  | 'notice_period'
  | 'completed'
  | 'rejected'
  | 'withdrawn'
  | 'accepted'; // Legacy value normalized to 'notice_period'

export type CanonicalResignationStatus =
  | 'submitted'
  | 'under_review'
  | 'notice_period'
  | 'completed'
  | 'rejected'
  | 'withdrawn';

export type ResignationReasonCategory =
  | 'better_opportunity'
  | 'personal'
  | 'higher_studies'
  | 'relocation'
  | 'health'
  | 'other';

export interface ExitChecklist {
  laptopReturned: boolean; // Assets / Laptop Returned
  idCardReturned: boolean; // ID Card Returned
  accessRevoked?: boolean; // Access Revoked
  handoverDone?: boolean; // Handover Done
  noDuesCleared: boolean; // No-Dues Cleared
  experienceLetterIssued?: boolean; // Legacy field kept optional for backward compatibility
}

export interface ResignationStatusHistoryEntry {
  from: CanonicalResignationStatus | null;
  to: CanonicalResignationStatus;
  by: string;
  byName: string;
  role: string;
  at: string; // ISO timestamp
  note?: string;
}

export interface ResignationRequest {
  id: string;
  employeeUid: string;
  employeeId: string; // Employee code e.g. "0007"
  employeeName: string;
  department: string;
  designation: string;
  reasonCategory?: ResignationReasonCategory;
  submittedDate: string; // YYYY-MM-DD
  proposedLastWorkingDay: string; // YYYY-MM-DD
  approvedLastWorkingDay?: string; // YYYY-MM-DD (empty/omitted until accepted)
  noticePeriodDays: number;
  reason: string;
  status: ResignationStatus;
  rejectionReason?: string;
  withdrawnBy?: 'employee' | 'hr';
  withdrawnNote?: string;
  exitChecklist: ExitChecklist;
  hrRemarks?: string; // Visible to employee
  exitFeedback?: string; // Optional short feedback
  relievingLetterFileId?: string;
  relievingLetterName?: string;
  relievingLetterUrl?: string;
  experienceLetterFileId?: string;
  experienceLetterName?: string;
  experienceLetterUrl?: string;
  archived?: boolean;
  archivedByUid?: string;
  archivedByName?: string;
  archivedAt?: string;
  archiveReason?: string;
  statusHistory?: ResignationStatusHistoryEntry[];
  reviewedByUid?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResignationInternalNotesDoc {
  resignationId: string;
  internalNotes: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName?: string;
}

export interface HrNotificationRecord {
  id: string;
  recipientType: 'employee' | 'hr';
  recipientUid: string; // Employee uid or 'hr_team'
  title: string;
  message: string;
  resignationId?: string;
  read: boolean;
  createdAt: string;
  createdByUid: string;
}

export type ProfileUpdateStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface ProfileUpdateRequest {
  id: string;
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  phone?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  note: string;
  status: ProfileUpdateStatus;
  createdAt: string;
  updatedAt: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface DailyWorkReport {
  id: string; // {employeeUid}_{YYYY-MM-DD}
  employeeUid: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  reportDate: string; // YYYY-MM-DD (IST)
  summary: string;
  blockers?: string;
  nextPlan?: string;
  hoursWorked: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeArchiveSummary {
  attendanceCount: number;
  fullDaysCount: number;
  halfDaysCount: number;
  totalWorkedMinutes: number;
  leaveCount: number;
  approvedLeaveDays: number;
  leaveGrantCount: number;
  payslipCount: number;
  resignationCount: number;
  documentCount: number;
  correctionCount: number;
  profileUpdateCount: number;
  dailyReportCount: number;
}

export interface EmployeeArchiveRecord {
  id: string;
  employeeUid: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joiningDate: string;
  joinedAt: string;
  createdAt: string;
  createdByUid: string;
  photoURL?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  earnedLeaveBonus?: number;
  earnedLeaveBonusNote?: string;
  leftAt: string;
  archivedAt: string;
  archivedByUid: string;
  archivedByEmail: string;
  archivedByRole: AdminRole;
  exitReason?: string;
  exitStatus?: string;
  approvedLastWorkingDay?: string;
  summary: EmployeeArchiveSummary;
  attendanceRecords: Record<string, unknown>[];
  leaveRecords: Record<string, unknown>[];
  leaveGrantRecords: Record<string, unknown>[];
  payslipRecords: Record<string, unknown>[];
  resignationRecords: Record<string, unknown>[];
  documentMetadata: Record<string, unknown>[];
  correctionRecords: Record<string, unknown>[];
  profileUpdateRecords: Record<string, unknown>[];
  dailyReportRecords: Record<string, unknown>[];
  truncated?: boolean;
}

