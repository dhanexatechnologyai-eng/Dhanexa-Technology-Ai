import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_HISTORY_STORAGE_KEYS,
  buildUserActivityFeed,
  clearCachedSessionHistory,
  createLeadToast,
  createPartnerToast,
  filterActivityFeed,
  filterUserLeads,
  filterUserPartners,
  formatActivityReceipt,
  formatHistoryExportText,
  getServiceFilterOptions,
  getStatusBucket,
  getStatusCounts,
  mergeRecordsById,
  queryUserActivityFeed,
  resolveLeadServiceMeta,
} from './userHistory.ts';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';

const sampleEnquiry: EnquirySubmission = {
  id: 'DX-ENQ-100001',
  createdAt: '2026-11-17T10:00:00.000Z',
  name: 'Ananya Das',
  phone: '+91 98610 12345',
  email: 'ananya@college.edu.in',
  organization: 'Utkal Tech College',
  serviceId: 'custom-software',
  serviceName: 'Custom Software Development',
  message: 'Need GST inventory portal.',
  status: 'new',
  type: 'general_enquiry',
  userId: 'uid-123',
  userEmail: 'dhanexatechnologyai@gmail.com',
};

const sampleOtherUserLead: EnquirySubmission = {
  ...sampleEnquiry,
  id: 'DX-ENQ-999999',
  email: 'other@company.com',
  userId: 'uid-other',
  userEmail: 'other@company.com',
};

const sampleSeededLead: EnquirySubmission = {
  ...sampleEnquiry,
  id: 'DX-DEMO-481920',
  userId: undefined,
  userEmail: undefined,
};

const samplePartner: PartnerSubmission = {
  id: 'DX-PTR-555111',
  createdAt: '2026-11-17T11:30:00.000Z',
  fullName: 'Ananya Das',
  designation: 'Director',
  organization: 'Utkal Tech College',
  email: 'ananya@college.edu.in',
  phone: '+91 98610 12345',
  category: 'academic_college',
  city: 'Bhubaneswar, Odisha',
  timeline: 'immediate',
  collaborationProposal: 'Campus ERP pilot for 2,000 students.',
  status: 'new',
  userId: 'uid-123',
  userEmail: 'dhanexatechnologyai@gmail.com',
};

test('filterUserLeads matches by uid even when form email differs from account email', () => {
  const result = filterUserLeads(
    [sampleEnquiry, sampleOtherUserLead, sampleSeededLead],
    { uid: 'uid-123', email: 'dhanexatechnologyai@gmail.com' }
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'DX-ENQ-100001');
});

test('filterUserLeads excludes unrelated guest leads and strictly returns empty when logged out', () => {
  const matchingGuestSubmission: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ENQ-222222',
    userId: 'guest',
    userEmail: 'dhanexatechnologyai@gmail.com',
  };
  const unrelatedAnonymousLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ENQ-333333',
    email: 'stranger@example.com',
    userId: '',
    userEmail: 'stranger@example.com',
  };

  // Signed-in user sees only their own email-matched guest record, never unrelated anonymous leads or foreign UIDs
  const signedInResult = filterUserLeads(
    [matchingGuestSubmission, unrelatedAnonymousLead, sampleOtherUserLead],
    { uid: 'uid-123', email: 'dhanexatechnologyai@gmail.com' }
  );
  assert.equal(signedInResult.length, 1);
  assert.equal(signedInResult[0].id, 'DX-ENQ-222222');

  // Logged-out visitor (null or empty uid) ALWAYS sees zero history items
  assert.deepEqual(
    filterUserLeads([sampleEnquiry, matchingGuestSubmission, unrelatedAnonymousLead], null),
    []
  );
  assert.deepEqual(
    filterUserLeads([sampleEnquiry, matchingGuestSubmission, unrelatedAnonymousLead], {
      uid: '',
      email: 'dhanexatechnologyai@gmail.com',
    }),
    []
  );
  assert.deepEqual(filterUserPartners([samplePartner], null), []);

  // clearCachedSessionHistory removes all persisted session keys
  const removed: string[] = [];
  clearCachedSessionHistory({ removeItem: (k: string) => removed.push(k) });
  assert.deepEqual(removed, [...SESSION_HISTORY_STORAGE_KEYS]);
});

