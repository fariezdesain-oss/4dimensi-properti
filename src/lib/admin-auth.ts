export const PRIMARY_ADMIN_EMAIL = "4dimensia@gmail.com";

export const USER_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "disabled",
] as const;

export type UserApprovalStatus = (typeof USER_APPROVAL_STATUSES)[number];

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function getAdminEmails(): Set<string> {
  const admins = new Set<string>([PRIMARY_ADMIN_EMAIL]);
  const extra = process.env.ADMIN_EMAILS?.trim();
  if (extra) {
    for (const part of extra.split(",")) {
      const normalized = normalizeEmail(part);
      if (normalized) {
        admins.add(normalized);
      }
    }
  }
  return admins;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return getAdminEmails().has(normalized);
}

export function isAdminUser(
  account: { email?: string | null; role?: string | null } | null | undefined
): boolean {
  if (!account) return false;
  return isAdminEmail(account.email) || account.role === "admin";
}

export function resolveEffectiveApprovalStatus(
  account:
    | { email?: string | null; approvalStatus?: string | null }
    | null
    | undefined
): UserApprovalStatus {
  if (!account) return "pending";
  if (isAdminEmail(account.email)) {
    return "approved";
  }
  const raw = account.approvalStatus?.trim().toLowerCase();
  if (
    raw === "pending" ||
    raw === "approved" ||
    raw === "rejected" ||
    raw === "disabled"
  ) {
    return raw;
  }
  return "approved";
}
