import React, { useEffect, useId, useRef, useState } from 'react';
import { HistoryPoint } from '../types/models';
import './OrbitalHistoryChart.css';

interface OrbitalHistoryChartProps {
  history: HistoryPoint[];
  metric?: 'alt_km' | 'inc_deg';
}

const RE_KM = 6378.135;

export const OrbitalHistoryChart: React.FC<OrbitalHistoryChartProps> = ({
  history,
  metric: initialMetric = 'alt_km',
}) => {
  const [metric, setMetric] = useState<'alt_km' | 'inc_deg'>(initialMetric);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgWidth, setSvgWidth] = useState<number>(840);
  const gradId = useId().replace(/:/g, '');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncWidth = () => {
      const w = Math.floor(el.getBoundingClientRect().width || el.clientWidth || 840);
      if (w >= 260) {
        setSvgWidth(w);
      }
    };

    syncWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!history || history.length === 0) {
    return (
      <div className="chart-empty-notice mono">
        No orbital observation epochs recorded for this satellite.
      </div>
    );
  }

  const isAlt = metric === 'alt_km';
  const values = history.map((pt) => (isAlt ? pt.a_km - RE_KM : pt.inc_deg));

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const rawSpan = maxVal - minVal;
  const padSpan = rawSpan > 0 ? rawSpan * 0.12 : isAlt ? 2 : 0.05;
  const domainMin = minVal - padSpan;
  const domainMax = maxVal + padSpan;
  const valRange = domainMax - domainMin || 1;
  const meanVal = values.reduce((acc, v) => acc + v, 0) / values.length;
  const netDelta = values[values.length - 1] - values[0];

  // Responsive coordinate space matching rendered container width for crisp 1:1 circular dots
  const width = svgWidth;
  const height = 290;
  const padLeft = 74;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 38;

  const plotWidth = Math.max(120, width - padLeft - padRight);
  const plotHeight = height - padTop - padBottom;

  const points = history.map((pt, i) => {
    const x = padLeft + (i / (history.length - 1 || 1)) * plotWidth;
    const val = isAlt ? pt.a_km - RE_KM : pt.inc_deg;
    const y = padTop + plotHeight - ((val - domainMin) / valRange) * plotHeight;
    return { x, y, pt, val, idx: i };
  });

  // Construct gap-preserving line paths and matching baseline-closed area fills (> 3 days = unobserved gap)
  const segments: { line: string; area: string }[] = [];
  let segPoints: typeof points = [];

  const flushSegment = () => {
    if (segPoints.length === 0) return;
    const line = segPoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const baselineY = (padTop + plotHeight).toFixed(1);
    const first = segPoints[0];
    const last = segPoints[segPoints.length - 1];
    const area =
      segPoints.length > 1
        ? `${line} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`
        : '';
    segments.push({ line, area });
    segPoints = [];
  };

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    if (i > 0) {
      const prev = points[i - 1];
      const prevMs = new Date(prev.pt.date).getTime();
      const currMs = new Date(curr.pt.date).getTime();
      const diffDays = (currMs - prevMs) / (1000 * 60 * 60 * 24);
      if (diffDays > 3) {
        flushSegment();
      }
    }
    segPoints.push(curr);
  }
  flushSegment();

  const yTicks = [0, 0.33, 0.67, 1].map((frac) => ({
    val: domainMin + valRange * frac,
    y: padTop + plotHeight * (1 - frac),
  }));

  const xTickIndices = Array.from(
    new Set([
      0,
      Math.floor((history.length - 1) * 0.33),
      Math.floor((history.length - 1) * 0.67),
      history.length - 1,
    ])
  ).filter((idx) => idx >= 0 && idx < points.length);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft - 14 || relX > width - padRight + 14) {
      setHoveredIdx(null);
      return;
    }

    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const dist = Math.abs(points[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = i;
      }
    }
    setHoveredIdx(nearestIdx);
  };

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;
  const hoveredLeftPct = hovered ? (hovered.x / width) * 100 : 50;
  const flipBelow = hovered ? hovered.y < 76 : false;
  const horizontalAnchorClass =
    hoveredLeftPct < 16 ? 'anchor-left' : hoveredLeftPct > 84 ? 'anchor-right' : 'anchor-center';

  return (
    <div className="orbital-history-chart-card">
      <div className="chart-header">
        <div className="chart-title-group">
          <h4 className="chart-heading font-editorial">Historical Brouwer Mean Elements</h4>
          <span className="chart-subheading mono text-muted">
            {history.length} epochs · {history[0]?.date} to {history[history.length - 1]?.date}
          </span>
        </div>

        <div className="chart-metric-toggle" role="group" aria-label="Orbital Metric Selector">
          <button
            type="button"
            className={`metric-toggle-btn mono ${isAlt ? 'active' : ''}`}
            onClick={() => {
              setMetric('alt_km');
              setHoveredIdx(null);
            }}
          >
            Altitude (km)
          </button>
          <button
            type="button"
            className={`metric-toggle-btn mono ${!isAlt ? 'active' : ''}`}
            onClick={() => {
              setMetric('inc_deg');
              setHoveredIdx(null);
            }}
          >
            Inclination (deg)
          </button>
        </div>
      </div>

      {/* Telemetry Summary Strip */}
      <div className="chart-summary-ribbon mono">
        <div className="csr-cell">
          <span className="csr-label">MINIMUM</span>
          <span className="csr-value">
            {minVal.toFixed(isAlt ? 2 : 4)} {isAlt ? 'km' : '°'}
          </span>
        </div>
        <div className="csr-cell">
          <span className="csr-label">MEAN VALUE</span>
          <span className="csr-value">
            {meanVal.toFixed(isAlt ? 2 : 4)} {isAlt ? 'km' : '°'}
          </span>
        </div>
        <div className="csr-cell">
          <span className="csr-label">MAXIMUM</span>
          <span className="csr-value">
            {maxVal.toFixed(isAlt ? 2 : 4)} {isAlt ? 'km' : '°'}
          </span>
        </div>
        <div className="csr-cell">
          <span className="csr-label">NET CHANGE</span>
          <span className={`csr-value ${netDelta >= 0 ? 'text-cyan' : 'text-danger'}`}>
            {netDelta >= 0 ? '+' : ''}
            {netDelta.toFixed(isAlt ? 2 : 4)} {isAlt ? 'km' : '°'}
          </span>
        </div>
      </div>

      <div ref={containerRef} className="chart-canvas-container">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="history-svg"
          onMouseMove={handleSvgMouseMove}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id={`history-area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(21, 149, 173, 0.20)" />
              <stop offset="100%" stopColor="rgba(21, 149, 173, 0.01)" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y-Axis Ticks */}
          {yTicks.map((tick, idx) => (
            <g key={idx} className="chart-grid-line">
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="rgba(41, 43, 39, 0.09)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 10}
                y={tick.y + 4}
                textAnchor="end"
                className="axis-label mono"
              >
                {tick.val.toFixed(isAlt ? 1 : 3)}
                {isAlt ? ' km' : '°'}
              </text>
            </g>
          ))}

          {/* X-Axis Baseline */}
          <line
            x1={padLeft}
            y1={padTop + plotHeight}
            x2={width - padRight}
            y2={padTop + plotHeight}
            stroke="rgba(41, 43, 39, 0.16)"
          />

          {/* Shaded Area Under Continuous Segments */}
          {segments.map((seg, sIdx) =>
            seg.area ? (
              <path
                key={`area-${sIdx}`}
                d={seg.area}
                fill={`url(#history-area-${gradId})`}
              />
            ) : null
          )}

          {/* Active Vertical Crosshair Guide */}
          {hovered && (
            <line
              x1={hovered.x}
              y1={padTop}
              x2={hovered.x}
              y2={padTop + plotHeight}
              stroke="rgba(21, 149, 173, 0.45)"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
          )}

          {/* Segmented Observed Path Lines (preserving real observation gaps) */}
          {segments.map((seg, sIdx) => (
            <path
              key={sIdx}
              d={seg.line}
              fill="none"
              stroke="var(--color-signal-cyan-dim)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="chart-path"
            />
          ))}

          {/* Individual Observation Epoch Marks */}
          {points.map((p) => {
            const isHovered = hoveredIdx === p.idx;
            return (
              <g key={p.idx}>
                {isHovered && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={10}
                    fill="rgba(57, 189, 213, 0.22)"
                    stroke="rgba(21, 149, 173, 0.65)"
                    strokeWidth="1"
                    className="chart-point-halo"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 5.2 : 3}
                  fill={isHovered ? 'var(--color-signal-cyan)' : 'var(--color-primary-ink)'}
                  stroke="var(--color-warm-white)"
                  strokeWidth={isHovered ? 1.8 : 1.2}
                  className="chart-point"
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={12}
                  fill="transparent"
                  className="chart-point-hit"
                  onMouseEnter={() => setHoveredIdx(p.idx)}
                />
              </g>
            );
          })}

          {/* Evenly Spaced X-Axis Date Labels */}
          {xTickIndices.map((idx, posIdx) => {
            const pt = points[idx];
            const textAnchor =
              posIdx === 0 ? 'start' : posIdx === xTickIndices.length - 1 ? 'end' : 'middle';
            return (
              <text
                key={idx}
                x={pt.x}
                y={height - 10}
                textAnchor={textAnchor}
                className="axis-label mono text-muted"
              >
                {pt.pt.date}
              </text>
            );
          })}
        </svg>

        {/* Anchored Floating Hover Tooltip Positioned Directly Over the Hovered Dot */}
        {hovered && (
          <div
            className={`chart-tooltip mono ${horizontalAnchorClass} ${flipBelow ? 'flip-below' : 'above-dot'}`}
            style={{
              left: `${hoveredLeftPct.toFixed(2)}%`,
              top: `${hovered.y.toFixed(1)}px`,
            }}
            role="tooltip"
          >
            <div className="tooltip-row-top">
              <span className="tooltip-date">{hovered.pt.date}</span>
              <span className="tooltip-val">
                {isAlt
                  ? `${(hovered.pt.a_km - RE_KM).toFixed(2)} km`
                  : `${hovered.pt.inc_deg.toFixed(4)}°`}
              </span>
            </div>
            <div className="tooltip-row-sub">
              <span>a: {hovered.pt.a_km.toFixed(2)} km</span>
              <span>i: {hovered.pt.inc_deg.toFixed(3)}°</span>
            </div>
          </div>
        )}
      </div>

      <div className="chart-footer-caption mono text-muted">
        <span>Gaps in path denote unobserved intervals (&gt;3d). No artificial interpolation applied.</span>
        <span>Reference frame: TEME Brouwer WGS-72</span>
      </div>
    </div>
  );
};