test('filterUserPartners returns matching partner applications for signed-in user', () => {
  const otherPartner: PartnerSubmission = {
    ...samplePartner,
    id: 'DX-PTR-888888',
    userId: 'uid-other',
    userEmail: 'someone@else.com',
  };
  const result = filterUserPartners([samplePartner, otherPartner], {
    uid: 'uid-123',
    email: 'dhanexatechnologyai@gmail.com',
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'DX-PTR-555111');
});

test('mergeRecordsById deduplicates and sorts descending by createdAt', () => {
  const older: EnquirySubmission = { ...sampleEnquiry, id: 'DX-1', createdAt: '2026-11-17T08:00:00.000Z' };
  const newer: EnquirySubmission = { ...sampleEnquiry, id: 'DX-2', createdAt: '2026-11-17T12:00:00.000Z' };
  const merged = mergeRecordsById([older], [newer, older]);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['DX-2', 'DX-1']
  );
});

test('buildUserActivityFeed combines enquiries, demos, and partner forms sorted newest-first', () => {
  const demoLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-SOFT-333333',
    createdAt: '2026-11-17T12:00:00.000Z',
    type: 'demo_request',
    caseStudyTitle: 'Multi-Branch Inventory & GST Billing Cloud Suite',
  };

  const feed = buildUserActivityFeed([sampleEnquiry, demoLead], [samplePartner]);
  assert.equal(feed.length, 3);
  assert.deepEqual(
    feed.map((f) => f.kind),
    ['demo', 'partner', 'enquiry']
  );
  assert.equal(feed[0].kindLabel, 'Case Consultation');
  assert.equal(feed[1].kindLabel, 'Applied Form');
  assert.equal(feed[2].kindLabel, 'Project Enquiry');

  assert.equal(filterActivityFeed(feed, 'partner').length, 1);
  assert.equal(filterActivityFeed(feed, 'enquiry').length, 1);
  assert.equal(filterActivityFeed(feed, 'demo').length, 1);
});

test('createLeadToast and createPartnerToast generate informative toast notifications with reference IDs', () => {
  const enqToast = createLeadToast(sampleEnquiry);
  assert.equal(enqToast.title, 'Enquiry Submitted Successfully!');
  assert.equal(enqToast.referenceId, 'DX-ENQ-100001');
  assert.ok(enqToast.description.includes('Custom Software Development'));

  const ptrToast = createPartnerToast(samplePartner);
  assert.equal(ptrToast.title, 'Application Submitted Successfully!');
  assert.equal(ptrToast.referenceId, 'DX-PTR-555111');
});

test('getStatusBucket maps raw lead and partner statuses into Pending, In Progress, and Completed', () => {
  assert.equal(getStatusBucket('new'), 'pending');
  assert.equal(getStatusBucket('contacted'), 'in_progress');
  assert.equal(getStatusBucket('demo_scheduled'), 'in_progress');
  assert.equal(getStatusBucket('reviewed'), 'in_progress');
  assert.equal(getStatusBucket('shortlisted'), 'in_progress');
  assert.equal(getStatusBucket('closed'), 'completed');
  assert.equal(getStatusBucket('partnered'), 'completed');
  assert.equal(getStatusBucket('archived'), 'completed');
  assert.equal(getStatusBucket('unknown_status'), 'pending');
});

test('getStatusCounts and queryUserActivityFeed filter accurately by status, type, and search query', () => {
  const pendingEnquiry: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ENQ-100001',
    status: 'new',
    organization: 'Alpha Retail',
  };
  const inProgressDemo: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ERP-200002',
    type: 'demo_request',
    status: 'demo_scheduled',
    serviceName: 'College ERP & Attendance System',
    caseStudyTitle: 'Automated Campus ERP & Face Biometric Sync',
    organization: 'Cuttack Science College',
  };
  const completedLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ENQ-300003',
    status: 'closed',
    organization: 'Kalinga Motors',
  };
  const inProgressPartner: PartnerSubmission = {
    ...samplePartner,
    id: 'DX-PTR-400004',
    status: 'shortlisted',
    organization: 'Odisha EdTech Alliance',
  };
  const completedPartner: PartnerSubmission = {
    ...samplePartner,
    id: 'DX-PTR-500005',
    status: 'partnered',
    organization: 'Patia Robotics Hub',
  };

  const feed = buildUserActivityFeed(
    [pendingEnquiry, inProgressDemo, completedLead],
    [inProgressPartner, completedPartner]
  );

  const counts = getStatusCounts(feed);
  assert.deepEqual(counts, {
    all: 5,
    pending: 1,
    in_progress: 2,
    completed: 2,
  });

  assert.deepEqual(
    queryUserActivityFeed(feed, { statusFilter: 'pending' }).map((i) => i.id),
    ['DX-ENQ-100001']
  );
  assert.equal(queryUserActivityFeed(feed, { statusFilter: 'in_progress' }).length, 2);
  assert.equal(queryUserActivityFeed(feed, { statusFilter: 'completed' }).length, 2);

  // Combined status + type filter
  assert.deepEqual(
    queryUserActivityFeed(feed, { statusFilter: 'completed', typeFilter: 'partner' }).map((i) => i.id),
    ['DX-PTR-500005']
  );

  // Search query matching reference ID, organization, or case study title
  assert.deepEqual(
    queryUserActivityFeed(feed, { searchQuery: 'kalinga' }).map((i) => i.id),
    ['DX-ENQ-300003']
  );
  assert.deepEqual(
    queryUserActivityFeed(feed, { statusFilter: 'in_progress', searchQuery: 'DX-ERP-200002' }).map((i) => i.id),
    ['DX-ERP-200002']
  );
});

