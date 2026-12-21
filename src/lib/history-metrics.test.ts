import { describe, expect, it } from "vitest";
import {
  BOOKED_TO_SOLD_MARKER,
  buildWeeklyUnitMetrics,
} from "./history-metrics";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("buildWeeklyUnitMetrics", () => {
  const nowMs = Date.parse("2026-12-21T12:00:00.000Z");
  const daysAgo = (days: number) => new Date(nowMs - days * DAY_MS);

  it("menghitung sold dan booked ke bucket Minggu 1..4 dengan benar", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "sold", occurredAt: daysAgo(25) }, // Minggu 1
        { action: "booked", occurredAt: daysAgo(18) }, // Minggu 2
        { action: "sold", occurredAt: daysAgo(10) }, // Minggu 3
        { action: "sold", occurredAt: daysAgo(2) }, // Minggu 4
        { action: "booked", occurredAt: daysAgo(1) }, // Minggu 4
      ],
      nowMs
    );

    expect(result.weeklySales).toEqual([
      { label: "Minggu 1", total: 1, sold: 1, booked: 0 },
      { label: "Minggu 2", total: 0, sold: 0, booked: 1 },
      { label: "Minggu 3", total: 1, sold: 1, booked: 0 },
      { label: "Minggu 4", total: 1, sold: 1, booked: 1 },
    ]);
    expect(result.totals).toEqual({ sold: 3, booked: 2 });
  });

  it("mengurangi sold saat ada undo_sold di minggu yang sama", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "sold", occurredAt: daysAgo(3) },
        { action: "sold", occurredAt: daysAgo(3) },
        { action: "sold", occurredAt: daysAgo(2) },
        { action: "sold", occurredAt: daysAgo(2) },
        { action: "undo_sold", occurredAt: daysAgo(1) },
        { action: "undo_sold", occurredAt: daysAgo(1) },
        { action: "undo_sold", occurredAt: daysAgo(0.5) },
        { action: "undo_sold", occurredAt: daysAgo(0.2) },
      ],
      nowMs
    );

    expect(result.weeklySales[3]).toEqual({
      label: "Minggu 4",
      total: 0,
      sold: 0,
      booked: 0,
    });
    expect(result.totals).toEqual({ sold: 0, booked: 0 });
  });

  it("mengurangi booked saat ada undo_booked di minggu yang sama", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "booked", occurredAt: daysAgo(4) },
        { action: "booked", occurredAt: daysAgo(3) },
        { action: "undo_booked", occurredAt: daysAgo(1) },
      ],
      nowMs
    );

    expect(result.weeklySales[3]).toEqual({
      label: "Minggu 4",
      total: 0,
      sold: 0,
      booked: 1,
    });
    expect(result.totals).toEqual({ sold: 0, booked: 1 });
  });

  it("menangani undo lintas minggu (sold Minggu 3 + undo_sold Minggu 4)", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "sold", occurredAt: daysAgo(10) }, // Minggu 3
        { action: "undo_sold", occurredAt: daysAgo(1) }, // Minggu 4
      ],
      nowMs
    );

    expect(result.weeklySales[2]).toEqual({
      label: "Minggu 3",
      total: 0,
      sold: 0,
      booked: 0,
    });
    expect(result.weeklySales[3]).toEqual({
      label: "Minggu 4",
      total: 0,
      sold: 0,
      booked: 0,
    });
    expect(result.totals).toEqual({ sold: 0, booked: 0 });
  });

  it("menangani konversi dibooking menjadi terjual (lewat flag maupun marker summary)", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "booked", occurredAt: daysAgo(10) },
        {
          action: "sold",
          occurredAt: daysAgo(2),
          convertedFromBooked: true,
        },
        { action: "booked", occurredAt: daysAgo(5) },
        {
          action: "sold",
          occurredAt: daysAgo(1),
          summary: `Menandai 1 unit terjual (${BOOKED_TO_SOLD_MARKER}) pada Griya Asri.`,
        },
      ],
      nowMs
    );

    expect(result.weeklySales[2]).toEqual({
      label: "Minggu 3",
      total: 0,
      sold: 0,
      booked: 0,
    });
    expect(result.weeklySales[3]).toEqual({
      label: "Minggu 4",
      total: 2,
      sold: 2,
      booked: 0,
    });
    expect(result.totals).toEqual({ sold: 2, booked: 0 });
  });

  it("tidak pernah negatif dan mengabaikan event lebih dari 28 hari atau aksi lain", () => {
    const result = buildWeeklyUnitMetrics(
      [
        { action: "sold", occurredAt: daysAgo(30) },
        { action: "booked", occurredAt: daysAgo(29) },
        { action: "undo_sold", occurredAt: daysAgo(2) },
        { action: "undo_booked", occurredAt: daysAgo(1) },
        { action: "create", occurredAt: daysAgo(1) },
        { action: "update", occurredAt: daysAgo(1) },
        { action: "delete", occurredAt: daysAgo(1) },
      ],
      nowMs
    );

    expect(result.weeklySales).toEqual([
      { label: "Minggu 1", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 2", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 3", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 4", total: 0, sold: 0, booked: 0 },
    ]);
    expect(result.totals).toEqual({ sold: 0, booked: 0 });
  });

  it("merekonsiliasi angka booked per unit terhadap currentUnitsBooked aktual di database", () => {
    const result = buildWeeklyUnitMetrics(
      [
        // u1 punya booking lama yang sudah jadi terjual sebelum ada marker konversi
        {
          unitId: "u1",
          action: "booked",
          occurredAt: daysAgo(3),
          currentUnitsBooked: 0,
        },
        {
          unitId: "u1",
          action: "sold",
          occurredAt: daysAgo(2),
          currentUnitsBooked: 0,
        },
        // u2 punya 2 event booked tapi stok aktual unitsBooked = 1 (sisakan yang terbaru)
        {
          unitId: "u2",
          action: "booked",
          occurredAt: daysAgo(10), // Minggu 3
          currentUnitsBooked: 1,
        },
        {
          unitId: "u2",
          action: "booked",
          occurredAt: daysAgo(1), // Minggu 4
          currentUnitsBooked: 1,
        },
      ],
      nowMs
    );

    expect(result.weeklySales).toEqual([
      { label: "Minggu 1", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 2", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 3", total: 0, sold: 0, booked: 0 },
      { label: "Minggu 4", total: 1, sold: 1, booked: 1 },
    ]);
    expect(result.totals).toEqual({ sold: 1, booked: 1 });
  });
});

