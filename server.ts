import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  createLoginAttemptGuard,
  createSlidingWindowRateLimiter,
  inspectFileMagicBytes,
  isBlockedDevPath,
} from './src/utils/securityUtils.ts';
import {
  hasUnsafeObjectKeys,
  validateLeadSubmissionPayload,
  validatePartnerSubmissionPayload,
} from './src/utils/leadValidation.ts';
import {
  classifyServerHtmlRoute,
  computeCanonicalRedirectUrl,
  transformHtmlForRoute,
} from './src/utils/serverSeo.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
let firebaseConfig: { projectId?: string; firestoreDatabaseId?: string } = {};
try {
  if (fs.existsSync(firebaseConfigPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
  }
} catch (err) {
  console.warn('Warning: failed to load firebase-applet-config.json:', err);
}

const FOUNDER_SUPER_ADMIN_EMAILS = new Set([
  'subhasishdash922@gmail.com',
  'dhanexatechnologyai@gmail.com',
]);

// Lazy-initialize Firebase Admin Auth on first authenticated API call so server startup stays instant
let adminAuthPromise: Promise<import('firebase-admin/auth').Auth> | null = null;
function getAdminAuth(): Promise<import('firebase-admin/auth').Auth> {
  if (!adminAuthPromise) {
    adminAuthPromise = (async () => {
      const [{ getApp, getApps, initializeApp }, { getAuth }] = await Promise.all([
        import('firebase-admin/app'),
        import('firebase-admin/auth'),
      ]);
      const adminApp = getApps().length
        ? getApp()
        : initializeApp(
            firebaseConfig.projectId ? { projectId: firebaseConfig.projectId } : undefined
          );
      return getAuth(adminApp);
    })();
  }
  return adminAuthPromise;
}

function resolveCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('-')) {
    return process.argv[idx + 1];
  }
  const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return prefixed ? prefixed.slice(flag.length + 1) : undefined;
}

function resolveServerPort(): number {
  const cliPort = resolveCliArg('--port');
  if (cliPort) {
    const parsed = parseInt(cliPort, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  const envPort = process.env.PORT;
  const nginxPort = process.env.NGINX_PORT;
  if (envPort && envPort !== nginxPort) {
    const parsed = parseInt(envPort, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  const defaultPort = process.env.DEFAULT_APP_PORT
    ? parseInt(process.env.DEFAULT_APP_PORT, 10)
    : 3000;
  return !Number.isNaN(defaultPort) && defaultPort > 0 ? defaultPort : 3000;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PORT = resolveServerPort();
const HOST = resolveCliArg('--host') || '0.0.0.0';

// Production-only canonical HTTPS & apex domain redirect (dhanexatechnologies.site)
app.use((req, res, next) => {
  const redirectTarget = computeCanonicalRedirectUrl({
    isProduction: process.env.NODE_ENV === 'production',
    hostHeader: req.headers.host,
    forwardedProto:
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto']
        : undefined,
    protocol: req.protocol,
    originalUrl: req.originalUrl,
  });
  if (redirectTarget) {
    return res.redirect(301, redirectTarget);
  }
  return next();
});

// Security response headers (AI Studio iframe-compatible CSP + strict MIME & privacy headers)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://www.google.com https://maps.googleapis.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://*.googleusercontent.com https://maps.gstatic.com https://maps.googleapis.com https://firebasestorage.googleapis.com https://*.googleapis.com https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://www.google.com https://maps.googleapis.com",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self' https://aistudio.google.com https://makersuite.google.com https://*.google.com https://localhost.corp.google.com:26001",
    ].join('; ')
  );
  if (process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  const routeKind = classifyServerHtmlRoute(req.path || '/');
  if (
    routeKind === 'admin' ||
    routeKind === 'employee' ||
    routeKind === 'private_not_found' ||
    routeKind === 'not_found' ||
    (req.path || '/').toLowerCase() === '/api' ||
    (req.path || '/').toLowerCase().startsWith('/api/')
  ) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  } else if (routeKind === 'home') {
    res.setHeader(
      'X-Robots-Tag',
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
  }
  next();
});

// Block direct HTTP access to sensitive workspace files (.env, .restore, .snapshots, rules, configs)
app.use((req, res, next) => {
  if (isBlockedDevPath(req.path)) {
    return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  }
  return next();
});

// Health probe stays unthrottled so container readiness checks never trigger rate limits
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'dhanexa-technologies-portal',
  });
});

