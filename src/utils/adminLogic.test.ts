import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkStatusUpdate,
  canAccessAdminModule,
  canAccessHr,
  canEditCatalog,
  canEditUsers,
  canManageAdmins,
  canManageCatalogDestructive,
  canManageCrm,
  canPurgeCollections,
  chunkArray,
  computeDashboardMetrics,
  computeDrawerStatusSummary,
  computeLeadsByService,
  computeLeadsByStatus,
  computeMonthlyTrends,
  filterDrawerLeads,
  filterDrawerPartners,
  filterOpenDemoBookings,
  formatAdminAccessScope,
  formatAdminRoleLabel,
  formatDrawerStatusSummaryText,
  formatFilteredDrawerCsv,
  formatLeadsCsv,
  getPortalAccountUiVisibility,
  isDemoBookingLead,
  isOpenDemoBookingLead,
  isValidLeadStatus,
  pruneSelectionIds,
  resolveEffectiveAuthRole,
  toggleSelectAllIds,
  toggleSelectionId,
  validateBackupPayload,
} from './adminLogic';
import { EnquirySubmission, PartnerSubmission, ServiceDetail, UserProfile } from '../types/index';

test('RBAC permissions strictly segment super_admin, sales_admin, and content_admin', () => {
  assert.equal(canAccessAdminModule('super_admin', 'admins'), true);
  assert.equal(canAccessAdminModule('super_admin', 'leads'), true);
  assert.equal(canAccessAdminModule('super_admin', 'services'), true);

  assert.equal(canAccessAdminModule('sales_admin', 'leads'), true);
  assert.equal(canAccessAdminModule('sales_admin', 'demos'), true);
  assert.equal(canAccessAdminModule('sales_admin', 'partners'), true);
  assert.equal(canAccessAdminModule('sales_admin', 'users'), true);
  assert.equal(canAccessAdminModule('sales_admin', 'services'), false);
  assert.equal(canAccessAdminModule('sales_admin', 'portfolio'), false);
  assert.equal(canAccessAdminModule('sales_admin', 'admins'), false);
  assert.equal(canEditUsers('sales_admin'), false);

  assert.equal(canAccessAdminModule('content_admin', 'services'), true);
  assert.equal(canAccessAdminModule('content_admin', 'portfolio'), true);
  assert.equal(canAccessAdminModule('content_admin', 'leads'), false);
  assert.equal(canAccessAdminModule('content_admin', 'users'), false);
  assert.equal(canAccessAdminModule('content_admin', 'admins'), false);

  assert.equal(canManageAdmins('super_admin'), true);
  assert.equal(canManageAdmins('sales_admin'), false);
  assert.equal(canPurgeCollections('super_admin'), true);
  assert.equal(canPurgeCollections('sales_admin'), false);
  assert.equal(canEditCatalog('super_admin'), true);
  assert.equal(canEditCatalog('content_admin'), true);
  assert.equal(canEditCatalog('sales_admin'), false);
  assert.equal(canEditCatalog('employee_staff'), false);
  assert.equal(canAccessAdminModule('super_admin', 'visitors'), true);
  assert.equal(canAccessAdminModule('content_admin', 'visitors'), true);
});

test('unified lead status list validates new, contacted, demo_scheduled, in_discussion, closed', () => {
  assert.equal(isValidLeadStatus('new'), true);
  assert.equal(isValidLeadStatus('contacted'), true);
  assert.equal(isValidLeadStatus('demo_scheduled'), true);
  assert.equal(isValidLeadStatus('in_discussion'), true);
  assert.equal(isValidLeadStatus('closed'), true);
  assert.equal(isValidLeadStatus('archived'), false);
});

