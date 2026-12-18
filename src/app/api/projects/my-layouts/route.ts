import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { publicProjectShares } from "@/db/schema";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const rows = await db
    .select({
      id: publicProjectShares.id,
      projectId: publicProjectShares.projectId,
      layoutId: publicProjectShares.layoutId,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.ownerId, session.user.id))
    .orderBy(desc(publicProjectShares.updatedAt));

  const layoutsByProjectId: Record<
    string,
    { layoutId: PublicProjectLayoutId; shareId: string }
  > = {};

  for (const row of rows) {
    if (!layoutsByProjectId[row.projectId]) {
      layoutsByProjectId[row.projectId] = {
        layoutId: normalizePublicLayoutId(row.layoutId),
        shareId: row.id,
      };
    }
  }

  const latestLayoutId = rows[0]
    ? normalizePublicLayoutId(rows[0].layoutId)
    : DEFAULT_PUBLIC_LAYOUT_ID;

  return NextResponse.json(
    {
      layoutsByProjectId,
      latestLayoutId,
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
