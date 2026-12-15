import { CaseStudy, ServiceId } from '../types/index.ts';

export interface ConsultationOption {
  value: string;
  label: string;
}

export interface CaseConsultationFormConfig {
  configId: string;
  caseStudyId?: string;
  caseStudyTitle?: string;
  serviceId: ServiceId;
  serviceName: string;
  badgeCategory: string;
  badgeMode: string;
  modalTitle: string;
  modalSubtitle: string;
  organizationLabel: string;
  organizationPlaceholder: string;
  categoryFieldLabel: string;
  categoryOptions: ConsultationOption[];
  defaultCategoryValue: string;
  scaleFieldLabel: string;
  scaleOptions: ConsultationOption[];
  defaultScaleValue: string;
  emailPlaceholder: string;
  namePlaceholder: string;
  dateLabel: string;
  messageLabel: string;
  messagePlaceholder: string;
  defaultMessage: string;
  submitButtonLabel: string;
  submittingButtonLabel: string;
  confirmationBadge: string;
  confirmationTitle: string;
  confirmationServiceSummary: string;
  whatsappContextLabel: string;
  ticketPrefix: string;
}

const DEFAULT_ERP_CONFIG: CaseConsultationFormConfig = {
  configId: 'college-erp',
  serviceId: 'college-erp',
  serviceName: 'College ERP & Attendance System',
  badgeCategory: 'Campus Consultation',
  badgeMode: 'Online or In-Person (Odisha)',
  modalTitle: 'Schedule College ERP & ShristiAI Demo',
  modalSubtitle:
    'Experience the live biometric face scan integration, 75% attendance threshold reports, and automated WhatsApp parent notices with your campus leadership.',
  organizationLabel: 'College / Institution Name *',
  organizationPlaceholder: 'e.g. CV Raman Global University / Utkal College',
  categoryFieldLabel: 'Institution Type',
  categoryOptions: [
    { value: 'Engineering College', label: 'Engineering & Tech College' },
    { value: 'Autonomous Degree College', label: 'Autonomous Degree College' },
    { value: 'State / Private University', label: 'State / Private University' },
    { value: 'Polytechnic / ITI', label: 'Polytechnic / ITI Institute' },
    { value: 'CBSE / ICSE School Network', label: 'Senior Secondary School' },
    { value: 'Enterprise / Business Corporation', label: 'Enterprise / Corporation' },
  ],
  defaultCategoryValue: 'Engineering College',
  scaleFieldLabel: 'Campus Strength / Biometric Scope',
  scaleOptions: [
    { value: 'Under 500 Students (1-2 Terminals)', label: '< 500 Students (1–2 Units)' },
    { value: '500 - 2,000 Students (3-5 Terminals)', label: '500–2,000 Students (3–5 Units)' },
    { value: '2,000 - 5,000 Students (6-12 Terminals)', label: '2,000–5,000 Students (6–12 Units)' },
    { value: '5,000+ Multi-Campus University', label: '5,000+ Multi-Campus' },
  ],
  defaultScaleValue: '500 - 2,000 Students (3-5 Terminals)',
  emailPlaceholder: 'principal@college.ac.in or admin@domain.com',
  namePlaceholder: 'e.g. Dr. Ramesh Tripathy',
  dateLabel: 'Preferred Date *',
  messageLabel: 'Campus Requirements & Attendance Goals',
  messagePlaceholder:
    'Share student strength, hostel/gate biometric device count, or parent WhatsApp alert requirements...',
  defaultMessage:
    'We would like a live walkthrough of biometric face attendance and parent WhatsApp alerts.',
  submitButtonLabel: 'Confirm Demo Reservation',
  submittingButtonLabel: 'Confirming Demo Slot...',
  confirmationBadge: 'Live Walkthrough Reserved',
  confirmationTitle: 'Demo Request Confirmed!',
  confirmationServiceSummary: 'Dhanexa College ERP',
  whatsappContextLabel: 'College ERP demo',
  ticketPrefix: 'DX-DEMO',
};

