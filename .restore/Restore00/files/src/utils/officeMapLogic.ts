export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface ResolvedOfficePlace {
  location: LatLngLiteral;
  displayName: string;
  formattedAddress: string;
  googleMapsUri: string;
}

const FLOOR_PREFIX_REGEX =
  /^\s*(?:ground|basement|mezzanine|\d+(?:st|nd|rd|th))\s+floor\s*,?\s*/i;

/**
 * Normalizes a corporate street address into a clean Places API (New) text query.
 * Removes floor prefixes and typographic dashes so landmark search hits reliably.
 */
export function normalizeOfficeSearchQuery(address: string): string {
  const cleaned = (address || '')
    .replace(FLOOR_PREFIX_REGEX, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'O-Hub, Chandaka Industrial Estate, Patia, Bhubaneswar, Odisha 751024';
}

/**
 * Extracts a concise neighborhood/city subtitle for the map card header
 * (e.g. "Patia, Bhubaneswar") from the configured office address.
 */
export function extractAreaSubtitle(address: string): string {
  const parts = (address || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const bhubaneswarIdx = parts.findIndex((p) => /bhubaneswar/i.test(p));
  if (bhubaneswarIdx > 0) {
    return `${parts[bhubaneswarIdx - 1]}, ${parts[bhubaneswarIdx]}`;
  }
  if (parts.length >= 2) {
    return `${parts[parts.length - 2]}, ${parts[parts.length - 1]}`.replace(/\s*[-–]\s*\d{6}$/, '');
  }
  return 'Patia, Bhubaneswar';
}

/**
 * Returns the official Google Maps URI from Places API (New) when available,
 * falling back to a standard Google Maps search URL for the office address.
 */
export function buildGoogleMapsExternalUrl(
  address: string,
  googleMapsUri?: string | null
): string {
  if (googleMapsUri && /^https:\/\/(www\.)?google\.com\/maps|^https:\/\/maps\.google\.com/i.test(googleMapsUri)) {
    return googleMapsUri;
  }
  const query = normalizeOfficeSearchQuery(address);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Safely converts a google.maps.LatLng instance or LatLngLiteral into a plain POJO.
 */
export function toLatLngLiteral(
  loc:
    | { lat: number | (() => number); lng: number | (() => number) }
    | null
    | undefined
): LatLngLiteral | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/**
 * Detects Google Maps Platform quota exhaustion signals without false positives
 * on empty search results or standard network errors.
 */
export function isMapsQuotaError(errorOrMessage: unknown): boolean {
  const text =
    errorOrMessage instanceof Error
      ? `${errorOrMessage.name} ${errorOrMessage.message}`
      : String(errorOrMessage ?? '');
  return /OverQuotaMapError|QuotaExceededError|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|\b429\b/i.test(
    text
  );
}
