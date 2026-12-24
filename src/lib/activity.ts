import { db, type Database } from "@/db";
import { activityLog } from "@/db/schema";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { publishRealtimeDataChange } from "@/lib/realtime-bus";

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
  const payload = {
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    actorId: params.actorId,
  };
  if (executor === db) {
    publishRealtimeDataChange(payload);
  } else {
    // Tunda sejenak saat dipanggil di dalam transaksi DB agar klien SSE membaca data setelah COMMIT
    setTimeout(() => {
      publishRealtimeDataChange(payload);
    }, 250);
  }
}