const CASE_STUDY_CONFIGS: Record<string, CaseConsultationFormConfig> = {
  'case-1': {
    ...DEFAULT_ERP_CONFIG,
    configId: 'case-1',
    caseStudyId: 'case-1',
    caseStudyTitle: 'Automated Campus ERP & Biometric Face Attendance',
    badgeCategory: 'Campus ERP Case Consultation',
    badgeMode: 'Educational Technology',
  },
  'case-2': {
    configId: 'case-2',
    caseStudyId: 'case-2',
    caseStudyTitle: 'Multi-Branch Inventory & GST Billing Cloud Suite',
    serviceId: 'custom-software',
    serviceName: 'Custom Software Development',
    badgeCategory: 'Custom Software Consultation',
    badgeMode: 'Multi-Branch ERP & GST Architecture',
    modalTitle: 'Multi-Branch Inventory & GST Suite Consultation',
    modalSubtitle:
      'Discuss real-time multi-depot stock allocation, barcode scanning, Tally/GST e-invoicing webhooks, and custom cloud software tailored to your operations.',
    organizationLabel: 'Company / Enterprise Name *',
    organizationPlaceholder: 'e.g. Kalinga Industrial Spares / Regional Distributor',
    categoryFieldLabel: 'Business / Industry Type',
    categoryOptions: [
      { value: 'Wholesaler & Distributor', label: 'Wholesaler & Distributor' },
      { value: 'Manufacturing Unit', label: 'Manufacturing & Plant' },
      { value: 'Retail Chain / Multi-Branch', label: 'Multi-Branch Retail Chain' },
      { value: 'Logistics & Warehousing', label: 'Logistics & Godown Network' },
      { value: 'Healthcare / Pharma Supply', label: 'Healthcare / Pharma Supply' },
    ],
    defaultCategoryValue: 'Wholesaler & Distributor',
    scaleFieldLabel: 'Warehouses / Branches to Connect',
    scaleOptions: [
      { value: '2-3 Regional Branches', label: '2–3 Branches / Depots' },
      { value: '4-10 Godowns / Warehouses', label: '4–10 Godowns / Warehouses' },
      { value: '10+ Multi-State Locations', label: '10+ Multi-State Hubs' },
      { value: 'Single Plant + Central Billing', label: 'Single Plant + Central GST' },
    ],
    defaultScaleValue: '4-10 Godowns / Warehouses',
    emailPlaceholder: 'ops@company.in or founder@enterprise.com',
    namePlaceholder: 'e.g. Smruti Ranjan Das',
    dateLabel: 'Preferred Consultation Date *',
    messageLabel: 'Inventory, Barcode & GST Workflow Requirements',
    messagePlaceholder:
      'Tell us about your number of godowns, SKU volume, GST e-invoicing rules, or Tally/legacy software migration needs...',
    defaultMessage:
      'We would like a consultation on a multi-branch inventory sync, barcode scanning, and GST e-invoicing cloud suite.',
    submitButtonLabel: 'Request Software Consultation',
    submittingButtonLabel: 'Scheduling Consultation...',
    confirmationBadge: 'Architecture Session Scheduled',
    confirmationTitle: 'Software Consultation Confirmed!',
    confirmationServiceSummary: 'Multi-Branch Inventory & GST Cloud Suite',
    whatsappContextLabel: 'Multi-Branch Inventory & GST Software consultation',
    ticketPrefix: 'DX-SOFT',
  },
  'case-3': {
    configId: 'case-3',
    caseStudyId: 'case-3',
    caseStudyTitle: 'High-Conversion Admissions Growth & Performance Marketing',
    serviceId: 'digital-marketing',
    serviceName: 'Performance Digital Marketing',
    badgeCategory: 'Performance Marketing Consultation',
    badgeMode: 'Digital Marketing & SEO',
    modalTitle: 'Admissions Growth & Performance Marketing Audit',
    modalSubtitle:
      'Architect high-intent Google Search & Meta Lead Ads combined with instant WhatsApp counselor routing and conversion-optimized landing funnels.',
    organizationLabel: 'Institution / Brand Name *',
    organizationPlaceholder: 'e.g. Apex Group of Institutions / Growth Brand',
    categoryFieldLabel: 'Primary Campaign Objective',
    categoryOptions: [
      { value: 'Student Admissions Drive', label: 'Student Admissions Drive' },
      { value: 'B2B / Enterprise Lead Gen', label: 'B2B / Enterprise Lead Gen' },
      { value: 'Healthcare & Clinic Growth', label: 'Hospital / Clinic Inquiries' },
      { value: 'Real Estate & Project Leads', label: 'Real Estate Project Leads' },
      { value: 'E-Commerce ROAS Scaling', label: 'D2C / E-Commerce ROAS' },
    ],
    defaultCategoryValue: 'Student Admissions Drive',
    scaleFieldLabel: 'Monthly Ad Spend / Growth Scope',
    scaleOptions: [
      { value: '₹25,000 - ₹50,000 / month', label: '₹25K – ₹50K / month' },
      { value: '₹50,000 - ₹1.5 Lakhs / month', label: '₹50K – ₹1.5L / month' },
      { value: '₹1.5 Lakhs - ₹5 Lakhs / month', label: '₹1.5L – ₹5L / month' },
      { value: '₹5 Lakhs+ / month (Pan-India)', label: '₹5L+ / month (Pan-India)' },
    ],
    defaultScaleValue: '₹50,000 - ₹1.5 Lakhs / month',
    emailPlaceholder: 'admissions@institute.ac.in or marketing@brand.com',
    namePlaceholder: 'e.g. Prof. Ananya Mishra',
    dateLabel: 'Preferred Strategy Call Date *',
    messageLabel: 'Target Inquiry Volume, Regions & Funnel Needs',
    messagePlaceholder:
      'Share your intake timeline, target lead volume, target cities/states, or Meta/Google Ads + WhatsApp CRM routing goals...',
    defaultMessage:
      'We want to plan high-conversion Google & Meta campaigns with instant WhatsApp counselor routing.',
    submitButtonLabel: 'Book Growth Strategy Session',
    submittingButtonLabel: 'Booking Strategy Call...',
    confirmationBadge: 'Growth Strategy Audit Scheduled',
    confirmationTitle: 'Marketing Consultation Confirmed!',
    confirmationServiceSummary: 'Admissions Growth & Performance Marketing',
    whatsappContextLabel: 'Admissions Growth & Performance Marketing consultation',
    ticketPrefix: 'DX-GROW',
  },
  'case-4': {
    configId: 'case-4',
    caseStudyId: 'case-4',
    caseStudyTitle: 'Global Handloom D2C Commerce & Global SEO Engine',
    serviceId: 'web-development',
    serviceName: 'High-Performance Web Development',
    badgeCategory: 'Web & E-Commerce Consultation',
    badgeMode: 'Headless Storefront & Global SEO',
    modalTitle: 'Headless D2C E-Commerce & Global SEO Consultation',
    modalSubtitle:
      'Design an ultra-fast headless storefront with international multi-currency checkout (Stripe & Razorpay) and semantic SEO engineered to rank #1 globally.',
    organizationLabel: 'Brand / Store Name *',
    organizationPlaceholder: 'e.g. Sambalpuri Heritage Weaves / D2C Brand',
    categoryFieldLabel: 'Storefront & Web Platform Type',
    categoryOptions: [
      { value: 'Headless D2C E-Commerce', label: 'Headless D2C Storefront' },
      { value: 'Global Multi-Currency Commerce', label: 'Global Commerce + SEO' },
      { value: 'B2B Wholesale Ordering Portal', label: 'B2B Wholesale Portal' },
      { value: 'Corporate & Brand Web Portal', label: 'Corporate / Brand Portal' },
      { value: 'Store Revamp & Technical SEO', label: 'Store Revamp & Web Vitals' },
    ],
    defaultCategoryValue: 'Headless D2C E-Commerce',
    scaleFieldLabel: 'Target Market & Shipping Scope',
    scaleOptions: [
      { value: 'Regional (Odisha & East India)', label: 'Regional (Odisha & East)' },
      { value: 'Pan-India D2C', label: 'Pan-India (Razorpay / UPI)' },
      { value: 'Global / International (Multi-Currency)', label: 'Global (Stripe Multi-Currency)' },
    ],
    defaultScaleValue: 'Global / International (Multi-Currency)',
    emailPlaceholder: 'founder@brand.com or store@company.in',
    namePlaceholder: 'e.g. Subhashree Panda',
    dateLabel: 'Preferred Architecture Call Date *',
    messageLabel: 'Catalog Size, Checkout & Technical SEO Goals',
    messagePlaceholder:
      'Tell us about your product catalog count, multi-currency payment needs, storytelling media, or target organic search markets...',
    defaultMessage:
      'We are looking to build a high-speed headless D2C e-commerce store with multi-currency checkout and global SEO.',
    submitButtonLabel: 'Request Web & SEO Consultation',
    submittingButtonLabel: 'Reserving Consultation...',
    confirmationBadge: 'Web & SEO Session Scheduled',
    confirmationTitle: 'E-Commerce Consultation Confirmed!',
    confirmationServiceSummary: 'Headless D2C Commerce & Global SEO Engine',
    whatsappContextLabel: 'Headless D2C E-Commerce & Global SEO consultation',
    ticketPrefix: 'DX-WEB',
  },
};

