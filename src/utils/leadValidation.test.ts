import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateLeadForm,
  validateLeadSubmissionPayload,
  validatePartnerSubmissionPayload,
  cleanPhoneNumber,
  formatExportText,
  sanitizePhoneInput,
  extractTenDigitPhone,
  isValidPhone,
  isValidEmail,
  hasUnsafeObjectKeys,
  LEAD_FIELD_LIMITS,
} from './leadValidation.ts';

test('validateLeadForm validates correct enquiry input', () => {
  const result = validateLeadForm({
    name: 'Dr. Debabrata Mishra',
    phone: '9861012345',
    email: 'principal@koustuvtech.ac.in',
    organization: 'Koustuv Institute of Technology',
    serviceId: 'college-erp',
    message: 'We need biometric face attendance for 1,800 students and parent SMS notification.',
    consent: true,
    type: 'general_enquiry',
  });

  assert.equal(result.isValid, true);
  assert.equal(Object.keys(result.errors).length, 0);
});

test('validateLeadForm rejects empty inputs and missing consent', () => {
  const result = validateLeadForm({
    name: '',
    phone: '123',
    email: 'not-an-email',
    organization: '',
    consent: false,
  });

  assert.equal(result.isValid, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.email);
  assert.ok(result.errors.organization);
  assert.ok(result.errors.consent);
});

test('validateLeadForm enforces preferredDate for demo requests', () => {
  const result = validateLeadForm({
    name: 'Sushant Jena',
    phone: '9437098765',
    email: 'admin@cutm.ac.in',
    organization: 'Centurion University',
    serviceId: 'college-erp',
    consent: true,
    type: 'demo_request',
    // Missing preferredDate
  });

  assert.equal(result.isValid, false);
  assert.ok(result.errors.preferredDate);
});

test('cleanPhoneNumber formats 10-digit Indian numbers nicely', () => {
  assert.equal(cleanPhoneNumber('9861012345'), '+91 98610 12345');
  assert.equal(cleanPhoneNumber('+919861012345'), '+91 98610 12345');
});

test('formatExportText outputs complete lead document with contact info', () => {
  const text = formatExportText(
    {
      name: 'Dr. Debabrata Mishra',
      phone: '9861012345',
      email: 'principal@koustuvtech.ac.in',
      organization: 'Koustuv Institute of Technology',
      serviceId: 'college-erp',
      message: 'Need 5 biometric devices and cloud dashboard.',
      consent: true,
      type: 'demo_request',
      preferredDate: '2026-11-15',
      preferredTime: '11:00 AM - 12:00 PM',
      institutionType: 'Engineering College',
    },
    'DHAN-2026-8812'
  );

  assert.ok(text.includes('DHAN-2026-8812'));
  assert.ok(text.includes('Dr. Debabrata Mishra'));
  assert.ok(text.includes('Koustuv Institute of Technology'));
  assert.ok(text.includes('Bhubaneswar, Odisha'));
});

test('sanitizePhoneInput caps mobile input strictly at 10 digits and strips non-digits', () => {
  assert.equal(sanitizePhoneInput('7985347597948390'), '7985347597');
  assert.equal(sanitizePhoneInput('98610abc12345999'), '9861012345');
  assert.equal(sanitizePhoneInput('+91 98610 12345'), '9861012345');
  assert.equal(sanitizePhoneInput('91234567890'), '9123456789');
  assert.equal(sanitizePhoneInput('12345'), '12345');
});

test('isValidPhone and validateLeadForm reject numbers shorter or longer than 10 digits', () => {
  assert.equal(isValidPhone('7985347597'), true);
  assert.equal(isValidPhone('+91 79853 47597'), true);
  assert.equal(isValidPhone('7985347597948390'), false);
  assert.equal(isValidPhone('79853475971'), false);
  assert.equal(isValidPhone('798534759'), false);
  assert.equal(extractTenDigitPhone('7985347597948390'), null);

  const oversizedResult = validateLeadForm({
    name: 'Nihar Sahoo',
    phone: '7985347597948390',
    email: 'niharsahoo1234@gmail.com',
    organization: 'Adhub Web',
    serviceId: 'social-media',
    consent: true,
  });
  assert.equal(oversizedResult.isValid, false);
  assert.ok(oversizedResult.errors.phone);
});

test('isValidEmail rejects malformed addresses, consecutive dots, and oversized emails', () => {
  assert.equal(isValidEmail('principal@koustuvtech.ac.in'), true);
  assert.equal(isValidEmail('bad..email@example.com'), false);
  assert.equal(isValidEmail('user@domain.1'), false);
  assert.equal(isValidEmail('user@localhost'), false);
  assert.equal(isValidEmail(`${'a'.repeat(195)}@example.com`), false);
});