test('dashboard metrics, funnel breakdown, and service breakdown ignore soft-deleted records', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'L1',
      createdAt: '2026-11-10T10:00:00.000Z',
      name: 'Principal A',
      phone: '9437000001',
      email: 'a@college.edu',
      organization: 'College A',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'new',
      type: 'demo_request',
    },
    {
      id: 'L2',
      createdAt: '2026-11-12T10:00:00.000Z',
      name: 'Founder B',
      phone: '9437000002',
      email: 'b@corp.in',
      organization: 'Corp B',
      serviceId: 'ai-chatbots',
      serviceName: 'AI Chatbots',
      message: 'Quote',
      status: 'closed',
      type: 'general_enquiry',
    },
    {
      id: 'L3',
      createdAt: '2026-11-14T10:00:00.000Z',
      name: 'Deleted',
      phone: '9437000003',
      email: 'c@corp.in',
      organization: 'Deleted Org',
      serviceId: 'ai-chatbots',
      serviceName: 'AI Chatbots',
      message: 'Ignore',
      status: 'in_discussion',
      type: 'general_enquiry',
      deletedAt: '2026-11-15T00:00:00.000Z',
    },
  ];

  const partners: PartnerSubmission[] = [
    {
      id: 'P1',
      createdAt: '2026-11-11T10:00:00.000Z',
      fullName: 'Partner 1',
      organization: 'Org 1',
      email: 'p1@org.in',
      phone: '9437000010',
      category: 'academic_college',
      city: 'Cuttack',
      timeline: 'immediate',
      collaborationProposal: 'Pilot',
      status: 'new',
    },
  ];

  const users: UserProfile[] = [
    {
      uid: 'u1',
      email: 'u1@test.com',
      displayName: 'User One',
      role: 'user',
      active: true,
      createdAt: '2026-11-01T00:00:00.000Z',
    },
    {
      uid: 'u2',
      email: 'u2@test.com',
      displayName: 'User Two',
      role: 'user',
      active: false,
      createdAt: '2026-11-02T00:00:00.000Z',
    },
  ];

  const metrics = computeDashboardMetrics(leads, partners, users);
  assert.equal(metrics.totalLeads, 2);
  assert.equal(metrics.newLeads, 1);
  assert.equal(metrics.demoRequests, 1);
  assert.equal(metrics.partnerApplications, 1);
  assert.equal(metrics.totalUsers, 2);
  assert.equal(metrics.activeUsers, 1);
  assert.equal(metrics.conversionRate, 50);

  const byStatus = computeLeadsByStatus(leads);
  assert.equal(byStatus.find((s) => s.key === 'new')?.count, 1);
  assert.equal(byStatus.find((s) => s.key === 'closed')?.count, 1);
  assert.equal(byStatus.find((s) => s.key === 'in_discussion')?.count, 0);

  const services: ServiceDetail[] = [
    {
      id: 'college-erp',
      title: 'College ERP & Attendance System',
      tagline: 'ERP',
      category: 'Educational Technology',
      audience: 'Colleges',
      overview: 'Overview',
      benefits: [],
      keyFeatures: [],
      process: [],
      recommendedFor: [],
      iconName: 'GraduationCap',
    },
  ];
  const byService = computeLeadsByService(leads, services);
  assert.equal(byService.length, 2);
  assert.equal(byService.find((s) => s.key === 'college-erp')?.label, 'College ERP & Attendance System');

  const trends = computeMonthlyTrends(leads, partners, 3, new Date('2026-11-18T00:00:00.000Z'));
  assert.equal(trends.length, 3);
  assert.equal(trends[2].monthKey, '2026-11');
  assert.equal(trends[2].leads, 2);
  assert.equal(trends[2].demos, 1);
  assert.equal(trends[2].partners, 1);
});

