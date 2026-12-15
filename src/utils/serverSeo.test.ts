import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyServerHtmlRoute,
  computeCanonicalRedirectUrl,
  transformHtmlForRoute,
} from './serverSeo.ts';

test('classifyServerHtmlRoute distinguishes home, private portals, static/api, and unknown 404 HTML routes', () => {
  assert.equal(classifyServerHtmlRoute('/'), 'home');
  assert.equal(classifyServerHtmlRoute('/index.html'), 'home');
  assert.equal(classifyServerHtmlRoute('/admin'), 'admin');
  assert.equal(classifyServerHtmlRoute('/admin/hr?tab=employees'), 'admin');
  assert.equal(classifyServerHtmlRoute('/employee'), 'employee');
  assert.equal(classifyServerHtmlRoute('/employee/attendance'), 'employee');
  assert.equal(classifyServerHtmlRoute('/login'), 'private_not_found');
  assert.equal(classifyServerHtmlRoute('/profile'), 'private_not_found');
  assert.equal(classifyServerHtmlRoute('/about'), 'not_found');
  assert.equal(classifyServerHtmlRoute('/services'), 'not_found');
  assert.equal(classifyServerHtmlRoute('/contact'), 'not_found');
  assert.equal(classifyServerHtmlRoute('/api/health'), 'static_or_api');
  assert.equal(classifyServerHtmlRoute('/assets/main.js'), 'static_or_api');
  assert.equal(classifyServerHtmlRoute('/robots.txt'), 'static_or_api');
  assert.equal(classifyServerHtmlRoute('/sitemap.xml'), 'static_or_api');
  assert.equal(classifyServerHtmlRoute('/favicon.ico'), 'static_or_api');
});

test('computeCanonicalRedirectUrl enforces https apex domain in production only and skips localhost/preview hosts', () => {
  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: false,
      hostHeader: 'www.dhanexatechnologies.site',
      forwardedProto: 'http',
      originalUrl: '/',
    }),
    null
  );

  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: true,
      hostHeader: 'localhost:3000',
      forwardedProto: 'http',
      originalUrl: '/',
    }),
    null
  );

  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: true,
      hostHeader: 'ais-pre-demo.asia-northeast1.run.app',
      forwardedProto: 'https',
      originalUrl: '/admin',
    }),
    null
  );

  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: true,
      hostHeader: 'www.dhanexatechnologies.site',
      forwardedProto: 'https',
      originalUrl: '/?utm_source=test',
    }),
    'https://dhanexatechnologies.site/?utm_source=test'
  );

  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: true,
      hostHeader: 'dhanexatechnologies.site',
      forwardedProto: 'http',
      originalUrl: '/',
    }),
    'https://dhanexatechnologies.site/'
  );

  assert.equal(
    computeCanonicalRedirectUrl({
      isProduction: true,
      hostHeader: 'dhanexatechnologies.site',
      forwardedProto: 'https',
      originalUrl: '/',
    }),
    null
  );
});

test('transformHtmlForRoute injects noindex and strips canonical/JSON-LD on portal and 404 routes while preserving home', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');

  assert.equal(transformHtmlForRoute(indexHtml, 'home'), indexHtml);

  const notFoundHtml = transformHtmlForRoute(indexHtml, 'not_found');
  assert.match(notFoundHtml, /<title>Page Not Found \| Dhanexa Technologies<\/title>/);
  assert.match(notFoundHtml, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.doesNotMatch(notFoundHtml, /rel="canonical"/);
  assert.doesNotMatch(notFoundHtml, /dhanexa-seo-jsonld/);

  const adminHtml = transformHtmlForRoute(indexHtml, 'admin');
  assert.match(adminHtml, /<title>Admin Portal \| Dhanexa Technologies<\/title>/);
  assert.match(adminHtml, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.doesNotMatch(adminHtml, /rel="canonical"/);
  assert.doesNotMatch(adminHtml, /dhanexa-seo-jsonld/);
});
