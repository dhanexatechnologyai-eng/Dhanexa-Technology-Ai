import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, ExternalLink, Loader2, Mail, MapPin, Phone } from 'lucide-react';
import {
  ResolvedOfficePlace,
  buildGoogleMapsExternalUrl,
  extractAreaSubtitle,
  isMapsQuotaError,
  normalizeOfficeSearchQuery,
  toLatLngLiteral,
} from '../utils/officeMapLogic.ts';

interface OfficeLocationMapCardProps {
  address: string;
  phone?: string;
  email?: string;
  officeHours?: string;
}

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

interface MapInitializingSkeletonProps {
  label: string;
}

const MapInitializingSkeleton: React.FC<MapInitializingSkeletonProps> = ({ label }) => (
  <div
    role="status"
    aria-live="polite"
    aria-busy="true"
    data-testid="office-map-skeleton"
    className="office-map-skeleton absolute inset-0 z-10 overflow-hidden bg-slate-950/90 flex items-center justify-center"
  >
    {/* Subtle map-grid skeleton background */}
    <div aria-hidden="true" className="absolute inset-0 opacity-60 animate-pulse">
      <div className="absolute inset-x-0 top-[34%] h-2.5 bg-slate-800/70 office-map-skeleton-bar -rotate-2" />
      <div className="absolute inset-x-0 top-[70%] h-2 bg-slate-800/50 office-map-skeleton-bar rotate-1" />
      <div className="absolute inset-y-0 left-[28%] w-2.5 bg-slate-800/60 office-map-skeleton-bar rotate-3" />
      <div className="absolute inset-y-0 left-[68%] w-2 bg-slate-800/50 office-map-skeleton-bar -rotate-2" />
      <div className="absolute top-3 left-3 h-6 w-16 rounded-md bg-slate-800/80 office-map-skeleton-bar" />
      <div className="absolute bottom-2.5 right-3 h-3 w-28 rounded bg-slate-800/60 office-map-skeleton-bar" />
    </div>

    {/* Compact centered spinner badge */}
    <div className="office-map-spinner-pill relative z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 shadow-md backdrop-blur-sm">
      <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
      <span className="text-[11px] font-semibold text-slate-200">{label}</span>
    </div>
  </div>
);

interface OfficeMapViewportProps {
  address: string;
  phone?: string;
  email?: string;
  officeHours?: string;
  externalFallbackUrl: string;
}