// Sliding-window rate limiter on all other /api/* routes (60 requests / 15 min per client IP)
const apiRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
});

app.use('/api/', (req, res, next) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const verdict = apiRateLimiter.check(clientIp);
  res.setHeader('X-RateLimit-Remaining', String(verdict.remaining));
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSeconds));
    return res.status(429).json({
      error: 'Too many requests. Please wait before trying again.',
    });
  }
  return next();
});

// Tight body limits for API JSON/form payloads (binary uploads stream directly to Firebase Storage)
app.use(express.json({ limit: '256kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));

// Return clean 400 on malformed JSON instead of leaking parser stack traces
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      return res.status(400).json({ error: 'Malformed JSON payload.' });
    }
    return next(err);
  }
);

// Reject prototype-pollution keys, NoSQL `$` operators, and oversized query strings on /api/*
app.use('/api/', (req, res, next) => {
  if (req.originalUrl.length > 2048) {
    return res.status(400).json({ error: 'Request URL exceeds maximum permitted length.' });
  }
  if (hasUnsafeObjectKeys(req.query) || hasUnsafeObjectKeys(req.body)) {
    return res.status(400).json({
      error: 'Request contains prohibited or unsafe keys.',
    });
  }
  return next();
});

const HONEYPOT_FIELD_NAMES = ['website_hp', 'companyUrlConfirm', '_gotcha'] as const;

function stripAndCheckHoneypot(rawBody: unknown): { blocked: boolean; cleanBody: unknown } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { blocked: false, cleanBody: rawBody };
  }
  const clone: Record<string, unknown> = { ...(rawBody as Record<string, unknown>) };
  for (const hpKey of HONEYPOT_FIELD_NAMES) {
    if (hpKey in clone) {
      const val = clone[hpKey];
      if (typeof val === 'string' && val.trim().length > 0) {
        return { blocked: true, cleanBody: clone };
      }
      delete clone[hpKey];
    }
  }
  return { blocked: false, cleanBody: clone };
}

function validateLeadSubmissionMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const hp = stripAndCheckHoneypot(req.body);
  if (hp.blocked) {
    return res.status(400).json({ error: 'Submission rejected by automated spam protection.' });
  }
  const verdict = validateLeadSubmissionPayload(hp.cleanBody);
  if (!verdict.isValid) {
    return res.status(400).json({
      error: 'Lead submission validation failed.',
      details: verdict.errors,
    });
  }
  res.locals.validatedLead = verdict.sanitized;
  return next();
}

function validatePartnerSubmissionMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const hp = stripAndCheckHoneypot(req.body);
  if (hp.blocked) {
    return res.status(400).json({ error: 'Submission rejected by automated spam protection.' });
  }
  const verdict = validatePartnerSubmissionPayload(hp.cleanBody);
  if (!verdict.isValid) {
    return res.status(400).json({
      error: 'Partner submission validation failed.',
      details: verdict.errors,
    });
  }
  res.locals.validatedPartner = verdict.sanitized;
  return next();
}

interface AuthenticatedRequest extends express.Request {
  authUser?: DecodedIdToken;
  rawIdToken?: string;
}

async function requireSignedIn(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }

  try {
    const adminAuth = await getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(match[1]);
    req.authUser = decoded;
    req.rawIdToken = match[1];
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
  }
}

/**
 * Verifies admin membership directly against Firestore REST API using the caller's own
 * verified Firebase ID token (Starter-Tier compatible; enforces firestore.rules server-side).
 */
