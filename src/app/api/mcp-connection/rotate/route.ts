import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mcpConnections } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { generateMcpApiKey, generateMcpSlug } from "@/lib/mcp-keys";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const result = await db.transaction(async (tx) => {
    const now = new Date();
    // Hanya mencabut jalur aktif milik sales yang sedang login
    await tx
      .update(mcpConnections)
      .set({ revokedAt: now, updatedAt: now })
      .where(
        and(
          eq(mcpConnections.userId, session.user.id),
          isNull(mcpConnections.revokedAt)
        )
      );

    const slug = generateMcpSlug(session.user.name);
    const { rawKey, keyPrefix, keyHash } = generateMcpApiKey();

    const [created] = await tx
      .insert(mcpConnections)
      .values({
        userId: session.user.id,
        slug,
        keyPrefix,
        keyHash,
      })
      .returning({
        id: mcpConnections.id,
        slug: mcpConnections.slug,
        keyPrefix: mcpConnections.keyPrefix,
        lastUsedAt: mcpConnections.lastUsedAt,
        revokedAt: mcpConnections.revokedAt,
        createdAt: mcpConnections.createdAt,
      });

    await logActivity(
      {
        entityType: "mcp",
        entityId: created.id,
        action: "update",
        actorId: session.user.id,
        summary: `Merotasi jalur dan API key MCP pribadi (/api/mcp/${created.slug})`,
      },
      tx
    );

    return { connection: created, apiKey: rawKey };
  });

  return NextResponse.json(result, {
    status: 201,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

