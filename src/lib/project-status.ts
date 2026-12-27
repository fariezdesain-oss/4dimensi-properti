import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, unitListings } from "@/db/schema";
import { clearMcpReadCache } from "@/lib/mcp-cache";

type DbExecutor = Pick<typeof db, "select" | "update"> &
  Partial<Pick<typeof db, "execute">>;

export function computeProjectStatus(
  totalAvailable: number,
  totalUnits?: number,
  totalBooked = 0
): "active" | "sold_out" {
  if (totalUnits !== undefined && totalUnits === 0) {
    return "active";
  }
  return totalAvailable > 0 || totalBooked > 0 ? "active" : "sold_out";
}

export function serializeUnitListing<
  T extends {
    price: string | number | null;
  },
>(unit: T): Omit<T, "price"> & { price: number | null } {
  return {
    ...unit,
    price: unit.price !== null && unit.price !== undefined ? Number(unit.price) : null,
  };
}

export function serializePaymentOption<
  T extends {
    downPayment: string | number | null;
    installmentEstimate: string | number | null;
  },
>(
  payment: T
): Omit<T, "downPayment" | "installmentEstimate"> & {
  downPayment: number | null;
  installmentEstimate: number | null;
} {
  return {
    ...payment,
    downPayment:
      payment.downPayment !== null && payment.downPayment !== undefined
        ? Number(payment.downPayment)
        : null,
    installmentEstimate:
      payment.installmentEstimate !== null &&
      payment.installmentEstimate !== undefined
        ? Number(payment.installmentEstimate)
        : null,
  };
}

/**
 * Menghitung ulang total stok unit pada perumahan dan menyinkronkan
 * status perumahan (`active` atau `sold_out`) secara atomik dalam transaksi.
 */
export async function syncProjectStatus(
  executor: DbExecutor,
  projectId: string,
  actorId: string
): Promise<{
  totalAvailable: number;
  totalBooked: number;
  totalUnits: number;
  status: "active" | "sold_out";
}> {
  if (typeof executor.execute === "function") {
    await executor.execute(
      sql`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`
    );
  }

  const [agg] = await executor
    .select({
      totalAvailable: sql<number>`coalesce(sum(${unitListings.unitsAvailable}), 0)::int`,
      totalBooked: sql<number>`coalesce(sum(${unitListings.unitsBooked}), 0)::int`,
      totalUnits: sql<number>`coalesce(sum(${unitListings.unitsTotal}), 0)::int`,
    })
    .from(unitListings)
    .where(eq(unitListings.projectId, projectId));

  const totalAvailable = Number(agg?.totalAvailable ?? 0);
  const totalBooked = Number(agg?.totalBooked ?? 0);
  const totalUnits = Number(agg?.totalUnits ?? 0);
  const nextStatus = computeProjectStatus(
    totalAvailable,
    totalUnits,
    totalBooked
  );

  await executor
    .update(projects)
    .set({
      status: nextStatus,
      updatedBy: actorId,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId));

  clearMcpReadCache();
  return { totalAvailable, totalBooked, totalUnits, status: nextStatus };
}

