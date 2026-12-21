import { createHash, timingSafeEqual } from "node:crypto";

function getConfiguredInviteCode(): string | null {
  const raw = process.env.SALES_INVITE_CODE?.trim();
  return raw ? raw : null;
}

export function isSalesInviteCodeRequired(): boolean {
  return getConfiguredInviteCode() !== null;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifySalesInviteCode(
  submitted: string | null | undefined
): boolean {
  const expected = getConfiguredInviteCode();
  if (!expected) {
    return true;
  }
  const cleanSubmitted = submitted?.trim() ?? "";
  if (!cleanSubmitted) {
    return false;
  }
  return timingSafeEqual(sha256(cleanSubmitted), sha256(expected));
}
