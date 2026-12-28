import crypto from "node:crypto";
import {
  formatBuildingStatus,
  formatHousingType,
  type HousingType,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import {
  formatPropertyType,
  formatUnitPrice,
  getSoldOutLabel,
  getUnitConditionBadgeLabel,
  normalizePropertyType,
  supportsHousingType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";

export interface GoogleServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
  sheetId: string;
}

export interface SheetExportProject {
  id: string;
  name: string;
  developerName: string;
  area: string;
  address: string | null;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  mapsUrl: string | null;
}

export interface SheetExportUnit {
  projectId: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  price: number | null;
  rentPeriod?: RentPeriod | null;
}

export interface SheetExportPayment {
  projectId: string;
  method: "kpr" | "cash" | "tempo";
  downPayment: number | null;
  tenorMonths: number | null;
}

export class GoogleSheetConfigError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

export function getUserGoogleSheetKey(userId: string): string {
  return `google_sheet_id:${userId}`;
}

export function getUserLastExportKey(userId: string): string {
  return `last_google_sheet_export:${userId}`;
}

const RAW_SHEET_ID_RE = /^[a-zA-Z0-9_-]{20,120}$/;
const SHEET_URL_ID_RE = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,120})(?:[/?#]|$)/;

/**
 * Mengekstrak Google Sheet ID dari URL Google Sheets lengkap atau ID mentah.
 */
export function parseGoogleSheetId(rawInput: string | null | undefined): string | null {
  const trimmed = (rawInput ?? "").trim();
  if (!trimmed) return null;

  if (RAW_SHEET_ID_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "docs.google.com"
    ) {
      return null;
    }
    const match = parsed.pathname.match(SHEET_URL_ID_RE);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function parseServiceAccountEnv(): { clientEmail: string; privateKey: string } | null {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as {
      client_email?: unknown;
      private_key?: unknown;
    };
    const clientEmail =
      typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
    const rawKey =
      typeof parsed.private_key === "string" ? parsed.private_key.trim() : "";
    if (!clientEmail || !rawKey) return null;
    return { clientEmail, privateKey: rawKey.replace(/\\n/g, "\n") };
  } catch {
    return null;
  }
}

export function isGoogleServiceAccountConfigured(): boolean {
  return Boolean(parseServiceAccountEnv());
}

export function getGoogleServiceAccountEmail(): string | null {
  return parseServiceAccountEnv()?.clientEmail ?? null;
}

export function isGoogleSheetConfigured(overrideSheetId?: string | null): boolean {
  return Boolean(
    isGoogleServiceAccountConfigured() &&
      (overrideSheetId?.trim() || process.env.GOOGLE_SHEET_ID?.trim())
  );
}

export function getGoogleSheetCredentials(
  overrideSheetId?: string | null
): GoogleServiceAccountCredentials {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();

  if (!rawJson) {
    throw new GoogleSheetConfigError(
      "Ekspor Google Sheet belum dikonfigurasi. Lengkapi variabel GOOGLE_SERVICE_ACCOUNT_JSON dan GOOGLE_SHEET_ID di .env server.",
      503
    );
  }

  let parsed: { client_email?: unknown; private_key?: unknown };
  try {
    parsed = JSON.parse(rawJson) as {
      client_email?: unknown;
      private_key?: unknown;
    };
  } catch {
    throw new GoogleSheetConfigError(
      "Format GOOGLE_SERVICE_ACCOUNT_JSON tidak valid. Pastikan isinya berupa JSON service account Google yang utuh.",
      400
    );
  }

  const clientEmail =
    typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
  const rawKey =
    typeof parsed.private_key === "string" ? parsed.private_key.trim() : "";

  if (!clientEmail || !rawKey) {
    throw new GoogleSheetConfigError(
      "GOOGLE_SERVICE_ACCOUNT_JSON harus memiliki field client_email dan private_key.",
      400
    );
  }

  const sheetId =
    overrideSheetId?.trim() || process.env.GOOGLE_SHEET_ID?.trim() || "";
  if (!sheetId) {
    throw new GoogleSheetConfigError(
      "Tautan atau ID Google Sheet untuk akun ini belum diatur. Tempel tautan Google Sheet Anda di Pengaturan terlebih dahulu.",
      400
    );
  }

  return {
    clientEmail,
    privateKey: rawKey.replace(/\\n/g, "\n"),
    sheetId,
  };
}

export function createGoogleServiceAccountJwt(
  clientEmail: string,
  privateKey: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  ).toString("base64url");

  const payload = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    })
  ).toString("base64url");

  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(signingInput)
    .sign(privateKey, "base64url");

  return `${signingInput}.${signature}`;
}

export const GOOGLE_SHEET_HEADERS = [
  "ID Properti",
  "Nama Properti",
  "Developer",
  "Daerah",
  "Alamat",
  "Jenis",
  "Status Properti",
  "Tautan Maps",
  "Blok",
  "Tipe Unit",
  "Jenis Bangunan",
  "Total Unit",
  "Sisa Unit",
  "Harga",
  "Skema Pembayaran",
  "Kategori",
] as const;

const GOOGLE_FETCH_TIMEOUT_MS = 8_000;

