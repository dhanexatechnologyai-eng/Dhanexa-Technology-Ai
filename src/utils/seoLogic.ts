import { SiteSeoConfig, SiteSettings } from '../types/index.ts';

export const SITE_URL = 'https://dhanexatechnologies.site';
export const DEFAULT_OG_IMAGE_PATH =
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_13.42.32_0f576b48.jpeg';
export const DEFAULT_OG_IMAGE_URL = `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`;

export const DEFAULT_HOME_SEO = {
  title: 'Dhanexa Technologies – Software & AI Company in Bhubaneswar',
  description:
    'Dhanexa Technologies, Bhubaneswar: College ERP with biometric & RFID attendance, ShristiAI Odia AI, custom software, web and app development.',
  keywords:
    'Dhanexa Technologies, ShristiAI, College ERP Bhubaneswar, Biometric RFID Attendance Odisha, Custom Software Bhubaneswar, Web and App Development Odisha',
  ogSiteName: 'Dhanexa Technologies',
  ogLocale: 'en_IN',
} as const;

const LEGACY_SEED_TITLES = new Set([
  'Dhanexa Technologies | Software, AI & Digital Solutions from Odisha',
]);

const LEGACY_SEED_DESCRIPTIONS = new Set([
  'Dhanexa Technologies Pvt. Ltd. — Home of ShristiAI (Multilingual Odia AI) and Biometric College ERP Attendance Systems in Bhubaneswar, Odisha.',
  'College ERP Attendance System, ShristiAI Odia AI Copilot, Custom Software, and Digital Solutions headquarter at O-Hub, Bhubaneswar.',
]);

export const SEO_LIMITS = {
  titleMax: 160,
  titleOptimalMin: 30,
  titleOptimalMax: 60,
  descriptionMax: 320,
  descriptionOptimalMin: 120,
  descriptionOptimalMax: 160,
  keywordsMax: 400,
  ogTitleMax: 160,
  ogDescriptionMax: 320,
  ogImageMax: 1000,
  ogSiteNameMax: 120,
  ogUrlMax: 500,
  twitterTitleMax: 160,
  twitterDescriptionMax: 320,
  twitterImageMax: 1000,
  canonicalUrlMax: 500,
} as const;

export const ALLOWED_OG_TYPES = ['website', 'article', 'organization'] as const;
export const ALLOWED_TWITTER_CARDS = ['summary_large_image', 'summary'] as const;

export type SeoLengthState = 'empty' | 'short' | 'optimal' | 'long' | 'over';

export interface SeoLengthStatus {
  length: number;
  state: SeoLengthState;
  label: string;
}

export interface SeoFaqEntry {
  question: string;
  answer: string;
}

export function sanitizeSeoText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeSeoUrl(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, maxLen);
  if (!trimmed) return '';
  // Allow root-relative asset paths and http/https URLs; block javascript:/data: injection
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function normalizeCanonicalPath(rawPath?: string): string {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const cleaned = rawPath.split('#')[0].split('?')[0].trim();
  if (!cleaned || cleaned === '/' || cleaned === '/index.html') return '/';
  const withLeadingSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  const withoutTrailingSlash = withLeadingSlash.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}

export function toAbsoluteSiteUrl(urlOrPath: string, baseUrl: string = SITE_URL): string {
  const sanitized = sanitizeSeoUrl(urlOrPath, SEO_LIMITS.ogImageMax);
  if (!sanitized) return '';
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (/^https?:\/\//i.test(sanitized)) {
    return sanitized;
  }
  return `${cleanBase}${sanitized.startsWith('/') ? sanitized : `/${sanitized}`}`;
}

export function buildCanonicalUrl(path?: string, baseUrl: string = SITE_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = normalizeCanonicalPath(path);
  return normalizedPath === '/' ? `${cleanBase}/` : `${cleanBase}${normalizedPath}`;
}

