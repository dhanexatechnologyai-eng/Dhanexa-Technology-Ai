import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOME_SEO,
  DEFAULT_OG_IMAGE_URL,
  SEO_LIMITS,
  SITE_URL,
  buildCanonicalUrl,
  buildPublicSiteJsonLd,
  buildSeoHeadSnippet,
  evaluateSeoLengthStatus,
  normalizeCanonicalPath,
  parseSeoKeywords,
  resolveEffectiveSeoTags,
  sanitizeSeoUrl,
  sanitizeSiteSeoConfig,
  toAbsoluteSiteUrl,
} from './seoLogic.ts';
import { FAQ_ITEMS } from '../data/faqData.ts';

test('DEFAULT_HOME_SEO title and description stay within strict search snippet limits', () => {
  assert.ok(DEFAULT_HOME_SEO.title.length <= 60, `Title too long: ${DEFAULT_HOME_SEO.title.length}`);
  assert.ok(DEFAULT_HOME_SEO.title.length >= 30, `Title too short: ${DEFAULT_HOME_SEO.title.length}`);
  assert.ok(
    DEFAULT_HOME_SEO.description.length <= 160,
    `Description too long: ${DEFAULT_HOME_SEO.description.length}`
  );
  assert.ok(
    DEFAULT_HOME_SEO.description.length >= 120,
    `Description too short: ${DEFAULT_HOME_SEO.description.length}`
  );
});

test('sanitizeSeoUrl accepts https, http, and root-relative paths and rejects unsafe schemes', () => {
  assert.equal(
    sanitizeSeoUrl('https://dhanexatechnologies.site/og.png', 500),
    'https://dhanexatechnologies.site/og.png'
  );
  assert.equal(sanitizeSeoUrl('/assets/aistudio/logo.jpeg', 500), '/assets/aistudio/logo.jpeg');
  assert.equal(sanitizeSeoUrl('javascript:alert(1)', 500), '');
  assert.equal(sanitizeSeoUrl('data:text/html,<script>x</script>', 500), '');
  assert.equal(sanitizeSeoUrl('//evil.example/og.png', 500), '');
});

test('normalizeCanonicalPath, toAbsoluteSiteUrl, and buildCanonicalUrl avoid duplicate trailing slashes', () => {
  assert.equal(normalizeCanonicalPath('/'), '/');
  assert.equal(normalizeCanonicalPath('/index.html'), '/');
  assert.equal(normalizeCanonicalPath('/admin/'), '/admin');
  assert.equal(normalizeCanonicalPath('/services/?ref=1#top'), '/services');

  assert.equal(buildCanonicalUrl('/'), `${SITE_URL}/`);
  assert.equal(buildCanonicalUrl('/admin/'), `${SITE_URL}/admin`);
  assert.equal(
    toAbsoluteSiteUrl('/assets/aistudio/logo.jpeg'),
    `${SITE_URL}/assets/aistudio/logo.jpeg`
  );
  assert.equal(
    toAbsoluteSiteUrl('https://cdn.example.com/og.png'),
    'https://cdn.example.com/og.png'
  );
});

test('sanitizeSiteSeoConfig enforces bounds, normalizes whitespace, and validates enums', () => {
  const clean = sanitizeSiteSeoConfig(
    {
      title: '   Dhanexa   Technologies   |   AI   ',
      description: 'x'.repeat(500),
      ogType: 'invalid_type' as never,
      twitterCard: 'invalid_card' as never,
      ogImage: 'javascript:void(0)',
      canonicalUrl: 'https://dhanexatechnologies.site/',
    },
    'Dhanexa Technologies'
  );

  assert.equal(clean.title, 'Dhanexa Technologies | AI');
  assert.equal(clean.description.length, SEO_LIMITS.descriptionMax);
  assert.equal(clean.ogType, 'website');
  assert.equal(clean.twitterCard, 'summary_large_image');
  assert.equal(clean.ogImage, '');
  assert.equal(clean.ogSiteName, 'Dhanexa Technologies');
  assert.equal(clean.canonicalUrl, 'https://dhanexatechnologies.site/');
});

