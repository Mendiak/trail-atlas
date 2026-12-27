"use client";

export type Theme = "light" | "dark";

/** Fired on window whenever the effective colour scheme may have changed. */
export const THEME_EVENT = "ta-theme-change";
const STORAGE_KEY = "color-scheme";

function meta(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
}

export function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** The scheme currently rendered: an explicit override, otherwise the OS preference. */
export function readTheme(): Theme {
  const content = meta()?.content;
  if (content === "dark" || content === "light") return content;
  return systemTheme();
}

/**
 * Two-state toggle (system default + explicit opposite, per the dark-mode
 * guidance): flip what is rendered; if the result matches the OS preference
 * again, drop the override so the site follows the system from then on.
 */
export function toggleTheme(): Theme {
  const target: Theme = readTheme() === "dark" ? "light" : "dark";
  const sys = systemTheme();
  const stored = target === sys ? null : target;
  try {
    if (stored) localStorage.setItem(STORAGE_KEY, stored);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be blocked — the override still applies for this page view.
  }
  const m = meta();
  if (m) m.content = stored ?? "light dark";
  window.dispatchEvent(new Event(THEME_EVENT));
  return target;
}

/** Re-read the stored override (e.g. after another tab changed it). */
export function syncStoredTheme(): void {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  const m = meta();
  if (m) m.content = stored === "light" || stored === "dark" ? stored : "light dark";
  window.dispatchEvent(new Event(THEME_EVENT));
}