test('validateLeadSubmissionPayload rejects negative/zero/decimal quantities, invalid emails, and excessive strings', () => {
  const negQty = validateLeadSubmissionPayload({
    name: 'Dr. Debabrata Mishra',
    phone: '9861012345',
    email: 'principal@koustuvtech.ac.in',
    organization: 'Koustuv Institute',
    consentGiven: true,
    quantity: -5,
  });
  assert.equal(negQty.isValid, false);
  assert.ok(negQty.errors.quantity);

  const zeroQty = validateLeadSubmissionPayload({
    name: 'Dr. Debabrata Mishra',
    phone: '9861012345',
    email: 'principal@koustuvtech.ac.in',
    organization: 'Koustuv Institute',
    consentGiven: true,
    studentCount: 0,
  });
  assert.equal(zeroQty.isValid, false);
  assert.ok(zeroQty.errors.studentCount);

  const decimalQty = validateLeadSubmissionPayload({
    name: 'Dr. Debabrata Mishra',
    phone: '9861012345',
    email: 'principal@koustuvtech.ac.in',
    organization: 'Koustuv Institute',
    consentGiven: true,
    estimatedUsers: 12.5,
  });
  assert.equal(decimalQty.isValid, false);
  assert.ok(decimalQty.errors.estimatedUsers);

  const oversized = validateLeadSubmissionPayload({
    name: 'A'.repeat(LEAD_FIELD_LIMITS.nameMax + 5),
    phone: '9861012345',
    email: 'bad..email@domain.com',
    organization: 'B'.repeat(LEAD_FIELD_LIMITS.organizationMax + 5),
    message: 'M'.repeat(LEAD_FIELD_LIMITS.messageMax + 10),
    consentGiven: true,
  });
  assert.equal(oversized.isValid, false);
  assert.ok(oversized.errors.name);
  assert.ok(oversized.errors.email);
  assert.ok(oversized.errors.organization);
  assert.ok(oversized.errors.message);
});

test('validateLeadSubmissionPayload rejects NoSQL/prototype keys and unknown fields, and accepts valid payloads', () => {
  assert.equal(hasUnsafeObjectKeys({ $gt: '' }), true);
  assert.equal(hasUnsafeObjectKeys(JSON.parse('{"__proto__":{"isAdmin":true}}')), true);

  const unsafePayload = validateLeadSubmissionPayload({
    name: 'Test User',
    phone: '9861012345',
    email: 'test@example.com',
    organization: 'Test Org',
    consentGiven: true,
    $where: '1==1',
  });
  assert.equal(unsafePayload.isValid, false);

  const unknownField = validateLeadSubmissionPayload({
    name: 'Test User',
    phone: '9861012345',
    email: 'test@example.com',
    organization: 'Test Org',
    consentGiven: true,
    isAdmin: true,
  });
  assert.equal(unknownField.isValid, false);
  assert.ok(unknownField.errors.isAdmin);

  const valid = validateLeadSubmissionPayload({
    name: 'Dr. Debabrata Mishra',
    phone: '9861012345',
    email: 'PRINCIPAL@KoustuvTech.ac.in',
    organization: 'Koustuv Institute of Technology',
    serviceId: 'college-erp',
    serviceName: 'College ERP & Biometric Attendance',
    type: 'demo_request',
    preferredDate: '2026-12-20',
    estimatedUsers: 1800,
    consentGiven: true,
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.sanitized?.email, 'principal@koustuvtech.ac.in');
  assert.equal(valid.sanitized?.phone, '+91 98610 12345');
  assert.equal(valid.sanitized?.estimatedUsers, 1800);
});

test('validatePartnerSubmissionPayload rejects unknown fields, unsafe schemes, negative numbers, and accepts valid partner data', () => {
  const badUrl = validatePartnerSubmissionPayload({
    fullName: 'Dr. Bikash Samantaray',
    organization: 'Koustuv Institute',
    email: 'bikash@koustuv.ac.in',
    phone: '9861012345',
    category: 'academic_college',
    timeline: 'immediate',
    collaborationProposal: 'We want to deploy biometric ERP across two campus blocks.',
    website: 'javascript:alert(1)',
    consent: true,
  });
  assert.equal(badUrl.isValid, false);
  assert.ok(badUrl.errors.website);

  const extraField = validatePartnerSubmissionPayload({
    fullName: 'Dr. Bikash Samantaray',
    organization: 'Koustuv Institute',
    email: 'bikash@koustuv.ac.in',
    phone: '9861012345',
    category: 'academic_college',
    timeline: 'immediate',
    collaborationProposal: 'We want to deploy biometric ERP across two campus blocks.',
    consent: true,
    status: 'partnered',
  });
  assert.equal(extraField.isValid, false);
  assert.ok(extraField.errors.status);

  const valid = validatePartnerSubmissionPayload({
    id: 'DX-PTR-123456',
    fullName: 'Dr. Bikash Samantaray',
    designation: 'Principal',
    organization: 'Koustuv Institute',
    email: 'BIKASH@Koustuv.ac.in',
    phone: '9861012345',
    category: 'academic_college',
    city: 'Bhubaneswar, Odisha',
    website: 'koustuv.ac.in',
    timeline: 'immediate',
    collaborationProposal: 'We want to deploy biometric ERP across two campus blocks.',
    consent: true,
    consentGiven: true,
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.sanitized?.email, 'bikash@koustuv.ac.in');
  assert.equal(valid.sanitized?.phone, '+91 98610 12345');
  assert.equal(valid.sanitized?.website, 'https://koustuv.ac.in/');
});
