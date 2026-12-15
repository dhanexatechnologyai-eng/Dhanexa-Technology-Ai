import { SiteSeoConfig, SiteSettings } from '../types/index.ts';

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

export interface ResolvedSeoTags {
  documentTitle: string;
  metaTitle: string;
  description: string;
  keywords: string;
  ogType: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogSiteName: string;
  ogUrl: string;
  twitterCard: 'summary_large_image' | 'summary';
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  canonicalUrl: string;
  jsonLd: Record<string, unknown>;
}

export function resolveEffectiveSeoTags(
  settings: Pick<SiteSettings, 'siteName' | 'logoUrl' | 'email' | 'primaryPhone' | 'address' | 'seo'>,
  options: {
    currentUrl?: string;
    isAdminRoute?: boolean;
    isEmployeeRoute?: boolean;
  } = {}
): ResolvedSeoTags {
  const seo = sanitizeSiteSeoConfig(settings.seo, settings.siteName);
  const currentUrl = (options.currentUrl || '').trim();

  const metaTitle = seo.title || settings.siteName || 'Dhanexa Technologies';
  const documentTitle = options.isAdminRoute
    ? `Admin Portal | ${settings.siteName || 'Dhanexa Technologies'}`
    : options.isEmployeeRoute
    ? `Employee Portal | ${settings.siteName || 'Dhanexa Technologies'}`
    : metaTitle;

  const description = seo.description;
  const ogTitle = seo.ogTitle || metaTitle;
  const ogDescription = seo.ogDescription || description;
  const ogImage = seo.ogImage || sanitizeSeoUrl(settings.logoUrl, SEO_LIMITS.ogImageMax);
  const ogSiteName = seo.ogSiteName || settings.siteName || 'Dhanexa Technologies';
  const ogType = seo.ogType || 'website';
  const ogUrl = seo.ogUrl || currentUrl;
  const canonicalUrl = seo.canonicalUrl || ogUrl || currentUrl;

  const twitterCard = seo.twitterCard || 'summary_large_image';
  const twitterTitle = seo.twitterTitle || ogTitle;
  const twitterDescription = seo.twitterDescription || ogDescription;
  const twitterImage = seo.twitterImage || ogImage;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: ogSiteName,
    description,
    url: canonicalUrl || undefined,
    logo: ogImage || undefined,
    email: settings.email || undefined,
    telephone: settings.primaryPhone || undefined,
    address: settings.address
      ? {
          '@type': 'PostalAddress',
          streetAddress: settings.address,
          addressLocality: 'Bhubaneswar',
          addressRegion: 'Odisha',
          addressCountry: 'IN',
        }
      : undefined,
  };

  return {
    documentTitle,
    metaTitle,
    description,
    keywords: seo.keywords,
    ogType,
    ogTitle,
    ogDescription,
    ogImage,
    ogSiteName,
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
  ];
  if (tags.keywords) {
    lines.push(`<meta name="keywords" content="${escapeHtmlAttr(tags.keywords)}" />`);
  }
  lines.push(
    `<meta property="og:type" content="${escapeHtmlAttr(tags.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(tags.ogSiteName)}" />`,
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

function upsertJsonLdScript(docRef: Document, payload: Record<string, unknown>): void {
  const scriptId = 'dhanexa-seo-jsonld';
  let script = docRef.getElementById(scriptId) as HTMLScriptElement | null;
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

  upsertMetaTag(docRef, 'property', 'og:type', tags.ogType);
  upsertMetaTag(docRef, 'property', 'og:site_name', tags.ogSiteName);
  upsertMetaTag(docRef, 'property', 'og:title', tags.ogTitle);
  upsertMetaTag(docRef, 'property', 'og:description', tags.ogDescription);
  upsertMetaTag(docRef, 'property', 'og:image', tags.ogImage);
  upsertMetaTag(docRef, 'property', 'og:url', tags.ogUrl);

  upsertMetaTag(docRef, 'name', 'twitter:card', tags.twitterCard);
  upsertMetaTag(docRef, 'name', 'twitter:title', tags.twitterTitle);
  upsertMetaTag(docRef, 'name', 'twitter:description', tags.twitterDescription);
  upsertMetaTag(docRef, 'name', 'twitter:image', tags.twitterImage);

  upsertCanonicalLink(docRef, tags.canonicalUrl);
  upsertJsonLdScript(docRef, tags.jsonLd);
}
