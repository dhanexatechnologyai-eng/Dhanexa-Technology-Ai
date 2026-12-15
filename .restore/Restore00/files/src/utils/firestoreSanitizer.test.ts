import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAdminLeadForFirestore,
  sanitizeLeadForFirestore,
  sanitizePartnerForFirestore,
  stripUndefinedFields,
} from './firestoreSanitizer.ts';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';

test('sanitizeLeadForFirestore omits undefined caseStudy fields when submitting a general demo', () => {
  const input: EnquirySubmission = {
    id: 'DX-DEMO-470421',
    createdAt: '2026-11-18T10:00:00.000Z',
    name: 'Ankita Dash',
    phone: '+91 82801 16812',
    email: 'ankitadash1234@gmail.com',
    organization: 'RCM',
    serviceId: 'web-development',
    serviceName: 'High-Performance Web Development',
    message: 'Need a college portal website',
    status: 'closed', // Should be normalized to 'new' for security rules
    type: 'demo_request',
    preferredDate: '2026-11-20',
    preferredTime: '11:30 AM - 12:30 PM',
    institutionType: 'Corporate',
    projectScale: 'Pan-India',
    caseStudyId: undefined,
    caseStudyTitle: undefined,
  };

  const result = sanitizeLeadForFirestore(input, 'uid-123', 'ankitadash1234@gmail.com');

  assert.equal('caseStudyId' in result, false);
  assert.equal('caseStudyTitle' in result, false);
  assert.equal(result.status, 'new');
  assert.equal(result.userId, 'uid-123');
  assert.equal(result.serviceId, 'web-development');
  assert.equal(result.serviceName, 'High-Performance Web Development');
  assert.equal(result.deletedAt, null);
  for (const val of Object.values(result)) {
    assert.notEqual(val, undefined);
  }
});

test('sanitizeLeadForFirestore preserves guest empty userId when unauthenticated', () => {
  const input: EnquirySubmission = {
    id: 'DX-ENQ-112233',
    createdAt: '2026-11-18T10:00:00.000Z',
    name: 'Subham Panda',
    phone: '+91 98610 11223',
    email: 'subham@example.com',
    organization: 'Utkal Institute',
    serviceId: 'ai-chatbots',
    serviceName: 'AI Chatbots & Conversational Agents',
    message: 'Interested in Odia WhatsApp chatbot.',
    status: 'new',
    type: 'general_enquiry',
  };

  const result = sanitizeLeadForFirestore(input, null, null);
  assert.equal(result.userId, '');
  assert.equal(result.userEmail, 'subham@example.com');
  assert.equal(result.serviceId, 'ai-chatbots');
});

test('sanitizePartnerForFirestore omits undefined website and enforces status new', () => {
  const input: PartnerSubmission = {
    id: 'DX-PTR-991122',
    createdAt: '2026-11-18T10:00:00.000Z',
    fullName: 'Dr. Ramesh Jena',
    designation: 'Principal',
    organization: 'Odisha Science College',
    email: 'principal@osc.edu.in',
    phone: '+91 94370 99887',
    category: 'academic_college',
    city: 'Cuttack',
    website: undefined,
    timeline: 'immediate',
    collaborationProposal: 'Campus ERP partnership rollout.',
    status: 'partnered',
  };

  const result = sanitizePartnerForFirestore(input, 'uid-456', 'principal@osc.edu.in');
  assert.equal('website' in result, false);
  assert.equal(result.status, 'new');
  assert.equal(result.userId, 'uid-456');
  assert.equal(result.deletedAt, null);
});

test('stripUndefinedFields removes undefined keys cleanly', () => {
  const cleaned = stripUndefinedFields({
    a: 'ok',
    b: undefined,
    c: null,
    d: 0,
  });
  assert.deepEqual(cleaned, { a: 'ok', c: null, d: 0 });
  assert.equal('b' in cleaned, false);
});