export function getCaseConsultationConfig(caseStudy?: CaseStudy | null): CaseConsultationFormConfig {
  if (!caseStudy) {
    return DEFAULT_ERP_CONFIG;
  }

  const exactMatch = CASE_STUDY_CONFIGS[caseStudy.id];
  if (exactMatch) {
    return exactMatch;
  }

  const serviceFallback = Object.values(CASE_STUDY_CONFIGS).find(
    (cfg) => cfg.serviceId === caseStudy.serviceId
  );

  if (serviceFallback) {
    return {
      ...serviceFallback,
      caseStudyId: caseStudy.id,
      caseStudyTitle: caseStudy.title,
    };
  }

  return {
    ...DEFAULT_ERP_CONFIG,
    caseStudyId: caseStudy.id,
    caseStudyTitle: caseStudy.title,
  };
}

const GENERAL_BUSINESS_CATEGORY_OPTIONS: ConsultationOption[] = [
  { value: 'College / University', label: 'College / Higher Education' },
  { value: 'Enterprise / Corporate', label: 'Enterprise / Corporate' },
  { value: 'SMB / Growing Business', label: 'SMB / Growing Business' },
  { value: 'Healthcare / Clinic', label: 'Healthcare / Clinic' },
  { value: 'E-Commerce / Retail Brand', label: 'E-Commerce / Retail Brand' },
  { value: 'Government / Public Sector', label: 'Government / Public Sector' },
];

