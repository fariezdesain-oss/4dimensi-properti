import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGoogleSheetRows,
  createGoogleServiceAccountJwt,
  getGoogleServiceAccountEmail,
  getGoogleSheetCredentials,
  parseGoogleSheetId,
  pushRowsToGoogleSheet,
  sanitizeSheetCell,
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
    expect(rows[1][15]).toBe("Perumahan");
  });

  it("memformat baris kavling dan kontrakan sesuai aturan kategori", () => {
    const rows = buildGoogleSheetRows(
      [
        {
          id: "proj-k",
          name: "Kavling Panorama",
          developerName: "-",
          area: "Sleman",
          address: null,
          propertyType: "kavling",
          housingType: "komersil",
          status: "active",
          mapsUrl: null,
        },
        {
          id: "proj-c",
          name: "Kontrakan Berkah",
          developerName: "-",
          area: "Bantul",
          address: null,
          propertyType: "kontrakan",
          housingType: "komersil",
          status: "sold_out",
          mapsUrl: null,
        },
      ],
      [
        {
          projectId: "proj-k",
          blockName: "Blok A",
          typeName: "Kavling 100 m²",
          buildingStatus: "siap_bangun",
          unitsTotal: 1,
          unitsAvailable: 1,
          price: 120000000,
        },
        {
          projectId: "proj-c",
          blockName: null,
          typeName: "Pintu 2 KT",
          buildingStatus: "siap_huni",
          unitsTotal: 1,
          unitsAvailable: 0,
          price: 1500000,
          rentPeriod: "monthly",
        },
      ],
      []
    );

    expect(rows[1][5]).toBe("-");
    expect(rows[1][10]).toBe("Tanah Kavling");
    expect(rows[1][15]).toBe("Kavling");

    expect(rows[2][5]).toBe("-");
    expect(rows[2][6]).toBe("Habis Tersewa");
    expect(rows[2][13]).toBe("Rp 1.500.000/bulan");
    expect(rows[2][15]).toBe("Kontrakan");
  });

  it("menandatangani JWT RS256 dan menulis satu arah ke Sheets API (PUT RAW dulu lalu clear sisa baris)", async () => {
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
    expect(String(mockFetch.mock.calls[1][0])).toContain(
      "valueInputOption=RAW"
    );
    expect((mockFetch.mock.calls[1][1] as RequestInit).method).toBe("PUT");
    expect((mockFetch.mock.calls[1][1] as RequestInit).signal).toBeDefined();
    expect(String(mockFetch.mock.calls[2][0])).toContain("/values/A3:P:clear");
    expect((mockFetch.mock.calls[2][1] as RequestInit).method).toBe("POST");
    expect((mockFetch.mock.calls[2][1] as RequestInit).signal).toBeDefined();
  });

  it("menetralkan prefix formula spreadsheet untuk mencegah formula injection", () => {
    expect(sanitizeSheetCell("=CMD|' /C calc'!A0")).toBe(
      "'=CMD|' /C calc'!A0"
    );
    expect(sanitizeSheetCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeSheetCell("-10")).toBe("'-10");
    expect(sanitizeSheetCell("@import")).toBe("'@import");
    expect(sanitizeSheetCell("Griya Asri")).toBe("Griya Asri");
  });

  it("mem-parsing URL atau ID Google Sheet dan mendukung override per-akun", () => {
    const validId = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";
    expect(
      parseGoogleSheetId(
        `https://docs.google.com/spreadsheets/d/${validId}/edit#gid=0`
      )
    ).toBe(validId);
    expect(parseGoogleSheetId(validId)).toBe(validId);
    expect(parseGoogleSheetId("https://evil.com/spreadsheets/d/" + validId)).toBeNull();
    expect(parseGoogleSheetId("terlalu-pendek")).toBeNull();

    const { privateKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      client_email: "bot@4dimensi.iam.gserviceaccount.com",
      private_key: privateKey,
    });
    process.env.GOOGLE_SHEET_ID = "default-env-sheet-id-123456";

    expect(getGoogleServiceAccountEmail()).toBe(
      "bot@4dimensi.iam.gserviceaccount.com"
    );
    expect(getGoogleSheetCredentials(validId).sheetId).toBe(validId);
    expect(getGoogleSheetCredentials(null).sheetId).toBe(
      "default-env-sheet-id-123456"
    );
  });
});

