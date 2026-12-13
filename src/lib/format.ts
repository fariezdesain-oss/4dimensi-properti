export function formatRupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "Hubungi Sales";
  }
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) {
    return "Hubungi Sales";
  }
  return `Rp ${new Intl.NumberFormat("id-ID").format(num)}`;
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

export function formatHousingType(
  type: "subsidi" | "komersil" | string
): string {
  return type === "subsidi" ? "Subsidi" : "Komersil";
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

