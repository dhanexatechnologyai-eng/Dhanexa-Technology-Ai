import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPrivacyRequestStage,
  countOpenPrivacyRequests,
  findUserLinkedLeads,
  findUserLinkedPartners,
  findUserPrivacyRequests,
  isSelfDeletedAccountRequest,
  matchesPrivacyFilterTab,
  summarizeUserDirectoryCounts,
} from './adminUserPrivacyLogic.ts';
import {
  DataPrivacyRequest,
  EnquirySubmission,
  PartnerSubmission,
  UserProfile,
} from '../types/index.ts';

describe('adminUserPrivacyLogic', () => {
  const sampleUsers: UserProfile[] = [
    {
      uid: 'u-active-1',
      email: 'rahul@college.edu.in',
      displayName: 'Rahul Dash',
      role: 'user',
      createdAt: '2026-11-01T10:00:00.000Z',
      lastLoginAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const sampleLeads: EnquirySubmission[] = [
    {
      id: 'DX-LEAD-1',
      createdAt: '2026-12-01T12:00:00.000Z',
      name: 'Rahul Dash',
      phone: '+91 98610 11111',
      email: 'rahul@college.edu.in',
      organization: 'Odisha College',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Need ERP demo for 1200 students',
      status: 'new',
      type: 'demo_request',
      userId: 'u-active-1',
    },
    {
      id: 'DX-LEAD-2',
      createdAt: '2026-12-05T09:00:00.000Z',
      name: 'Deleted User',
      phone: '+91 98610 22222',
      email: 'former@example.com',
      organization: 'Old Corp',
      serviceId: 'web-dev',
      serviceName: 'Web Dev',
      message: 'Website enquiry',
      status: 'contacted',
      type: 'general_enquiry',
      userId: 'u-deleted-9',
    },
  ];

  const samplePartners: PartnerSubmission[] = [
    {
      id: 'DX-PART-1',
      createdAt: '2026-12-02T10:00:00.000Z',
      fullName: 'Rahul Dash',
      designation: 'Principal',
      organization: 'Odisha College',
      email: 'RAHUL@college.edu.in',
      phone: '+91 98610 11111',
      category: 'academic_college',
      city: 'Bhubaneswar',
      timeline: 'immediate',
      collaborationProposal: 'Campus partnership',
      status: 'new',
      userId: '',
    },
  ];

  const samplePrivacyRequests: DataPrivacyRequest[] = [
    {
      id: 'DPDP-1',
      userId: 'u-active-1',
      userEmail: 'rahul@college.edu.in',
      userName: 'Rahul Dash',
      requestType: 'data_access',
      details: 'Share my enquiry data',
      status: 'open',
      createdAt: '2026-12-06T10:00:00.000Z',
      updatedAt: '2026-12-06T10:00:00.000Z',
    },
    {
      id: 'DPDP-2',
      userId: 'u-deleted-9',
      userEmail: 'former@example.com',
      userName: 'Former User',
      requestType: 'erasure',
      details: 'Self-service account erasure completed by user.',
      status: 'open',
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    },
    {
      id: 'DPDP-3',
      userId: 'u-active-1',
      userEmail: 'rahul@college.edu.in',
      requestType: 'consent_withdrawal',
      status: 'completed',
      createdAt: '2026-12-04T10:00:00.000Z',
      updatedAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  it('matches leads and partner apps by UID or case-insensitive email', () => {
    const leads = findUserLinkedLeads(sampleUsers[0], sampleLeads);
    assert.equal(leads.length, 1);
    assert.equal(leads[0].id, 'DX-LEAD-1');

    const partners = findUserLinkedPartners(sampleUsers[0], samplePartners);
    assert.equal(partners.length, 1);
    assert.equal(partners[0].id, 'DX-PART-1');

    const reqs = findUserPrivacyRequests(sampleUsers[0], samplePrivacyRequests);
    assert.equal(reqs.length, 2);
    assert.equal(reqs[0].id, 'DPDP-1');
  });

  it('detects self-deleted account erasure requests and summarizes counts accurately', () => {
    const activeSet = new Set(sampleUsers.map((u) => u.uid));
    assert.equal(isSelfDeletedAccountRequest(samplePrivacyRequests[0], activeSet), false);
    assert.equal(isSelfDeletedAccountRequest(samplePrivacyRequests[1], activeSet), true);
    assert.equal(countOpenPrivacyRequests(samplePrivacyRequests), 2);

    const summary = summarizeUserDirectoryCounts(sampleUsers, samplePrivacyRequests);
    assert.deepEqual(summary, {
      activeRegisteredUsers: 1,
      openPrivacyRequests: 2,
      selfDeletedCount: 1,
    });
  });

  it('routes untouched requests to All Requests, updated open/in_progress to Open / Pending, and completed/rejected to Resolved', () => {
    const activeSet = new Set(sampleUsers.map((u) => u.uid));
    const brandNewReq: DataPrivacyRequest = {
      id: 'DPDP-NEW',
      userId: 'u-active-1',
      userEmail: 'rahul@college.edu.in',
      requestType: 'erasure',
      status: 'open',
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
    };
    const triagedOpenReq: DataPrivacyRequest = {
      ...brandNewReq,
      id: 'DPDP-TRIAGED-OPEN',
      status: 'open',
      updatedAt: '2026-12-08T10:05:00.000Z',
      resolutionNote: 'Reviewing linked CRM records',
    };
    const inProgressReq: DataPrivacyRequest = {
      ...brandNewReq,
      id: 'DPDP-IN-PROGRESS',
      status: 'in_progress',
      updatedAt: '2026-12-08T10:06:00.000Z',
    };
    const completedReq: DataPrivacyRequest = {
      ...brandNewReq,
      id: 'DPDP-COMPLETED',
      status: 'completed',
      updatedAt: '2026-12-08T10:10:00.000Z',
      resolutionNote: 'Your Data is deleted successfully.',
    };

    assert.equal(classifyPrivacyRequestStage(brandNewReq), 'new');
    assert.equal(matchesPrivacyFilterTab(brandNewReq, 'all', activeSet), true);
    assert.equal(matchesPrivacyFilterTab(brandNewReq, 'open', activeSet), false);
    assert.equal(matchesPrivacyFilterTab(brandNewReq, 'completed', activeSet), false);

    assert.equal(classifyPrivacyRequestStage(triagedOpenReq), 'open_pending');
    assert.equal(matchesPrivacyFilterTab(triagedOpenReq, 'all', activeSet), false);
    assert.equal(matchesPrivacyFilterTab(triagedOpenReq, 'open', activeSet), true);
    assert.equal(matchesPrivacyFilterTab(triagedOpenReq, 'completed', activeSet), false);

    assert.equal(classifyPrivacyRequestStage(inProgressReq), 'open_pending');
    assert.equal(matchesPrivacyFilterTab(inProgressReq, 'all', activeSet), false);
    assert.equal(matchesPrivacyFilterTab(inProgressReq, 'open', activeSet), true);

    assert.equal(classifyPrivacyRequestStage(completedReq), 'resolved');
    assert.equal(matchesPrivacyFilterTab(completedReq, 'all', activeSet), false);
    assert.equal(matchesPrivacyFilterTab(completedReq, 'open', activeSet), false);
    assert.equal(matchesPrivacyFilterTab(completedReq, 'completed', activeSet), true);
  });
});