test('CSV and backup payload helpers format and validate cleanly', () => {

  const csv = formatLeadsCsv([
    {
      id: 'L1',
      createdAt: '2026-11-18T00:00:00.000Z',
      name: 'Test Lead',
      phone: '+91 94370 11223',
      email: 'test@dhanexa.in',
      organization: 'Dhanexa College',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Need demo',
      status: 'in_discussion',
      type: 'demo_request',
      adminNotes: 'Follow up Friday',
    },
  ]);
  assert.ok(csv.includes('in_discussion'));
  assert.ok(csv.includes('Follow up Friday'));

  assert.equal(validateBackupPayload(null).valid, false);
  const ok = validateBackupPayload({
    collections: { services: [{}], portfolio: [{}], leads: [], partners: [] },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.servicesCount, 1);
});

test('portal UI visibility removes desktop navbar sign-out and hides user history & customer fields for admins', () => {
  const adminVis = getPortalAccountUiVisibility({
    isSignedIn: true,
    isAdmin: true,
    userActivityCount: 3,
  });
  assert.equal(adminVis.showNavbarSignOut, false);
  assert.equal(adminVis.showMyHistory, false);
  assert.equal(adminVis.showCustomerFieldsInAccountModal, false);
  assert.equal(adminVis.canOpenUserHistoryModal, false);

  const userVis = getPortalAccountUiVisibility({
    isSignedIn: true,
    isAdmin: false,
    userActivityCount: 0,
  });
  assert.equal(userVis.showNavbarSignOut, false);
  assert.equal(userVis.showMyHistory, true);
  assert.equal(userVis.showCustomerFieldsInAccountModal, true);
  assert.equal(userVis.canOpenUserHistoryModal, true);

  const guestWithHistory = getPortalAccountUiVisibility({
    isSignedIn: false,
    isAdmin: false,
    userActivityCount: 2,
  });
  assert.equal(guestWithHistory.showMyHistory, true);

  const guestNoHistory = getPortalAccountUiVisibility({
    isSignedIn: false,
    isAdmin: false,
    userActivityCount: 0,
  });
  assert.equal(guestNoHistory.showMyHistory, false);

  assert.equal(formatAdminAccessScope('super_admin'), 'Full System, RBAC & Data Control');
  assert.equal(formatAdminAccessScope('sales_admin'), 'Leads, Demos, Partners & Users');
  assert.equal(formatAdminAccessScope('content_admin'), 'Services, Portfolio & Visitors');
});

test('filterDrawerLeads and filterDrawerPartners match name, email, or organization case-insensitively', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'DX-DEMO-1',
      createdAt: '2026-11-18T10:00:00.000Z',
      name: 'Dr. Biswajit Mohanty',
      phone: '+91 94370 11223',
      email: 'principal@utkaltech.edu.in',
      organization: 'Utkal Tech Institute',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'new',
      type: 'demo_request',
    },
    {
      id: 'DX-ENQ-2',
      createdAt: '2026-11-18T11:00:00.000Z',
      name: 'Subham Panda',
      phone: '+91 98610 33445',
      email: 'subham@kalingaspares.in',
      organization: 'Kalinga Industrial Spares',
      serviceId: 'custom-software',
      serviceName: 'Custom Software',
      message: 'ERP',
      status: 'new',
      type: 'general_enquiry',
    },
  ];

  const partners: PartnerSubmission[] = [
    {
      id: 'DX-PTR-1',
      createdAt: '2026-11-18T09:00:00.000Z',
      fullName: 'Prof. Ananya Senapati',
      organization: 'Odisha Institute of Management',
      email: 'dean@oimt.edu.in',
      phone: '+91 94371 88990',
      category: 'academic_college',
      city: 'Bhubaneswar',
      timeline: 'immediate',
      collaborationProposal: 'Campus ERP rollout',
      status: 'new',
    },
    {
      id: 'DX-PTR-2',
      createdAt: '2026-11-18T08:00:00.000Z',
      fullName: 'Debashis Tripathy',
      organization: 'Eastern Digital Integrators',
      email: 'debashis@edi-india.com',
      phone: '+91 99370 55667',
      category: 'channel_distributor',
      city: 'Sambalpur',
      timeline: '1_month',
      collaborationProposal: 'Hardware partnership',
      status: 'shortlisted',
    },
  ];

  // Lead matching by name, email, organization, and type combination
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: '  biswajit ' }).map((l) => l.id),
    ['DX-DEMO-1']
  );
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'KALINGASPARES.IN' }).map((l) => l.id),
    ['DX-ENQ-2']
  );
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'Utkal Tech' }).map((l) => l.id),
    ['DX-DEMO-1']
  );
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'utkal', typeFilter: 'general_enquiry' }),
    []
  );
  assert.equal(filterDrawerLeads(leads, { searchQuery: '' }).length, 2);

  // Partner matching by fullName, email, organization, and category combination
  assert.deepEqual(
    filterDrawerPartners(partners, { searchQuery: 'ananya' }).map((p) => p.id),
    ['DX-PTR-1']
  );
  assert.deepEqual(
    filterDrawerPartners(partners, { searchQuery: 'edi-india.com' }).map((p) => p.id),
    ['DX-PTR-2']
  );
  assert.deepEqual(
    filterDrawerPartners(partners, { searchQuery: 'Odisha Institute' }).map((p) => p.id),
    ['DX-PTR-1']
  );
  assert.deepEqual(
    filterDrawerPartners(partners, { searchQuery: 'debashis', categoryFilter: 'academic_college' }),
    []
  );
  assert.equal(filterDrawerPartners(partners, { searchQuery: 'no-match-xyz' }).length, 0);
});

