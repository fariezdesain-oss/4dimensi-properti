import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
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

export async function POST(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  let folder = "data-properti";
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > 0) {
    const body = await parseJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = signRequestSchema.safeParse(body.data);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }
    folder = parsed.data.folder;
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