const GENERAL_PROJECT_SCALE_OPTIONS: ConsultationOption[] = [
  { value: 'Pilot / MVP Rollout', label: 'Pilot / Starter Scope' },
  { value: 'Department / Single Campus', label: 'Department / Single Branch' },
  { value: 'Enterprise / Multi-Branch', label: 'Enterprise / Multi-Branch' },
  { value: 'Custom Retainer & SLA', label: 'Full-Scale Retainer & SLA' },
];

const SERVICE_CONSULTATION_OVERRIDES: Partial<Record<ServiceId, Partial<CaseConsultationFormConfig>>> = {
  'college-erp': DEFAULT_ERP_CONFIG,
  'ai-chatbots': {
    badgeCategory: 'AI Agent & Copilot Consultation',
    badgeMode: 'Odia · English · Hindi Multilingual AI',
    modalTitle: 'Schedule ShristiAI & AI Chatbot Demo',
    modalSubtitle:
      'Explore 24/7 WhatsApp & Web conversational agents grounded strictly in your organization documents, admission FAQs, and CRM.',
    organizationLabel: 'Institution / Business Name *',
    organizationPlaceholder: 'e.g. Ravenshaw College / Kalinga Clinics',
    categoryFieldLabel: 'Deployment Channel & Sector',
    scaleFieldLabel: 'Expected Monthly Conversations',
    scaleOptions: [
      { value: 'Up to 2,000 chats / month', label: 'Up to 2,000 chats / month' },
      { value: '2,000 - 15,000 chats / month', label: '2,000–15,000 chats / month' },
      { value: '15,000+ Omnichannel Enterprise', label: '15,000+ Omnichannel Enterprise' },
    ],
    defaultScaleValue: '2,000 - 15,000 chats / month',
    messageLabel: 'Languages, WhatsApp API & Knowledge Base Goals',
    messagePlaceholder: 'Share required languages (Odia/English/Hindi), WhatsApp integration, or ERP/CRM handoff needs...',
    defaultMessage: 'We would like a live demo of custom AI Chatbots & WhatsApp conversational automation.',
    confirmationServiceSummary: 'AI Chatbots & Conversational Agents',
    whatsappContextLabel: 'AI Chatbot & ShristiAI demo',
    ticketPrefix: 'DX-DEMO',
  },
  'custom-software': {
    ...CASE_STUDY_CONFIGS['case-2'],
    caseStudyId: undefined,
    caseStudyTitle: undefined,
    configId: 'custom-software',
    badgeCategory: 'Software Demo & Discovery',
    badgeMode: 'Cloud ERP · GST Billing · Custom CRM',
    modalTitle: 'Schedule Custom Software Demo & Discovery',
    ticketPrefix: 'DX-DEMO',
  },
  'web-development': {
    ...CASE_STUDY_CONFIGS['case-4'],
    caseStudyId: undefined,
    caseStudyTitle: undefined,
    configId: 'web-development',
    badgeCategory: 'Web Platform & Portal Demo',
    badgeMode: 'React · Next.js · Headless Commerce',
    modalTitle: 'Schedule Web Development & Portal Demo',
    ticketPrefix: 'DX-DEMO',
  },
  'app-development': {
    badgeCategory: 'Mobile App Architecture Demo',
    badgeMode: 'Android · iOS · React Native / Flutter',
    modalTitle: 'Schedule Mobile App Consultation & Demo',
    modalSubtitle:
      'Review native student/parent portals, field-staff GPS tracking, biometric sign-in, and Play Store / App Store rollout plans.',
    organizationLabel: 'Institution / Company Name *',
    organizationPlaceholder: 'e.g. Odisha Logistics Hub / Campus Network',
    categoryFieldLabel: 'Primary App Audience',
    categoryOptions: [
      { value: 'Student & Parent Campus App', label: 'Student & Parent Campus App' },
      { value: 'Customer / Commerce App', label: 'Customer / Ordering App' },
      { value: 'Field Staff & Tracking App', label: 'Field Executive / GPS App' },
      { value: 'Internal Operations App', label: 'Internal Enterprise Portal' },
    ],
    defaultCategoryValue: 'Student & Parent Campus App',
    scaleFieldLabel: 'Target Platforms',
    scaleOptions: [
      { value: 'Android (Google Play Store)', label: 'Android Only' },
      { value: 'Android + iOS Cross-Platform', label: 'Android + iOS Dual Launch' },
      { value: 'Multi-Role Ecosystem (Admin + User Apps)', label: 'Multi-Role Ecosystem' },
    ],
    defaultScaleValue: 'Android + iOS Cross-Platform',
    messageLabel: 'Mobile Features, Offline Sync & Notification Goals',
    messagePlaceholder: 'Describe push notifications, GPS geofencing, payments, or ERP integration needs...',
    defaultMessage: 'We would like a live walkthrough of custom Android & iOS mobile application capabilities.',
    confirmationServiceSummary: 'Mobile Application Development',
    whatsappContextLabel: 'Mobile Application demo',
    ticketPrefix: 'DX-DEMO',
  },
  'social-media': {
    badgeCategory: 'Social Growth Strategy Demo',
    badgeMode: 'Reels · Content Studio · Brand Authority',
    modalTitle: 'Book Social Media & Content Strategy Session',
    modalSubtitle:
      'Preview viral short-form reel frameworks, institutional storytelling calendars, and rapid DM-to-lead conversion workflows.',
    organizationLabel: 'Brand / Institution Name *',
    organizationPlaceholder: 'e.g. Kalinga Academy / Lifestyle Brand',
    categoryFieldLabel: 'Primary Social Channels',
    categoryOptions: [
      { value: 'Instagram & Facebook Reels', label: 'Instagram & Facebook' },
      { value: 'LinkedIn B2B & YouTube', label: 'LinkedIn & YouTube' },
      { value: 'Full Omnichannel Brand Suite', label: 'All Platforms (IG, FB, LinkedIn, YT)' },
    ],
    defaultCategoryValue: 'Full Omnichannel Brand Suite',
    scaleFieldLabel: 'Monthly Content Volume',
    scaleOptions: GENERAL_PROJECT_SCALE_OPTIONS,
    defaultScaleValue: 'Department / Single Campus',
    messageLabel: 'Audience, Regions & Content Goals',
    messagePlaceholder: 'Share target admission seasons, campaign themes, or Odia/English creative needs...',
    defaultMessage: 'We would like a consultation on Social Media Management, Reels production, and brand growth.',
    confirmationServiceSummary: 'Social Media Management & Marketing',
    whatsappContextLabel: 'Social Media Strategy session',
    ticketPrefix: 'DX-DEMO',
  },
  'seo-services': {
    badgeCategory: 'SEO & Search Ranking Audit',
    badgeMode: 'Technical SEO · Google Maps Local Pack',
    modalTitle: 'Book Technical & Local SEO Audit Session',
    modalSubtitle:
      'Review live keyword rankings across Odisha & Pan-India, Core Web Vitals telemetry, and Google Business Profile domination.',
    organizationLabel: 'Organization / Website Name *',
    organizationPlaceholder: 'e.g. apexcollege.edu.in / Brand Name',
    categoryFieldLabel: 'Target Search Footprint',
    categoryOptions: [
      { value: 'Local Odisha & City SEO', label: 'Odisha & City Google Maps SEO' },
      { value: 'Pan-India National SEO', label: 'Pan-India National Organic SEO' },
      { value: 'Global / Export E-Commerce SEO', label: 'Global Multi-Region SEO' },
    ],
    defaultCategoryValue: 'Local Odisha & City SEO',
    scaleFieldLabel: 'Website & SEO Scope',
    scaleOptions: GENERAL_PROJECT_SCALE_OPTIONS,
    defaultScaleValue: 'Department / Single Campus',
    messageLabel: 'Website URL & Target Keywords',
    messagePlaceholder: 'Share your current domain URL and top priority search terms or locations...',
    defaultMessage: 'We would like a Technical & Local SEO audit and organic ranking roadmap.',
    confirmationServiceSummary: 'Technical & Local SEO Services',
    whatsappContextLabel: 'Technical & Local SEO audit',
    ticketPrefix: 'DX-DEMO',
  },
  'digital-marketing': {
    ...CASE_STUDY_CONFIGS['case-3'],
    caseStudyId: undefined,
    caseStudyTitle: undefined,
    configId: 'digital-marketing',
    badgeCategory: 'Performance Marketing Demo',
    modalTitle: 'Book Performance Digital Marketing Consultation',
    ticketPrefix: 'DX-DEMO',
  },
};

