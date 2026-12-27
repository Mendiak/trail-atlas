"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { area, curveMonotoneX, line } from "d3-shape";
import { scaleLinear } from "d3-scale";
import type { ProfileData, Stage } from "@/lib/types";
import { sampleAtDist, type RouteSample } from "@/lib/profile";
import { formatDistTick, formatKm } from "@/lib/format";

export interface HoverPoint {
  lon: number;
  lat: number;
  distM: number;
}

interface ProfilePanelProps {
  profile: ProfileData;
  stages: Stage[];
  selectedStage: number | null;
  expanded: boolean;
  onToggleExpanded: () => void;
  onHoverSample: (s: HoverPoint | null) => void;
  onSelectStage: (n: number) => void;
  onClearStage: () => void;
  /** Human label of the elevation model used, e.g. "EU-DEM 25 m". */
  datasetLabel?: string;
  compact: boolean;
}

interface HoverState {
  sample: RouteSample;
  px: number;
  py: number;
  /** Chart context (stage focus or full route) the hover belongs to. */
  key: string;
}

// Chart colours are CSS tokens (globals.css) so the profile follows light/dark
// without re-rendering: ink line and grayscale area, accent only for hover.
const COLORS = {
  line: "var(--chart-line)",
  areaTop: "var(--chart-area-top)",
  areaBottom: "var(--chart-area-bottom)",
  grid: "var(--chart-grid)",
  axisText: "var(--chart-axis)",
  tick: "var(--chart-tick)",
  stageTick: "var(--chart-stage)",
  landmark: "var(--chart-mark)",
  selectedBand: "var(--ui-accent-soft)",
  hover: "var(--chart-hover)",
  point: "var(--chart-point)",
};

