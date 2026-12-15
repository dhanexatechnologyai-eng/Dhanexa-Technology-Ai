import {
  ActivityLogEntry,
  EmailTemplateItem,
  EmailTemplateKey,
  EmailTemplatesConfig,
  EnquirySubmission,
} from '../types/index.ts';

export const EMAIL_TEMPLATE_PLACEHOLDERS = [
  { token: '{{name}}', description: 'Lead full name' },
  { token: '{{organization}}', description: 'College or company name' },
  { token: '{{service}}', description: 'Requested service vertical' },
  { token: '{{refId}}', description: 'Enquiry reference ID' },
  { token: '{{preferredDate}}', description: 'Requested demo date' },
  { token: '{{preferredTime}}', description: 'Requested time slot' },
  { token: '{{phone}}', description: 'Lead phone number' },
] as const;

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplatesConfig = {
  id: 'email_templates',
  templates: {
    new: {
      id: 'new',
      label: 'New Lead Acknowledgement',
      statusTrigger: 'New',
      subject: 'Dhanexa Technologies — We Received Your {{service}} Request ({{refId}})',
      body: `Dear {{name}},

Thank you for contacting Dhanexa Technologies regarding {{service}} for {{organization}} (Reference: {{refId}}).

Our solutions engineering desk at O-Hub, Bhubaneswar has received your request and assigned a dedicated campus/enterprise specialist to review your requirements. You can expect a direct call or WhatsApp follow-up within 24 business hours.

For urgent institutional requirements, feel free to reply directly to this email or reach our WhatsApp Helpline at +91 82801 16812.

Warm regards,
Dhanexa Technologies Solutions Team
3rd Floor, O-Hub, SEZ, Patia, Bhubaneswar, Odisha – 751024`,
    },
    reviewed: {
      id: 'reviewed',
      label: 'Reviewed Lead Follow-Up',
      statusTrigger: 'Reviewed',
      subject: 'Next Steps & Proposal Scope — {{service}} for {{organization}} ({{refId}})',
      body: `Dear {{name}},

Our engineering team has reviewed your enquiry ({{refId}}) for {{service}} at {{organization}}.

Based on your requirements, we have prepared a tailored technical walkthrough and deployment roadmap covering architecture, hardware/software integration, and implementation timelines.

Please reply with a convenient 20-minute window for a live consultation, or confirm your preferred slot via WhatsApp at +91 82801 16812.

Best regards,
Dhanexa Technologies Consulting Desk
Bhubaneswar, Odisha · info@dhanexatechnologies.site`,
    },
    demo_scheduled: {
      id: 'demo_scheduled',
      label: 'Demo Scheduled Confirmation',
      statusTrigger: 'Scheduled',
      subject: 'Confirmed: Live {{service}} Demonstration for {{organization}} ({{refId}})',
      body: `Dear {{name}},

Your live demonstration for {{service}} with {{organization}} (Reference: {{refId}}) is confirmed.

Scheduled Date: {{preferredDate}}
Preferred Time Slot: {{preferredTime}}

Our technical specialist will walk through live workflows, biometric/AI architecture, and deployment milestones tailored to your campus or enterprise. If you need to reschedule or add stakeholders, simply reply to this email or message +91 82801 16812.

Looking forward to speaking with you,
Dhanexa Technologies Demo Engineering Team`,
    },
  },
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function selectEmailTemplateKeyForLead(
  status?: string | null
): EmailTemplateKey {
  const normalized = (status || '').trim().toLowerCase();
  if (normalized === 'new') return 'new';
  if (normalized === 'demo_scheduled' || normalized === 'scheduled') {
    return 'demo_scheduled';
  }
  return 'reviewed';
}

export function renderEmailTemplate(
  template: Pick<EmailTemplateItem, 'subject' | 'body'>,
  lead: Pick<
    EnquirySubmission,
    'id' | 'name' | 'organization' | 'serviceName' | 'preferredDate' | 'preferredTime' | 'phone' | 'email'
  >
): { subject: string; body: string } {
  const replacements: Record<string, string> = {
    '{{name}}': lead.name || 'Valued Partner',
    '{{organization}}': lead.organization || 'your organization',
    '{{service}}': lead.serviceName || 'Dhanexa Solutions',
    '{{refId}}': lead.id || 'DHX-REF',
    '{{preferredDate}}': lead.preferredDate || 'To be confirmed',
    '{{preferredTime}}': lead.preferredTime || 'Flexible business hours (IST)',
    '{{phone}}': lead.phone || '',
    '{{email}}': lead.email || '',
  };

  const applyTokens = (raw: string): string => {
    let out = raw;
    for (const [token, value] of Object.entries(replacements)) {
      out = out.split(token).join(value);
    }
    return out;
  };

  return {
    subject: applyTokens(template.subject || ''),
    body: applyTokens(template.body || ''),
  };
}

export function buildLeadMailtoUrl(
  recipientEmail: string,
  rendered: { subject: string; body: string }
): string {
  const safeEmail = (recipientEmail || '').trim();
  const safeSubject = rendered.subject.trim().slice(0, 220);
  const safeBody = rendered.body.trim().slice(0, 3500);
  return `mailto:${encodeURIComponent(safeEmail)}?subject=${encodeURIComponent(
    safeSubject
  )}&body=${encodeURIComponent(safeBody)}`;
}

function sanitizeTemplateItem(
  key: EmailTemplateKey,
  item: Partial<EmailTemplateItem> | undefined
): EmailTemplateItem {
  const fallback = DEFAULT_EMAIL_TEMPLATES.templates[key];
  const label = (item?.label ?? fallback.label).trim().slice(0, 80) || fallback.label;
  const statusTrigger =
    (item?.statusTrigger ?? fallback.statusTrigger).trim().slice(0, 60) || fallback.statusTrigger;
  const subject = (item?.subject ?? fallback.subject).trim().slice(0, 200) || fallback.subject;
  const body = (item?.body ?? fallback.body).trim().slice(0, 4000) || fallback.body;
  return {
    id: key,
    label,
    statusTrigger,
    subject,
    body,
  };
}

export function sanitizeEmailTemplatesConfig(
  input: Partial<EmailTemplatesConfig> | null | undefined,
  updatedBy?: string
): EmailTemplatesConfig {
  const now = new Date().toISOString();
  const result: EmailTemplatesConfig = {
    id: 'email_templates',
    templates: {
      new: sanitizeTemplateItem('new', input?.templates?.new),
      reviewed: sanitizeTemplateItem('reviewed', input?.templates?.reviewed),
      demo_scheduled: sanitizeTemplateItem('demo_scheduled', input?.templates?.demo_scheduled),
    },
    updatedAt: now,
  };
  if (updatedBy && updatedBy.trim()) {
    result.updatedBy = updatedBy.trim().slice(0, 200);
  }
  return result;
}

export type ActivityLogCategory = 'leads' | 'email' | 'config' | 'sessions' | 'content';

export function classifyActivityLogCategory(
  entry: Pick<ActivityLogEntry, 'action' | 'targetCollection'>
): ActivityLogCategory {
  const action = (entry.action || '').toUpperCase();
  const target = (entry.targetCollection || '').toLowerCase();

  if (action.includes('EMAIL')) return 'email';
  if (action.includes('LOGIN') || action.includes('LOGOUT') || action.includes('ADMIN') && target === 'admins') {
    return 'sessions';
  }
  if (
    target === 'leads' ||
    target === 'partners' ||
    action.includes('LEAD') ||
    action.includes('PARTNER')
  ) {
    return 'leads';
  }
  if (
    target === 'settings' ||
    action.includes('SETTINGS') ||
    action.includes('CONFIG') ||
    action.includes('OPERATIONAL') ||
    action.includes('AI_LIMITS') ||
    action.includes('BACKUP') ||
    action.includes('RESTORE')
  ) {
    return 'config';
  }
  return 'content';
}

export function getActivityLogActionStyle(action: string): {
  label: string;
  badgeClass: string;
} {
  const upper = (action || '').toUpperCase();
  if (upper.includes('EMAIL')) {
    return {
      label: upper.replace(/_/g, ' '),
      badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    };
  }
  if (upper.includes('STATUS') || upper.includes('LEAD') || upper.includes('PARTNER')) {
    return {
      label: upper.replace(/_/g, ' '),
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    };
  }
  if (upper.includes('SETTINGS') || upper.includes('OPERATIONAL') || upper.includes('AI_LIMITS') || upper.includes('BACKUP') || upper.includes('RESTORE')) {
    return {
      label: upper.replace(/_/g, ' '),
      badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    };
  }
  if (upper.includes('DELETE') || upper.includes('REMOVE') || upper.includes('DEACTIVATE')) {
    return {
      label: upper.replace(/_/g, ' '),
      badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    };
  }
  if (upper.includes('LOGIN') || upper.includes('LOGOUT')) {
    return {
      label: upper.replace(/_/g, ' '),
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    };
  }
  return {
    label: upper.replace(/_/g, ' ') || 'ADMIN ACTION',
    badgeClass: 'bg-slate-700/40 text-slate-200 border-slate-600/50',
  };
}