test('computeDrawerStatusSummary aggregates leads and partners by current status cleanly', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'L1',
      createdAt: '2026-11-18T10:00:00.000Z',
      name: 'A',
      phone: '9437000001',
      email: 'a@test.com',
      organization: 'Org A',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'new',
      type: 'demo_request',
    },
    {
      id: 'L2',
      createdAt: '2026-11-18T10:05:00.000Z',
      name: 'B',
      phone: '9437000002',
      email: 'b@test.com',
      organization: 'Org B',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'new',
      type: 'general_enquiry',
    },
    {
      id: 'L3',
      createdAt: '2026-11-18T10:10:00.000Z',
      name: 'C',
      phone: '9437000003',
      email: 'c@test.com',
      organization: 'Org C',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'demo_scheduled',
      type: 'demo_request',
    },
  ];

  const partners: PartnerSubmission[] = [
    {
      id: 'P1',
      createdAt: '2026-11-18T09:00:00.000Z',
      fullName: 'Partner 1',
      organization: 'College 1',
      email: 'p1@college.edu',
      phone: '9437000011',
      category: 'academic_college',
      city: 'Bhubaneswar',
      timeline: 'immediate',
      collaborationProposal: 'ERP pilot',
      status: 'new',
    },
    {
      id: 'P2',
      createdAt: '2026-11-18T09:05:00.000Z',
      fullName: 'Partner 2',
      organization: 'College 2',
      email: 'p2@college.edu',
      phone: '9437000012',
      category: 'academic_college',
      city: 'Cuttack',
      timeline: '1_month',
      collaborationProposal: 'Campus AI',
      status: 'reviewed',
    },
    {
      id: 'P3',
      createdAt: '2026-11-18T09:10:00.000Z',
      fullName: 'Partner 3',
      organization: 'College 3',
      email: 'p3@college.edu',
      phone: '9437000013',
      category: 'channel_distributor',
      city: 'Puri',
      timeline: 'exploring',
      collaborationProposal: 'Reseller',
      status: 'reviewed',
    },
  ];

  const summary = computeDrawerStatusSummary(leads, partners);
  assert.equal(formatDrawerStatusSummaryText(summary), 'New: 3, Reviewed: 2, Scheduled: 1');
  assert.deepEqual(summary[0], {
    key: 'new',
    label: 'New',
    count: 3,
    leadCount: 2,
    partnerCount: 1,
  });
  assert.equal(formatDrawerStatusSummaryText(computeDrawerStatusSummary([], [])), 'No matching records');
});

