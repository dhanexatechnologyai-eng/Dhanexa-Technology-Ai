import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsentMetadata,
  buildDataPrincipalExportPayload,
  DEFAULT_SITE_CONSENT_PREFERENCES,
  DPDP_DATA_CATEGORIES,
  DPDP_GRIEVANCE_OFFICER,
  DPDP_NOTICE_VERSION,
  normalizeSiteConsentPreferences,
} from './dpdpCompliance.ts';

describe('dpdpCompliance', () => {
  it('exposes Grievance Officer contact and data categories', () => {
    assert.equal(DPDP_NOTICE_VERSION, '2025.1');
    assert.ok(DPDP_GRIEVANCE_OFFICER.email.includes('@'));
    assert.ok(DPDP_DATA_CATEGORIES.length >= 3);
  });

  it('defaults all optional site consent toggles to OFF (false) under DPDP Act 2023 Sec. 6', () => {
    assert.equal(DEFAULT_SITE_CONSENT_PREFERENCES.essential, true);
    assert.equal(DEFAULT_SITE_CONSENT_PREFERENCES.analytics, false);
    assert.equal(DEFAULT_SITE_CONSENT_PREFERENCES.communications, false);
    assert.equal(DEFAULT_SITE_CONSENT_PREFERENCES.decided, false);

    const normalizedGarbage = normalizeSiteConsentPreferences({
      analytics: 'yes',
      communications: 1,
      decided: 'true',
    });
    assert.equal(normalizedGarbage.analytics, false);
    assert.equal(normalizedGarbage.communications, false);
    assert.equal(normalizedGarbage.decided, false);

    const normalizedOptIn = normalizeSiteConsentPreferences({
      analytics: true,
      communications: false,
      decided: true,
    });
    assert.equal(normalizedOptIn.analytics, true);
    assert.equal(normalizedOptIn.communications, false);
    assert.equal(normalizedOptIn.decided, true);
  });

  it('builds verifiable consent metadata with version and purpose', () => {
    const meta = buildConsentMetadata(
      'Consultation & ERP/Solution Demo Scheduling',
      '2026-01-15T10:00:00.000Z'
    );
    assert.deepEqual(meta, {
      consentGiven: true,
      consentTimestamp: '2026-01-15T10:00:00.000Z',
      privacyNoticeVersion: '2025.1',
      consentPurpose: 'Consultation & ERP/Solution Demo Scheduling',
    });
  });

  it('builds a clean JSON export bundle for a Data Principal', () => {
    const bundle = buildDataPrincipalExportPayload({
      exportedAt: '2026-01-15T12:00:00.000Z',
      userProfile: {
        uid: 'user-1',
        email: 'principal@college.edu.in',
        displayName: 'Dr. Sharma',
        role: 'user',
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: '2026-01-15T11:00:00.000Z',
        settings: {
          language: 'english',
          theme: 'dark',
          timezone: 'Asia/Kolkata (IST)',
          emailNotifications: true,
          whatsappAlerts: false,
          productUpdates: false,
        },
      },
      leads: [
        {
          id: 'DX-DEMO-123456',
          createdAt: '2026-01-10T09:00:00.000Z',
          name: 'Dr. Sharma',
          phone: '9439012345',
          email: 'principal@college.edu.in',
          organization: 'Utkal Engineering College',
          serviceId: 'college-erp',
          serviceName: 'College ERP & Biometric Attendance',
          message: 'Demo request',
          status: 'new',
          type: 'demo_request',
          consentGiven: true,
          consentTimestamp: '2026-01-10T09:00:00.000Z',
          privacyNoticeVersion: '2025.1',
        },
      ],
      partners: [],
    });

    assert.equal(bundle.exportedAt, '2026-01-15T12:00:00.000Z');
    assert.equal(bundle.accountProfile?.uid, 'user-1');
    assert.equal(bundle.leadsAndDemoRequests.length, 1);
    assert.equal(bundle.leadsAndDemoRequests[0].consentGiven, true);
    assert.equal(bundle.partnerApplications.length, 0);
  });
});
