import { useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";

export interface ContributionMetric {
  key: string;
  label: string;
  values: number[];
  summary: string;
  format?: (value: number) => string;
}

interface CellContributionChartProps {
  metrics: ContributionMetric[];
  labels: string[];
  title: string;
  caption: string;
  rows?: number;
}

function niceMax(maximum: number): number {
  if (!(maximum > 0)) return 4;
  const power = Math.pow(10, Math.floor(Math.log10(maximum)));
  const factors = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
  const candidates = factors.map((factor) => factor * power).filter((value) => value >= maximum && value % 4 === 0);
  return candidates.length > 0 ? Math.min(...candidates) : 10 * power;
}

function filledCells(value: number, top: number, rows: number): number {
  if (value <= 0) return 0;
  return Math.min(rows, Math.max(1, Math.round((value / top) * rows)));
}

export default function CellContributionChart({
  metrics,
  labels,
  title,
  caption,
  rows = 12,
}: CellContributionChartProps) {
  const [selectedMetric, setSelectedMetric] = useState(0);
  const [activeColumn, setActiveColumn] = useState(-1);
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const metric = metrics[selectedMetric];

  if (!metric || labels.length === 0) {
    return (
      <section className="admin-chart-empty" aria-label={title}>
        <h2>{title}</h2>
        <p>Chart data is not available yet.</p>
      </section>
    );
  }

  const values = labels.map((_, index) => metric.values[index] ?? 0);
  const top = niceMax(Math.max(0, ...values));
  const levels = values.map((value) => filledCells(value, top, rows));
  const format = metric.format ?? ((value: number) => Math.round(value).toLocaleString());
  const safeColumn = Math.max(0, activeColumn);
  const marker = ((safeColumn + 0.5) / labels.length) * 100;
  const tooltipTop = (1 - (activeColumn >= 0 ? levels[activeColumn] ?? 0 : 0) / rows) * 100;

  function handlePlotKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      setActiveColumn(-1);
      return;
    }
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    setActiveColumn((index) =>
      Math.min(labels.length - 1, Math.max(0, index < 0 ? (step > 0 ? 0 : labels.length - 1) : index + step)),
    );
  }

  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = (selectedMetric + step + metrics.length) % metrics.length;
    setSelectedMetric(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <section className={"admin-trend" + (activeColumn >= 0 ? " is-active" : "")} aria-label={title}>
      <header className="admin-trend-header">
        <div>
          <h2>{title}</h2>
          <p>{caption}</p>
        </div>
        <span className="admin-trend-badge">{metric.label}</span>
      </header>

      <div className="admin-trend-chart">
        <div className="admin-trend-axis" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25].map((fraction) => (
            <span key={fraction} style={{ top: (1 - fraction) * 100 + "%" }}>
              {format(top * fraction)}
            </span>
          ))}
        </div>
        <div
          className="admin-trend-plot"
          tabIndex={0}
          role="img"
          aria-label={metric.label + ". " + labels.map((label, index) => label + ": " + format(values[index] ?? 0)).join(", ")}
          onKeyDown={handlePlotKey}
          onPointerLeave={() => setActiveColumn(-1)}
          onBlur={() => setActiveColumn(-1)}
        >
          {[0.25, 0.5, 0.75, 1].map((fraction) => (
            <span
              key={fraction}
              className="admin-trend-gridline"
              style={{ top: (1 - fraction) * 100 + "%" }}
              aria-hidden="true"
            />
          ))}
          {levels.map((level, column) => (
            <div
              key={metric.key + ":" + labels[column]}
              className={"admin-trend-column" + (column === activeColumn ? " is-active" : "")}
              onPointerEnter={() => setActiveColumn(column)}
              onPointerDown={() => setActiveColumn(column)}
            >
              {Array.from({ length: rows }, (_, row) => (
                <span
                  key={row}
                  className={"admin-trend-cell" + (row < level ? " is-filled" : "") + (row === level - 1 && level < rows ? " is-cap" : "")}
                  style={{ "--column": column, "--row": row, "--delay": column * 11 + row * 16 + "ms" } as CSSProperties}
                  aria-hidden="true"
                />
              ))}
            </div>
          ))}
          <span className="admin-trend-marker" style={{ left: marker + "%" }} aria-hidden="true" />
          <div
            className={"admin-trend-tooltip" + (marker > 66 ? " flips-left" : "")}
            style={{ left: marker + "%", top: "clamp(24px," + tooltipTop + "%,calc(100% - 24px))" }}
            aria-live="polite"
          >
            <span>{activeColumn >= 0 ? labels[activeColumn] : ""}</span>
            <strong>{activeColumn >= 0 ? format(values[activeColumn] ?? 0) : ""}</strong>
          </div>
        </div>
        <div className="admin-trend-labels" aria-hidden="true">
          {labels.map((label, index) => (
            <span key={label} style={{ left: ((index + 0.5) / labels.length) * 100 + "%" }}>
              {index % 2 === 0 ? label : ""}
            </span>
          ))}
          <span className="admin-trend-date-pin" style={{ left: marker + "%" }}>
            {activeColumn >= 0 ? labels[activeColumn] : ""}
          </span>
        </div>
      </div>

      <div className="admin-trend-metrics" style={{ "--selected-metric": selectedMetric } as CSSProperties} role="tablist" aria-label="Audit activity metric" onKeyDown={handleTabKey}>
        <span className="admin-trend-indicator" style={{ transform: "translateX(" + selectedMetric * 100 + "%)" }} aria-hidden="true" />
        {metrics.map((item, index) => (
          <button
            key={item.key}
            ref={(node) => { tabButtons.current[index] = node; }}
            type="button"
            role="tab"
            aria-selected={index === selectedMetric}
            tabIndex={index === selectedMetric ? 0 : -1}
            className="admin-trend-metric"
            onClick={() => {
              setSelectedMetric(index);
              setActiveColumn(-1);
            }}
          >
            <span className="admin-trend-metric-label">{item.label}</span>
            <strong>{item.summary}</strong>
            <span className="admin-trend-metric-note">within latest 100 records</span>
          </button>
        ))}
      </div>
    </section>
  );
}
