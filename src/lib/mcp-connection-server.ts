import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { mcpConnections } from "@/db/schema";

export interface SerializedMcpConnection {
  slug: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export async function getActiveMcpConnectionForUser(
  userId: string
): Promise<SerializedMcpConnection | null> {
  const [connection] = await db
    .select({
      slug: mcpConnections.slug,
      keyPrefix: mcpConnections.keyPrefix,
      lastUsedAt: mcpConnections.lastUsedAt,
      revokedAt: mcpConnections.revokedAt,
      createdAt: mcpConnections.createdAt,
    })
    .from(mcpConnections)
    .where(
      and(
        eq(mcpConnections.userId, userId),
        isNull(mcpConnections.revokedAt)
      )
    )
    .limit(1);

  if (!connection) return null;

  return {
    slug: connection.slug,
    keyPrefix: connection.keyPrefix,
    lastUsedAt: connection.lastUsedAt
      ? connection.lastUsedAt.toISOString()
      : null,
    revokedAt: connection.revokedAt ? connection.revokedAt.toISOString() : null,
    createdAt: connection.createdAt.toISOString(),
  };
}