export function sanitizeSiteSeoConfig(
  raw: Partial<SiteSeoConfig> | undefined,
  fallbackSiteName = 'Dhanexa Technologies'
): SiteSeoConfig {
  const input = raw || {};
  const title = sanitizeSeoText(input.title, SEO_LIMITS.titleMax);
  const description = sanitizeSeoText(input.description, SEO_LIMITS.descriptionMax);
  const keywords = sanitizeSeoText(input.keywords, SEO_LIMITS.keywordsMax);
  const ogTitle = sanitizeSeoText(input.ogTitle, SEO_LIMITS.ogTitleMax);
  const ogDescription = sanitizeSeoText(input.ogDescription, SEO_LIMITS.ogDescriptionMax);
  const ogImage = sanitizeSeoUrl(input.ogImage, SEO_LIMITS.ogImageMax);
  const ogSiteName = sanitizeSeoText(input.ogSiteName || fallbackSiteName, SEO_LIMITS.ogSiteNameMax);
  const ogType = ALLOWED_OG_TYPES.includes(input.ogType as (typeof ALLOWED_OG_TYPES)[number])
    ? (input.ogType as SiteSeoConfig['ogType'])
    : 'website';
  const ogUrl = sanitizeSeoUrl(input.ogUrl, SEO_LIMITS.ogUrlMax);
  const twitterCard = ALLOWED_TWITTER_CARDS.includes(
    input.twitterCard as (typeof ALLOWED_TWITTER_CARDS)[number]
  )
    ? (input.twitterCard as SiteSeoConfig['twitterCard'])
    : 'summary_large_image';
  const twitterTitle = sanitizeSeoText(input.twitterTitle, SEO_LIMITS.twitterTitleMax);
  const twitterDescription = sanitizeSeoText(
    input.twitterDescription,
    SEO_LIMITS.twitterDescriptionMax
  );
  const twitterImage = sanitizeSeoUrl(input.twitterImage, SEO_LIMITS.twitterImageMax);
  const canonicalUrl = sanitizeSeoUrl(input.canonicalUrl, SEO_LIMITS.canonicalUrlMax);

  return {
    title,
    description,
    keywords,
    ogTitle,
    ogDescription,
    ogImage,
    ogSiteName,
    ogType,
    ogUrl,
    twitterCard,
    twitterTitle,
    twitterDescription,
    twitterImage,
    canonicalUrl,
  };
}

export function evaluateSeoLengthStatus(
  value: string,
  minOptimal: number,
  maxOptimal: number,
  hardMax: number
): SeoLengthStatus {
  const length = value.trim().length;
  if (length === 0) {
    return { length, state: 'empty', label: 'Missing' };
  }
  if (length > hardMax) {
    return { length, state: 'over', label: `Exceeds ${hardMax} limit` };
  }
  if (length < minOptimal) {
    return { length, state: 'short', label: `Short (<${minOptimal})` };
  }
  if (length > maxOptimal) {
    return { length, state: 'long', label: `May truncate (>${maxOptimal})` };
  }
  return { length, state: 'optimal', label: 'Optimal length' };
}

export function parseSeoKeywords(keywords: string): string[] {
  return keywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 15);
}

function isRealSocialProfileUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.pathname.replace(/\//g, '').length > 0
    );
  } catch {
    return false;
  }
}

