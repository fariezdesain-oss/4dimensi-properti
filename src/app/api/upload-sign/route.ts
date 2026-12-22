import { NextResponse } from "next/server";
import { z } from "zod";
import { zodErrorResponse } from "@/lib/api-utils";
import {
  createSignedUploadPayload,
  hashOwnerFolderSegment,
} from "@/lib/cloudinary";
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

const ALLOWED_STATIC_FOLDERS = new Set([
  "data-properti",
  "data-properti/covers",
  "data-properti/siteplans",
  "data-properti/siteplan",
  "data-properti/units",
  "data-properti/unit",
  "data-properti/watermark",
]);

const USER_SCOPED_FOLDERS = new Set([
  "data-properti/brosur",
  "data-properti/profil",
]);

const PROJECT_FOLDER_RE =
  /^data-properti\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_UNIT_ASSETS_FOLDER_RE =
  /^data-properti\/projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/unit-assets$/i;

function resolveAllowedUploadFolder(
  requestedFolder: string,
  userId: string
): string | null {
  if (USER_SCOPED_FOLDERS.has(requestedFolder)) {
    return `${requestedFolder}/${hashOwnerFolderSegment(userId)}`;
  }

  if (
    ALLOWED_STATIC_FOLDERS.has(requestedFolder) ||
    PROJECT_FOLDER_RE.test(requestedFolder) ||
    PROJECT_UNIT_ASSETS_FOLDER_RE.test(requestedFolder)
  ) {
    return requestedFolder;
  }

  return null;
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

  const resolvedFolder = resolveAllowedUploadFolder(folder, session.user.id);
  if (!resolvedFolder) {
    return NextResponse.json(
      { error: "Folder unggahan Cloudinary tidak diizinkan." },
      { status: 400 }
    );
  }

  const payload = createSignedUploadPayload(resolvedFolder);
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

