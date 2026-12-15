import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EMAIL_TEMPLATES,
  buildLeadMailtoUrl,
  classifyActivityLogCategory,
  renderEmailTemplate,
  sanitizeEmailTemplatesConfig,
  selectEmailTemplateKeyForLead,
} from './emailTemplates.ts';

test('selectEmailTemplateKeyForLead maps New, Reviewed/Contacted, and Scheduled statuses accurately', () => {
  assert.equal(selectEmailTemplateKeyForLead('new'), 'new');
  assert.equal(selectEmailTemplateKeyForLead('contacted'), 'reviewed');
  assert.equal(selectEmailTemplateKeyForLead('reviewed'), 'reviewed');
  assert.equal(selectEmailTemplateKeyForLead('in_discussion'), 'reviewed');
  assert.equal(selectEmailTemplateKeyForLead('demo_scheduled'), 'demo_scheduled');
});

test('renderEmailTemplate interpolates lead placeholders and builds valid mailto URL', () => {
  const rendered = renderEmailTemplate(DEFAULT_EMAIL_TEMPLATES.templates.new, {
    id: 'DHX-2026-101',
    name: 'Nihar Sahoo',
    organization: 'Utkal Engineering College',
    serviceName: 'College ERP & Attendance System',
    preferredDate: '2026-11-25',
    preferredTime: '11:00 AM IST',
    phone: '+91 98610 11223',
    email: 'nihar@utkal.edu',
  });

  assert.ok(rendered.subject.includes('College ERP & Attendance System'));
  assert.ok(rendered.subject.includes('DHX-2026-101'));
  assert.ok(rendered.body.includes('Dear Nihar Sahoo,'));
  assert.ok(rendered.body.includes('Utkal Engineering College'));
  assert.ok(!rendered.body.includes('{{name}}'));

  const mailto = buildLeadMailtoUrl('nihar@utkal.edu', rendered);
  assert.ok(mailto.startsWith('mailto:nihar%40utkal.edu?subject='));
  assert.ok(mailto.includes('&body='));
});

test('sanitizeEmailTemplatesConfig enforces strict volumetric limits matching Firestore rules', () => {
  const oversized = 'A'.repeat(5000);
  const sanitized = sanitizeEmailTemplatesConfig(
    {
      templates: {
        new: {
          id: 'new',
          label: 'Custom New Lead',
          statusTrigger: 'New',
          subject: oversized,
          body: oversized,
        },
        reviewed: DEFAULT_EMAIL_TEMPLATES.templates.reviewed,
        demo_scheduled: DEFAULT_EMAIL_TEMPLATES.templates.demo_scheduled,
      },
    },
    'dhanexatechnologyai@gmail.com'
  );

  assert.equal(sanitized.id, 'email_templates');
  assert.equal(sanitized.templates.new.subject.length, 200);
  assert.equal(sanitized.templates.new.body.length, 4000);
  assert.equal(sanitized.updatedBy, 'dhanexatechnologyai@gmail.com');
});

test('classifyActivityLogCategory groups lead status, email dispatches, config changes, and sessions accurately', () => {
  assert.equal(
    classifyActivityLogCategory({ action: 'UPDATE_LEAD_STATUS', targetCollection: 'leads' }),
    'leads'
  );
  assert.equal(
    classifyActivityLogCategory({ action: 'SEND_LEAD_EMAIL', targetCollection: 'leads' }),
    'email'
  );
  assert.equal(
    classifyActivityLogCategory({ action: 'UPDATE_EMAIL_TEMPLATES', targetCollection: 'settings' }),
    'email'
  );
  assert.equal(
    classifyActivityLogCategory({ action: 'UPDATE_SITE_SETTINGS', targetCollection: 'settings' }),
    'config'
  );
  assert.equal(
    classifyActivityLogCategory({ action: 'ADMIN_LOGIN', targetCollection: 'admins' }),
    'sessions'
  );
});
