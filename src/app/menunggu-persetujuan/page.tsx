import { eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Clock, ShieldOff, XCircle } from "lucide-react";
import { PendingApprovalActions } from "@/components/auth/PendingApprovalActions";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ScrollReveal } from "@/components/motion";
import { db } from "@/db";
import { user } from "@/db/schema";
import {
  PRIMARY_ADMIN_EMAIL,
  resolveEffectiveApprovalStatus,
} from "@/lib/admin-auth";
import { getServerSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menunggu Persetujuan Admin | 4Dimensi Properti",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function MenungguPersetujuanPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/masuk");
  }

  const status = resolveEffectiveApprovalStatus(session.user);
  if (status === "approved") {
    redirect("/");
  }

  const [primaryAdmin] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(sql`lower(${user.email})`, PRIMARY_ADMIN_EMAIL))
    .limit(1);
  const rawAdminName = primaryAdmin?.name?.trim() ?? "";
  const adminLabel =
    rawAdminName && rawAdminName.toLowerCase() !== "admin"
      ? `Admin (${rawAdminName})`
      : "Admin";

  const content =
    status === "rejected"
      ? {
          badge: "Pendaftaran Ditolak",
          badgeClass: "bento-badge bento-badge--danger",
          title: "Akun Tidak Disetujui",
          description: `Permintaan akses akun Anda belum dapat disetujui oleh Admin. Hubungi ${adminLabel} bila Anda termasuk anggota tim sales.`,
          icon: <XCircle size={16} aria-hidden="true" />,
        }
      : status === "disabled"
        ? {
            badge: "Akses Dinonaktifkan",
            badgeClass: "bento-badge bento-badge--danger",
            title: "Akun Sedang Dinonaktifkan",
            description: `Akses akun Anda ke katalog tim sales sedang dinonaktifkan. Hubungi ${adminLabel} untuk mengaktifkan kembali bila diperlukan.`,
            icon: <ShieldOff size={16} aria-hidden="true" />,
          }
        : {
            badge: "Menunggu Persetujuan",
            badgeClass: "bento-badge bento-badge--warn",
            title: "Akun Menunggu Verifikasi Admin",
            description: `Pendaftaran Anda sudah kami terima. Demi keamanan data tim, ${adminLabel} akan meninjau dan menyetujui akun Anda terlebih dahulu sebelum dapat membuka menu utama.`,
            icon: <Clock size={16} aria-hidden="true" />,
          };

  return (
    <div className="bento-auth">
      <div className="w-full max-w-lg">
        <ScrollReveal as="section" interactive hoverY={-2} className="bento-tile flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BrandLogo size={30} />
            <span className={content.badgeClass}>
              {content.icon}
              <span>{content.badge}</span>
            </span>
          </div>

          <div>
            <h1 className="bento-tile-title text-2xl">{content.title}</h1>
            <p className="bento-muted mt-1.5">{content.description}</p>
          </div>

          <div
            className="rounded-xl border px-3.5 py-3 text-sm"
            style={{
              borderColor: "var(--vk-color-border)",
              backgroundColor: "var(--vk-color-surface-alt)",
            }}
          >
            <div className="font-semibold" style={{ color: "var(--vk-color-text)" }}>
              {session.user.name}
            </div>
            <div className="bento-muted text-xs mt-0.5">
              {session.user.email}
            </div>
          </div>

          <PendingApprovalActions status={status} adminLabel={adminLabel} />
        </ScrollReveal>
      </div>
    </div>
  );
}