test('formatFilteredDrawerCsv exports filtered leads and partners with RFC-4180 escaping', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'DX-DEMO-10',
      createdAt: '2026-11-18T10:00:00.000Z',
      name: 'Dr. "Biswajit", Mohanty',
      phone: '+91 94370 11223',
      email: 'principal@utkaltech.edu.in',
      organization: 'Utkal Tech, Bhubaneswar',
      serviceId: 'college-erp',
      serviceName: 'College ERP & Attendance',
      message: 'Need "biometric" demo\nnext week',
      status: 'demo_scheduled',
      type: 'demo_request',
      preferredDate: '2026-11-22',
      preferredTime: '11:00 AM',
    },
  ];

  const partners: PartnerSubmission[] = [
    {
      id: 'DX-PTR-10',
      createdAt: '2026-11-18T09:00:00.000Z',
      fullName: 'Ananya Senapati',
      organization: 'Odisha Institute',
      email: 'dean@oimt.edu.in',
      phone: '+91 94371 88990',
      category: 'academic_college',
      city: 'Bhubaneswar',
      timeline: '1_month',
      collaborationProposal: 'Joint "AI" lab,\nphase 1',
      status: 'reviewed',
    },
  ];

  const csv = formatFilteredDrawerCsv(leads, partners);
  assert.ok(csv.startsWith('\uFEFFRecord Type,ID,Created At,Name,Organization,Email,Phone,Category / Service,Status,Preferred Slot / Timeline,Details / Notes'));
  const lines = csv.slice(1).split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith('"Lead","DX-DEMO-10"'));
  assert.ok(lines[1].includes('"Dr. ""Biswajit"", Mohanty"'));
  assert.ok(lines[1].includes('"2026-11-22 11:00 AM"'));
  assert.ok(lines[1].includes('"Need ""biometric"" demo next week"'));
  assert.ok(lines[2].startsWith('"Partner","DX-PTR-10"'));
  assert.ok(lines[2].includes('"academic college"'));
  assert.ok(lines[2].includes('"reviewed"'));
  assert.ok(lines[2].includes('"1 month"'));
  assert.ok(lines[2].includes('"Joint ""AI"" lab, phase 1"'));

  const emptyCsv = formatFilteredDrawerCsv([], []);
  assert.equal(emptyCsv.slice(1).split('\n').length, 1);
});

test('bulk selection helpers toggle, select-all, prune, and apply status updates deterministically', () => {
  let selected: string[] = [];
  selected = toggleSelectionId(selected, 'L1');
  assert.deepEqual(selected, ['L1']);
  selected = toggleSelectionId(selected, 'L2');
  assert.deepEqual(selected, ['L1', 'L2']);
  selected = toggleSelectionId(selected, 'L1');
  assert.deepEqual(selected, ['L2']);

  // Select all visible selects every visible ID
  selected = toggleSelectAllIds(selected, ['L1', 'L2', 'L3']);
  assert.deepEqual(selected, ['L1', 'L2', 'L3']);

  // Calling select-all again when all visible are selected clears them
  selected = toggleSelectAllIds(selected, ['L1', 'L2', 'L3']);
  assert.deepEqual(selected, []);

  // Prune drops IDs that are no longer in the visible/filtered list
  assert.deepEqual(pruneSelectionIds(['L1', 'L2', 'L3'], ['L2', 'L4']), ['L2']);
  assert.deepEqual(pruneSelectionIds(['L1'], []), []);

  // Bulk status update updates only selected records without mutating others
  const records: Array<{ id: string; status: 'new' | 'reviewed' | 'partnered' }> = [
    { id: 'P1', status: 'new' },
    { id: 'P2', status: 'new' },
    { id: 'P3', status: 'reviewed' },
  ];
  const { updated, updatedCount } = applyBulkStatusUpdate(records, ['P1', 'P3'], 'partnered');
  assert.equal(updatedCount, 2);
  assert.deepEqual(
    updated.map((r) => `${r.id}:${r.status}`),
    ['P1:partnered', 'P2:new', 'P3:partnered']
  );
});

