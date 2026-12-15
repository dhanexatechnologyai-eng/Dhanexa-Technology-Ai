import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import type { DecodedIdToken } from 'firebase-admin/auth';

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
const PORT = resolveServerPort();
const HOST = resolveCliArg('--host') || '0.0.0.0';

// Reduced body limit from 25-50MB to 5MB for safer API payload bounds
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

interface AuthenticatedRequest extends express.Request {
  authUser?: DecodedIdToken;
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
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'dhanexa-technologies-portal',
    projectId: firebaseConfig.projectId || null,
  });
});

// Token-verified Admin routes (Starter Tier compatible: uses verifyIdToken without IAM-restricted Firestore/Auth Admin calls)
app.get('/api/admin/session', requireSignedIn, (req: AuthenticatedRequest, res) => {
  const roleHeader = String(req.headers['x-admin-role'] || '');
  const claimRole = typeof req.authUser?.role === 'string' ? req.authUser.role : null;
  res.json({
    ok: true,
    uid: req.authUser?.uid,
    email: req.authUser?.email || null,
    claimRole,
    declaredRole: roleHeader || null,
  });
});

function serveStaticSeoFile(filename: 'robots.txt' | 'sitemap.xml', contentType: string) {
  return (_req: express.Request, res: express.Response) => {
    const candidates =
      process.env.NODE_ENV === 'production'
        ? [path.join(__dirname, 'dist', filename), path.join(__dirname, 'public', filename)]
        : [path.join(__dirname, 'public', filename), path.join(__dirname, 'dist', filename)];
    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) {
      return res.status(404).type('text/plain; charset=utf-8').send('Not Found');
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.sendFile(filePath);
  };
}

app.get('/robots.txt', serveStaticSeoFile('robots.txt', 'text/plain; charset=utf-8'));
app.get('/sitemap.xml', serveStaticSeoFile('sitemap.xml', 'application/xml; charset=utf-8'));

async function startServer() {
  const httpServer = http.createServer(app);
  let viteServer: import('vite').ViteDevServer | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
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
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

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
