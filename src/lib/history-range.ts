const DATE_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatDateInputLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getLastNDaysRange(
  days: number,
  referenceDate: Date = new Date()
): { from: string; to: string } {
  const safeDays = Math.max(1, Math.trunc(days));
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const start = new Date(end);
  start.setDate(end.getDate() - (safeDays - 1));
  return {
    from: formatDateInputLocal(start),
    to: formatDateInputLocal(end),
  };
}

export function getDefaultLast7DaysRange(
  referenceDate: Date = new Date()
): { from: string; to: string } {
  return getLastNDaysRange(7, referenceDate);
}

function isValidDateString(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  const match = DATE_INPUT_RE.exec(trimmed);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

/**
 * Mengurai rentang tanggal YYYY-MM-DD ke batas awal/akhir hari WIB (+07:00).
 * Bila `from` > `to`, keduanya otomatis ditukar agar selalu valid.
 */
export function parseHistoryDateRange(
  rawFrom: string | null | undefined,
  rawTo: string | null | undefined
): { startDate: Date | null; endDate: Date | null } {
  let from = isValidDateString(rawFrom) ? rawFrom.trim() : null;
  let to = isValidDateString(rawTo) ? rawTo.trim() : null;

  if (from && to && from > to) {
    const tmp = from;
    from = to;
    to = tmp;
  }

  return {
    startDate: from ? new Date(`${from}T00:00:00.000+07:00`) : null,
    endDate: to ? new Date(`${to}T23:59:59.999+07:00`) : null,
  };
}

