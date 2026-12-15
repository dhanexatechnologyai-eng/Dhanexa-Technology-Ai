import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEO_LIMITS,
  buildSeoHeadSnippet,
  evaluateSeoLengthStatus,
  parseSeoKeywords,
  resolveEffectiveSeoTags,
  sanitizeSeoUrl,
  sanitizeSiteSeoConfig,
} from './seoLogic.ts';

test('sanitizeSeoUrl accepts https, http, and root-relative paths and rejects unsafe schemes', () => {
  assert.equal(sanitizeSeoUrl('https://dhanexatechnologies.site/og.png', 500), 'https://dhanexatechnologies.site/og.png');
  assert.equal(sanitizeSeoUrl('/assets/aistudio/logo.jpeg', 500), '/assets/aistudio/logo.jpeg');
  assert.equal(sanitizeSeoUrl('javascript:alert(1)', 500), '');
  assert.equal(sanitizeSeoUrl('data:text/html,<script>x</script>', 500), '');
  assert.equal(sanitizeSeoUrl('//evil.example/og.png', 500), '');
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
  assert.equal(
    evaluateSeoLengthStatus('Dhanexa Technologies | Odisha AI & College ERP', 30, 60, 160).state,
    'optimal'
  );
  assert.equal(evaluateSeoLengthStatus('a'.repeat(85), 30, 60, 160).state, 'long');
  assert.equal(evaluateSeoLengthStatus('a'.repeat(180), 30, 60, 160).state, 'over');
});

test('resolveEffectiveSeoTags cascades fallbacks across Meta, OpenGraph, Twitter, and route titles', () => {
  const resolvedPublic = resolveEffectiveSeoTags(
    {
      siteName: 'Dhanexa Technologies',
      logoUrl: '/assets/aistudio/logo.jpeg',
      email: 'info@dhanexatechnologies.site',
      primaryPhone: '+91 82801 16812',
      address: 'O-Hub, Patia, Bhubaneswar',
      seo: {
        title: 'Dhanexa Technologies | AI & ERP',
        description: 'Automated College ERP and ShristiAI multilingual intelligence from Odisha.',
        keywords: 'Dhanexa, ShristiAI, College ERP',
        ogTitle: 'Share Dhanexa & ShristiAI',
        ogDescription: '',
        ogImage: '',
        ogSiteName: 'Dhanexa Technologies',
        ogType: 'website',
        twitterCard: 'summary_large_image',
      },
    },
    { currentUrl: 'https://dhanexatechnologies.site/' }
  );

  assert.equal(resolvedPublic.documentTitle, 'Dhanexa Technologies | AI & ERP');
  assert.equal(resolvedPublic.ogTitle, 'Share Dhanexa & ShristiAI');
  assert.equal(
    resolvedPublic.ogDescription,
    'Automated College ERP and ShristiAI multilingual intelligence from Odisha.'
  );
  assert.equal(resolvedPublic.ogImage, '/assets/aistudio/logo.jpeg');
  assert.equal(resolvedPublic.ogUrl, 'https://dhanexatechnologies.site/');
  assert.equal(resolvedPublic.twitterTitle, 'Share Dhanexa & ShristiAI');
  assert.equal(resolvedPublic.twitterImage, '/assets/aistudio/logo.jpeg');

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
  assert.equal(resolvedAdmin.metaTitle, 'Custom Title');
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
    { currentUrl: 'https://dhanexatechnologies.site/' }
  );

  const snippet = buildSeoHeadSnippet(tags);
  assert.match(snippet, /<title>Dhanexa &lt;AI&gt; &amp; ERP<\/title>/);
  assert.match(snippet, /property="og:title" content="Dhanexa OG"/);
  assert.match(snippet, /property="og:image" content="https:\/\/dhanexatechnologies\.site\/og\.png"/);
  assert.match(snippet, /name="twitter:card" content="summary_large_image"/);
  assert.match(snippet, /rel="canonical" href="https:\/\/dhanexatechnologies\.site\/"/);
});