async function resolveAuthoritativeAdminRole(
  uid: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
  idToken: string
): Promise<{ isAdmin: boolean; role: string | null }> {
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';

  if (projectId && /^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
          Accept: 'application/json',
        },
      });
      if (resp.ok) {
        const docJson = (await resp.json()) as {
          fields?: {
            active?: { booleanValue?: boolean };
            role?: { stringValue?: string };
          };
        };
        const active = docJson.fields?.active?.booleanValue === true;
        const role = docJson.fields?.role?.stringValue || null;
        if (active && role) {
          return { isAdmin: true, role };
        }
      }
    } catch {
      // Fall through to verified founder check below
    }
  }

  if (emailVerified === true && email && FOUNDER_SUPER_ADMIN_EMAILS.has(email.toLowerCase())) {
    return { isAdmin: true, role: 'super_admin' };
  }

  return { isAdmin: false, role: null };
}

// Strict server-side schema validation endpoint for lead & demo submissions
app.post('/api/leads/validate', validateLeadSubmissionMiddleware, (_req, res) => {
  return res.status(200).json({
    valid: true,
    sanitized: res.locals.validatedLead,
  });
});

// Strict server-side schema validation endpoint for partner applications
app.post('/api/partners/validate', validatePartnerSubmissionMiddleware, (_req, res) => {
  return res.status(200).json({
    valid: true,
    sanitized: res.locals.validatedPartner,
  });
});

// Rate-limit gate for anonymous visitor analytics increments (30 requests / hour per IP)
const visitRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 30,
});

app.post('/api/visits/track', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const verdict = visitRateLimiter.check(`visit:${clientIp}`);
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSeconds));
    return res.status(429).json({
      allowed: false,
      error: 'Visitor tracking quota reached for this IP.',
    });
  }
  return res.status(200).json({ allowed: true });
});

// Server-side failed login throttle across reloads (5 failures -> 5-minute cooldown per IP + email)
const serverLoginAttemptGuard = createLoginAttemptGuard({
  maxFailures: 5,
  lockDurationMs: 5 * 60 * 1000,
});
const loginBurstLimiter = createSlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
});

app.post('/api/auth/login-guard', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const burst = loginBurstLimiter.check(`login-burst:${clientIp}`);
  if (!burst.allowed) {
    res.setHeader('Retry-After', String(burst.retryAfterSeconds));
    return res.status(429).json({
      allowed: false,
      waitSeconds: burst.retryAfterSeconds,
      error: 'Too many authentication attempts from this network. Please wait and retry.',
    });
  }

  const body = req.body as { action?: unknown; email?: unknown } | undefined;
  const action = typeof body?.action === 'string' ? body.action : 'check';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : '';
  if (!email) {
    return res.status(400).json({ error: 'Valid email is required.' });
  }
  const guardKey = `${clientIp}:${email}`;

  if (action === 'fail') {
    const outcome = serverLoginAttemptGuard.recordFailure(guardKey);
    if (outcome.locked) {
      res.setHeader('Retry-After', String(outcome.waitSeconds));
      return res.status(429).json({
        allowed: false,
        locked: true,
        waitSeconds: outcome.waitSeconds,
      });
    }
    return res.status(200).json({ allowed: true, locked: false, waitSeconds: 0 });
  }

  if (action === 'success') {
    serverLoginAttemptGuard.recordSuccess(guardKey);
    return res.status(200).json({ allowed: true, locked: false, waitSeconds: 0 });
  }

  const check = serverLoginAttemptGuard.assertCanAttempt(guardKey);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.waitSeconds));
    return res.status(429).json({
      allowed: false,
      locked: true,
      waitSeconds: check.waitSeconds,
    });
  }
  return res.status(200).json({ allowed: true, locked: false, waitSeconds: 0 });
});

const CMS_ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

