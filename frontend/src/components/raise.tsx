"use client";

// The raise a founder chooses for a report: plan estimate, a quick preset, or any amount in USD.
import React from "react";

const RAISE_KEY = (id: string) => `so_raise_${id}`;

export const formatUsd = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `$${+(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k` : `$${Math.round(n)}`;

/** The raise chosen for a report (null = estimate from the plan). Shared by Investors and the Pitch room. */
export function useRaise(reportKey: string) {
  const [ask, setAskState] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!reportKey) return;
    const v = Number(localStorage.getItem(RAISE_KEY(reportKey)));
    setAskState(Number.isFinite(v) && v > 0 ? v : null);
  }, [reportKey]);
  const setAsk = React.useCallback(
    (v: number | null) => {
      setAskState(v);
      if (!reportKey) return;
      if (v) localStorage.setItem(RAISE_KEY(reportKey), String(v));
      else localStorage.removeItem(RAISE_KEY(reportKey));
    },
    [reportKey],
  );
  return [ask, setAsk] as const;
}

const PRESETS = [5_000, 10_000, 25_000, 50_000, 100_000];

export function RaisePicker({ value, onChange, planned }: { value: number | null; onChange: (v: number | null) => void; planned?: number }) {
  const custom = value && !PRESETS.includes(value) ? String(value) : "";
  const [draft, setDraft] = React.useState(custom);
  React.useEffect(() => setDraft(custom), [custom]);
  const commit = () => {
    const n = Math.round(Number(draft.replace(/[^\d.]/g, "")));
    if (n >= 500) onChange(Math.min(n, 50_000_000));
    else if (!draft.trim() && custom) onChange(null);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
          From my plan{planned && value === null ? ` · ${formatUsd(planned)}` : ""}
        </button>
        {PRESETS.map((n) => (
          <button key={n} type="button" className="chip" aria-pressed={value === n} onClick={() => onChange(n)}>{formatUsd(n)}</button>
        ))}
      </div>
      <div className="relative max-w-[240px]">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-ink-3">$</span>
        <input
          className={`field !h-9 !pl-6 text-[13px] ${custom ? "ring-1 ring-accent" : ""}`}
          inputMode="numeric"
          placeholder="Or type your own amount"
          aria-label="Your raise in US dollars"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d,]/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
      </div>
    </div>
  );
}
