import type { Metadata, Viewport } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import AnalyticsConsent from "@/components/AnalyticsConsent";
import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/site";

const title = "Trail Atlas - Interactive atlas of long-distance trails";
const description =
  "Interactive maps, elevation profiles, stages and statistics for 36 great mountain trails, from the GR 11 and the PCT to Te Araroa and New Zealand's Great Walks.";
const ogImage = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "Trail Atlas - interactive atlas of long-distance trails",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: title,
    template: "%s · Trail Atlas",
  },
  description,
  applicationName: SITE_NAME,
  verification: {
    google: "YQRsFuAu9kLLD9W473-R49ZQyvsYI7rhe6cfmgxsOvs",
  },
  authors: [{ name: "Mikel Aramendia", url: "https://mendiak.github.io/portfolio/" }],
  creator: "Mikel Aramendia",
  publisher: SITE_NAME,
  alternates: { canonical: absoluteUrl("/") },
  openGraph: {
    title,
    description,
    url: absoluteUrl("/"),
    siteName: SITE_NAME,
    type: "website",
    locale: "en_US",
    images: [ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [ogImage.url],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f4f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0e" },
  ],
};

// Applies a stored light/dark override before first paint (FOUC prevention only).
const themeBoot = `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){var m=document.querySelector('meta[name="color-scheme"]');if(m)m.content=s}}catch(e){}`;

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon.svg`,
      founder: {
        "@type": "Person",
        name: "Mikel Aramendia",
        url: "https://mendiak.github.io/portfolio/",
      },
      sameAs: ["https://mendiak.github.io/portfolio/", "https://buymeacoffee.com/mendiak"],
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <meta name="color-scheme" content="light dark" />
        <link rel="preload" href="/fonts/instrument-serif-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/instrument-serif-italic-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        {children}
        <AnalyticsConsent />
      </body>
    </html>
  );
}
