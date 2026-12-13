import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGoogleSheetRows,
  createGoogleServiceAccountJwt,
  getGoogleSheetCredentials,
  pushRowsToGoogleSheet,
} from "./google-sheets";

const { mockRequireApiSession } = vi.hoisted(() => ({
  mockRequireApiSession: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireApiSession: mockRequireApiSession,
}));

vi.mock("@/db", () => ({
  db: {},
}));

import { POST as postExportSheet } from "@/app/api/export/google-sheet/route";

describe("Google Sheets One-Way Export (T-039)", () => {
  const prevServiceJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const prevSheetId = process.env.GOOGLE_SHEET_ID;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = prevServiceJson;
    process.env.GOOGLE_SHEET_ID = prevSheetId;
  });

  it("menolak request ekspor tanpa sesi Better Auth dengan HTTP 401", async () => {
    mockRequireApiSession.mockResolvedValue({
      session: null,
      errorResponse: NextResponse.json(
        { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    });

    const res = await postExportSheet(
      new Request("http://localhost/api/export/google-sheet", {
        method: "POST",
      })
    );
    expect(res.status).toBe(401);
  });

  it("memberi pesan bahasa Indonesia jelas HTTP 503 bila env Google Sheet belum diatur", async () => {
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_SHEET_ID;

    expect(() => getGoogleSheetCredentials()).toThrow(/GOOGLE_SERVICE_ACCOUNT_JSON/);

    mockRequireApiSession.mockResolvedValue({
      session: { user: { id: "sales-1", name: "Budi" } },
      errorResponse: null,
    });

    const res = await postExportSheet(
      new Request("http://localhost/api/export/google-sheet", {
        method: "POST",
      })
    );
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toMatch(/GOOGLE_SHEET_ID/);
  });

  it("menyusun baris ekspor tanpa kontak pribadi atau catatan internal developer", () => {
    const rows = buildGoogleSheetRows(
      [
        {
          id: "proj-1",
          name: "Griya Asri",
          developerName: "PT Griya Nusantara",
          area: "Cibinong",
          address: "Jl. Sukahati 45",
          housingType: "subsidi",
          status: "active",
          mapsUrl: "https://maps.google.com/?q=-6.48,106.85",
        },
      ],
      [
        {
          projectId: "proj-1",
          blockName: "Blok A",
          typeName: "36/72",
          buildingStatus: "siap_huni",
          unitsTotal: 10,
          unitsAvailable: 6,
          price: 185000000,
        },
      ],
      [
        {
          projectId: "proj-1",
          method: "kpr",
          downPayment: 2000000,
          tenorMonths: 240,
        },
      ]
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).not.toContain("Telepon Developer");
    expect(rows[1][1]).toBe("Griya Asri");
    expect(rows[1][2]).toBe("PT Griya Nusantara");
    expect(rows[1][13]).toContain("185.000.000");
    expect(rows[1][14]).toContain("KPR");
  });

  it("menandatangani JWT RS256 dan menulis satu arah ke Sheets API (clear lalu PUT)", async () => {
    const { privateKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const jwt = createGoogleServiceAccountJwt(
      "bot@example.iam.gserviceaccount.com",
      privateKey
    );
    expect(jwt.split(".")).toHaveLength(3);

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "ya29.test" }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));

    const result = await pushRowsToGoogleSheet(
      {
        clientEmail: "bot@example.iam.gserviceaccount.com",
        privateKey,
        sheetId: "sheet-123",
      },
      [["Header"], ["Row 1"]],
      mockFetch as unknown as typeof fetch
    );

    expect(result.updatedRows).toBe(2);
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(String(mockFetch.mock.calls[1][0])).toContain(":clear");
    expect((mockFetch.mock.calls[2][1] as RequestInit).method).toBe("PUT");
  });
});

