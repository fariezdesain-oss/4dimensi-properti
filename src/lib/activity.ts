import { db, type Database } from "@/db";
import { activityLog } from "@/db/schema";
import { clearMcpReadCache } from "@/lib/mcp-cache";

type DbOrTx = Pick<Database, "insert">;

export async function logActivity(
  params: {
    entityType: string;
    entityId: string;
    action:
      | "create"
      | "update"
      | "delete"
      | "sold"
      | "undo_sold"
      | "booked"
      | "undo_booked";
    actorId: string;
    summary: string;
  },
  executor: DbOrTx = db
) {
  await executor.insert(activityLog).values({
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    actorId: params.actorId,
    summary: params.summary,
  });
  clearMcpReadCache();
}

