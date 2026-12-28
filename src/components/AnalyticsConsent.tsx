"use client";

import Script from "next/script";
import Link from "next/link";
import { useSyncExternalStore } from "react";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;
const STORAGE_KEY = "ta-analytics-consent";

type Consent = "granted" | "denied" | null;

const listeners = new Set<() => void>();
let cached: Consent | undefined;

function readConsent(): Consent {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "granted" || stored === "denied" ? stored : null;
  } catch {
    return null;
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): Consent {
  if (cached === undefined) cached = readConsent();
  return cached;
}

function getServerSnapshot(): "loading" {
  return "loading";
}

function decide(value: Exclude<Consent, null>) {
  cached = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Ignore storage failures; the choice still applies for this page view.
  }
  for (const listener of listeners) listener();
}

/**
 * Consent-gated Google Analytics 4. The tag is only injected after the visitor
 * explicitly accepts analytics cookies; the choice is remembered locally.
 */
export default function AnalyticsConsent() {
  const consent = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (!GA_ID) return null;

  return (
    <>
      {consent === "granted" && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
          </Script>
        </>
      )}
      {consent === null && (
        <div
          role="dialog"
          aria-label="Analytics cookies"
          className="fixed bottom-3 left-3 z-[100] w-[min(92vw,340px)] rounded-lg border border-line bg-card p-3.5 text-[12px] leading-relaxed text-muted shadow-lg"
        >
          <p>
            Trail Atlas would like to use Google Analytics cookies to understand how the atlas is used.
            Nothing is collected unless you accept.{" "}
            <Link href="/privacy" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              Privacy
            </Link>
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => decide("granted")}
              className="ta-btn-primary h-8 px-3 text-[12px]"
            >
              Accept analytics
            </button>
            <button
              type="button"
              onClick={() => decide("denied")}
              className="inline-flex h-8 items-center rounded-md border border-line-strong px-3 text-[12px] font-medium text-ink transition hover:bg-wash"
            >
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  );
}
