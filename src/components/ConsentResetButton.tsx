"use client";

/**
 * Clears the stored analytics choice and reloads so the consent banner appears
 * again. Used from the privacy page so visitors can change their mind.
 */
export default function ConsentResetButton() {
  return (
    <button
      type="button"
      onClick={() => {
        try {
          localStorage.removeItem("ta-analytics-consent");
        } catch {
          // Storage may be unavailable; nothing else to clear in that case.
        }
        window.location.reload();
      }}
      className="inline-flex h-9 items-center rounded-md border border-line-strong px-3.5 text-[12.5px] font-medium text-ink transition hover:bg-wash"
    >
      Reset analytics consent
    </button>
  );
}
