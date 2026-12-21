import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";

const authSecret =
  process.env.BETTER_AUTH_SECRET?.trim() ||
  "dev-only-placeholder-secret-please-set-BETTER_AUTH_SECRET-32";

const authBaseUrl =
  process.env.BETTER_AUTH_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL.trim()}`
      : "http://localhost:3000");

function resolveTrustedOrigins(): string[] {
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
  trustedOrigins: resolveTrustedOrigins(),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: false,
      },
    },
  },
  plugins: [nextCookies()],
});