export function getServiceConsultationConfig(
  serviceId?: ServiceId | null,
  service?: { id: string; title: string; tagline?: string; category?: string } | null
): CaseConsultationFormConfig {
  const resolvedId = (service?.id || serviceId || 'college-erp') as ServiceId;
  if (resolvedId === 'college-erp' && (!service || service.id === 'college-erp')) {
    return DEFAULT_ERP_CONFIG;
  }

  const override = SERVICE_CONSULTATION_OVERRIDES[resolvedId] || {};
  const serviceName = service?.title || override.serviceName || DEFAULT_ERP_CONFIG.serviceName;

  return {
    ...DEFAULT_ERP_CONFIG,
    categoryOptions: GENERAL_BUSINESS_CATEGORY_OPTIONS,
    defaultCategoryValue: GENERAL_BUSINESS_CATEGORY_OPTIONS[0].value,
    scaleOptions: GENERAL_PROJECT_SCALE_OPTIONS,
    defaultScaleValue: GENERAL_PROJECT_SCALE_OPTIONS[1].value,
    organizationLabel: 'Organization / Institution / Brand Name *',
    organizationPlaceholder: 'e.g. Utkal Tech Institute / Kalinga Enterprises',
    categoryFieldLabel: 'Organization Sector',
    scaleFieldLabel: 'Project Scope / Scale',
    badgeCategory: `${service?.category || 'Solution'} Consultation`,
    modalTitle: `Schedule ${serviceName} Demo`,
    modalSubtitle:
      service?.tagline ||
      `Book a live walkthrough and architecture consultation for ${serviceName} with Dhanexa engineers in Bhubaneswar.`,
    messageLabel: `${serviceName} Requirements & Goals`,
    messagePlaceholder: `Share your goals, timeline, and key workflows for ${serviceName}...`,
    defaultMessage: `We would like a live walkthrough and consultation for ${serviceName}.`,
    whatsappContextLabel: `${serviceName} consultation`,
    ...override,
    configId: resolvedId,
    serviceId: resolvedId,
    serviceName,
    confirmationServiceSummary:
      resolvedId === 'college-erp' ? DEFAULT_ERP_CONFIG.confirmationServiceSummary : serviceName,
    caseStudyId: undefined,
    caseStudyTitle: undefined,
  };
}

