"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { ScrollReveal } from "@/components/motion";
import {
  UnitBatchBuilder,
  type BatchProjectOption,
} from "@/components/perumahan/UnitBatchBuilder";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function TambahUnitPerumahanPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const projectId = params?.id ?? "";
  const fromUnitPage = searchParams?.get("from") === "unit";
  const backHref = fromUnitPage
    ? `/perumahan/${projectId}/unit`
    : `/perumahan/${projectId}`;

  const [project, setProject] = useState<BatchProjectOption | null>(null);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Menyiapkan form unit...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    if (!UUID_RE.test(projectId)) {
      setErrorMsg("ID properti tidak valid.");
      setLoading(false);
      return;
    }

    try {
      const [assetsRes, projectRes] = await Promise.all([
        fetch(`/api/projects/${projectId}/unit-assets`, { cache: "no-store" }),
        fetch(`/api/projects/${projectId}`, { cache: "no-store" }),
      ]);
      const data = (await assetsRes.json()) as {
        project?: BatchProjectOption;
        error?: string;
      };
      if (!assetsRes.ok || !data.project) {
        setErrorMsg(data.error ?? "Gagal memuat data properti.");
        return;
      }
      let resolvedType = data.project.propertyType;
      if (projectRes.ok) {
        const projData = (await projectRes.json()) as {
          project?: { propertyType?: BatchProjectOption["propertyType"] };
        };
        if (projData.project?.propertyType) {
          resolvedType = projData.project.propertyType;
        }
      }
      setProject({ ...data.project, propertyType: resolvedType });
    } catch {
      setErrorMsg(
        "Koneksi terputus saat memuat properti. Periksa jaringan lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProject();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProject]);

  return (
    <AppShell
      title="Tambah Unit 1-per-1"
      subtitle={
        project
          ? `${project.name} · Upload foto & denah sekali, lalu tambah unit sesuai kebutuhan`
          : "Upload foto & denah properti sekali, lalu tambah unit 1-per-1"
      }
      backHref={backHref}
      backLabel={
        fromUnitPage
          ? "Kembali ke Kelola Unit"
          : "Kembali ke Detail Properti"
      }
      hideMobileNav
    >
      {loading ? (
        <ScrollReveal className="bento-tile" role="status">
          <h2 className="bento-tile-title">Menyiapkan Form Tambah Unit</h2>
          <p className="bento-muted">
            Memuat identitas properti serta pustaka foto dan denah...
          </p>
        </ScrollReveal>
      ) : errorMsg || !project ? (
        <ScrollReveal className="bento-tile" role="alert">
          <h2 className="bento-tile-title">Gagal Memuat Properti</h2>
          <p className="bento-muted">
            {errorMsg ?? "Properti tidak ditemukan."}
          </p>
          <div>
            <button
              type="button"
              onClick={() => void loadProject()}
              className="vk-btn vk-btn--primary"
            >
              Coba Lagi
            </button>
          </div>
        </ScrollReveal>
      ) : (
        <UnitBatchBuilder
          fixedProject={project}
          backHref={backHref}
          returnHrefOnSaved={() => backHref}
        />
      )}
    </AppShell>
  );
}