export function sanitizeSheetCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Menyusun baris katalog publik untuk ekspor satu arah ke Google Sheet.
 * Sengaja TIDAK menyertakan kontak developer pribadi atau catatan internal.
 */
export function buildGoogleSheetRows(
  projectList: SheetExportProject[],
  unitList: SheetExportUnit[],
  paymentList: SheetExportPayment[]
): (string | number)[][] {
  const unitsByProject = new Map<string, SheetExportUnit[]>();
  for (const unit of unitList) {
    const bucket = unitsByProject.get(unit.projectId) ?? [];
    bucket.push(unit);
    unitsByProject.set(unit.projectId, bucket);
  }

  const paymentsByProject = new Map<string, SheetExportPayment[]>();
  for (const pay of paymentList) {
    const bucket = paymentsByProject.get(pay.projectId) ?? [];
    bucket.push(pay);
    paymentsByProject.set(pay.projectId, bucket);
  }

  const rows: (string | number)[][] = [[...GOOGLE_SHEET_HEADERS]];

  for (const project of projectList) {
    const projPayments = paymentsByProject.get(project.id) ?? [];
    const paymentSummary =
      projPayments.length > 0
        ? sanitizeSheetCell(
            projPayments
              .map((p) => {
                const parts: string[] = [formatPaymentMethod(p.method)];
                if (p.downPayment !== null) {
                  parts.push(`DP ${formatRupiah(p.downPayment)}`);
                }
                if (p.tenorMonths !== null) {
                  parts.push(`${p.tenorMonths} bln`);
                }
                return parts.join(" ");
              })
              .join("; ")
          )
        : "-";

    const propType = normalizePropertyType(project.propertyType);
    const baseCols: (string | number)[] = [
      sanitizeSheetCell(project.id),
      sanitizeSheetCell(project.name),
      sanitizeSheetCell(project.developerName),
      sanitizeSheetCell(project.area),
      sanitizeSheetCell(project.address ?? "-"),
      supportsHousingType(propType)
        ? formatHousingType(project.housingType)
        : "-",
      project.status === "sold_out" ? getSoldOutLabel(propType) : "Aktif",
      sanitizeSheetCell(project.mapsUrl ?? "-"),
    ];

    const projUnits = unitsByProject.get(project.id) ?? [];
    if (projUnits.length === 0) {
      rows.push([
        ...baseCols,
        "-",
        "-",
        "-",
        0,
        0,
        "Hubungi Sales",
        paymentSummary,
        formatPropertyType(propType),
      ]);
      continue;
    }

    for (const unit of projUnits) {
      rows.push([
        ...baseCols,
        sanitizeSheetCell(unit.blockName ?? "-"),
        sanitizeSheetCell(unit.typeName),
        propType === "kavling"
          ? getUnitConditionBadgeLabel(propType, unit.buildingStatus)
          : formatBuildingStatus(unit.buildingStatus),
        unit.unitsTotal,
        unit.unitsAvailable,
        unit.price !== null
          ? formatUnitPrice(unit.price, propType, unit.rentPeriod)
          : "Hubungi Sales",
        paymentSummary,
        formatPropertyType(propType),
      ]);
    }
  }

  return rows;
}

export async function pushRowsToGoogleSheet(
  credentials: GoogleServiceAccountCredentials,
  rows: (string | number)[][],
  fetchImpl: typeof fetch = fetch
): Promise<{ updatedRows: number }> {
  const assertion = createGoogleServiceAccountJwt(
    credentials.clientEmail,
    credentials.privateKey
  );

  const tokenRes = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });

  if (!tokenRes.ok) {
    throw new GoogleSheetConfigError(
      "Gagal mengautentikasi service account ke Google OAuth. Periksa kunci privat dan client email.",
      502
    );
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new GoogleSheetConfigError(
      "Token akses Google OAuth tidak ditemukan dalam respons.",
      502
    );
  }

  const authHeader = {
    Authorization: `Bearer ${tokenData.access_token}`,
    "Content-Type": "application/json",
  };

  const sheetEncoded = encodeURIComponent(credentials.sheetId);
  const writeRange = `A1:P${Math.max(1, rows.length)}`;

  const updateRes = await fetchImpl(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetEncoded}/values/${writeRange}?valueInputOption=RAW`,
    {
      method: "PUT",
      headers: authHeader,
      body: JSON.stringify({
        range: writeRange,
        majorDimension: "ROWS",
        values: rows,
      }),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    }
  );

  if (!updateRes.ok) {
    throw new GoogleSheetConfigError(
      "Gagal menulis data ke Google Sheet. Pastikan service account memiliki akses Editor pada spreadsheet.",
      502
    );
  }

  const clearStartRow = rows.length + 1;
  const clearRes = await fetchImpl(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetEncoded}/values/A${clearStartRow}:P:clear`,
    {
      method: "POST",
      headers: authHeader,
      body: "{}",
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    }
  );

  if (!clearRes.ok) {
    throw new GoogleSheetConfigError(
      "Data baru sudah ditulis, tetapi gagal membersihkan baris sisa di Google Sheet.",
      502
    );
  }

  return { updatedRows: rows.length };
}

