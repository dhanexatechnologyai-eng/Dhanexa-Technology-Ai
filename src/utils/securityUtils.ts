/**
 * Core application security helpers:
 * - Safe URL validation (blocks javascript:, data:, vbscript:, file: schemes)
 * - File upload MIME, size, filename, and magic-byte header validation
 * - In-memory sliding-window rate limiter (server-side API throttling)
 * - Client-side failed login attempt throttle / progressive lockout guard
 * - Sensitive dev-root path blocker
 */

export const SAFE_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const SAFE_DOCUMENT_MIMES = [
  ...SAFE_IMAGE_MIMES,
  'application/pdf',
] as const;

export const MAX_SAFE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export type DetectedFileSignature =
  | 'image/jpeg'
  | 'image/png'
  | 'image/gif'
  | 'image/webp'
  | 'application/pdf'
  | 'unknown';

/**
 * Validates that a dynamic URL uses strictly http: or https: before rendering in href/src.
 * Returns normalized URL string or null when unsafe/malformed.
 */
export function toSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  // Reject control characters or whitespace tricks before protocol
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates URLs rendered into media <img> elements, allowing safe http/https URLs
 * or strict root-relative app asset/API paths (blocking protocol-relative //, .., data:, javascript:).
 */
export function toSafeMediaUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) return null;
    return trimmed;
  }
  return toSafeHttpUrl(trimmed);
}

/**
 * Escapes CSV cell values per RFC 4180 and neutralizes spreadsheet formula injection
 * (=, +, -, @, tab, CR) even when preceded by leading whitespace.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const trimmedLeading = raw.replace(/^[\t\r\n\f\v ]+/, '');
  const safe = /^([=+\-@]|[\t\r])/.test(trimmedLeading) || /^[\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Sanitizes an uploaded filename to safe characters, preventing path traversal and script extensions.
 */
export function sanitizeUploadFileName(rawName: string): string {
  const base = String(rawName || 'file')
    .replace(/^.*[\\/]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(0, 120);
  return base || 'upload.bin';
}

/**
 * Checks whether a filename carries a dangerous executable/script extension (e.g. .svg, .html, .js).
 */
export function hasDangerousFileExtension(fileName: string): boolean {
  const lower = String(fileName || '').trim().toLowerCase();
  return /\.(svg|svgz|html?|xhtml|js|mjs|cjs|jsx|ts|tsx|php|jsp|asp|aspx|exe|bat|cmd|sh|ps1|msi|dll|scr)$/i.test(
    lower
  );
}

/**
 * Inspects leading magic bytes of a file buffer to confirm real binary file type
 * independent of client-declared MIME type or filename extension.
 */
export function inspectFileMagicBytes(bytes: Uint8Array): DetectedFileSignature {
  if (!bytes || bytes.length < 4) return 'unknown';

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: "GIF87a" or "GIF89a"
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }

  // WebP: "RIFF" + 4 bytes + "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: "%PDF-"
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return 'unknown';
}

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
  detectedMime?: DetectedFileSignature;
  safeName?: string;
}

/**
 * Pure validation helper for upload bytes + metadata (unit-testable without browser File API).
 */
