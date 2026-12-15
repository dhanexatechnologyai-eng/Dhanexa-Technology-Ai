import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsExternalUrl,
  extractAreaSubtitle,
  isMapsQuotaError,
  normalizeOfficeSearchQuery,
  toLatLngLiteral,
} from './officeMapLogic';

test('normalizeOfficeSearchQuery strips floor prefix and normalizes dashes', () => {
  const raw = '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha – 751024';
  assert.equal(
    normalizeOfficeSearchQuery(raw),
    'O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha - 751024'
  );
});

test('extractAreaSubtitle extracts Patia, Bhubaneswar from corporate HQ address', () => {
  const raw = '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha – 751024';
  assert.equal(extractAreaSubtitle(raw), 'Patia, Bhubaneswar');
});

test('buildGoogleMapsExternalUrl prefers verified googleMapsURI and falls back cleanly', () => {
  const officialUri = 'https://maps.google.com/?cid=1234567890';
  assert.equal(buildGoogleMapsExternalUrl('O-Hub, Bhubaneswar', officialUri), officialUri);

  const fallback = buildGoogleMapsExternalUrl('3rd Floor, O-Hub, Patia, Bhubaneswar', null);
  assert.ok(fallback.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.ok(fallback.includes('O-Hub'));
});

test('toLatLngLiteral converts both function-based LatLng and literal objects safely', () => {
  assert.deepEqual(
    toLatLngLiteral({ lat: () => 20.34, lng: () => 85.81 }),
    { lat: 20.34, lng: 85.81 }
  );
  assert.deepEqual(toLatLngLiteral({ lat: 20.34, lng: 85.81 }), { lat: 20.34, lng: 85.81 });
  assert.equal(toLatLngLiteral(null), null);
});

test('isMapsQuotaError identifies quota signals without false positives', () => {
  assert.equal(isMapsQuotaError('Google Maps JavaScript API error: OverQuotaMapError'), true);
  assert.equal(isMapsQuotaError(new Error('RESOURCE_EXHAUSTED: 429')), true);
  assert.equal(isMapsQuotaError('OVER_QUERY_LIMIT'), true);
  assert.equal(isMapsQuotaError('No places found for query'), false);
  assert.equal(isMapsQuotaError('NetworkError when attempting to fetch resource'), false);
});
