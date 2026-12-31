import type { Metadata } from "next";
import { Inter, Roboto_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import CartDrawer from "./components/CartDrawer";
import { Providers } from "@/lib/providers";
import { OPEN_GRAPH, SITE_URL } from "@/lib/site";

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Resolves to each page's own address
  alternates: { canonical: "./" },
  title: "Elite Iron Sports Performance | Suwanee, GA",
  description:
    "Elite Iron Sports Performance — Suwanee, Georgia's premier strength and powerlifting facility. Coached by James Townsend, Powerlifting America's Head Team Equipped Coach. Where Champions Are Built.",
  keywords: [
    "powerlifting",
    "strength training",
    "sports performance",
    "Suwanee GA",
    "James Townsend",
    "Elite Iron",
    "equipped powerlifting",
    "gym Suwanee",
  ],
  openGraph: {
    ...OPEN_GRAPH,
    title: "Elite Iron Sports Performance | Suwanee, GA",
    description: "Suwanee, Georgia's premier strength and powerlifting facility. Where Champions Are Built.",
  },
  twitter: {
    card: "summary_large_image",
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'LocalBusiness',
      '@id': `${SITE_URL}/#business`,
      name: 'Elite Iron Sports Performance',
      description: "Suwanee, Georgia's premier strength and powerlifting facility.",
      url: SITE_URL,
      image: `${SITE_URL}/images/share.jpg`,
      telephone: '+17707145957',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '4140 Moore Rd B116',
        addressLocality: 'Suwanee',
        addressRegion: 'GA',
        postalCode: '30024',
        addressCountry: 'US',
      },
      sameAs: [
        'https://www.instagram.com/eliteironsp/',
        'https://www.facebook.com/eliteironsp/',
      ],
      openingHoursSpecification: [
        // 24/7 keypad access, matching what the site tells visitors
        { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'], opens: '00:00', closes: '23:59' },
      ],
      hasMap: 'https://maps.google.com/?q=4140+Moore+Rd+B116+Suwanee+GA+30024',
    },
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#james`,
      name: 'James Townsend',
      jobTitle: 'Head Coach',
      worksFor: { '@id': `${SITE_URL}/#business` },
      description: "Powerlifting America's Head Team Equipped Coach and founder of Elite Iron Sports Performance.",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${robotoMono.variable} antialiased bg-black text-white`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Providers>
          <Navbar />
          <CartDrawer />
          {children}
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
