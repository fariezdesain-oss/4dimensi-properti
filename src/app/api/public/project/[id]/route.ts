import { NextResponse } from "next/server";
import { validateUuid } from "@/lib/api-utils";
import { getPublicProjectById } from "@/lib/public-project";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const rawFromCatalog = searchParams.get("fromCatalog");
  const forceHideMaps = Boolean(
    rawFromCatalog && validateUuid(rawFromCatalog)
  );
  const result = await getPublicProjectById(id, { forceHideMaps });

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan tampilan publik perumahan tidak valid." },
      { status: 400 }
    );
  }

  if (result.status === "inactive") {
    return NextResponse.json(
      {
        error:
          "Tautan detail perumahan ini sedang dinonaktifkan oleh sales.",
      },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store, must-revalidate",
        },
      }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Halaman detail perumahan publik tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { project: result.project },
    {
      headers: {
        "Cache-Control": "no-store, must-revalidate",
      },
    }
  );
}
