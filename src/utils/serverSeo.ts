export type ServerRouteClassification =
  | 'home'
  | 'admin'
  | 'employee'
  | 'private_not_found'
  | 'not_found'
  | 'static_or_api';

const STATIC_OR_INTERNAL_PREFIXES = [
  '/api/',
  '/assets/',
  '/@',
  '/src/',
  '/node_modules/',
  '/.well-known/',
];

const STATIC_FILE_EXT_RE = /\.[a-z0-9]{1,8}$/i;

export function classifyServerHtmlRoute(rawPath: string): ServerRouteClassification {
  const pathOnly = (rawPath || '/').split('?')[0].split('#')[0];
  const lower = pathOnly.toLowerCase() || '/';

  if (lower === '/' || lower === '/index.html') {
    return 'home';
  }

  if (lower === '/admin' || lower.startsWith('/admin/')) {
    return 'admin';
  }

  if (lower === '/employee' || lower.startsWith('/employee/')) {
    return 'employee';
  }

  if (
    lower === '/login' ||
    lower.startsWith('/login/') ||
    lower === '/profile' ||
    lower.startsWith('/profile/')
  ) {
    return 'private_not_found';
  }

  if (
    lower === '/api' ||
    STATIC_OR_INTERNAL_PREFIXES.some((prefix) => lower.startsWith(prefix)) ||
    STATIC_FILE_EXT_RE.test(lower)
  ) {
    return 'static_or_api';
  }

  return 'not_found';
}

export function computeCanonicalRedirectUrl(params: {
  isProduction: boolean;
  hostHeader?: string;
  forwardedProto?: string;
  protocol?: string;
  originalUrl?: string;
}): string | null {
  if (!params.isProduction) return null;

  const rawHost = (params.hostHeader || '').split(',')[0].trim().toLowerCase();
  const hostname = rawHost.replace(/:\d+$/, '');
  const proto = (params.forwardedProto || params.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const isWwwTarget = hostname === 'www.dhanexatechnologies.site';
  const isApexTarget = hostname === 'dhanexatechnologies.site';

  if (!isWwwTarget && !isApexTarget) {
    return null;
  }

  if (isWwwTarget || proto !== 'https') {
    const pathAndQuery = params.originalUrl && params.originalUrl.startsWith('/')
      ? params.originalUrl
      : '/';
    return `https://dhanexatechnologies.site${pathAndQuery}`;
  }

  return null;
}

export function transformHtmlForRoute(
  html: string,
  routeType: Exclude<ServerRouteClassification, 'static_or_api'>
): string {
  if (routeType === 'home') {
    return html;
  }

  const title =
    routeType === 'admin'
      ? 'Admin Portal | Dhanexa Technologies'
      : routeType === 'employee'
      ? 'Employee Portal | Dhanexa Technologies'
      : 'Page Not Found | Dhanexa Technologies';

  const description =
    routeType === 'not_found' || routeType === 'private_not_found'
      ? 'The requested page could not be found on Dhanexa Technologies.'
      : 'Authorized Dhanexa Technologies internal workspace portal.';

  let next = html;

  next = next.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  next = next.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    '<meta name="robots" content="noindex, nofollow" />'
  );
  next = next.replace(
    /<meta\s+name="googlebot"[\s\S]*?\/?>/i,
    '<meta name="googlebot" content="noindex, nofollow" />'
  );
  next = next.replace(
    /<meta\s+name="description"[\s\S]*?\/?>/i,
    `<meta name="description" content="${description}" />`
  );
  next = next.replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '');
  next = next.replace(/<link\s+rel="alternate"\s+hreflang="[^"]*"[^>]*>\s*/gi, '');
  next = next.replace(/<meta\s+property="og:url"[^>]*>\s*/gi, '');
  next = next.replace(
    /<script\s+id="dhanexa-seo-jsonld"[\s\S]*?<\/script>\s*/i,
    ''
  );

  return next;
}
