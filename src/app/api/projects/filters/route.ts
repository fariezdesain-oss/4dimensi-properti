import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const rows = await db
    .selectDistinct({ area: projects.area })
    .from(projects)
    .orderBy(asc(projects.area));

  const areas = rows
    .map((r) => r.area.trim())
    .filter((value) => value.length > 0);

  return NextResponse.json({ areas });
}

