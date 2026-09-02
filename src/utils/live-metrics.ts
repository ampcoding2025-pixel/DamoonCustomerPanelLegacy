import { Member, ROLES } from "../models/member";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";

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

const WINDOW_MS = 1000;
const HISTORY_SIZE = 60;

const windowCounters = {
  requests: 0,
  errors: 0,
  orders: 0,
};

const points: LiveMetricPoint[] = [];

let lastStats: Pick<LiveMetricPoint, "members" | "active" | "developers" | "customers" | "products"> = {};

function blankPoint(t = Date.now()): LiveMetricPoint {
  return { t, online: 0, requests: 0, errors: 0, orders: 0 };
}

function seedHistory(): void {
  const now = Date.now();
  for (let i = HISTORY_SIZE - 1; i >= 0; i -= 1) {
    points.push(blankPoint(now - i * WINDOW_MS));
  }
}

seedHistory();

export function RecordLiveRequest(): void {
  windowCounters.requests += 1;
}

export function RecordLiveError(): void {
  windowCounters.errors += 1;
}

export function RecordLiveOrder(): void {
  windowCounters.orders += 1;
}

export function LiveMetricsHistory(): LiveMetricPoint[] {
  return points.map((point) => ({ ...point }));
}

async function loadPanelCounts(): Promise<typeof lastStats> {
  try {
    const [members, active, developers, customers, products] = await Promise.all([
      Member.countDocuments(),
      Member.countDocuments({ isActive: true }),
      Member.countDocuments({ role: ROLES.DEVELOPER }),
      DidarCustomer.countDocuments(),
      DidarProduct.countDocuments({ source: "didar" }),
    ]);
    lastStats = { members, active, developers, customers, products };
  } catch {
    /* keep lastStats */
  }

  return lastStats;
}

export async function TakeLiveMetricSample(online: number): Promise<LiveMetricPoint> {
  const stats = await loadPanelCounts();
  const point: LiveMetricPoint = {
    t: Date.now(),
    online: Math.max(0, online),
    requests: windowCounters.requests,
    errors: windowCounters.errors,
    orders: windowCounters.orders,
    ...stats,
  };

  windowCounters.requests = 0;
  windowCounters.errors = 0;
  windowCounters.orders = 0;

  points.push(point);
  if (points.length > HISTORY_SIZE) {
    points.shift();
  }

  return { ...point };
}

export function StartLiveMetrics(options: {
  onlineCount: () => number;
  publish: (payload: { type: "live-metrics"; point: LiveMetricPoint; history?: LiveMetricPoint[] }) => void;
}): void {
  let busy = false;

  const tick = (): void => {
    if (busy) {
      return;
    }
    busy = true;
    void TakeLiveMetricSample(options.onlineCount())
      .then((point) => {
        options.publish({ type: "live-metrics", point });
      })
      .finally(() => {
        busy = false;
      });
  };

  void tick();
  setInterval(tick, WINDOW_MS);
}
