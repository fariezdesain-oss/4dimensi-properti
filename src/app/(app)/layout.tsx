import type { ReactNode } from "react";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSession();
  return <>{children}</>;
}