// Public CMS raster image endpoint backed by RBAC-locked Firestore `cmsMedia/{mediaId}` documents
app.get('/api/media/cms/:mediaId', async (req, res) => {
  const mediaId = String(req.params.mediaId || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(mediaId)) {
    return res.status(400).type('text/plain; charset=utf-8').send('Invalid media identifier.');
  }

  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (!projectId) {
    return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/cmsMedia/${encodeURIComponent(mediaId)}`;
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) {
      return res.status(404).type('text/plain; charset=utf-8').send('Media not found.');
    }
    const docJson = (await resp.json()) as {
      fields?: {
        mimeType?: { stringValue?: string };
        inlineData?: { stringValue?: string };
      };
    };
    const mimeType = String(docJson.fields?.mimeType?.stringValue || '').toLowerCase();
    const inlineData = docJson.fields?.inlineData?.stringValue;
    if (!CMS_ALLOWED_IMAGE_MIMES.has(mimeType) || !inlineData) {
      return res.status(404).type('text/plain; charset=utf-8').send('Invalid media payload.');
    }

    const bytes = Buffer.from(inlineData, 'base64');
    const detected = inspectFileMagicBytes(new Uint8Array(bytes.subarray(0, 16)));
    if (!CMS_ALLOWED_IMAGE_MIMES.has(detected)) {
      return res.status(415).type('text/plain; charset=utf-8').send('Unsupported image binary.');
    }

    res.setHeader('Content-Type', detected);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(bytes);
  } catch {
    return res.status(500).type('text/plain; charset=utf-8').send('Failed to load media asset.');
  }
});

// Server-side role-verified Admin session check (never trusts client-supplied x-admin-role header)
app.get('/api/admin/session', requireSignedIn, async (req: AuthenticatedRequest, res) => {
  const user = req.authUser;
  const token = req.rawIdToken;
  if (!user?.uid || !token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const resolved = await resolveAuthoritativeAdminRole(
    user.uid,
    user.email,
    user.email_verified,
    token
  );
  if (!resolved.isAdmin || !resolved.role) {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }

  return res.json({
    ok: true,
    uid: user.uid,
    email: user.email || null,
    role: resolved.role,
  });
});

const COMPRESSIBLE_MIME_BY_EXT: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function negotiateCompression(req: express.Request): 'br' | 'gzip' | null {
  const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (!acceptEncoding || req.headers.range) return null;
  if (/\bbr\b/.test(acceptEncoding)) return 'br';
  if (/\bgzip\b/.test(acceptEncoding)) return 'gzip';
  return null;
}

function sendCompressedTextBuffer(
  req: express.Request,
  res: express.Response,
  statusCode: number,
  contentType: string,
  content: string | Buffer,
  cacheControl: string
) {
  const rawBuffer = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Vary', 'Accept-Encoding');

  if (rawBuffer.byteLength < 1024 || req.method === 'HEAD') {
    return res.status(statusCode).send(rawBuffer);
  }

  const encoding = negotiateCompression(req);
  if (encoding === 'br') {
    res.setHeader('Content-Encoding', 'br');
    return res.status(statusCode).send(zlib.brotliCompressSync(rawBuffer));
  }
  if (encoding === 'gzip') {
    res.setHeader('Content-Encoding', 'gzip');
    return res.status(statusCode).send(zlib.gzipSync(rawBuffer));
  }
  return res.status(statusCode).send(rawBuffer);
}

function serveStaticSeoFile(filename: 'robots.txt' | 'sitemap.xml', contentType: string) {
  return (req: express.Request, res: express.Response) => {
    const candidates =
      process.env.NODE_ENV === 'production'
        ? [path.join(__dirname, 'dist', filename), path.join(__dirname, 'public', filename)]
        : [path.join(__dirname, 'public', filename), path.join(__dirname, 'dist', filename)];
    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) {
      return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
    }
    const raw = fs.readFileSync(filePath);
    return sendCompressedTextBuffer(req, res, 200, contentType, raw, 'public, max-age=3600');
  };
}

app.get('/robots.txt', serveStaticSeoFile('robots.txt', 'text/plain; charset=utf-8'));
app.get('/sitemap.xml', serveStaticSeoFile('sitemap.xml', 'application/xml; charset=utf-8'));

async function startServer() {
  const httpServer = http.createServer(app);
  let viteServer: import('vite').ViteDevServer | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.CONTROL_PLANE_PORT || process.env.NGINX_PORT);
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : true,
          ws: disableHmr ? false : undefined,
          watch: disableHmr ? null : undefined,
        },
        appType: 'spa',
      });
      viteServer = vite;
      return vite;
    })();

    app.use(async (req, res, next) => {
      try {
        const vite = await viteReady;
        const routeKind = classifyServerHtmlRoute(req.path || '/');
        const acceptsHtml = String(req.headers.accept || '').toLowerCase().includes('text/html');

        if (
          req.method === 'GET' &&
          acceptsHtml &&
          routeKind !== 'static_or_api' &&
          routeKind !== 'home'
        ) {
          const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf-8');
          const routeHtml = transformHtmlForRoute(rawHtml, routeKind);
          const transformed = await vite.transformIndexHtml(req.originalUrl, routeHtml);
          const status =
            routeKind === 'not_found' || routeKind === 'private_not_found' ? 404 : 200;
          return sendCompressedTextBuffer(
            req,
            res,
            status,
            'text/html; charset=utf-8',
            transformed,
            'no-cache'
          );
        }

        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });

    // Surface Vite initialization failures clearly if anything goes wrong
    viteReady.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
      process.exit(1);
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    const distHtmlPath = path.join(distDir, 'index.html');
    const cachedDistHtml = fs.existsSync(distHtmlPath)
      ? fs.readFileSync(distHtmlPath, 'utf-8')
      : null;

    // Serve compressed text/JS/CSS/SVG/JSON static build assets with immutable cache for hashed /assets/*
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.headers.range) return next();
      const relPath = decodeURIComponent((req.path || '/').replace(/^\/+/, ''));
      if (!relPath || relPath === 'index.html') return next();
      const ext = path.extname(relPath).toLowerCase();
      const contentType = COMPRESSIBLE_MIME_BY_EXT[ext];
      if (!contentType) return next();

      const resolved = path.resolve(distDir, relPath);
      if (!resolved.startsWith(distDir + path.sep)) return next();

      fs.stat(resolved, (err, stats) => {
        if (err || !stats.isFile()) return next();
        const encoding = negotiateCompression(req);
        if (!encoding || stats.size < 1024) return next();

        const isHashedAsset = relPath.startsWith('assets/');
        res.setHeader('Content-Type', contentType);
        res.setHeader(
          'Cache-Control',
          isHashedAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
        );
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Encoding', encoding);

        const stream = fs.createReadStream(resolved);
        const compressor =
          encoding === 'br' ? zlib.createBrotliCompress() : zlib.createGzip();
        stream.on('error', next);
        compressor.on('error', next);
        return stream.pipe(compressor).pipe(res);
      });
    });

    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        index: false,
      })
    );

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );

    app.get('*', (req, res) => {
      const routeKind = classifyServerHtmlRoute(req.path || '/');
      if (routeKind === 'static_or_api') {
        return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      }

      const rawHtml =
        cachedDistHtml ||
        (fs.existsSync(distHtmlPath) ? fs.readFileSync(distHtmlPath, 'utf-8') : '');
      if (!rawHtml) {
        return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      }

      const routeHtml = transformHtmlForRoute(rawHtml, routeKind);
      const status =
        routeKind === 'not_found' || routeKind === 'private_not_found' ? 404 : 200;
      return sendCompressedTextBuffer(
        req,
        res,
        status,
        'text/html; charset=utf-8',
        routeHtml,
        'no-cache'
      );
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server failed to bind:', err);
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`Dhanexa Technologies server running at http://${HOST}:${PORT}`);
  });

  const shutdown = async () => {
    httpServer.close();
    if (viteServer) {
      await viteServer.close().catch(() => undefined);
    }
    process.exit(0);
  };

  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });
}

startServer().catch((err) => {
  console.error('Failed to start Dhanexa Technologies server:', err);
  process.exit(1);
});