export function buildPublicSiteJsonLd(
  settings: Pick<
    SiteSettings,
    'siteName' | 'logoUrl' | 'email' | 'primaryPhone' | 'address'
  > & { socialLinks?: SiteSettings['socialLinks'] },
  faqItems: ReadonlyArray<SeoFaqEntry> = []
): Record<string, unknown> {
  const siteName = settings.siteName || 'Dhanexa Technologies';
  const logoUrl = toAbsoluteSiteUrl(settings.logoUrl || DEFAULT_OG_IMAGE_PATH) || DEFAULT_OG_IMAGE_URL;
  const email = settings.email || 'info@dhanexatechnologies.site';
  const telephone = settings.primaryPhone || '+91 82801 16812';
  const sameAs = settings.socialLinks
    ? Object.values(settings.socialLinks).filter((url) => isRealSocialProfileUrl(url))
    : [];

  const organizationNode: Record<string, unknown> = {
    '@type': ['Organization', 'LocalBusiness'],
    '@id': `${SITE_URL}/#organization`,
    name: 'Dhanexa Technologies Pvt. Ltd.',
    alternateName: siteName,
    url: `${SITE_URL}/`,
    logo: logoUrl,
    image: logoUrl,
    description: DEFAULT_HOME_SEO.description,
    email,
    telephone,
    priceRange: '₹₹',
    contactPoint: {
      '@type': 'ContactPoint',
      telephone,
      email,
      contactType: 'customer support',
      areaServed: 'IN',
      availableLanguage: ['English', 'Odia', 'Hindi'],
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: '3rd Floor, O-HUB, Chandaka Industrial Estate, SEZ, Patia',
      addressLocality: 'Bhubaneswar',
      addressRegion: 'Odisha',
      postalCode: '751024',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 20.349,
      longitude: 85.8077,
    },
    areaServed: [
      { '@type': 'State', name: 'Odisha' },
      { '@type': 'Country', name: 'India' },
    ],
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '09:30',
        closes: '18:30',
      },
    ],
    knowsAbout: [
      'College ERP Software',
      'Biometric & RFID Attendance Systems',
      'ShristiAI Multilingual Odia AI',
      'Custom Software Development',
      'Web & Mobile App Development',
      'Technical SEO & Digital Growth',
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Dhanexa Technologies Software & AI Services',
      itemListElement: [
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'College ERP with Biometric & RFID Smart Attendance',
            serviceType: 'College ERP Software & Smart Attendance',
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: [
              { '@type': 'State', name: 'Odisha' },
              { '@type': 'Country', name: 'India' },
            ],
            description:
              'Automated face biometric and RFID campus attendance ERP with anti-proxy liveness detection and WhatsApp parent alerts.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'ShristiAI – Multilingual & Odia AI Copilot',
            serviceType: 'Multilingual & Odia AI Assistant',
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: [
              { '@type': 'State', name: 'Odisha' },
              { '@type': 'Country', name: 'India' },
            ],
            description:
              'Regional language AI engine built for Odia and English institutional counseling, student support, and workflow automation.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'Custom Software Development',
            serviceType: 'Custom Software Development',
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: [
              { '@type': 'State', name: 'Odisha' },
              { '@type': 'Country', name: 'India' },
            ],
            description:
              'Tailored GST billing, inventory suites, enterprise automation, and cloud software engineered for Indian organizations.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'Web & Mobile Application Development',
            serviceType: 'Website and Mobile App Development',
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: [
              { '@type': 'State', name: 'Odisha' },
              { '@type': 'Country', name: 'India' },
            ],
            description:
              'High-performance responsive websites, e-commerce platforms, and cross-platform React Native & Flutter mobile applications.',
          },
        },
        {
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: 'Technical SEO & Digital Growth',
            serviceType: 'Search Engine Optimization & Digital Growth',
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: [
              { '@type': 'State', name: 'Odisha' },
              { '@type': 'Country', name: 'India' },
            ],
            description:
              'Search engine optimization, structured data engineering, and digital growth campaigns for institutions and enterprises.',
          },
        },
      ],
    },
  };

  if (sameAs.length > 0) {
    organizationNode.sameAs = sameAs;
  }

  const graph: Array<Record<string, unknown>> = [
    organizationNode,
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: siteName,
      description: DEFAULT_HOME_SEO.description,
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: 'en-IN',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#shristi-ai`,
      name: 'ShristiAI',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: `${SITE_URL}/#shristi-ai`,
      inLanguage: ['en', 'or'],
      description:
        'Multilingual Odia and English AI copilot for higher education campuses, admission counseling, student grievance desks, and workflow automation.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
        description: 'Complimentary campus & institutional pilot demonstration',
      },
      publisher: { '@id': `${SITE_URL}/#organization` },
      creator: { '@id': `${SITE_URL}/#organization` },
    },
  ];

  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export interface ResolvedSeoTags {
  documentTitle: string;
  metaTitle: string;
  description: string;
  keywords: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogSiteName: string;
  ogLocale: string;
  ogUrl: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown> | null;
}

