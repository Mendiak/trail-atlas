"use client";

import { useEffect } from "react";
import { syncStoredTheme, toggleTheme } from "@/lib/theme";

/**
 * Light / dark scheme toggle. Sun and moon are both in the markup and swapped
 * by CSS (see globals.css), so the icon is right even before JS runs.
 */
export default function ThemeToggle() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "color-scheme") syncStoredTheme();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <button
      type="button"
      onClick={() => toggleTheme()}
      aria-label="Switch between light and dark colour scheme"
      title="Light / dark"
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line-strong text-ink transition hover:bg-wash md:h-8 md:w-8"
    >
      <svg className="ta-theme-sun" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
        <circle cx="10" cy="10" r="3.4" />
        <path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M15.5 4.5l-1.4 1.4M5.9 14.1l-1.4 1.4" />
      </svg>
      <svg className="ta-theme-moon" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M16.4 12.3A7 7 0 0 1 7.7 3.6a7 7 0 1 0 8.7 8.7Z" />
      </svg>
    </button>
  );
}
