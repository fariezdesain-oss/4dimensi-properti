import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  checkPublicRateLimit,
  extractClientIp,
  isCrossSitePostBlocked,
} from "@/lib/public-rate-limit";
import { recordPublicLinkVisit } from "@/lib/public-visits";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

const visitPayloadSchema = z.object({
  linkType: z.enum(["catalog", "project"]),
  shareId: z.string().uuid("ID tautan tidak valid."),
  deviceId: z.string().max(80).nullable().optional(),
});

export async function POST(request: Request) {
  if (isCrossSitePostBlocked(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rl = checkPublicRateLimit(request, {
    bucket: "public_visit_post",
    limit: 40,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Silakan coba lagi sebentar." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = visitPayloadSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error, 400);
  }

  try {
    await recordPublicLinkVisit({
      linkType: parsed.data.linkType,
      shareId: parsed.data.shareId,
      clientIp: extractClientIp(request),
      userAgent: request.headers.get("user-agent") ?? "",
      deviceId: parsed.data.deviceId ?? null,
    });
  } catch (err) {
    console.error("[api/public/visit] Gagal mencatat kunjungan:", err);
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
