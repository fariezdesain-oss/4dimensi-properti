import { NextResponse } from "next/server";
import { getPublicProjectById } from "@/lib/public-project";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await getPublicProjectById(id);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan tampilan publik perumahan tidak valid." },
      { status: 400 }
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
