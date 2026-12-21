import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import {
  isAdminEmail,
  resolveEffectiveApprovalStatus,
} from "@/lib/admin-auth";
import { requireAdminApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireAdminApiSession(
    request.headers
  );
  if (errorResponse || !session) {
    return errorResponse;
  }

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      approvalStatus: user.approvalStatus,
      createdAt: user.createdAt,
    })
    .from(user)
    .orderBy(desc(user.createdAt));

  const statusOrder: Record<string, number> = {
    pending: 0,
    approved: 1,
    disabled: 2,
    rejected: 3,
  };

  const users = rows
    .map((row) => {
      const effectiveStatus = resolveEffectiveApprovalStatus(row);
      const isPrimaryAdmin = isAdminEmail(row.email);
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: isPrimaryAdmin ? "admin" : row.role,
        approvalStatus: effectiveStatus,
        isPrimaryAdmin,
        createdAt:
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : String(row.createdAt),
      };
    })
    .sort((a, b) => {
      const orderDiff =
        (statusOrder[a.approvalStatus] ?? 9) -
        (statusOrder[b.approvalStatus] ?? 9);
      if (orderDiff !== 0) return orderDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });

  return NextResponse.json(
    {
      users,
      currentUserId: session.user.id,
      currentUserIsPrimaryAdmin: isAdminEmail(session.user.email),
    },
    { headers: NO_STORE_HEADERS }
  );
}
