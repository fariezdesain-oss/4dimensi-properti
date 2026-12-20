import { NextResponse } from "next/server";
import { getPublicCatalogById } from "@/lib/public-catalog";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await getPublicCatalogById(id);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan katalog perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Katalog publik tidak ditemukan atau belum dibagikan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { catalog: result.catalog },
    { headers: NO_STORE_HEADERS }
  );
}