export default function ProfilePanel({
  profile,
  stages,
  selectedStage,
  expanded,
  onToggleExpanded,
  onHoverSample,
  onSelectStage,
  onClearStage,
  datasetLabel = "DEM",
  compact,
}: ProfilePanelProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 900, h: 150 });
  const [hoverRaw, setHoverRaw] = useState<HoverState | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stage = useMemo(
    () => (selectedStage != null ? stages.find((s) => s.number === selectedStage) ?? null : null),
    [selectedStage, stages],
  );

  const domain = useMemo<[number, number]>(
    () => (stage ? [stage.startDistM, stage.endDistM] : [0, profile.totalDistanceM]),
    [stage, profile.totalDistanceM],
  );
  const hoverKey = stage ? `stage-${stage.number}` : "all";
  // Hover state is tied to the chart context, so switching stage/full route
  // hides it immediately without an effect.
  const hover = hoverRaw && hoverRaw.key === hoverKey ? hoverRaw : null;

  const samples = useMemo<RouteSample[]>(() => {
    const out: RouteSample[] = [];
    for (const p of profile.samples) {
      if (p[0] < domain[0] - 100 || p[0] > domain[1] + 100) continue;
      out.push({ index: out.length, distM: p[0], eleM: p[1], stage: p[2], lon: p[3], lat: p[4] });
    }
    return out;
  }, [profile, domain]);

  const minEle = useMemo(() => Math.min(...samples.map((s) => s.eleM)), [samples]);
  const maxEle = useMemo(() => Math.max(...samples.map((s) => s.eleM)), [samples]);

  const compactChart = compact || size.h < 108;
  const margin = {
    top: compactChart ? 8 : 24,
    right: 16,
    left: compactChart ? 8 : 46,
    bottom: compactChart ? 6 : 24,
  };
  const innerW = Math.max(10, size.w - margin.left - margin.right);
  const innerH = Math.max(10, size.h - margin.top - margin.bottom);

  const x = scaleLinear().domain(domain).range([margin.left, margin.left + innerW]);
  const pad = (maxEle - minEle) * 0.12 || 50;
  const y = scaleLinear()
    .domain([Math.max(0, minEle - pad), maxEle + pad])
    .range([margin.top + innerH, margin.top]);

  const linePath = useMemo(
    () =>
      line<RouteSample>()
        .x((d) => x(d.distM))
        .y((d) => y(d.eleM))
        .curve(curveMonotoneX)(samples) || "",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [samples, innerW, innerH, domain[0], domain[1], minEle, maxEle],
  );
  const areaPath = useMemo(
    () =>
      area<RouteSample>()
        .x((d) => x(d.distM))
        .y0(margin.top + innerH)
        .y1((d) => y(d.eleM))
        .curve(curveMonotoneX)(samples) || "",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [samples, innerW, innerH, domain[0], domain[1], minEle, maxEle],
  );

  const xTicks = useMemo(() => {
    if (compactChart) return [];
    const span = domain[1] - domain[0];
    const target = Math.max(3, Math.floor(innerW / 120));
    const raw = span / target;
    const steps = [5, 10, 20, 25, 50, 100, 200].map((k) => k * 1000);
    let step = steps[steps.length - 1];
    for (const s of steps) {
      if (s >= raw) {
        step = s;
        break;
      }
    }
    const first = Math.ceil(domain[0] / step) * step;
    const ticks: number[] = [];
    for (let v = first; v <= domain[1] + 1; v += step) ticks.push(v);
    return ticks;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domain[0], domain[1], innerW, compactChart]);

  const yTicks = useMemo(() => {
    if (compactChart) return [];
    return y.ticks(4).filter((v) => v >= 0 && v <= 5000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minEle, maxEle, innerH, compactChart]);

  // Landmarks in view, thinned so labels don't collide.
  const landmarks = useMemo(() => {
    if (compactChart) return [];
    const inView = profile.landmarks.filter((l) => l.distM >= domain[0] && l.distM <= domain[1]);
    inView.sort((a, b) => b.elevationM - a.elevationM);
    const accepted: typeof inView = [];
    const minGap = stage ? 84 : 118;
    for (const l of inView) {
      const px = x(l.distM);
      if (accepted.every((a) => Math.abs(x(a.distM) - px) > minGap)) accepted.push(l);
      if (accepted.length >= Math.max(2, Math.floor(innerW / minGap))) break;
    }
    accepted.sort((a, b) => a.distM - b.distM);
    return accepted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.landmarks, domain[0], domain[1], innerW, compactChart, stage]);

  const handleMove = useCallback(
    (clientX: number, rect: DOMRect) => {
      const px = Math.max(margin.left, Math.min(margin.left + innerW, clientX - rect.left));
      const distM = x.invert(px);
      const sample = sampleAtDist(profile, distM);
      const py = y(sample.eleM);
      setHoverRaw({ sample, px, py, key: hoverKey });
      onHoverSample({ lon: sample.lon, lat: sample.lat, distM });
    },
    [margin.left, innerW, x, y, profile, onHoverSample, hoverKey],
  );

  const handleLeave = useCallback(() => {
    setHoverRaw(null);
    onHoverSample(null);
  }, [onHoverSample]);

  const handleClick = useCallback(() => {
    if (hover) onSelectStage(hover.sample.stage);
  }, [hover, onSelectStage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGSVGElement>) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Escape") return;
      e.preventDefault();
      if (e.key === "Escape") {
        handleLeave();
        return;
      }
      const current = hover?.sample.distM ?? (domain[0] + domain[1]) / 2;
      const stepM = (domain[1] - domain[0]) / 120;
      const next = Math.max(domain[0], Math.min(domain[1], current + (e.key === "ArrowRight" ? stepM : -stepM)));
      const sample = sampleAtDist(profile, next);
      setHoverRaw({ sample, px: x(next), py: y(sample.eleM), key: hoverKey });
      onHoverSample({ lon: sample.lon, lat: sample.lat, distM: next });
    },
    [hover, domain, profile, x, y, onHoverSample, handleLeave, hoverKey],
  );

  const gradientId = "ta-profile-gradient";
  const hoverStage = hover ? stage ?? stages.find((s) => s.number === hover.sample.stage) : null;

  return (
    <section
      aria-label="Elevation profile"
      className="ta-profile-card pointer-events-auto flex flex-col overflow-hidden"
    >
      <header className="flex items-center justify-between gap-3 px-4 pt-2.5 pb-1 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="ta-eyebrow hidden sm:inline">Elevation profile</span>
          {stage ? (
            <button
              type="button"
              onClick={onClearStage}
              className="group inline-flex min-w-0 items-center gap-2 rounded-full border border-line-strong bg-card py-1 pr-1.5 pl-3 text-[11.5px] font-medium text-ink transition hover:border-ink"
              title="Back to the complete route profile"
            >
              <span className="truncate">
                Stage {stage.number} · {formatKm(stage.startDistM)} → {formatKm(stage.endDistM)}
              </span>
              <span className="shrink-0 rounded-full bg-chip px-1.5 py-0.5 text-[10px] text-muted group-hover:bg-ink group-hover:text-on-ink">
                full route ✕
              </span>
            </button>
          ) : (
            <span className="truncate text-[11.5px] text-muted">
              {formatKm(profile.totalDistanceM)} · {minEle.toLocaleString("en-US")}–{maxEle.toLocaleString("en-US")} m
              <span className="mx-1.5 text-faint">·</span>
              <span className="hidden sm:inline">calculated from {datasetLabel} · hover to sync with the map</span>
              <span className="sm:hidden">hover to sync</span>
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={expanded ? "Collapse elevation profile" : "Expand elevation profile"}
            aria-expanded={expanded}
            className="ta-icon-btn"
            title={expanded ? "Collapse profile" : "Expand profile"}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path
                d={expanded ? "M3 9l4-4 4 4" : "M3 5l4 4 4-4"}
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </header>

      <div ref={wrapRef} className="relative min-h-0 flex-1">
        <svg
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="block h-full w-full touch-none outline-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
          role="img"
          tabIndex={0}
          aria-label={
            stage
              ? `Elevation profile of stage ${stage.number}, ${stage.from} to ${stage.to}. Use arrow keys to inspect.`
              : "Elevation profile of the complete GR 11. Use arrow keys to inspect."
          }
          onPointerMove={(e) => handleMove(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={handleLeave}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={COLORS.areaTop} />
              <stop offset="100%" stopColor={COLORS.areaBottom} />
            </linearGradient>
          </defs>

          {/* baseline & horizontal grid */}
          {yTicks.map((t) => (
            <g key={`y-${t}`}>
              <line
                x1={margin.left}
                x2={margin.left + innerW}
                y1={y(t)}
                y2={y(t)}
                stroke={COLORS.grid}
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : "2 3"}
              />
              <text
                x={margin.left - 8}
                y={y(t) + 3}
                textAnchor="end"
                fontSize={10}
                fill={COLORS.axisText}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {t.toLocaleString("en-US")}
              </text>
            </g>
          ))}

          {/* stage boundaries (full route view) */}
          {!stage && !compactChart && (
            <g>
              {profile.stageBounds.map((b, i) => {
                const px = x(b.endM);
                const startPx = x(b.startM);
                const w = px - startPx;
                return (
                  <g key={b.stage}>
                    {i > 0 && i < profile.stageBounds.length && (
                      <line
                        x1={px}
                        x2={px}
                        y1={margin.top - 2}
                        y2={margin.top + innerH}
                        stroke={COLORS.grid}
                        strokeWidth={1}
                      />
                    )}
                    {w > 17 && (
                      <text
                        x={(startPx + px) / 2}
                        y={margin.top - 9}
                        textAnchor="middle"
                        fontSize={8.5}
                        fill={COLORS.stageTick}
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {b.stage}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* selected stage band (only relevant in full view, kept for safety) */}
          {stage && (
            <rect
              x={margin.left}
              y={margin.top}
              width={innerW}
              height={innerH}
              fill={COLORS.selectedBand}
            />
          )}

          <path d={areaPath} fill={`url(#${gradientId})`} />
          <path d={linePath} fill="none" stroke={COLORS.line} strokeWidth={stage ? 1.9 : 1.5} strokeLinejoin="round" strokeLinecap="round" />

          {/* x axis */}
          {xTicks.map((t) => (
            <g key={`x-${t}`}>
              <line x1={x(t)} x2={x(t)} y1={margin.top + innerH} y2={margin.top + innerH + 4} stroke={COLORS.tick} />
              <text
                x={x(t)}
                y={margin.top + innerH + 16}
                textAnchor={t === domain[1] ? "end" : t === domain[0] ? "start" : "middle"}
                fontSize={10}
                fill={COLORS.axisText}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {stage ? formatDistTick(t) : t === 0 ? "0" : `${Math.round(t / 1000)} km`}
              </text>
            </g>
          ))}

          {/* landmark annotations */}
          {landmarks.map((l) => {
            const px = x(l.distM);
            const py = Math.max(margin.top + 12, y(l.elevationM) - 14);
            return (
              <g key={`${l.name}-${l.distM}`}>
                <line x1={px} x2={px} y1={py + 4} y2={y(l.elevationM) - 3} stroke={COLORS.landmark} strokeWidth={0.8} strokeDasharray="2 2" opacity={0.6} />
                <circle cx={px} cy={y(l.elevationM)} r={2.6} fill={COLORS.point} stroke={COLORS.landmark} strokeWidth={1.3} />
                <text
                  x={px}
                  y={py}
                  textAnchor={px < margin.left + 60 ? "start" : px > margin.left + innerW - 60 ? "end" : "middle"}
                  fontSize={9.5}
                  fill={COLORS.landmark}
                  style={{ fontFamily: "var(--font-sans)", letterSpacing: "0.01em" }}
                >
                  {l.name.length > 24 ? `${l.name.slice(0, 22)}…` : l.name}
                  <tspan fill={COLORS.axisText}> {l.elevationM.toLocaleString("en-US")} m</tspan>
                </text>
              </g>
            );
          })}

          {/* hover crosshair */}
          {hover && (
            <g pointerEvents="none">
              <line x1={hover.px} x2={hover.px} y1={margin.top} y2={margin.top + innerH} stroke={COLORS.hover} strokeWidth={1} strokeDasharray="3 3" opacity={0.75} />
              <circle cx={hover.px} cy={hover.py} r={6.5} fill={COLORS.selectedBand} />
              <circle cx={hover.px} cy={hover.py} r={3.6} fill={COLORS.point} stroke={COLORS.hover} strokeWidth={2} />
            </g>
          )}
        </svg>

        {/* hover tooltip */}
        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-line-strong bg-card px-3 py-2"
            style={{
              left: Math.max(88, Math.min(size.w - 88, hover.px)),
              top: Math.max(2, hover.py - 68),
            }}
          >
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-[13px] font-semibold text-ink tabular-nums">{Math.round(hover.sample.eleM).toLocaleString("en-US")} m</span>
              <span className="text-[11px] text-muted tabular-nums">{formatKm(hover.sample.distM)}</span>
            </div>
            <div className="mt-0.5 text-[10.5px] whitespace-nowrap text-faint">
              {hoverStage ? `Stage ${hoverStage.number} · ${hoverStage.from} → ${hoverStage.to}` : `Stage ${hover.sample.stage}`}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
