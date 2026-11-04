import React, { useState } from 'react';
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
  const [hoveredPoint, setHoveredPoint] = useState<HistoryPoint | null>(null);

  if (!history || history.length === 0) {
    return (
      <div className="chart-empty-notice mono">
        No orbital observation epochs recorded for this satellite.
      </div>
    );
  }

  // Calculate values
  const values = history.map((pt) =>
    metric === 'alt_km' ? pt.a_km - RE_KM : pt.inc_deg
  );

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const valRange = maxVal - minVal || 1;

  // Chart dimensions
  const width = 800;
  const height = 260;
  const padLeft = 70;
  const padRight = 30;
  const padTop = 30;
  const padBottom = 40;

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  // Map points to SVG coordinates
  const points = history.map((pt, i) => {
    const x = padLeft + (i / (history.length - 1 || 1)) * plotWidth;
    const val = metric === 'alt_km' ? pt.a_km - RE_KM : pt.inc_deg;
    const y = padTop + plotHeight - ((val - minVal) / valRange) * plotHeight;
    return { x, y, pt, val };
  });

  // Construct segmented paths to preserve observation gaps (> 3 calendar days)
  const segments: string[] = [];
  let currentSegment = '';

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    if (i === 0) {
      currentSegment = `M ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    } else {
      const prev = points[i - 1];
      const prevDate = new Date(prev.pt.date).getTime();
      const currDate = new Date(curr.pt.date).getTime();
      const diffDays = (currDate - prevDate) / (1000 * 60 * 60 * 24);

      if (diffDays > 3) {
        // Gap detected: finish current segment and start new one
        if (currentSegment) segments.push(currentSegment);
        currentSegment = `M ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      } else {
        currentSegment += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
    }
  }
  if (currentSegment) segments.push(currentSegment);

  const yTicks = [
    { val: minVal, y: padTop + plotHeight },
    { val: minVal + valRange * 0.5, y: padTop + plotHeight * 0.5 },
    { val: maxVal, y: padTop },
  ];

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
            className={`metric-toggle-btn mono ${metric === 'alt_km' ? 'active' : ''}`}
            onClick={() => setMetric('alt_km')}
          >
            Altitude (km)
          </button>
          <button
            className={`metric-toggle-btn mono ${metric === 'inc_deg' ? 'active' : ''}`}
            onClick={() => setMetric('inc_deg')}
          >
            Inclination (deg)
          </button>
        </div>
      </div>

      <div className="chart-canvas-container">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="history-svg"
          preserveAspectRatio="none"
        >
          {/* Horizontal Grid Lines */}
          {yTicks.map((tick, idx) => (
            <g key={idx} className="chart-grid-line">
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="rgba(41, 43, 39, 0.1)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 10}
                y={tick.y + 4}
                textAnchor="end"
                className="axis-label mono"
              >
                {tick.val.toFixed(metric === 'alt_km' ? 1 : 3)}
                {metric === 'alt_km' ? ' km' : '°'}
              </text>
            </g>
          ))}

          {/* Segmented Observed Path Lines (preserving real observation gaps) */}
          {segments.map((d, sIdx) => (
            <path
              key={sIdx}
              d={d}
              fill="none"
              stroke="var(--color-signal-cyan-dim)"
              strokeWidth="2"
              className="chart-path"
            />
          ))}

          {/* Individual Observation Epoch Marks */}
          {points.map((p, idx) => (
            <circle
              key={idx}
              cx={p.x}
              cy={p.y}
              r={hoveredPoint?.date === p.pt.date ? 5 : 2.5}
              fill={hoveredPoint?.date === p.pt.date ? 'var(--color-signal-cyan)' : 'var(--color-primary-ink)'}
              stroke="var(--color-paper)"
              strokeWidth="1"
              className="chart-point"
              onMouseEnter={() => setHoveredPoint(p.pt)}
              onMouseLeave={() => setHoveredPoint(null)}
            />
          ))}

          {/* X Axis Date labels */}
          <text x={padLeft} y={height - 10} className="axis-label mono text-muted">
            {history[0]?.date}
          </text>
          <text
            x={width - padRight}
            y={height - 10}
            textAnchor="end"
            className="axis-label mono text-muted"
          >
            {history[history.length - 1]?.date}
          </text>
        </svg>

        {/* Hover Tooltip */}
        {hoveredPoint && (
          <div className="chart-tooltip mono" role="tooltip">
            <span className="tooltip-date">{hoveredPoint.date}</span>
            <span className="tooltip-val">
              {metric === 'alt_km'
                ? `Alt: ${(hoveredPoint.a_km - RE_KM).toFixed(2)} km`
                : `Inc: ${hoveredPoint.inc_deg.toFixed(4)}°`}
            </span>
            <span className="tooltip-sma">
              a: {hoveredPoint.a_km.toFixed(2)} km
            </span>
          </div>
        )}
      </div>

      <div className="chart-footer-caption mono text-muted">
        <span>Gaps in path denote unobserved intervals. No artificial interpolation applied.</span>
        <span>Reference frame: TEME Brouwer WGS-72</span>
      </div>
    </div>
  );
};