const OfficeMapViewport: React.FC<OfficeMapViewportProps> = ({
  address,
  phone,
  email,
  officeHours,
  externalFallbackUrl,
}) => {
  const apiStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const [markerRef, marker] = useAdvancedMarkerRef();
  const [resolvedPlace, setResolvedPlace] = useState<ResolvedOfficePlace | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [tilesReady, setTilesReady] = useState(false);
  const [infoWindowOpen, setInfoWindowOpen] = useState(false);

  const primaryQuery = useMemo(() => normalizeOfficeSearchQuery(address), [address]);
  const telHref = useMemo(() => (phone || '').replace(/[^+\d]/g, ''), [phone]);

  useEffect(() => {
    if (!placesLib) return;

    let cancelled = false;

    const resolveOfficeLocation = async () => {
      try {
        setLookupError(null);
        // Uses Places API (New) Place.searchByText via @vis.gl/react-google-maps
        // Ref: https://developers.google.com/maps/documentation/javascript/place-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio
        const runSearch = async (textQuery: string) => {
          const response = await placesLib.Place.searchByText({
            textQuery,
            fields: ['location', 'displayName', 'formattedAddress', 'googleMapsURI'],
            maxResultCount: 1,
            language: 'en',
            region: 'IN',
          });
          return response?.places?.[0] || null;
        };

        let firstPlace = await runSearch(primaryQuery);
        if (!firstPlace && !/o-hub/i.test(primaryQuery)) {
          firstPlace = await runSearch(
            'O-Hub, Chandaka Industrial Estate, Patia, Bhubaneswar, Odisha'
          );
        } else if (!firstPlace) {
          firstPlace = await runSearch('O-Hub Patia Bhubaneswar Odisha');
        }

        if (cancelled) return;

        const location = toLatLngLiteral(firstPlace?.location);
        if (!firstPlace || !location) {
          setLookupError('Location preview unavailable right now.');
          return;
        }

        setResolvedPlace({
          location,
          displayName: firstPlace.displayName || 'O-Hub, Bhubaneswar',
          formattedAddress: firstPlace.formattedAddress || address,
          googleMapsUri: buildGoogleMapsExternalUrl(address, firstPlace.googleMapsURI),
        });
      } catch (err) {
        if (cancelled) return;
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setLookupError('Unable to load live map preview right now.');
      }
    };

    void resolveOfficeLocation();

    return () => {
      cancelled = true;
    };
  }, [placesLib, primaryQuery, address]);

  // Safety timeout so the skeleton overlay never lingers if tiles are served from cache
  useEffect(() => {
    if (!resolvedPlace || tilesReady) return;
    const timer = window.setTimeout(() => setTilesReady(true), 1200);
    return () => window.clearTimeout(timer);
  }, [resolvedPlace, tilesReady]);

  const mapsLinkUrl = resolvedPlace?.googleMapsUri || externalFallbackUrl;

  if (
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE ||
    lookupError
  ) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center bg-slate-950/60 office-map-fallback">
        <p className="text-[11px] text-slate-400">
          {lookupError || 'Unable to load Google Maps right now.'}
        </p>
        <a
          href={mapsLinkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="office-map-open-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-blue-600 text-xs font-semibold shadow-sm border border-slate-200 hover:bg-slate-50 transition-colors"
        >
          <span>Open in Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  if (!resolvedPlace) {
    const loadingText =
      apiStatus === APILoadingStatus.LOADING || !placesLib
        ? 'Initializing Google Maps...'
        : 'Locating O-Hub, Bhubaneswar...';
    return <MapInitializingSkeleton label={loadingText} />;
  }

  return (
    <div className="relative w-full h-full">
      <GoogleMap
        defaultCenter={resolvedPlace.location}
        defaultZoom={15}
        mapId="DEMO_MAP_ID"
        gestureHandling="cooperative"
        disableDefaultUI
        clickableIcons={false}
        onClick={() => setInfoWindowOpen(false)}
        onTilesLoaded={() => setTilesReady(true)}
        internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker
          ref={markerRef}
          position={resolvedPlace.location}
          title="Dhanexa Technologies — Click for address & contact details"
          onClick={() => setInfoWindowOpen((open) => !open)}
        >
          <Pin background="#059669" borderColor="#065f46" glyphColor="#ffffff" scale={1} />
        </AdvancedMarker>

        {infoWindowOpen && marker && (
          <InfoWindow
            anchor={marker}
            maxWidth={256}
            headerContent={
              <div className="office-map-iw-title flex items-center gap-1.5 font-bold text-xs text-slate-900">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Dhanexa Technologies HQ</span>
              </div>
            }
            onCloseClick={() => setInfoWindowOpen(false)}
          >
            <div
              data-testid="office-map-infowindow"
              className="office-map-infowindow text-left space-y-1.5 pt-0.5 pb-1"
            >
              <p className="text-[11px] leading-snug text-slate-700">{address}</p>

              <div className="space-y-1 pt-1 border-t border-slate-200 text-[11px] text-slate-700">
                {phone && (
                  <a
                    href={`tel:${telHref}`}
                    className="flex items-center gap-1.5 font-semibold text-slate-800 hover:text-emerald-700"
                  >
                    <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>{phone}</span>
                  </a>
                )}
                {email && (
                  <a
                    href={`mailto:${email}`}
                    className="flex items-center gap-1.5 font-medium text-blue-700 hover:underline break-all"
                  >
                    <Mail className="w-3 h-3 text-blue-600 shrink-0" />
                    <span>{email}</span>
                  </a>
                )}
                {officeHours && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{officeHours}</span>
                  </div>
                )}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {!tilesReady && <MapInitializingSkeleton label="Loading map view..." />}

      {!infoWindowOpen && (
        <a
          href={mapsLinkUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open O-Hub Head Office in Google Maps"
          className="office-map-open-btn absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-blue-600 hover:bg-slate-50 text-xs font-semibold shadow-md border border-slate-200/90 transition-colors"
        >
          <span>Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
};

export const OfficeLocationMapCard: React.FC<OfficeLocationMapCardProps> = ({
  address,
  phone,
  email,
  officeHours,
}) => {
  const areaSubtitle = useMemo(() => extractAreaSubtitle(address), [address]);
  const externalFallbackUrl = useMemo(() => buildGoogleMapsExternalUrl(address), [address]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [shouldMountMap, setShouldMountMap] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (shouldMountMap) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldMountMap(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMountMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: '500px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldMountMap]);

  return (
    <div
      ref={cardRef}
      data-testid="office-location-map-card"
      className="office-map-card relative overflow-hidden rounded-2xl bg-slate-900/40 border border-slate-800/80 hover:border-emerald-500/40 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] transition-all duration-200 group"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-3 h-3 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/45 group-hover:border-emerald-400 transition-colors z-20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-3 h-3 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/45 group-hover:border-emerald-400 transition-colors z-20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/45 group-hover:border-emerald-400 opacity-50 group-hover:opacity-100 transition-all z-20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/45 group-hover:border-emerald-400 opacity-50 group-hover:opacity-100 transition-all z-20"
      />

      {/* Compact Header Bar */}
      <div className="office-map-header flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/90">
        <span className="text-xs font-bold text-white truncate">
          O-Hub Head Office Location Map
        </span>
        <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap shrink-0">
          {areaSubtitle}
        </span>
      </div>

      {/* Balanced Map Viewport replacing the HQ card slot */}
      <div className="relative w-full h-[200px]">
        {GOOGLE_MAPS_API_KEY ? (
          shouldMountMap ? (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              libraries={['places', 'marker']}
              language="en"
              region="IN"
            >
              <OfficeMapViewport
                address={address}
                phone={phone}
                email={email}
                officeHours={officeHours}
                externalFallbackUrl={externalFallbackUrl}
              />
            </APIProvider>
          ) : (
            <MapInitializingSkeleton label="Preparing map view..." />
          )
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center bg-slate-950/60 office-map-fallback">
            <p className="text-[11px] text-slate-400">
              Google Maps API key is not configured yet.
            </p>
            <a
              href={externalFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="office-map-open-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-blue-600 text-xs font-semibold shadow-sm border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <span>Maps</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
