import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPartnershipReceiptPdfDoc,
  buildProjectBriefPdfDoc,
  buildUserHistoryPdfDoc,
  sanitizePdfText,
} from './pdfGenerator.ts';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';
import { UserActivityItem } from './userHistory.ts';

test('sanitizePdfText normalizes currency symbols, smart quotes, and dashes for PDF Helvetica font', () => {
  assert.equal(sanitizePdfText('₹14.2 Lakhs – “Odisha” • AI'), 'Rs. 14.2 Lakhs - "Odisha" | AI');
  assert.equal(sanitizePdfText(null), '');
});

test('buildProjectBriefPdfDoc generates a valid PDF binary with submission details and official HQ', () => {
  const submission: EnquirySubmission = {
    id: 'DX-ENQ-567088',
    createdAt: '2026-11-19T09:26:29.171Z',
    name: 'Nihar Sahoo',
    phone: '+91 79853 47597',
    email: 'niharsahoo1234@gmail.com',
    organization: 'Adhub Web',
    serviceId: 'social-media',
    serviceName: 'Social Media Management & Marketing',
    message: 'To handle our social media pages and run regional campaigns.',
    status: 'new',
    type: 'general_enquiry',
  };

  const doc = buildProjectBriefPdfDoc(submission);
  const rawPdf = doc.output('datauristring');
  assert.ok(rawPdf.startsWith('data:application/pdf'));

  const pdfString = doc.output();
  assert.ok(pdfString.startsWith('%PDF-'));
  assert.ok(pdfString.trimEnd().endsWith('%%EOF'));
  assert.ok(pdfString.length > 1500);
  assert.ok(pdfString.includes('DX-ENQ-567088'));
  assert.ok(pdfString.includes('Nihar Sahoo'));
  assert.ok(pdfString.includes('Social Media Management & Marketing'));
  assert.ok(pdfString.includes('info@dhanexatechnologies.site'));
});

test('buildPartnershipReceiptPdfDoc generates a valid PDF receipt for partner submissions', () => {
  const partner: PartnerSubmission = {
    id: 'DX-PTR-301928',
    createdAt: '2026-11-19T10:00:00.000Z',
    fullName: 'Dr. Bikash Samantaray',
    designation: 'Principal',
    organization: 'Kalinga Institute of Engineering',
    email: 'principal@kie.ac.in',
    phone: '+91 98610 12345',
    category: 'academic_college',
    city: 'Bhubaneswar, Odisha',
    timeline: 'immediate',
    collaborationProposal: 'Campus ERP biometric deployment across 3 blocks.',
    status: 'new',
  };

  const doc = buildPartnershipReceiptPdfDoc(partner);
  const pdfString = doc.output();
  assert.ok(pdfString.startsWith('%PDF-'));
  assert.ok(pdfString.trimEnd().endsWith('%%EOF'));
  assert.ok(pdfString.includes('DX-PTR-301928'));
  assert.ok(pdfString.includes('Kalinga Institute of Engineering'));
});

test('buildUserHistoryPdfDoc generates a valid PDF report for activity history items', () => {
  const items: UserActivityItem[] = [
    {
      id: 'DX-DEMO-112233',
      createdAt: '2026-11-19T08:00:00.000Z',
      kind: 'demo',
      kindLabel: 'Demo Request',
      title: 'College ERP & Attendance System',
      organization: 'Utkal Tech Institute',
      phone: '+91 94370 11223',
      email: 'dean@utkaltech.edu.in',
      message: 'Live face attendance walkthrough.',
      status: 'new',
      statusBucket: 'pending',
      preferredDate: '2026-11-25',
      preferredTime: '11:30 AM - 12:30 PM',
    },
  ];

  const doc = buildUserHistoryPdfDoc(items, 'All', 'dean@utkaltech.edu.in');
  const pdfString = doc.output();
  assert.ok(pdfString.startsWith('%PDF-'));
  assert.ok(pdfString.trimEnd().endsWith('%%EOF'));
  assert.ok(pdfString.includes('DX-DEMO-112233'));
  assert.ok(pdfString.includes('Utkal Tech Institute'));
});
