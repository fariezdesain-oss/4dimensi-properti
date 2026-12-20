import { describe, expect, it } from "vitest";
import {
  formatDateInputLocal,
  getDefaultLast7DaysRange,
  getLastNDaysRange,
  parseHistoryDateRange,
} from "./history-range";

describe("history-range", () => {
  it("formats local dates as YYYY-MM-DD", () => {
    expect(formatDateInputLocal(new Date(2026, 11, 20))).toBe("2026-12-20");
    expect(formatDateInputLocal(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("returns 7 inclusive days for getDefaultLast7DaysRange", () => {
    const ref = new Date(2026, 11, 20);
    expect(getDefaultLast7DaysRange(ref)).toEqual({
      from: "2026-12-14",
      to: "2026-12-20",
    });
  });

  it("returns N inclusive days for getLastNDaysRange", () => {
    const ref = new Date(2026, 11, 20);
    expect(getLastNDaysRange(30, ref)).toEqual({
      from: "2026-11-21",
      to: "2026-12-20",
    });
  });

  it("parses valid YYYY-MM-DD bounds anchored to +07:00 start/end of day", () => {
    const parsed = parseHistoryDateRange("2026-12-14", "2026-12-20");
    expect(parsed.startDate?.toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(parsed.endDate?.toISOString()).toBe("2026-12-20T16:59:59.999Z");
  });

  it("auto-swaps bounds when from is after to", () => {
    const parsed = parseHistoryDateRange("2026-12-20", "2026-12-14");
    expect(parsed.startDate?.toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(parsed.endDate?.toISOString()).toBe("2026-12-20T16:59:59.999Z");
  });

  it("returns null for empty or invalid date strings", () => {
    expect(parseHistoryDateRange("", "invalid")).toEqual({
      startDate: null,
      endDate: null,
    });
    expect(parseHistoryDateRange("2026-99-99", null)).toEqual({
      startDate: null,
      endDate: null,
    });
    const onlyFrom = parseHistoryDateRange("2026-12-14", "");
    expect(onlyFrom.startDate?.toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(onlyFrom.endDate).toBeNull();
  });
});

