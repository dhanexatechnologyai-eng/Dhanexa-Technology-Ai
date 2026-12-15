import React, { useEffect } from 'react';
import {
  DEFAULT_HOME_SEO,
  DEFAULT_OG_IMAGE_URL,
  ResolvedSeoTags,
  applySeoMetadataToDocument,
  buildCanonicalUrl,
  toAbsoluteSiteUrl,
} from '../utils/seoLogic.ts';

export interface SeoProps {
  title: string;
  description: string;
  path?: string;
  image?: string;
  keywords?: string;
  type?: 'website' | 'article' | 'organization';
  noindex?: boolean;
  siteName?: string;
  jsonLd?: Record<string, unknown> | null;
}

export const Seo: React.FC<SeoProps> = ({
  title,
  description,
  path = '/',
  image,
  keywords = DEFAULT_HOME_SEO.keywords,
  type = 'website',
  noindex = false,
  siteName = DEFAULT_HOME_SEO.ogSiteName,
  jsonLd = null,
}) => {
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const canonicalUrl = buildCanonicalUrl(path);
    const absoluteImage = toAbsoluteSiteUrl(image || DEFAULT_OG_IMAGE_URL) || DEFAULT_OG_IMAGE_URL;

    const tags: ResolvedSeoTags = {
      documentTitle: title,
      metaTitle: title,
      description,
      keywords,
      robots: noindex ? 'noindex, nofollow' : 'index, follow',
      ogType: type,
      ogTitle: title,
      ogDescription: description,
      ogImage: absoluteImage,
      ogSiteName: siteName,
      ogLocale: DEFAULT_HOME_SEO.ogLocale,
      ogUrl: canonicalUrl,
      twitterCard: 'summary_large_image',
      twitterTitle: title,
      twitterDescription: description,
      twitterImage: absoluteImage,
      canonicalUrl,
      jsonLd: noindex ? null : jsonLd,
    };

    applySeoMetadataToDocument(document, tags);
  }, [title, description, path, image, keywords, type, noindex, siteName, jsonLd]);

  return null;
};