export function resolveEffectiveSeoTags(
  settings: Pick<
    SiteSettings,
    'siteName' | 'logoUrl' | 'email' | 'primaryPhone' | 'address' | 'seo'
  > & { socialLinks?: SiteSettings['socialLinks'] },
  options: {
    currentUrl?: string;
    path?: string;
    isAdminRoute?: boolean;
    isEmployeeRoute?: boolean;
    isNotFoundRoute?: boolean;
    faqItems?: ReadonlyArray<SeoFaqEntry>;
  } = {}
): ResolvedSeoTags {
  const seo = sanitizeSiteSeoConfig(settings.seo, settings.siteName);
  const siteName = settings.siteName || 'Dhanexa Technologies';
  const isPrivateOrError = Boolean(
    options.isAdminRoute || options.isEmployeeRoute || options.isNotFoundRoute
  );

  const upgradedTitle =
    !seo.title || LEGACY_SEED_TITLES.has(seo.title) ? DEFAULT_HOME_SEO.title : seo.title;
  const upgradedDescription =
    !seo.description || LEGACY_SEED_DESCRIPTIONS.has(seo.description)
      ? DEFAULT_HOME_SEO.description
      : seo.description;

  const metaTitle = upgradedTitle || siteName;
  const documentTitle = options.isAdminRoute
    ? `Admin Portal | ${siteName}`
    : options.isEmployeeRoute
    ? `Employee Portal | ${siteName}`
    : options.isNotFoundRoute
    ? `Page Not Found | ${siteName}`
    : metaTitle;

  const description = options.isNotFoundRoute
    ? 'The requested page could not be found on Dhanexa Technologies.'
    : upgradedDescription;

  const ogTitle =
    !seo.ogTitle || LEGACY_SEED_TITLES.has(seo.ogTitle) ? metaTitle : seo.ogTitle;
  const ogDescription =
    !seo.ogDescription || LEGACY_SEED_DESCRIPTIONS.has(seo.ogDescription)
      ? description
      : seo.ogDescription;

  const rawOgImage = seo.ogImage || sanitizeSeoUrl(settings.logoUrl, SEO_LIMITS.ogImageMax) || DEFAULT_OG_IMAGE_PATH;
  const ogImage = toAbsoluteSiteUrl(rawOgImage) || DEFAULT_OG_IMAGE_URL;
  const ogSiteName = seo.ogSiteName || siteName;
  const ogType = seo.ogType || 'website';

  const resolvedPath =
    options.path ||
    (options.isAdminRoute ? '/admin' : options.isEmployeeRoute ? '/employee' : '/');
  const fallbackCanonical = buildCanonicalUrl(resolvedPath);
  const explicitCanonical = seo.canonicalUrl ? toAbsoluteSiteUrl(seo.canonicalUrl) : '';
  const explicitOgUrl = seo.ogUrl ? toAbsoluteSiteUrl(seo.ogUrl) : '';

  const canonicalUrl = options.isNotFoundRoute
    ? ''
    : isPrivateOrError
    ? fallbackCanonical
    : explicitCanonical || explicitOgUrl || fallbackCanonical;
  const ogUrl = options.isNotFoundRoute
    ? ''
    : isPrivateOrError
    ? fallbackCanonical
    : explicitOgUrl || canonicalUrl;

  const twitterCard = seo.twitterCard || 'summary_large_image';
  const twitterTitle = seo.twitterTitle || ogTitle;
  const twitterDescription = seo.twitterDescription || ogDescription;
  const twitterImage = seo.twitterImage ? toAbsoluteSiteUrl(seo.twitterImage) : ogImage;

  const jsonLd = isPrivateOrError
    ? null
    : buildPublicSiteJsonLd(settings, options.faqItems || []);

  return {
    documentTitle,
    metaTitle,
    description,
    keywords: seo.keywords || DEFAULT_HOME_SEO.keywords,
    robots: isPrivateOrError ? 'noindex, nofollow' : 'index, follow',
    ogType,
    ogTitle,
    ogDescription,
    ogImage,
    ogSiteName,
    ogLocale: DEFAULT_HOME_SEO.ogLocale,
    ogUrl,
    twitterCard,
    twitterTitle,
    twitterDescription,
    twitterImage,
    canonicalUrl,
    jsonLd,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildSeoHeadSnippet(tags: ResolvedSeoTags): string {
  const lines: string[] = [
    `<title>${escapeHtmlAttr(tags.metaTitle)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(tags.description)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(tags.robots)}" />`,
  ];
  if (tags.keywords) {
    lines.push(`<meta name="keywords" content="${escapeHtmlAttr(tags.keywords)}" />`);
  }
  lines.push(
    `<meta property="og:type" content="${escapeHtmlAttr(tags.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(tags.ogSiteName)}" />`,
    `<meta property="og:locale" content="${escapeHtmlAttr(tags.ogLocale)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(tags.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(tags.ogDescription)}" />`
  );
  if (tags.ogImage) {
    lines.push(`<meta property="og:image" content="${escapeHtmlAttr(tags.ogImage)}" />`);
  }
  if (tags.ogUrl) {
    lines.push(`<meta property="og:url" content="${escapeHtmlAttr(tags.ogUrl)}" />`);
  }
  lines.push(
    `<meta name="twitter:card" content="${escapeHtmlAttr(tags.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(tags.twitterTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(tags.twitterDescription)}" />`
  );
  if (tags.twitterImage) {
    lines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(tags.twitterImage)}" />`);
  }
  if (tags.canonicalUrl) {
    lines.push(`<link rel="canonical" href="${escapeHtmlAttr(tags.canonicalUrl)}" />`);
  }
  return lines.join('\n');
}

function upsertMetaTag(
  docRef: Document,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  const selector = `meta[${attrName}="${attrValue}"]`;
  let el = docRef.head.querySelector(selector) as HTMLMetaElement | null;
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = docRef.createElement('meta');
    el.setAttribute(attrName, attrValue);
    docRef.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(docRef: Document, href: string): void {
  let link = docRef.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = docRef.createElement('link');
    link.setAttribute('rel', 'canonical');
    docRef.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLdScript(
  docRef: Document,
  payload: Record<string, unknown> | null
): void {
  const scriptId = 'dhanexa-seo-jsonld';
  let script = docRef.getElementById(scriptId) as HTMLScriptElement | null;
  if (!payload) {
    if (script) script.remove();
    return;
  }
  if (!script) {
    script = docRef.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    docRef.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applySeoMetadataToDocument(docRef: Document, tags: ResolvedSeoTags): void {
  docRef.title = tags.documentTitle;

  upsertMetaTag(docRef, 'name', 'description', tags.description);
  upsertMetaTag(docRef, 'name', 'keywords', tags.keywords);
  upsertMetaTag(docRef, 'name', 'robots', tags.robots);
  upsertMetaTag(
    docRef,
    'name',
    'googlebot',
    tags.robots === 'index, follow'
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : tags.robots
  );

  upsertMetaTag(docRef, 'property', 'og:type', tags.ogType);
  upsertMetaTag(docRef, 'property', 'og:site_name', tags.ogSiteName);
  upsertMetaTag(docRef, 'property', 'og:locale', tags.ogLocale);
  upsertMetaTag(docRef, 'property', 'og:title', tags.ogTitle);
  upsertMetaTag(docRef, 'property', 'og:description', tags.ogDescription);
  upsertMetaTag(docRef, 'property', 'og:image', tags.ogImage);
  upsertMetaTag(
    docRef,
    'property',
    'og:image:alt',
    'Dhanexa Technologies Pvt. Ltd. — Software, College ERP & ShristiAI'
  );
  upsertMetaTag(docRef, 'property', 'og:url', tags.ogUrl);

  upsertMetaTag(docRef, 'name', 'twitter:card', tags.twitterCard);
  upsertMetaTag(docRef, 'name', 'twitter:title', tags.twitterTitle);
  upsertMetaTag(docRef, 'name', 'twitter:description', tags.twitterDescription);
  upsertMetaTag(docRef, 'name', 'twitter:image', tags.twitterImage);
  upsertMetaTag(
    docRef,
    'name',
    'twitter:image:alt',
    'Dhanexa Technologies Pvt. Ltd. — Software, College ERP & ShristiAI'
  );

  upsertCanonicalLink(docRef, tags.canonicalUrl);
  upsertJsonLdScript(docRef, tags.jsonLd);
}
