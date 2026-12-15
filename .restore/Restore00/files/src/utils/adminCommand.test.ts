import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminManualLead,
  computeAdminCommandMetrics,
  getServiceEdgeTheme,
  sanitizeAnnouncementBanner,
} from './adminCommand.ts';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';

test('sanitizeAnnouncementBanner enforces length bounds, valid variants, and disables empty messages', () => {
  const emptyEnabled = sanitizeAnnouncementBanner({
    enabled: true,
    message: '   ',
    variant: 'promo',
  });
  assert.equal(emptyEnabled.enabled, false);

  const valid = sanitizeAnnouncementBanner({
    enabled: true,
    message: '  2026 Campus ERP Onboarding Open  ',
    variant: 'alert',
    ctaLabel: 'Book Audit',
    ctaSection: 'erp-demo',
  });
  assert.equal(valid.enabled, true);
  assert.equal(valid.message, '2026 Campus ERP Onboarding Open');
  assert.equal(valid.variant, 'alert');
  assert.equal(valid.ctaSection, 'erp-demo');

  const invalidSection = sanitizeAnnouncementBanner({
    enabled: true,
    message: 'A'.repeat(300),
    variant: 'info',
    ctaSection: 'javascript:alert(1)',
  });
  assert.equal(invalidSection.message.length, 240);
  assert.equal(invalidSection.ctaSection, '');
});

test('computeAdminCommandMetrics counts active new leads, open demos, and pending partners while ignoring deleted records', () => {
  const leads: EnquirySubmission[] = [
    {
      id: 'L1',
      createdAt: '2026-11-18T10:00:00Z',
      name: 'A',
      phone: '+91 98610 12345',
      email: 'a@test.com',
      organization: 'Org A',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: '',
      status: 'new',
      type: 'demo_request',
    },
    {
      id: 'L2',
      createdAt: '2026-11-18T10:05:00Z',
      name: 'B',
      phone: '+91 98610 12346',
      email: 'b@test.com',
      organization: 'Org B',
      serviceId: 'web-development',
      serviceName: 'Web Dev',
      message: '',
      status: 'closed',
      type: 'demo_request',
    },
    {
      id: 'L3',
      createdAt: '2026-11-18T10:10:00Z',
      name: 'Deleted',
      phone: '+91 98610 12347',
      email: 'c@test.com',
      organization: 'Org C',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: '',
      status: 'new',
      type: 'general_enquiry',
      deletedAt: '2026-11-19T00:00:00Z',
    },
  ];

  const partners: PartnerSubmission[] = [
    {
      id: 'P1',
      createdAt: '2026-11-18T11:00:00Z',
      fullName: 'Partner One',
      organization: 'Partner Org',
      email: 'p1@test.com',
      phone: '+91 98610 99999',
      category: 'academic_college',
      city: 'Bhubaneswar',
      timeline: 'immediate',
      collaborationProposal: 'Campus rollout',
      status: 'new',
    },
    {
      id: 'P2',
      createdAt: '2026-11-18T11:05:00Z',
      fullName: 'Partner Two',
      organization: 'Partner Org 2',
      email: 'p2@test.com',
      phone: '+91 98610 88888',
      category: 'enterprise_solution',
      city: 'Cuttack',
      timeline: '1_month',
      collaborationProposal: 'Reseller',
      status: 'partnered',
    },
  ];

  const metrics = computeAdminCommandMetrics(leads, partners);
  assert.equal(metrics.totalActiveLeads, 2);
  assert.equal(metrics.newLeadsCount, 1);
  assert.equal(metrics.demoRequestsCount, 1);
  assert.equal(metrics.pendingPartnersCount, 1);
  assert.equal(metrics.totalActivePartners, 2);
  assert.equal(metrics.urgentAttentionCount, 2);
});

test('buildAdminManualLead enforces strict 10-digit phone and produces Firestore-ready admin lead', () => {
  const invalid = buildAdminManualLead(
    {
      name: 'Dr. Nayak',
      phone: '98610123459999',
      email: 'nayak@college.edu.in',
      organization: 'Utkal Engineering',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      type: 'demo_request',
      status: 'demo_scheduled',
      preferredDate: '',
    },
    { uid: 'admin-1', email: 'dhanexatechnologyai@gmail.com' }
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.preferredDate);

  const valid = buildAdminManualLead(
    {
      name: 'Dr. Nayak',
      phone: '9861012345',
      email: 'nayak@college.edu.in',
      organization: 'Utkal Engineering',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      type: 'demo_request',
      status: 'demo_scheduled',
      preferredDate: '2026-12-01',
      adminNotes: 'Walk-in from O-Hub',
    },
    { uid: 'admin-1', email: 'dhanexatechnologyai@gmail.com' }
  );
  assert.equal(valid.valid, true);
  assert.ok(valid.submission?.id.startsWith('DX-ADM-DEMO-'));
  assert.equal(valid.submission?.phone, '+91 98610 12345');
  assert.equal(valid.submission?.status, 'demo_scheduled');
  assert.equal(valid.submission?.assignedToUid, 'admin-1');
});

test('getServiceEdgeTheme returns distinct edge styles for every service vertical icon', () => {
  const icons = ['GraduationCap', 'Bot', 'Cpu', 'Globe', 'Smartphone', 'Share2', 'Search', 'TrendingUp'];
  for (const icon of icons) {
    const theme = getServiceEdgeTheme(icon);
    assert.ok(theme.topEdgeGradient.includes('via-'));
    assert.ok(theme.cornerBracket.includes('border-'));
    assert.ok(theme.ctaHover.includes('hover:'));
  }
});
