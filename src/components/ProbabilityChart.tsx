import type { ApexOptions } from "apexcharts";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import Chart from "react-apexcharts";
import {
  asPercent,
  COLUMN_COUNT,
  setProbability,
  TOTAL,
  UNITS_PER_PERCENT,
} from "../functions/probabilities";
import type { Week } from "../functions/probabilities";

const COLUMNS = Array.from({ length: COLUMN_COUNT }, (_, i) => `Bar ${i + 1}`);
const COLUMN_WIDTH = "52%";
const BAR_COLOR = "#8061e8";
const LOCKED_COLOR = "#8791a3";

type Plot = { left: number; top: number; width: number; height: number };
type Drag = { index: number; pointerId: number; units: number };

export default function ProbabilityChart({
  week,
  canEdit,
  onChange,
}: {
  week: Week;
  canEdit: boolean;
  onChange: (index: number, units: number) => void;
}) {
  const chart = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    const node = chart.current;
    if (!node) return;

    function measurePlot() {
      if (!node) return;
      // Use Apex's rendered grid so labels and resizing don't skew the overlay.
      const lines = Array.from(
        node.querySelectorAll<SVGLineElement>("line.apexcharts-gridline"),
      ).filter((line) => line.y1.baseVal.value === line.y2.baseVal.value);
      if (lines.length < 2) return;
      const origin = node.getBoundingClientRect();
      const rects = lines.map((line) => line.getBoundingClientRect());
      const left = Math.min(...rects.map((rect) => rect.left));
      const top = Math.min(...rects.map((rect) => rect.top));
      const width = Math.max(...rects.map((rect) => rect.right)) - left;
      const height = Math.max(...rects.map((rect) => rect.bottom)) - top;
      if (width <= 0 || height <= 0) return;
      const next = {
        left: left - origin.left,
        top: top - origin.top,
        width,
        height,
      };
      setPlot((previous) =>
        previous &&
        previous.left === next.left &&
        previous.top === next.top &&
        previous.width === next.width &&
        previous.height === next.height
          ? previous
          : next,
      );
    }

    // Apex replaces its SVG when it redraws, including on parent resize.
    const observer = new MutationObserver(measurePlot);
    observer.observe(node, { childList: true, subtree: true });
    measurePlot();
    return () => observer.disconnect();
  }, []);

  const options = useMemo<ApexOptions>(
    () => ({
      chart: {
        toolbar: { show: false },
        animations: { enabled: false },
        accessibility: { enabled: false },
        parentHeightOffset: 0,
        foreColor: "currentColor",
      },
      plotOptions: {
        bar: { columnWidth: COLUMN_WIDTH, distributed: true },
      },
      colors: week.locked.map((locked) => (locked ? LOCKED_COLOR : BAR_COLOR)),
      dataLabels: { enabled: false },
      legend: { show: false },
      tooltip: { enabled: false },
      states: { hover: { filter: { type: "none" } } },
      fill: { type: "solid", opacity: 1 },
      grid: { borderColor: "oklch(var(--bc) / 0.2)" },
      xaxis: {
        categories: COLUMNS,
        axisTicks: { show: false },
        axisBorder: { show: false },
        tooltip: { enabled: false },
      },
      yaxis: {
        min: 0,
        max: 100,
        tickAmount: 4,
        labels: { formatter: (value) => `${value}%` },
      },
    }),
    [week.locked],
  );

  function unitsAt(clientY: number) {
    const rect = overlay.current?.getBoundingClientRect();
    if (!rect?.height) return 0;
    // Drag in tenths of a percentage point; fields support finer edits.
    const tenths = Math.round(((rect.bottom - clientY) / rect.height) * 1000);
    return Math.min(TOTAL, Math.max(0, tenths * (UNITS_PER_PERCENT / 10)));
  }

  function startDrag(event: PointerEvent<HTMLDivElement>, index: number) {
    if (event.button !== 0 || drag || !canEdit || week.locked[index]) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      index,
      pointerId: event.pointerId,
      units: unitsAt(event.clientY),
    });
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const { pointerId, clientY } = event;
    if (drag?.pointerId !== pointerId) return;
    const units = unitsAt(clientY);
    setDrag((current) =>
      current?.pointerId === pointerId && current.units !== units
        ? { ...current, units }
        : current,
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    if (drag?.pointerId !== event.pointerId) return;
    if (commit) onChange(drag.index, unitsAt(event.clientY));
    setDrag(null);
  }

  const preview = drag ? setProbability(week, drag.index, drag.units) : null;
  const data = week.values.map((value, index) =>
    asPercent(drag?.index === index && preview ? preview[index] : value),
  );

  return (
    <div className="relative select-none" aria-hidden="true">
      <div ref={chart}>
        <Chart
          options={options}
          series={[{ name: "Probability", data }]}
          type="bar"
          height={300}
        />
      </div>
      {plot && (
        <div ref={overlay} className="absolute grid grid-cols-5" style={plot}>
          {COLUMNS.map((name, index) => {
            const editable = canEdit && !week.locked[index];
            return (
              <div
                key={name}
                className={`relative flex justify-center ${
                  editable
                    ? "cursor-ns-resize touch-none"
                    : "cursor-not-allowed"
                }`}
                onPointerDown={(event) => startDrag(event, index)}
                onPointerMove={moveDrag}
                onPointerUp={(event) => endDrag(event, true)}
                onPointerCancel={(event) => endDrag(event, false)}
                onLostPointerCapture={(event) => endDrag(event, false)}
              >
                {drag && preview && drag.index !== index && (
                  <div
                    className="pointer-events-none absolute bottom-0 min-h-0.5 border-2 border-dotted border-base-content bg-base-100/20"
                    style={{
                      width: COLUMN_WIDTH,
                      height: `${asPercent(preview[index])}%`,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