test('evaluateSeoLengthStatus returns accurate length states for search snippets', () => {
  assert.equal(evaluateSeoLengthStatus('', 30, 60, 160).state, 'empty');
  assert.equal(evaluateSeoLengthStatus('Too short', 30, 60, 160).state, 'short');
  assert.equal(evaluateSeoLengthStatus(DEFAULT_HOME_SEO.title, 30, 60, 160).state, 'optimal');
  assert.equal(evaluateSeoLengthStatus('a'.repeat(85), 30, 60, 160).state, 'long');
  assert.equal(evaluateSeoLengthStatus('a'.repeat(180), 30, 60, 160).state, 'over');
});

test('resolveEffectiveSeoTags produces indexable absolute tags for public home and noindex for private/404 routes', () => {
  const resolvedPublic = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '/assets/aistudio/logo.jpeg',
      email: 'info@dhanexatechnologies.site',
      primaryPhone: '+91 82801 16812',
      address: '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha – 751024',
      socialLinks: { linkedin: 'https://linkedin.com' },
      seo: {
        title: 'Dhanexa Technologies | Software, AI & Digital Solutions from Odisha',
        description:
          'College ERP Attendance System, ShristiAI Odia AI Copilot, Custom Software, and Digital Solutions headquarter at O-Hub, Bhubaneswar.',
        keywords: '',
        ogTitle: '',
        ogDescription: '',
        ogImage: '/assets/aistudio/logo.jpeg',
        ogSiteName: 'Dhanexa Technologies',
        ogType: 'website',
        twitterCard: 'summary_large_image',
      },
    },
    { path: '/', faqItems: FAQ_ITEMS }
  );

  assert.equal(resolvedPublic.documentTitle, DEFAULT_HOME_SEO.title);
  assert.equal(resolvedPublic.description, DEFAULT_HOME_SEO.description);
  assert.equal(resolvedPublic.robots, 'index, follow');
  assert.equal(resolvedPublic.ogLocale, 'en_IN');
  assert.equal(resolvedPublic.ogImage, `${SITE_URL}/assets/aistudio/logo.jpeg`);
  assert.equal(resolvedPublic.twitterImage, `${SITE_URL}/assets/aistudio/logo.jpeg`);
  assert.equal(resolvedPublic.canonicalUrl, `${SITE_URL}/`);
  assert.equal(resolvedPublic.ogUrl, `${SITE_URL}/`);
  assert.ok(resolvedPublic.jsonLd);

  const resolvedAdmin = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '/assets/aistudio/logo.jpeg',
      email: '',
      primaryPhone: '',
      address: '',
      seo: { title: 'Custom Title', description: 'Desc', keywords: '' },
    },
    { isAdminRoute: true }
  );
  assert.equal(resolvedAdmin.documentTitle, 'Admin Portal | Dhanexa Technologies');
  assert.equal(resolvedAdmin.robots, 'noindex, nofollow');
  assert.equal(resolvedAdmin.jsonLd, null);

  const resolvedEmployee = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '',
      email: '',
      primaryPhone: '',
      address: '',
      seo: { title: 'Custom Title', description: 'Desc', keywords: '' },
    },
    { isEmployeeRoute: true }
  );
  assert.equal(resolvedEmployee.documentTitle, 'Employee Portal | Dhanexa Technologies');
  assert.equal(resolvedEmployee.robots, 'noindex, nofollow');
  assert.equal(resolvedEmployee.ogImage, DEFAULT_OG_IMAGE_URL);
  assert.equal(resolvedEmployee.jsonLd, null);

  const resolved404 = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '',
      email: '',
      primaryPhone: '',
      address: '',
      seo: { title: 'Custom Title', description: 'Desc', keywords: '' },
    },
    { isNotFoundRoute: true, path: '/missing-page' }
  );
  assert.equal(resolved404.documentTitle, 'Page Not Found | Dhanexa Technologies');
  assert.equal(resolved404.robots, 'noindex, nofollow');
  assert.equal(resolved404.canonicalUrl, '');
  assert.equal(resolved404.ogUrl, '');
  assert.equal(resolved404.jsonLd, null);
});