export function validateUploadMetadataAndBytes(params: {
  fileName: string;
  declaredMime: string;
  sizeBytes: number;
  headerBytes: Uint8Array;
  allowPdf?: boolean;
  maxBytes?: number;
}): UploadValidationResult {
  const maxBytes = params.maxBytes ?? MAX_SAFE_UPLOAD_BYTES;
  const allowedList: readonly string[] = params.allowPdf ? SAFE_DOCUMENT_MIMES : SAFE_IMAGE_MIMES;

  if (!params.sizeBytes || params.sizeBytes <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  if (params.sizeBytes > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { valid: false, error: `File exceeds the maximum allowed size of ${maxMb} MB.` };
  }
  if (hasDangerousFileExtension(params.fileName)) {
    return {
      valid: false,
      error: 'Executable, HTML, script, or SVG files are blocked for security.',
    };
  }

  const normalizedMime = String(params.declaredMime || '').trim().toLowerCase();
  const effectiveDeclared = normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime;
  if (effectiveDeclared && !allowedList.includes(effectiveDeclared)) {
    return {
      valid: false,
      error: params.allowPdf
        ? 'Only JPEG, PNG, WebP, GIF images and PDF documents are allowed.'
        : 'Only JPEG, PNG, WebP, or GIF raster images are allowed (SVG is blocked).',
    };
  }

  const detected = inspectFileMagicBytes(params.headerBytes);
  if (detected === 'unknown' || !allowedList.includes(detected)) {
    return {
      valid: false,
      error: 'File content signature does not match an allowed image or PDF format.',
    };
  }

  if (effectiveDeclared && effectiveDeclared !== detected) {
    return {
      valid: false,
      error: `File content (${detected}) does not match declared file type (${effectiveDeclared}).`,
    };
  }

  return {
    valid: true,
    detectedMime: detected,
    safeName: sanitizeUploadFileName(params.fileName),
  };
}

/**
 * Browser File wrapper that reads the first 16 bytes and validates MIME, size, extension, and magic bytes.
 */
export async function assertValidUploadFile(
  file: File,
  options: { allowPdf?: boolean; maxBytes?: number } = {}
): Promise<{ safeName: string; verifiedMime: DetectedFileSignature }> {
  const slice = file.slice(0, 16);
  const buffer = await slice.arrayBuffer();
  const headerBytes = new Uint8Array(buffer);
  const res = validateUploadMetadataAndBytes({
    fileName: file.name,
    declaredMime: file.type,
    sizeBytes: file.size,
    headerBytes,
    allowPdf: options.allowPdf,
    maxBytes: options.maxBytes,
  });
  if (!res.valid || !res.detectedMime || !res.safeName) {
    throw new Error(res.error || 'Invalid upload file.');
  }
  return { safeName: res.safeName, verifiedMime: res.detectedMime };
}

/**
 * Blocks sensitive workspace files/directories from being served over HTTP in dev mode.
 */
export function isBlockedDevPath(pathname: string): boolean {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const normalized = decoded.replace(/\\/g, '/').toLowerCase();
  if (normalized.includes('..')) return true;

  const blockedPrefixes = [
    '/.env',
    '/.restore',
    '/.snapshots',
    '/.git',
    '/.aistudio',
    '/firestore.rules',
    '/storage.rules',
    '/security_spec.md',
    '/firebase-blueprint.json',
    '/server.ts',
    '/package.json',
    '/bun.lock',
  ];

  return blockedPrefixes.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`) || normalized.startsWith(`${prefix}.`)
  );
}

/**
 * Pure in-memory sliding-window rate limiter with bounded bucket eviction.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createSlidingWindowRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxBuckets?: number;
}) {
  const { windowMs, maxRequests, maxBuckets = 2000 } = options;
  const buckets = new Map<string, number[]>();

  return {
    check(key: string, nowMs = Date.now()): RateLimitResult {
      const safeKey = String(key || 'anonymous').slice(0, 128);
      const cutoff = nowMs - windowMs;
      const existing = buckets.get(safeKey) || [];
      const recent = existing.filter((ts) => ts > cutoff);

      if (recent.length >= maxRequests) {
        const oldest = recent[0];
        const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
        buckets.set(safeKey, recent);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      recent.push(nowMs);
      buckets.set(safeKey, recent);

      // Evict stale entries if map grows too large
      if (buckets.size > maxBuckets) {
        for (const [k, list] of buckets.entries()) {
          const pruned = list.filter((ts) => ts > cutoff);
          if (pruned.length === 0) buckets.delete(k);
          else buckets.set(k, pruned);
        }
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - recent.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

/**
 * Client-side progressive login attempt throttle (complements Firebase Auth's server-side throttling).
 */
export function createLoginAttemptGuard(options: {
  maxFailures?: number;
  lockDurationMs?: number;
  storageKey?: string;
} = {}) {
  const maxFailures = options.maxFailures ?? 5;
  const lockDurationMs = options.lockDurationMs ?? 5 * 60 * 1000;
  const storageKey = options.storageKey;
  const state = new Map<string, { failures: number; lockedUntilMs: number }>();

  const normalizeKey = (email: string) => email.trim().toLowerCase() || 'unknown';

  const loadPersistedMap = (): Record<string, { failures: number; lockedUntilMs: number }> => {
    if (!storageKey || typeof window === 'undefined' || !window.localStorage) return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return parsed as Record<string, { failures: number; lockedUntilMs: number }>;
    } catch {
      return {};
    }
  };

  const savePersistedMap = (data: Record<string, { failures: number; lockedUntilMs: number }>) => {
    if (!storageKey || typeof window === 'undefined' || !window.localStorage) return;
    try {
      const keys = Object.keys(data);
      if (keys.length === 0) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(data));
      }
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  };

  const getEntry = (key: string) => {
    const mem = state.get(key);
    if (mem) return mem;
    const persisted = loadPersistedMap()[key];
    if (persisted && typeof persisted.failures === 'number' && typeof persisted.lockedUntilMs === 'number') {
      state.set(key, persisted);
      return persisted;
    }
    return undefined;
  };

  const setEntry = (key: string, entry: { failures: number; lockedUntilMs: number }) => {
    state.set(key, entry);
    if (storageKey) {
      const map = loadPersistedMap();
      map[key] = entry;
      savePersistedMap(map);
    }
  };

  const deleteEntry = (key: string) => {
    state.delete(key);
    if (storageKey) {
      const map = loadPersistedMap();
      if (key in map) {
        delete map[key];
        savePersistedMap(map);
      }
    }
  };

  return {
    assertCanAttempt(email: string, nowMs = Date.now()): { allowed: boolean; waitSeconds: number } {
      const key = normalizeKey(email);
      const entry = getEntry(key);
      if (!entry) return { allowed: true, waitSeconds: 0 };
      if (entry.lockedUntilMs > nowMs) {
        return {
          allowed: false,
          waitSeconds: Math.ceil((entry.lockedUntilMs - nowMs) / 1000),
        };
      }
      if (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= nowMs) {
        deleteEntry(key);
      }
      return { allowed: true, waitSeconds: 0 };
    },
    recordFailure(email: string, nowMs = Date.now()): { locked: boolean; waitSeconds: number } {
      const key = normalizeKey(email);
      const existing = getEntry(key);
      const current =
        existing && (existing.lockedUntilMs === 0 || existing.lockedUntilMs > nowMs)
          ? existing
          : { failures: 0, lockedUntilMs: 0 };
      const failures = current.failures + 1;
      if (failures >= maxFailures) {
        const lockedUntilMs = nowMs + lockDurationMs;
        setEntry(key, { failures, lockedUntilMs });
        return { locked: true, waitSeconds: Math.ceil(lockDurationMs / 1000) };
      }
      setEntry(key, { failures, lockedUntilMs: 0 });
      return { locked: false, waitSeconds: 0 };
    },
    recordSuccess(email: string) {
      deleteEntry(normalizeKey(email));
    },
  };
}
