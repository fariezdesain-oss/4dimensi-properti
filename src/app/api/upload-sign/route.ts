import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { zodErrorResponse } from "@/lib/api-utils";
import { createSignedUploadPayload } from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const signRequestSchema = z
  .object({
    folder: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9/_-]+$/, "Nama folder Cloudinary tidak valid.")
      .max(100)
      .optional()
      .default("data-properti"),
  })
  .optional()
  .default({ folder: "data-properti" });

function hashOwnerFolderSegment(userId: string): string {
  return crypto.createHash("sha256").update(userId).digest("hex").slice(0, 12);
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  let folder = "data-properti";
  const rawBody = (await request.text()).trim();
  if (rawBody !== "") {
    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Format JSON tidak valid." },
        { status: 400 }
      );
    }
    const parsed = signRequestSchema.safeParse(json);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }
    folder = parsed.data.folder;
  }

  // Isolasi aset unggahan brosur (logo & foto pendukung) per akun di Cloudinary
  if (folder === "data-properti/brosur") {
    folder = `data-properti/brosur/${hashOwnerFolderSegment(session.user.id)}`;
  }

  const payload = createSignedUploadPayload(folder);
  if (!payload) {
    return NextResponse.json(
      {
        error:
          "Konfigurasi Cloudinary di server belum lengkap. Lengkapi CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(payload);
}

