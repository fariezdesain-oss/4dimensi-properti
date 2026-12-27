export const BOOKED_TO_SOLD_MARKER = "konversi dari dibooking";

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 28;

export interface WeeklyUnitMetricPoint {
  label: string;
  total: number;
  sold: number;
  booked: number;
}

export interface UnitStatusEventInput {
  unitId?: string | null;
  action: string;
  occurredAt: Date | string;
  summary?: string | null;
  convertedFromBooked?: boolean;
  currentUnitsBooked?: number | null;
}

export interface WeeklyUnitMetricsResult {
  weeklySales: WeeklyUnitMetricPoint[];
  totals: {
    sold: number;
    booked: number;
  };
}

function decrementBucket(buckets: number[], startIndex: number): void {
  for (let idx = startIndex; idx >= 0; idx -= 1) {
    if (buckets[idx] > 0) {
      buckets[idx] -= 1;
      return;
    }
  }
}

export function buildWeeklyUnitMetrics(
  events: UnitStatusEventInput[],
  nowMs: number = Date.now()
): WeeklyUnitMetricsResult {
  const soldBuckets = [0, 0, 0, 0];
  const bookedBuckets = [0, 0, 0, 0];
  const perUnitSold = new Map<string, number[]>();
  const perUnitBooked = new Map<
    string,
    { buckets: number[]; maxBooked: number | null }
  >();

  const getOrCreateSold = (unitId: string | null | undefined): number[] => {
    const key = unitId || "__shared__";
    let arr = perUnitSold.get(key);
    if (!arr) {
      arr = [0, 0, 0, 0];
      perUnitSold.set(key, arr);
    }
    return arr;
  };

  const getOrCreateBooked = (
    unitId: string | null | undefined,
    currentUnitsBooked?: number | null
  ): { buckets: number[]; maxBooked: number | null } => {
    const key = unitId || "__shared__";
    let entry = perUnitBooked.get(key);
    const parsedMax =
      typeof currentUnitsBooked === "number" &&
      Number.isFinite(currentUnitsBooked)
        ? Math.max(0, Math.trunc(currentUnitsBooked))
        : null;
    if (!entry) {
      entry = {
        buckets: [0, 0, 0, 0],
        maxBooked: parsedMax,
      };
      perUnitBooked.set(key, entry);
    } else if (entry.maxBooked === null && parsedMax !== null) {
      entry.maxBooked = parsedMax;
    }
    return entry;
  };

  const relevant = events
    .map((evt) => {
      const ts =
        evt.occurredAt instanceof Date
          ? evt.occurredAt.getTime()
          : new Date(evt.occurredAt).getTime();
      return { evt, ts };
    })
    .filter(({ evt, ts }) => {
      if (!Number.isFinite(ts)) return false;
      const diffMs = nowMs - ts;
      if (diffMs < 0) return false;
      const diffDays = Math.floor(diffMs / DAY_MS);
      if (diffDays >= WINDOW_DAYS) return false;
      return (
        evt.action === "sold" ||
        evt.action === "undo_sold" ||
        evt.action === "booked" ||
        evt.action === "undo_booked"
      );
    })
    .sort((a, b) => a.ts - b.ts);

  for (const { evt, ts } of relevant) {
    const diffDays = Math.floor((nowMs - ts) / DAY_MS);
    const idxFromEnd = Math.min(Math.max(Math.floor(diffDays / 7), 0), 3);
    const bucketIndex = 3 - idxFromEnd;

    if (evt.action === "sold") {
      const unitSold = getOrCreateSold(evt.unitId);
      unitSold[bucketIndex] += 1;
      const isConversion =
        evt.convertedFromBooked === true ||
        (typeof evt.summary === "string" &&
          evt.summary.toLowerCase().includes(BOOKED_TO_SOLD_MARKER));
      if (isConversion) {
        const entry = getOrCreateBooked(evt.unitId, evt.currentUnitsBooked);
        decrementBucket(entry.buckets, bucketIndex);
      }
    } else if (evt.action === "undo_sold") {
      const unitSold = getOrCreateSold(evt.unitId);
      decrementBucket(unitSold, bucketIndex);
    } else if (evt.action === "booked") {
      const entry = getOrCreateBooked(evt.unitId, evt.currentUnitsBooked);
      entry.buckets[bucketIndex] += 1;
    } else if (evt.action === "undo_booked") {
      const entry = getOrCreateBooked(evt.unitId, evt.currentUnitsBooked);
      decrementBucket(entry.buckets, bucketIndex);
    }
  }

  for (const arr of perUnitSold.values()) {
    for (let i = 0; i < 4; i += 1) {
      soldBuckets[i] += arr[i];
    }
  }

  for (const entry of perUnitBooked.values()) {
    if (entry.maxBooked !== null) {
      const trackedTotal = entry.buckets.reduce((sum, n) => sum + n, 0);
      let excess = trackedTotal - entry.maxBooked;
      for (let idx = 0; idx < entry.buckets.length && excess > 0; idx += 1) {
        if (entry.buckets[idx] <= 0) continue;
        const trim = Math.min(entry.buckets[idx], excess);
        entry.buckets[idx] -= trim;
        excess -= trim;
      }
    }
    for (let i = 0; i < 4; i += 1) {
      bookedBuckets[i] += entry.buckets[i];
    }
  }

  const weeklySales: WeeklyUnitMetricPoint[] = soldBuckets.map(
    (sold, index) => ({
      label: `Minggu ${index + 1}`,
      total: sold,
      sold,
      booked: bookedBuckets[index],
    })
  );

  return {
    weeklySales,
    totals: {
      sold: soldBuckets.reduce((sum, n) => sum + n, 0),
      booked: bookedBuckets.reduce((sum, n) => sum + n, 0),
    },
  };
}