test('chunkArray splits Firestore batch delete arrays cleanly within batch limits', () => {
  assert.deepEqual(chunkArray([], 450), []);
  assert.deepEqual(chunkArray(['a', 'b', 'c'], 450), [['a', 'b', 'c']]);

  const exact = Array.from({ length: 450 }, (_, i) => `doc-${i}`);
  const exactChunks = chunkArray(exact, 450);
  assert.equal(exactChunks.length, 1);
  assert.equal(exactChunks[0].length, 450);

  const large = Array.from({ length: 905 }, (_, i) => `doc-${i}`);
  const largeChunks = chunkArray(large, 450);
  assert.equal(largeChunks.length, 3);
  assert.deepEqual(
    largeChunks.map((c) => c.length),
    [450, 450, 5]
  );

  // Safely handles invalid/non-positive chunk size without infinite loop
  assert.deepEqual(chunkArray([1, 2], 0), [[1], [2]]);
});

test('filterDrawerLeads filters by priority tag and CSV exports include priority column', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'L-HIGH',
      createdAt: '2026-11-20T10:00:00.000Z',
      name: 'Priority High Lead',
      phone: '+91 94370 11223',
      email: 'high@college.edu',
      organization: 'Utkal College',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Urgent demo',
      status: 'new',
      type: 'demo_request',
      priority: 'high',
    },
    {
      id: 'L-DEFAULT-MED',
      createdAt: '2026-11-20T09:00:00.000Z',
      name: 'Legacy Default Lead',
      phone: '+91 94370 22334',
      email: 'med@corp.in',
      organization: 'Odisha Corp',
      serviceId: 'ai-chatbots',
      serviceName: 'AI Chatbots',
      message: 'Standard enquiry',
      status: 'new',
      type: 'general_enquiry',
    },
    {
      id: 'L-LOW',
      createdAt: '2026-11-20T08:00:00.000Z',
      name: 'Low Priority Lead',
      phone: '+91 94370 33445',
      email: 'low@startup.in',
      organization: 'Cuttack Labs',
      serviceId: 'web-development',
      serviceName: 'Web Development',
      message: 'Exploring options',
      status: 'contacted',
      type: 'general_enquiry',
      priority: 'low',
    },
  ];

  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: '', priorityFilter: 'high' }).map((l) => l.id),
    ['L-HIGH']
  );
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: '', priorityFilter: 'medium' }).map((l) => l.id),
    ['L-DEFAULT-MED']
  );
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: '', priorityFilter: 'low' }).map((l) => l.id),
    ['L-LOW']
  );
  assert.equal(filterDrawerLeads(leads, { searchQuery: '', priorityFilter: 'all' }).length, 3);

  const leadsCsv = formatLeadsCsv(leads);
  assert.ok(leadsCsv.includes(',Priority,'));
  assert.ok(leadsCsv.includes('"high"'));
  assert.ok(leadsCsv.includes('"medium"'));
  assert.ok(leadsCsv.includes('"low"'));

  const drawerCsv = formatFilteredDrawerCsv(leads, []);
  assert.ok(drawerCsv.startsWith('\uFEFFRecord Type,ID,Created At,Name,Organization,Email,Phone,Category / Service,Status,Preferred Slot / Timeline,Details / Notes,Priority'));
  assert.ok(drawerCsv.includes('"high"'));
});

test('filterDrawerLeads supports scoped real-time filtering by name or email', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'L-1',
      createdAt: '2026-11-20T10:00:00.000Z',
      name: 'Ankita Dash',
      phone: '+91 94370 11223',
      email: 'ankita@rcm.edu.in',
      organization: 'RCM College',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Demo',
      status: 'new',
      type: 'demo_request',
    },
    {
      id: 'L-2',
      createdAt: '2026-11-20T09:00:00.000Z',
      name: 'Dr. Ramesh Tripathy',
      phone: '+91 94370 22334',
      email: 'dash.office@utkal.ac.in',
      organization: 'Utkal Engineering',
      serviceId: 'ai-chatbots',
      serviceName: 'AI Chatbots',
      message: 'Enquiry',
      status: 'contacted',
      type: 'general_enquiry',
    },
  ];

  // Default ('all') matches both name and email
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'dash' }).map((l) => l.id),
    ['L-1', 'L-2']
  );
  // Scoped strictly to 'name' matches only Ankita Dash
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'dash', searchField: 'name' }).map((l) => l.id),
    ['L-1']
  );
  // Scoped strictly to 'email' matches only dash.office@utkal.ac.in
  assert.deepEqual(
    filterDrawerLeads(leads, { searchQuery: 'dash', searchField: 'email' }).map((l) => l.id),
    ['L-2']
  );
});