test('formatActivityReceipt and formatHistoryExportText produce structured summary text', () => {
  const feed = buildUserActivityFeed(
    [{ ...sampleEnquiry, status: 'closed' }],
    [{ ...samplePartner, status: 'reviewed' }]
  );

  const receipt = formatActivityReceipt(feed[0]);
  assert.ok(receipt.includes('DHANEXA TECHNOLOGIES PVT. LTD.'));
  assert.ok(receipt.includes(feed[0].id));
  assert.ok(receipt.includes(feed[0].organization));

  const exported = formatHistoryExportText(feed);
  assert.ok(exported.includes('DX-ENQ-100001'));
  assert.ok(exported.includes('DX-PTR-555111'));
  assert.equal(formatHistoryExportText([]), '');
});

test('buildUserActivityFeed and queryUserActivityFeed aggregate all services including College ERP and exclude deleted docs', () => {
  const erpLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-DEMO-700001',
    serviceId: 'College ERP' as any,
    serviceName: 'College ERP & Attendance System',
    type: 'demo_request',
    preferredDate: '2026-12-01',
    status: 'new',
  };
  const aiLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-ENQ-700002',
    serviceId: 'ai-chatbots',
    serviceName: 'AI Chatbots & Conversational Agents',
    type: 'general_enquiry',
    status: 'contacted',
  };
  const legacyDemoLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-WEB-700003',
    serviceId: 'web-development',
    serviceName: 'High-Performance Web Development',
    type: 'demo' as any,
    preferredDate: '2026-12-05',
    status: 'new',
  };
  const softDeletedLead: EnquirySubmission = {
    ...sampleEnquiry,
    id: 'DX-DEL-999999',
    deletedAt: '2026-11-18T00:00:00.000Z',
  };

  assert.equal(resolveLeadServiceMeta('College ERP', '').id, 'college-erp');
  assert.equal(resolveLeadServiceMeta('College ERP', '').category, 'Educational Technology');

  const visibleLeads = filterUserLeads(
    [erpLead, aiLead, legacyDemoLead, softDeletedLead],
    { uid: 'uid-123', email: 'dhanexatechnologyai@gmail.com' }
  );
  assert.equal(visibleLeads.length, 3);
  assert.equal(visibleLeads.some((l) => l.id === 'DX-DEL-999999'), false);

  const feed = buildUserActivityFeed(visibleLeads, [samplePartner]);
  assert.equal(feed.length, 4);
  assert.equal(feed.find((i) => i.id === 'DX-WEB-700003')?.kind, 'demo');

  const options = getServiceFilterOptions(feed);
  assert.deepEqual(
    options.map((o) => o.id),
    ['college-erp', 'ai-chatbots', 'web-development', 'partnership']
  );

  // Filter strictly by College ERP (supports both 'college-erp' and 'College ERP')
  assert.deepEqual(
    queryUserActivityFeed(feed, { serviceFilter: 'college-erp' }).map((i) => i.id),
    ['DX-DEMO-700001']
  );
  assert.deepEqual(
    queryUserActivityFeed(feed, { serviceFilter: 'College ERP' }).map((i) => i.id),
    ['DX-DEMO-700001']
  );
  assert.deepEqual(
    queryUserActivityFeed(feed, { serviceFilter: 'ai-chatbots' }).map((i) => i.id),
    ['DX-ENQ-700002']
  );
  assert.deepEqual(
    queryUserActivityFeed(feed, { serviceFilter: 'partnership' }).map((i) => i.id),
    ['DX-PTR-555111']
  );
});


