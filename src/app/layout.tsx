import type { Metadata, Viewport } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const title = "Trail Atlas — Interactive atlas of long-distance trails";
const description =
  "Explore the world's great mountain trails through a minimalist interactive atlas. Launch route: the GR 11 (Senda Pirenaica) across the Pyrenees, with stages, elevation profile, map layers and calculated statistics.";

export const metadata: Metadata = {
  title: {
    default: title,
    template: "%s · Trail Atlas",
  },
  description,
  applicationName: "Trail Atlas",
  keywords: [
    "GR 11",
    "Senda Pirenaica",
    "Trans-Pyrenean Trail",
    "Pyrenees",
    "hiking atlas",
    "long-distance trail",
    "elevation profile",
    "MapLibre",
    "OpenStreetMap",
  ],
  authors: [{ name: "Trail Atlas" }],
  openGraph: {
    title,
    description,
    siteName: "Trail Atlas",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary",
    title,
    description,
  },
  robots: { index: true, follow: true },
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