test('buildPublicSiteJsonLd generates valid Schema.org @graph with Organization+LocalBusiness, WebSite, SoftwareApplication, and FAQPage', () => {
  const payload = buildPublicSiteJsonLd(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '/assets/aistudio/WhatsApp_Image_2026-11-03_at_13.42.32_0f576b48.jpeg',
      email: 'info@dhanexatechnologies.site',
      primaryPhone: '+91 82801 16812',
      address: '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha – 751024',
      socialLinks: { linkedin: 'https://linkedin.com' },
    },
    FAQ_ITEMS
  );

  assert.equal(payload['@context'], 'https://schema.org');
  const graph = payload['@graph'] as Array<Record<string, unknown>>;
  assert.equal(graph.length, 4);
  assert.deepEqual(graph[0]['@type'], ['Organization', 'LocalBusiness']);
  assert.equal(graph[0]['sameAs'], undefined);
  assert.equal(
    (graph[0]['address'] as Record<string, unknown>)['streetAddress'],
    '3rd Floor, O-HUB, Chandaka Industrial Estate, SEZ, Patia'
  );
  assert.ok(graph[0]['geo']);
  assert.ok(graph[0]['contactPoint']);
  const offerCatalog = graph[0]['hasOfferCatalog'] as {
    itemListElement: Array<{ itemOffered: Record<string, unknown> }>;
  };
  assert.equal(offerCatalog.itemListElement.length, 5);
  assert.deepEqual(offerCatalog.itemListElement[0].itemOffered['provider'], {
    '@id': `${SITE_URL}/#organization`,
  });
  assert.equal(graph[1]['@type'], 'WebSite');
  assert.equal(graph[2]['@type'], 'SoftwareApplication');
  assert.equal(graph[2]['name'], 'ShristiAI');
  assert.ok(graph[2]['offers']);
  assert.equal(graph[3]['@type'], 'FAQPage');
  assert.equal((graph[3]['mainEntity'] as unknown[]).length, FAQ_ITEMS.length);
});

test('parseSeoKeywords and buildSeoHeadSnippet produce clean escaped tags', () => {
  assert.deepEqual(parseSeoKeywords('ShristiAI, College ERP , , Odisha AI'), [
    'ShristiAI',
    'College ERP',
    'Odisha AI',
  ]);

  const tags = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa "Tech"',
      logoUrl: '/logo.png',
      email: '',
      primaryPhone: '',
      address: '',
      seo: {
        title: 'Dhanexa <AI> & ERP',
        description: 'Smart campus automation.',
        keywords: 'ERP, AI',
        ogTitle: 'Dhanexa OG',
        ogDescription: 'OG Desc',
        ogImage: 'https://dhanexatechnologies.site/og.png',
        ogType: 'website',
        twitterCard: 'summary_large_image',
      },
    },
    { path: '/' }
  );

  const snippet = buildSeoHeadSnippet(tags);
  assert.match(snippet, /<title>Dhanexa &lt;AI&gt; &amp; ERP<\/title>/);
  assert.match(snippet, /name="robots" content="index, follow"/);
  assert.match(snippet, /property="og:locale" content="en_IN"/);
  assert.match(snippet, /property="og:title" content="Dhanexa OG"/);
  assert.match(snippet, /property="og:image" content="https:\/\/dhanexatechnologies\.site\/og\.png"/);
  assert.match(snippet, /name="twitter:card" content="summary_large_image"/);
  assert.match(snippet, /rel="canonical" href="https:\/\/dhanexatechnologies\.site\/"/);
});
