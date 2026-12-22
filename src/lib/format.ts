function insertThousandDots(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Format nilai angka atau string digit menjadi format ribuan bertitik Indonesia (mis. 1000000 -> "1.000.000").
 */
export function formatThousandDots(
  value: number | string | null | undefined
): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    return insertThousandDots(String(Math.round(Math.abs(value))));
  }
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return insertThousandDots(normalized);
}

/**
 * Ubah string bertitik ribuan Indonesia ("1.000.000") menjadi number murni (1000000).
 */
export function parseThousandDots(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+\.\d{1,2}$/.test(trimmed)) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.round(parsed) : null;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  const num = Number(digits);
  return Number.isFinite(num) ? num : null;
}

/**
 * Format input harga custom brosur secara otomatis saat mengetik sambil mengizinkan awalan teks (mis. "Rp 385.000.000" atau "Mulai 1.000.000").
 */
export function formatPriceOverrideInput(raw: string): string {
  if (!raw) return "";
  if (/^[\d.\s]+$/.test(raw)) {
    return formatThousandDots(raw);
  }
  return raw.replace(/\d[\d.]*/g, (segment) => {
    const digits = segment.replace(/\D/g, "");
    if (digits.length < 4) return segment;
    return formatThousandDots(digits);
  });
}

/**
 * Format tampilan harga custom pada output brosur agar angka nominal selalu bertitik ribuan (mis. "1.000.000" -> "Rp 1.000.000").
 */
export function formatPriceOverrideOutput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "Hubungi Sales";
  if (/^[\d.\s]+$/.test(trimmed)) {
    const parsed = parseThousandDots(trimmed);
    return formatRupiah(parsed);
  }
  return formatPriceOverrideInput(trimmed);
}

export function formatRupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "Hubungi Sales";
  }
  let num: number;
  if (typeof value === "number") {
    num = value;
  } else {
    const trimmed = value.trim();
    if (!trimmed) return "Hubungi Sales";
    if (/^-?\d{1,3}(\.\d{3})+$/.test(trimmed)) {
      num = Number(trimmed.replace(/\./g, ""));
    } else {
      num = Number(trimmed);
    }
  }
  if (!Number.isFinite(num)) {
    return "Hubungi Sales";
  }
  const formatted = formatThousandDots(Math.round(Math.abs(num)));
  return num < 0 ? `Rp -${formatted}` : `Rp ${formatted}`;
}

export function formatBuildingStatus(
  status: "siap_huni" | "indent" | "siap_bangun" | string
): string {
  switch (status) {
    case "siap_huni":
      return "Siap Huni";
    case "indent":
      return "Indent";
    case "siap_bangun":
      return "Siap Bangun";
    default:
      return status;
  }
}

export type HousingType = "subsidi" | "komersil" | "campuran";
export type HousingTypeFilter = "" | HousingType;

export function hasHousingType(
  value: HousingType | string,
  target: "komersil" | "subsidi"
): boolean {
  return value === target || value === "campuran";
}

export function toggleHousingTypeSelection(
  current: HousingType,
  clicked: "komersil" | "subsidi"
): HousingType {
  if (clicked === "komersil") {
    if (current === "komersil") return "komersil";
    if (current === "subsidi") return "campuran";
    return "subsidi";
  }
  if (current === "subsidi") return "subsidi";
  if (current === "komersil") return "campuran";
  return "komersil";
}

export function toggleHousingTypeFilter(
  current: HousingTypeFilter,
  clicked: "komersil" | "subsidi"
): HousingTypeFilter {
  if (clicked === "komersil") {
    if (current === "") return "komersil";
    if (current === "komersil") return "";
    if (current === "subsidi") return "campuran";
    return "subsidi";
  }
  if (current === "") return "subsidi";
  if (current === "subsidi") return "";
  if (current === "komersil") return "campuran";
  return "komersil";
}

export function formatHousingType(
  type: HousingType | string
): string {
  if (type === "subsidi") return "Subsidi";
  if (type === "campuran") return "Komersil & Subsidi";
  return "Komersil";
}

export function formatPaymentMethod(
  method: "kpr" | "cash" | "tempo" | string
): string {
  switch (method) {
    case "kpr":
      return "KPR";
    case "cash":
      return "Cash";
    case "tempo":
      return "Tempo";
    default:
      return method;
  }
}

/**
 * Format nomor telepon/WhatsApp Indonesia ke gaya baca lokal bertanda hubung (mis. "083110396009" / "+62 831 1039 6009" -> "0831-1039-6009").
 */
export function formatPhoneNumberId(
  value: string | null | undefined
): string {
  if (value === null || value === undefined) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return trimmed;

  if (digits.startsWith("628")) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith("8") && digits.length >= 9) {
    digits = `0${digits}`;
  }

  if (digits.length <= 4) return digits;
  if (digits.length <= 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  if (digits.length <= 13) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  return digits.replace(/(\d{4})(?=\d)/g, "$1-");
}

export function formatDateTimeId(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

