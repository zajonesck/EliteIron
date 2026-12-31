export const SITE_URL = 'https://eliteironsp.com';

// Next.js replaces openGraph as a whole when a page sets its own, so every page
// spreads this in to keep the share image.
export const OPEN_GRAPH = {
  siteName: 'Elite Iron Sports Performance',
  type: 'website' as const,
  locale: 'en_US',
  images: [
    {
      url: '/images/share.jpg',
      width: 1200,
      height: 630,
      alt: 'Elite Iron Sports Performance, strength and powerlifting gym in Suwanee, GA',
    },
  ],
};
