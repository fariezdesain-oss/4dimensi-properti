import { eq, or, sql } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  isAdminEmail,
  PRIMARY_ADMIN_EMAIL,
} from "@/lib/admin-auth";
import { createAndPushNotifications } from "@/lib/notifications";
import { sendPasswordResetEmail } from "@/lib/mailer";

const isProd = process.env.NODE_ENV === "production";
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
const rawAuthSecret = process.env.BETTER_AUTH_SECRET?.trim() ?? "";

if (isProd && !isBuildPhase && rawAuthSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET wajib disetel dengan panjang minimal 32 karakter pada mode production."
  );
}

const authSecret =
  rawAuthSecret ||
  "dev-only-placeholder-secret-please-set-BETTER_AUTH_SECRET-32";

const authBaseUrl =
  process.env.BETTER_AUTH_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL.trim()}`
      : "http://localhost:3000");

const useHttpsCookies = isProd && authBaseUrl.startsWith("https://");

function isLocalDevHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return true;
  }
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (m172) {
    const second = Number(m172[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function resolveTrustedOrigins(request?: Request): string[] {
  const candidates = [
    authBaseUrl,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : null,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : null,
    process.env.VERCEL_BRANCH_URL
      ? `https://${process.env.VERCEL_BRANCH_URL.trim()}`
      : null,
  ];
  if (!isProd) {
    candidates.push("http://localhost:3000", "http://127.0.0.1:3000");
    const reqOrigin = request?.headers.get("origin");
    if (reqOrigin) {
      try {
        const parsed = new URL(reqOrigin);
        if (
          (parsed.protocol === "http:" || parsed.protocol === "https:") &&
          isLocalDevHostname(parsed.hostname)
        ) {
          candidates.push(parsed.origin);
        }
      } catch {
        // Abaikan origin tidak valid
      }
    }
  }
  const valid = new Set<string>();
  for (const item of candidates) {
    if (!item) continue;
    try {
      valid.add(new URL(item).origin);
    } catch {
      // Abaikan URL tidak valid
    }
  }
  return Array.from(valid);
}

export const auth = betterAuth({
  secret: authSecret,
  baseURL: authBaseUrl,
  trustedOrigins: (request) => resolveTrustedOrigins(request),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 3600,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user: targetUser, url }) => {
      await sendPasswordResetEmail({
        to: targetUser.email,
        recipientName: targetUser.name,
        resetUrl: url,
      });
    },
  },
  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: false,
      },
      role: {
        type: "string",
        required: false,
        defaultValue: "sales",
        input: false,
      },
      approvalStatus: {
        type: "string",
        required: false,
        defaultValue: "pending",
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          const isPrimaryOrConfiguredAdmin = isAdminEmail(newUser.email);
          return {
            data: {
              ...newUser,
              role: isPrimaryOrConfiguredAdmin ? "admin" : "sales",
              approvalStatus: isPrimaryOrConfiguredAdmin
                ? "approved"
                : "pending",
            },
          };
        },
        after: async (createdUser) => {
          if (isAdminEmail(createdUser.email)) {
            return;
          }
          try {
            const adminRows = await db
              .select({ id: schema.user.id, email: schema.user.email })
              .from(schema.user)
              .where(
                or(
                  eq(schema.user.role, "admin"),
                  eq(sql`lower(${schema.user.email})`, PRIMARY_ADMIN_EMAIL)
                )
              );
            const targetAdminIds = Array.from(
              new Set(adminRows.map((row) => row.id))
            );
            if (targetAdminIds.length === 0) return;

            await createAndPushNotifications(
              targetAdminIds.map((adminId) => ({
                type: "account_pending",
                projectId: null,
                unitListingId: null,
                actorId: null,
                targetUserId: adminId,
                message: `Pendaftar baru: ${createdUser.name} (${createdUser.email}) menunggu persetujuan Admin.`,
              }))
            );
          } catch {
            // Jangan gagalkan pendaftaran bila pengiriman notifikasi gagal
          }
        },
      },
    },
  },
  advanced: {
    useSecureCookies: useHttpsCookies,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: useHttpsCookies,
      path: "/",
    },
  },
  plugins: [nextCookies()],
});
