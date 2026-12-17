import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { getServerSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerSession();
  if (session) {
    redirect("/");
  }
  return <AuthSplitShell>{children}</AuthSplitShell>;
}