test('employee_staff RBAC grants operational modules while strictly blocking HR, Admins, Settings, and destructive purges', () => {
  // Operational modules allowed for active employees
  for (const mod of [
    'dashboard',
    'leads',
    'demos',
    'partners',
    'services',
    'portfolio',
    'visitors',
    'reports',
    'activity-logs',
  ] as const) {
    assert.equal(canAccessAdminModule('employee_staff', mod), true, `Expected employee_staff access to ${mod}`);
  }

  // Strictly blocked modules (Customer Users PII + HR + Super Admin system settings)
  for (const blocked of [
    'users',
    'hr-overview',
    'hr-employees',
    'hr-attendance',
    'hr-leaves',
    'admins',
  ] as const) {
    assert.equal(canAccessAdminModule('employee_staff', blocked), false, `Expected employee_staff blocked from ${blocked}`);
  }

  assert.equal(canAccessHr('employee_staff'), false);
  assert.equal(canManageCrm('employee_staff'), true);
  assert.equal(canPurgeCollections('employee_staff'), false);
  assert.equal(canManageCatalogDestructive('employee_staff'), false);
  assert.equal(canEditUsers('employee_staff'), false);
  assert.equal(canManageAdmins('employee_staff'), false);
  assert.equal(formatAdminRoleLabel('employee_staff'), 'Employee ID');
  assert.equal(formatAdminRoleLabel('employee_staff', '0005'), 'Employee ID · 0005');
  assert.equal(
    formatAdminAccessScope('employee_staff'),
    'Leads, Demos, Partners, Services & Reports (No HR)'
  );
});

test('resolveEffectiveAuthRole and UI visibility initialize first-time employees cleanly and hide Request Demo & My History', () => {
  // First-time employee (e.g. Annada) with no admins/{uid} doc immediately resolves to employee_staff
  const empOnly = resolveEffectiveAuthRole({
    adminMember: null,
    employeeProfile: { active: true },
  });
  assert.deepEqual(empOnly, {
    isAdmin: true,
    adminRole: 'employee_staff',
    isEmployee: true,
  });

  // Super Admin who is also an employee retains super_admin role
  const superAdminEmp = resolveEffectiveAuthRole({
    adminMember: { role: 'super_admin', active: true },
    employeeProfile: { active: true },
  });
  assert.deepEqual(superAdminEmp, {
    isAdmin: true,
    adminRole: 'super_admin',
    isEmployee: true,
  });

  // Deactivated employee has zero admin or employee access
  const inactiveEmp = resolveEffectiveAuthRole({
    adminMember: null,
    employeeProfile: { active: false },
  });
  assert.deepEqual(inactiveEmp, {
    isAdmin: false,
    adminRole: null,
    isEmployee: false,
  });

  // Regular customer sees Request Demo & My History; employees and admins NEVER see Request Demo or My History
  const empVis = getPortalAccountUiVisibility({
    isSignedIn: true,
    isAdmin: true,
    isEmployee: true,
    userActivityCount: 2,
  });
  assert.equal(empVis.showRequestDemo, false);
  assert.equal(empVis.showMyHistory, false);
  assert.equal(empVis.showCustomerFieldsInAccountModal, false);
  assert.equal(empVis.canOpenUserHistoryModal, false);

  const customerVis = getPortalAccountUiVisibility({
    isSignedIn: true,
    isAdmin: false,
    isEmployee: false,
    userActivityCount: 0,
  });
  assert.equal(customerVis.showRequestDemo, true);
  assert.equal(customerVis.showMyHistory, true);
});

