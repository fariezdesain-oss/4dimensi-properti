import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mcpConnections } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { generateMcpApiKey, generateMcpSlug } from "@/lib/mcp-keys";
import { requireApiSession } from "@/lib/session";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const [connection] = await db
    .select({
      id: mcpConnections.id,
      slug: mcpConnections.slug,
      keyPrefix: mcpConnections.keyPrefix,
      lastUsedAt: mcpConnections.lastUsedAt,
      revokedAt: mcpConnections.revokedAt,
      createdAt: mcpConnections.createdAt,
    })
    .from(mcpConnections)
    .where(
      and(
        eq(mcpConnections.userId, session.user.id),
        isNull(mcpConnections.revokedAt)
      )
    )
    .limit(1);

  return NextResponse.json(
    { connection: connection ?? null },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: mcpConnections.id })
      .from(mcpConnections)
      .where(
        and(
          eq(mcpConnections.userId, session.user.id),
          isNull(mcpConnections.revokedAt)
        )
      )
      .limit(1);

    if (existing) {
      return { conflict: true as const };
    }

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
        action: "create",
        actorId: session.user.id,
        summary: `Membuat jalur MCP pribadi (/api/mcp/${created.slug})`,
      },
      tx
    );

    return {
      conflict: false as const,
      connection: created,
      apiKey: rawKey,
    };
  });

  if (txResult.conflict) {
    return NextResponse.json(
      {
        error:
          "Anda sudah memiliki jalur MCP aktif. Gunakan Buat Ulang Key untuk merotasi key Anda.",
      },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      connection: txResult.connection,
      apiKey: txResult.apiKey,
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}

