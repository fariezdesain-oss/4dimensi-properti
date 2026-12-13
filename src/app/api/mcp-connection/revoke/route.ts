import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mcpConnections } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const revokedRow = await db.transaction(async (tx) => {
    const now = new Date();
    const [updated] = await tx
      .update(mcpConnections)
      .set({ revokedAt: now, updatedAt: now })
      .where(
        and(
          eq(mcpConnections.userId, session.user.id),
          isNull(mcpConnections.revokedAt)
        )
      )
      .returning({
        id: mcpConnections.id,
        slug: mcpConnections.slug,
        revokedAt: mcpConnections.revokedAt,
      });

    if (!updated) {
      return null;
    }

    await logActivity(
      {
        entityType: "mcp",
        entityId: updated.id,
        action: "delete",
        actorId: session.user.id,
        summary: `Mencabut jalur MCP pribadi (/api/mcp/${updated.slug})`,
      },
      tx
    );

    return updated;
  });

  if (!revokedRow) {
    return NextResponse.json(
      { error: "Tidak ada jalur MCP aktif untuk dicabut." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      revokedAt: revokedRow.revokedAt,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    }
  );
}

