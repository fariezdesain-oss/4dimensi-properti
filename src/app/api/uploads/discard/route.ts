import { NextResponse } from "next/server";
import { z } from "zod";
import { zodErrorResponse } from "@/lib/api-utils";
import { discardUnreferencedCloudinaryAssets } from "@/lib/cloudinary-discard";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const discardPayloadSchema = z.object({
  publicIds: z
    .array(z.string().trim().min(1).max(300))
    .min(1, "Minimal 1 publicId diperlukan.")
    .max(20, "Maksimal 20 publicId per permintaan."),
});

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const rawText = (await request.text()).trim();
  if (!rawText) {
    return NextResponse.json(
      { error: "Body permintaan tidak boleh kosong." },
      { status: 400 }
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Format JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = discardPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const result = await discardUnreferencedCloudinaryAssets(
    parsed.data.publicIds,
    session.user.id
  );

  return NextResponse.json({
    ok: true,
    ...result,
  });
}

