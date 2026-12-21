import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";
import { getServerSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk | 4Dimensi Properti",
  description: "Portal akses akun tim sales 4Dimensi Properti.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "4Dimensi Properti",
  },
};

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerSession();
  if (session) {
    if (resolveEffectiveApprovalStatus(session.user) === "approved") {
      redirect("/");
    }
    redirect("/menunggu-persetujuan");
  }
  return <AuthSplitShell>{children}</AuthSplitShell>;
}
