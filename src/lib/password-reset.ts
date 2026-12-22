import { randomBytes, randomUUID } from "node:crypto";
import { db } from "@/db";
import { verification } from "@/db/schema";

export {
  buildWhatsAppResetMessage,
  normalizeIndonesianWhatsAppNumber,
} from "@/lib/password-reset-utils";

export const PASSWORD_RESET_TOKEN_TTL_SECONDS = 3600;

export function resolveAppOrigin(request: Request): string {
  const envBase = process.env.BETTER_AUTH_URL?.trim();
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const candidate =
    envBase ||
    (vercelProd ? `https://${vercelProd}` : "") ||
    request.url;
  return new URL(candidate).origin;
}

export async function createAdminPasswordResetLink(params: {
  userId: string;
  origin: string;
}): Promise<{ resetUrl: string; expiresAt: Date }> {
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(
    Date.now() + PASSWORD_RESET_TOKEN_TTL_SECONDS * 1000
  );

  await db.insert(verification).values({
    id: randomUUID(),
    identifier: `reset-password:${token}`,
    value: params.userId,
    expiresAt,
  });

  return {
    resetUrl: `${params.origin}/reset-password?token=${encodeURIComponent(token)}`,
    expiresAt,
  };
}
