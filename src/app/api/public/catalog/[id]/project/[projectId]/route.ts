import { NextResponse } from "next/server";
import { getPublicCatalogProjectDetail } from "@/lib/public-project";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  const { id, projectId } = await context.params;
  const result = await getPublicCatalogProjectDetail(id, projectId);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan detail katalog perumahan tidak valid." },
      { status: 400 }
    );
  }

  if (result.status !== "ok") {
    return NextResponse.json(
      {
        error:
          "Halaman detail perumahan ini tidak ditemukan atau tautan katalog sudah dinonaktifkan.",
      },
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
