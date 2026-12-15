import test from 'node:test';
import assert from 'node:assert/strict';
import { CASE_STUDIES } from '../data/portfolioData.ts';
import { SERVICES_DATA } from '../data/servicesData.ts';
import {
  getCaseConsultationConfig,
  getServiceConsultationConfig,
} from './caseConsultationConfig.ts';

test('returns default College ERP demo config when no case study is passed', () => {
  const config = getCaseConsultationConfig(null);
  assert.equal(config.serviceId, 'college-erp');
  assert.equal(config.modalTitle, 'Schedule College ERP & ShristiAI Demo');
  assert.equal(config.organizationLabel, 'College / Institution Name *');
  assert.equal(config.ticketPrefix, 'DX-DEMO');
});

test('returns distinct consultation forms for every case study in CASE_STUDIES', () => {
  assert.equal(CASE_STUDIES.length, 4);

  const configs = CASE_STUDIES.map((study) => getCaseConsultationConfig(study));
  const titles = new Set(configs.map((c) => c.modalTitle));
  const serviceIds = new Set(configs.map((c) => c.serviceId));
  const orgLabels = new Set(configs.map((c) => c.organizationLabel));
  const ticketPrefixes = new Set(configs.map((c) => c.ticketPrefix));

  assert.equal(titles.size, 4, 'Each case study should have a unique consultation modal title');
  assert.equal(serviceIds.size, 4, 'Each case study should map to its own distinct ServiceId');
  assert.equal(orgLabels.size, 4, 'Each case study should use domain-specific organization labels');
  assert.equal(ticketPrefixes.size, 4, 'Each case study should issue a distinct ticket prefix');
});

test('case-2 (Multi-Branch Inventory & GST) maps to custom-software and business fields, never College ERP', () => {
  const case2 = CASE_STUDIES.find((c) => c.id === 'case-2');
  assert.ok(case2);

  const config = getCaseConsultationConfig(case2);
  assert.equal(config.serviceId, 'custom-software');
  assert.equal(config.serviceName, 'Custom Software Development');
  assert.equal(config.categoryFieldLabel, 'Business / Industry Type');
  assert.ok(!config.modalTitle.toLowerCase().includes('college erp'));
  assert.ok(config.categoryOptions.some((o) => o.value === 'Wholesaler & Distributor'));
});

test('case-3 (Admissions Growth) maps to digital-marketing and campaign objective fields', () => {
  const case3 = CASE_STUDIES.find((c) => c.id === 'case-3');
  assert.ok(case3);

  const config = getCaseConsultationConfig(case3);
  assert.equal(config.serviceId, 'digital-marketing');
  assert.equal(config.categoryFieldLabel, 'Primary Campaign Objective');
  assert.equal(config.scaleFieldLabel, 'Monthly Ad Spend / Growth Scope');
  assert.ok(!config.modalTitle.toLowerCase().includes('college erp'));
});

test('case-4 (Global Handloom D2C) maps to web-development and storefront/SEO fields', () => {
  const case4 = CASE_STUDIES.find((c) => c.id === 'case-4');
  assert.ok(case4);

  const config = getCaseConsultationConfig(case4);
  assert.equal(config.serviceId, 'web-development');
  assert.equal(config.categoryFieldLabel, 'Storefront & Web Platform Type');
  assert.equal(config.scaleFieldLabel, 'Target Market & Shipping Scope');
  assert.ok(!config.modalTitle.toLowerCase().includes('college erp'));
});

test('getServiceConsultationConfig generates distinct serviceId and serviceName for all 8 services', () => {
  assert.equal(SERVICES_DATA.length, 8);
  const serviceIds = new Set<string>();
  const serviceNames = new Set<string>();

  for (const svc of SERVICES_DATA) {
    const cfg = getServiceConsultationConfig(svc.id, svc);
    assert.equal(cfg.serviceId, svc.id);
    assert.equal(cfg.serviceName, svc.title);
    assert.equal(cfg.confirmationServiceSummary, svc.title === 'College ERP & Attendance System' ? 'Dhanexa College ERP' : svc.title);
    serviceIds.add(cfg.serviceId);
    serviceNames.add(cfg.serviceName);
  }

  assert.equal(serviceIds.size, 8);
  assert.equal(serviceNames.size, 8);
});

