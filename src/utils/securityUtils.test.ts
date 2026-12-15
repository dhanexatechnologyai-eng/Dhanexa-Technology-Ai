import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createLoginAttemptGuard,
  createSlidingWindowRateLimiter,
  hasDangerousFileExtension,
  inspectFileMagicBytes,
  isBlockedDevPath,
  sanitizeCsvCell,
  sanitizeUploadFileName,
  toSafeHttpUrl,
  toSafeMediaUrl,
  validateUploadMetadataAndBytes,
} from './securityUtils.ts';

describe('securityUtils', () => {
  describe('toSafeHttpUrl', () => {
    it('allows valid http and https URLs', () => {
      assert.equal(
        toSafeHttpUrl('https://dhanexatechnologies.site/docs/payslip.pdf'),
        'https://dhanexatechnologies.site/docs/payslip.pdf'
      );
      assert.equal(toSafeHttpUrl('http://example.com/a?b=1'), 'http://example.com/a?b=1');
    });

    it('blocks javascript:, data:, vbscript:, file:, and control-char URLs', () => {
      assert.equal(toSafeHttpUrl('javascript:alert(1)'), null);
      assert.equal(toSafeHttpUrl('JAVASCRIPT:alert(document.cookie)'), null);
      assert.equal(toSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
      assert.equal(toSafeHttpUrl('vbscript:msgbox(1)'), null);
      assert.equal(toSafeHttpUrl('file:///etc/passwd'), null);
      assert.equal(toSafeHttpUrl('https://example.com/\nfoo'), null);
      assert.equal(toSafeHttpUrl(''), null);
      assert.equal(toSafeHttpUrl(undefined), null);
    });
  });

  describe('toSafeMediaUrl', () => {
    it('allows https URLs and strict root-relative paths while blocking protocol-relative or data/js URLs', () => {
      assert.equal(toSafeMediaUrl('/assets/logo.png'), '/assets/logo.png');
      assert.equal(toSafeMediaUrl('/api/media/cms/case_1'), '/api/media/cms/case_1');
      assert.equal(toSafeMediaUrl('https://cdn.example.com/banner.webp'), 'https://cdn.example.com/banner.webp');
      assert.equal(toSafeMediaUrl('//evil.example.com/x.png'), null);
      assert.equal(toSafeMediaUrl('/../.env'), null);
      assert.equal(toSafeMediaUrl('data:image/svg+xml,<svg/>'), null);
      assert.equal(toSafeMediaUrl('javascript:alert(1)'), null);
    });
  });

  describe('sanitizeCsvCell', () => {
    it('escapes formula injection prefixes and RFC-4180 quotes', () => {
      assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
      assert.equal(sanitizeCsvCell('  +1+2'), `"'  +1+2"`);
      assert.equal(sanitizeCsvCell('-SUM(A1:A2)'), `"'-SUM(A1:A2)"`);
      assert.equal(sanitizeCsvCell('@HYPERLINK("http://x")'), `"'@HYPERLINK(""http://x"")"`);
      assert.equal(sanitizeCsvCell('\t=1+1'), `"'\t=1+1"`);
      assert.equal(sanitizeCsvCell('Normal "Org"\nLine2'), `"Normal ""Org"" Line2"`);
    });
  });

  describe('file upload validation & magic-byte inspection', () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const svgBytes = new TextEncoder().encode('<svg onload="alert(1)"></svg>');

    it('detects PNG, JPEG, and PDF signatures and rejects SVG/script payloads', () => {
      assert.equal(inspectFileMagicBytes(pngBytes), 'image/png');
      assert.equal(inspectFileMagicBytes(jpegBytes), 'image/jpeg');
      assert.equal(inspectFileMagicBytes(pdfBytes), 'application/pdf');
      assert.equal(inspectFileMagicBytes(svgBytes), 'unknown');
    });

    it('blocks dangerous extensions and SVG files even if renamed', () => {
      assert.equal(hasDangerousFileExtension('logo.svg'), true);
      assert.equal(hasDangerousFileExtension('payload.html'), true);
      assert.equal(hasDangerousFileExtension('photo.png'), false);

      const svgRes = validateUploadMetadataAndBytes({
        fileName: 'logo.svg',
        declaredMime: 'image/svg+xml',
        sizeBytes: svgBytes.length,
        headerBytes: svgBytes,
        allowPdf: false,
      });
      assert.equal(svgRes.valid, false);

      const spoofedSvgAsPng = validateUploadMetadataAndBytes({
        fileName: 'logo.png',
        declaredMime: 'image/png',
        sizeBytes: svgBytes.length,
        headerBytes: svgBytes,
        allowPdf: false,
      });
      assert.equal(spoofedSvgAsPng.valid, false);
    });

    it('accepts genuine PNG/PDF when allowed and blocks PDF on image-only slots', () => {
      const okPng = validateUploadMetadataAndBytes({
        fileName: '../../my logo (1).png',
        declaredMime: 'image/png',
        sizeBytes: 2048,
        headerBytes: pngBytes,
        allowPdf: false,
      });
      assert.equal(okPng.valid, true);
      assert.equal(okPng.detectedMime, 'image/png');
      assert.equal(okPng.safeName, 'my_logo__1_.png');

      const blockedPdf = validateUploadMetadataAndBytes({
        fileName: 'doc.pdf',
        declaredMime: 'application/pdf',
        sizeBytes: 4096,
        headerBytes: pdfBytes,
        allowPdf: false,
      });
      assert.equal(blockedPdf.valid, false);

      const allowedPdf = validateUploadMetadataAndBytes({
        fileName: 'offer-letter.pdf',
        declaredMime: 'application/pdf',
        sizeBytes: 4096,
        headerBytes: pdfBytes,
        allowPdf: true,
      });
      assert.equal(allowedPdf.valid, true);
      assert.equal(allowedPdf.detectedMime, 'application/pdf');
    });

    it('rejects oversized files and sanitizes traversal names', () => {
      const tooBig = validateUploadMetadataAndBytes({
        fileName: 'huge.jpg',
        declaredMime: 'image/jpeg',
        sizeBytes: 6 * 1024 * 1024,
        headerBytes: jpegBytes,
      });
      assert.equal(tooBig.valid, false);
      assert.equal(sanitizeUploadFileName('..\\..\\evil/name..png'), 'name.png');
    });
  });

  describe('isBlockedDevPath', () => {
    it('blocks sensitive workspace files and traversal paths', () => {
      assert.equal(isBlockedDevPath('/.env'), true);
      assert.equal(isBlockedDevPath('/.env.local'), true);
      assert.equal(isBlockedDevPath('/.restore/Restore00/created_files.txt'), true);
      assert.equal(isBlockedDevPath('/firestore.rules'), true);
      assert.equal(isBlockedDevPath('/storage.rules'), true);
      assert.equal(isBlockedDevPath('/firebase-blueprint.json'), true);
      assert.equal(isBlockedDevPath('/server.ts'), true);
      assert.equal(isBlockedDevPath('/src/../../.env'), true);
      assert.equal(isBlockedDevPath('/%2e%2e/.env'), true);
    });

    it('allows normal public routes and assets', () => {
      assert.equal(isBlockedDevPath('/'), false);
      assert.equal(isBlockedDevPath('/admin'), false);
      assert.equal(isBlockedDevPath('/employee'), false);
      assert.equal(isBlockedDevPath('/robots.txt'), false);
      assert.equal(isBlockedDevPath('/sitemap.xml'), false);
      assert.equal(isBlockedDevPath('/firebase-applet-config.json'), false);
    });
  });

  describe('createSlidingWindowRateLimiter', () => {
    it('enforces max requests per window and recovers after window expiry', () => {
      const limiter = createSlidingWindowRateLimiter({ windowMs: 10000, maxRequests: 2 });
      assert.equal(limiter.check('1.2.3.4', 1000).allowed, true);
      assert.equal(limiter.check('1.2.3.4', 2000).allowed, true);
      const blocked = limiter.check('1.2.3.4', 3000);
      assert.equal(blocked.allowed, false);
      assert.ok(blocked.retryAfterSeconds >= 1);
      // Different IP still allowed
      assert.equal(limiter.check('5.6.7.8', 3000).allowed, true);
      // Original IP recovers after window passes
      assert.equal(limiter.check('1.2.3.4', 12000).allowed, true);
    });
  });

  describe('createLoginAttemptGuard', () => {
    it('locks account temporarily after N consecutive failures and resets on success', () => {
      const guard = createLoginAttemptGuard({ maxFailures: 3, lockDurationMs: 60_000 });
      assert.equal(guard.assertCanAttempt('User@Example.com', 1000).allowed, true);
      assert.equal(guard.recordFailure('user@example.com', 1000).locked, false);
      assert.equal(guard.recordFailure('user@example.com', 2000).locked, false);
      const lock = guard.recordFailure('user@example.com', 3000);
      assert.equal(lock.locked, true);
      assert.equal(guard.assertCanAttempt('user@example.com', 10_000).allowed, false);
      // After lockout window expires
      assert.equal(guard.assertCanAttempt('user@example.com', 70_000).allowed, true);
      guard.recordSuccess('user@example.com');
      assert.equal(guard.assertCanAttempt('user@example.com', 71_000).allowed, true);
    });

    it('persists lockout state across guard instances when storageKey and window.localStorage are available', () => {
      const store = new Map<string, string>();
      const prevWindow = (globalThis as { window?: unknown }).window;
      (globalThis as { window?: unknown }).window = {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      };
      try {
        const g1 = createLoginAttemptGuard({
          maxFailures: 2,
          lockDurationMs: 60_000,
          storageKey: 'test_lockout_key',
        });
        g1.recordFailure('admin@dhanexa.site', 1000);
        g1.recordFailure('admin@dhanexa.site', 2000);

        const g2 = createLoginAttemptGuard({
          maxFailures: 2,
          lockDurationMs: 60_000,
          storageKey: 'test_lockout_key',
        });
        assert.equal(g2.assertCanAttempt('admin@dhanexa.site', 5000).allowed, false);
        g2.recordSuccess('admin@dhanexa.site');
        assert.equal(store.has('test_lockout_key'), false);
      } finally {
        if (prevWindow === undefined) {
          delete (globalThis as { window?: unknown }).window;
        } else {
          (globalThis as { window?: unknown }).window = prevWindow;
        }
      }
    });
  });
});
