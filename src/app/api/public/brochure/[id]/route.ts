import { NextResponse } from "next/server";
import { getPublicBrochureById } from "@/lib/public-brochure";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await getPublicBrochureById(id);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "ID brosur perumahan tidak valid." },
      { status: 400 }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Brosur perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { project: result.project },
    {
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    }
  );
}
