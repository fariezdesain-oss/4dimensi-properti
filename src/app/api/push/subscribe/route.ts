import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const EXACT_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

const SUFFIX_PUSH_HOSTS = [
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
  ".push.opera.com",
] as const;

export function isAllowedPushEndpoint(rawEndpoint: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || /^[0-9.]+$/.test(host) || host.includes(":")) {
    return false;
  }

  return (
    EXACT_PUSH_HOSTS.has(host) ||
    SUFFIX_PUSH_HOSTS.some((suffix) => host.endsWith(suffix))
  );
}

const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url("Endpoint langganan push harus URL valid.")
    .refine(
      isAllowedPushEndpoint,
      "Endpoint langganan push harus berasal dari layanan Web Push resmi (HTTPS)."
    ),
  keys: z.object({
    p256dh: z.string().trim().min(1, "Kunci p256dh wajib diisi."),
    auth: z.string().trim().min(1, "Kunci auth wajib diisi."),
  }),
});

const deleteSubscriptionSchema = z.object({
  endpoint: z.string().trim().url("Endpoint langganan push harus URL valid."),
});

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const pushConfigured = Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );

  if (!pushConfigured) {
    return NextResponse.json(
      {
        error:
          "Web Push belum diaktifkan. Variabel VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY belum dikonfigurasi.",
      },
      { status: 503 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = pushSubscriptionSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  await db
    .insert(pushSubscriptions)
    .values({
      userId: session.user.id,
      endpoint: parsed.data.endpoint,
      keys: parsed.data.keys,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        userId: session.user.id,
        keys: parsed.data.keys,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({
    ok: true,
    pushConfigured: true,
  });
}

export async function DELETE(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = deleteSubscriptionSchema.safeParse(body.data);
  if (!parsed.success) return zodErrorResponse(parsed.error);

  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        eq(pushSubscriptions.userId, session.user.id)
      )
    );

  return NextResponse.json({ ok: true });
}