test('closed demo bookings are excluded from Demo Bookings view and Dashboard Demo Requests KPI', () => {
  const makeDemo = (
    id: string,
    status: EnquirySubmission['status'],
    extra: Partial<EnquirySubmission> = {}
  ): EnquirySubmission => ({
    id,
    createdAt: '2026-12-02T10:00:00.000Z',
    name: `Lead ${id}`,
    phone: '+91 95563 72370',
    email: `${id.toLowerCase()}@college.edu`,
    organization: 'Hi-Tech College',
    serviceId: 'web-development',
    serviceName: 'High-Performance Web Development',
    message: 'Need demo',
    status,
    type: 'demo_request',
    preferredDate: '2026-12-02',
    preferredTime: '02:30 PM - 03:30 PM',
    ...extra,
  });

  // Scenario 1: Single demo booking that is Closed -> hidden from Demo Bookings and Dashboard count = 0
  const singleClosed = [makeDemo('D-CLOSED-1', 'closed')];
  assert.equal(isDemoBookingLead(singleClosed[0]), true);
  assert.equal(isOpenDemoBookingLead(singleClosed[0]), false);
  assert.deepEqual(filterOpenDemoBookings(singleClosed), []);
  assert.equal(computeDashboardMetrics(singleClosed, [], []).demoRequests, 0);

  // Scenario 2: 8 demo bookings arrive; 2 are closed, 6 remain in non-closed statuses
  // (new, contacted, demo_scheduled, in_discussion) -> Demo Bookings & Dashboard both show 6
  const eightDemos: EnquirySubmission[] = [
    makeDemo('D1', 'new'),
    makeDemo('D2', 'new'),
    makeDemo('D3', 'contacted'),
    makeDemo('D4', 'demo_scheduled'),
    makeDemo('D5', 'in_discussion'),
    makeDemo('D6', 'demo_scheduled'),
    makeDemo('D7', 'closed'),
    makeDemo('D8', 'closed'),
    // Soft-deleted open demo should also be excluded
    makeDemo('D9', 'new', { deletedAt: '2026-12-02T12:00:00.000Z' }),
    // General enquiry without preferredDate should not be counted as a demo
    {
      id: 'E1',
      createdAt: '2026-12-02T09:00:00.000Z',
      name: 'General Enquiry',
      phone: '+91 94370 00000',
      email: 'enq@org.in',
      organization: 'Org',
      serviceId: 'ai-chatbots',
      serviceName: 'AI Chatbots',
      message: 'Info',
      status: 'new',
      type: 'general_enquiry',
    },
  ];

  const openDemos = filterOpenDemoBookings(eightDemos);
  assert.deepEqual(
    openDemos.map((d) => d.id),
    ['D1', 'D2', 'D3', 'D4', 'D5', 'D6']
  );

  const metrics = computeDashboardMetrics(eightDemos, [], []);
  assert.equal(metrics.demoRequests, 6);
  assert.equal(metrics.totalLeads, 9);
  assert.equal(metrics.conversionRate, Math.round((2 / 9) * 100));
});

test('CSV exports neutralize spreadsheet formula injection payloads', () => {
  const maliciousLeads: EnquirySubmission[] = [
    {
      id: 'L-CSV-1',
      createdAt: '2026-12-03T10:00:00.000Z',
      name: '=CMD|"/C calc"!A0',
      phone: '+91 98610 12345',
      email: 'attacker@example.com',
      organization: '  +SUM(1,2)',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: '@HYPERLINK("https://evil.example")',
      status: 'new',
      type: 'general_enquiry',
    },
  ];
  const fullCsv = formatLeadsCsv(maliciousLeads);
  assert.ok(fullCsv.includes(`"'=CMD|`));
  assert.ok(fullCsv.includes(`"'  +SUM(1,2)"`));
  assert.ok(fullCsv.includes(`"'@HYPERLINK(`));

  const drawerCsv = formatFilteredDrawerCsv(maliciousLeads, []);
  assert.ok(drawerCsv.includes(`"'=CMD|`));
  assert.ok(drawerCsv.includes(`"'  +SUM(1,2)"`));
});
