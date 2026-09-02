export type LiveMetricPoint = {
  t: number;
  online: number;
  requests: number;
  errors: number;
  orders: number;
  members?: number;
  active?: number;
  developers?: number;
  customers?: number;
  products?: number;
};

type SeriesKey =
  | "online"
  | "requests"
  | "errors"
  | "orders"
  | "members"
  | "active"
  | "developers"
  | "customers"
  | "products";

const RATE_SERIES: Array<{ key: SeriesKey; label: string; color: string }> = [
  { key: "online", label: "کاربران آنلاین", color: "#123274" },
  { key: "requests", label: "درخواست‌ها", color: "#0f9d8e" },
  { key: "errors", label: "خطاها", color: "#dc2626" },
  { key: "orders", label: "سفارش‌ها", color: "#d97706" },
];

const STAT_SERIES: Array<{ key: SeriesKey; label: string; color: string }> = [
  { key: "members", label: "کل اعضا", color: "#2563eb" },
  { key: "active", label: "حساب فعال", color: "#16a34a" },
  { key: "developers", label: "نقش Developer", color: "#7c3aed" },
  { key: "customers", label: "مشتریان سینک‌شده", color: "#0891b2" },
  { key: "products", label: "محصولات سینک‌شده", color: "#db2777" },
];

const MAX_POINTS = 60;

function fa(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("fa-IR");
}

function seriesMax(points: LiveMetricPoint[], series: Array<{ key: SeriesKey }>): number {
  const values = points.flatMap((point) => series.map((item) => Number(point[item.key]) || 0));
  return Math.max(4, ...values);
}

function yFor(value: number, yMax: number, padTop: number, innerH: number): number {
  return padTop + innerH * (1 - (Number(value) || 0) / yMax);
}

function drawChart(canvas: HTMLCanvasElement, points: LiveMetricPoint[]): void {
  const raw = canvas.getContext("2d");
  if (!raw) {
    return;
  }
  const ctx: CanvasRenderingContext2D = raw;

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 8 || height < 8) {
    return;
  }

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const pad = { top: 16, right: 44, bottom: 28, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const rateMax = Math.ceil(seriesMax(points, RATE_SERIES) * 1.15);
  const statMax = Math.ceil(seriesMax(points, STAT_SERIES) * 1.15);

  ctx.strokeStyle = "rgba(18, 50, 116, 0.08)";
  ctx.lineWidth = 1;
  ctx.font = "11px IRANSans, Tahoma, sans-serif";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i += 1) {
    const y = pad.top + (innerH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + innerW, y);
    ctx.stroke();
    ctx.fillStyle = "#5b6d82";
    ctx.textAlign = "left";
    ctx.fillText(fa(rateMax - (rateMax * i) / 4), 4, y);
    ctx.fillStyle = "#7c8aa0";
    ctx.textAlign = "right";
    ctx.fillText(fa(statMax - (statMax * i) / 4), width - 4, y);
  }

  ctx.fillStyle = "#5b6d82";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("۶۰ ثانیه قبل", pad.left, height - 20);
  ctx.fillText("الان", pad.left + innerW, height - 20);

  if (points.length < 2) {
    return;
  }

  const step = innerW / Math.max(1, MAX_POINTS - 1);

  function strokeSeries(series: Array<{ key: SeriesKey; color: string }>, yMax: number, widthPx: number): void {
    for (const item of series) {
      ctx.beginPath();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = widthPx;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      points.forEach((point, index) => {
        const x = pad.left + index * step + (MAX_POINTS - points.length) * step;
        const y = yFor(Number(point[item.key]) || 0, yMax, pad.top, innerH);
        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();

      const last = points[points.length - 1];
      const x = pad.left + (points.length - 1) * step + (MAX_POINTS - points.length) * step;
      const y = yFor(Number(last[item.key]) || 0, yMax, pad.top, innerH);
      ctx.beginPath();
      ctx.fillStyle = item.color;
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  strokeSeries(STAT_SERIES, statMax, 1.75);
  strokeSeries(RATE_SERIES, rateMax, 2.25);
}

/** Polls live metrics API and renders the developer dashboard chart. */
export function WireLiveMetrics(): void {
  const root = document.querySelector<HTMLElement>("[data-live-metrics]");
  const chart = document.querySelector<HTMLCanvasElement>("[data-live-metrics-canvas]");
  const hasStats = Boolean(document.querySelector("[data-live-stat]"));
  if (!root && !hasStats) {
    return;
  }

  const points: LiveMetricPoint[] = [];
  const valueNodes = new Map<SeriesKey, HTMLElement[]>();

  function bind(attr: string): void {
    document.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((node) => {
      const key = node.getAttribute(attr) as SeriesKey | null;
      if (!key) {
        return;
      }
      const list = valueNodes.get(key) || [];
      list.push(node);
      valueNodes.set(key, list);
    });
  }

  bind("data-live-metric");
  bind("data-live-stat");

  function render(next: LiveMetricPoint[]): void {
    points.splice(0, points.length, ...next.slice(-MAX_POINTS));
    const last = points[points.length - 1];
    if (last) {
      valueNodes.forEach((nodes, key) => {
        const value = last[key];
        if (typeof value !== "number") {
          return;
        }
        const text = fa(value);
        nodes.forEach((node) => {
          node.textContent = text;
        });
      });
    }
    if (chart) {
      drawChart(chart, points);
    }
  }

  document.addEventListener("damoon-live-metrics", (event) => {
    const detail = (event as CustomEvent<{ point?: LiveMetricPoint; history?: LiveMetricPoint[] }>).detail;
    if (!detail) {
      return;
    }

    if (Array.isArray(detail.history) && detail.history.length) {
      render(detail.history);
      return;
    }

    if (detail.point) {
      render([...points, detail.point]);
    }
  });

  if (!chart) {
    return;
  }

  window.addEventListener("resize", () => {
    drawChart(chart, points);
  });

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => drawChart(chart, points)).observe(chart.parentElement || chart);
  }
}