test('sanitizeLeadForFirestore strips syncStatus/syncError and normalizes demo type', () => {
  const input: EnquirySubmission = {
    id: 'DX-DEMO-888111',
    createdAt: '2026-11-18T12:00:00.000Z',
    name: 'Satyajit Nayak',
    phone: '+91 94370 11223',
    email: 'satyajit@college.edu.in',
    organization: 'Kalinga Polytechnic',
    serviceId: 'college-erp',
    serviceName: 'College ERP & Attendance System',
    message: 'Schedule live biometric demo',
    status: 'new',
    type: 'demo' as any,
    preferredDate: '2026-12-01',
    syncStatus: 'failed',
    syncError: 'offline',
  };

  const result = sanitizeLeadForFirestore(input, 'uid-999', 'satyajit@college.edu.in');
  assert.equal('syncStatus' in result, false);
  assert.equal('syncError' in result, false);
  assert.equal(result.type, 'demo_request');
  assert.equal(result.status, 'new');
  assert.equal(result.userId, 'uid-999');
});

test('sanitizeLeadForFirestore and sanitizePartnerForFirestore enforce strict 10-digit phone formatting', () => {
  const lead = sanitizeLeadForFirestore(
    {
      id: 'DX-ENQ-567088',
      createdAt: '2026-11-19T09:26:29.171Z',
      name: 'Nihar Sahoo',
      phone: '7985347597948390',
      email: 'niharsahoo1234@gmail.com',
      organization: 'Adhub Web',
      serviceId: 'social-media',
      serviceName: 'Social Media Management & Marketing',
      message: 'Handle social media',
      status: 'new',
      type: 'general_enquiry',
    },
    null,
    null
  );
  assert.equal(lead.phone, '+91 79853 47597');

  const partner = sanitizePartnerForFirestore(
    {
      id: 'DX-PTR-778899',
      createdAt: '2026-11-19T09:30:00.000Z',
      fullName: 'Nihar Sahoo',
      organization: 'Adhub Web',
      email: 'niharsahoo1234@gmail.com',
      phone: '98610123459999',
      category: 'enterprise_solution',
      city: 'Bhubaneswar',
      timeline: 'immediate',
      collaborationProposal: 'Digital growth collaboration across Odisha.',
      status: 'new',
    },
    null,
    null
  );
  assert.equal(partner.phone, '+91 98610 12345');
});

test('sanitizeLeadForFirestore and sanitizeAdminLeadForFirestore normalize and persist lead priority', () => {
  const defaultLead = sanitizeLeadForFirestore(
    {
      id: 'DX-ENQ-5001',
      createdAt: '2026-11-20T09:00:00.000Z',
      name: 'Priya Das',
      phone: '9437011223',
      email: 'priya@college.edu',
      organization: 'Odisha College',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Need attendance pricing',
      status: 'new',
      type: 'general_enquiry',
    },
    'uid-1',
    'priya@college.edu'
  );
  assert.equal(defaultLead.priority, 'medium');

  const highLead = sanitizeAdminLeadForFirestore(
    {
      id: 'DX-DEMO-5002',
      createdAt: '2026-11-20T09:10:00.000Z',
      name: 'Dr. Jena',
      phone: '9861044556',
      email: 'jena@inst.edu',
      organization: 'Kalinga Inst',
      serviceId: 'college-erp',
      serviceName: 'College ERP',
      message: 'Urgent demo',
      status: 'demo_scheduled',
      type: 'demo_request',
      priority: 'high',
    },
    'uid-2',
    'jena@inst.edu'
  );
  assert.equal(highLead.priority, 'high');
  assert.equal(highLead.status, 'demo_scheduled');

  const invalidPriorityLead = sanitizeLeadForFirestore(
    {
      id: 'DX-ENQ-5003',
      createdAt: '2026-11-20T09:20:00.000Z',
      name: 'Invalid Priority',
      phone: '9437099887',
      email: 'inv@test.in',
      organization: 'Test Org',
      serviceId: 'web-development',
      serviceName: 'Web Development',
      message: 'Check',
      status: 'new',
      type: 'general_enquiry',
      priority: 'critical' as any,
    },
    null,
    null
  );
  assert.equal(invalidPriorityLead.priority, 'medium');
});

