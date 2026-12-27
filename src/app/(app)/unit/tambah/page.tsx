"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ScrollReveal } from "@/components/motion";
import {
  UnitBatchBuilder,
  type BatchProjectOption,
} from "@/components/perumahan/UnitBatchBuilder";

export default function TambahUnitGlobalPage() {
  const [projects, setProjects] = useState<BatchProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      const data = (await res.json()) as {
        projects?: BatchProjectOption[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memuat daftar perumahan.");
        return;
      }
      setProjects(
        (data.projects ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          area: p.area,
        }))
      );
    } catch {
      setErrorMsg("Koneksi terputus saat memuat daftar perumahan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  return (
    <AppShell
      title="Tambah Unit 1-per-1"
      subtitle="Pilih perumahan, upload foto & denah sekali, lalu tambahkan unit 1-per-1"
      backHref="/"
      backLabel="Kembali ke Katalog"
      hideMobileNav
    >
      {loading ? (
        <ScrollReveal className="bento-tile" role="status">
          <h2 className="bento-tile-title">Memuat Daftar Perumahan</h2>
          <p className="bento-muted">
            Menyiapkan daftar perumahan untuk penambahan unit...
          </p>
        </ScrollReveal>
      ) : errorMsg ? (
        <ScrollReveal className="bento-tile" role="alert">
          <h2 className="bento-tile-title">Gagal Memuat Perumahan</h2>
          <p className="bento-muted">{errorMsg}</p>
          <div>
            <button
              type="button"
              onClick={() => void loadProjects()}
              className="vk-btn vk-btn--primary"
            >
              Coba Lagi
            </button>
          </div>
        </ScrollReveal>
      ) : projects.length === 0 ? (
        <ScrollReveal className="bento-tile">
          <h2 className="bento-tile-title">Belum Ada Perumahan</h2>
          <p className="bento-muted">
            Tambahkan data perumahan terlebih dahulu sebelum mengisi unit.
          </p>
          <div>
            <Link href="/perumahan/baru" className="vk-btn vk-btn--primary">
              Tambah Perumahan
            </Link>
          </div>
        </ScrollReveal>
      ) : (
        <UnitBatchBuilder
          projects={projects}
          backHref="/"
          returnHrefOnSaved={(projectId) => `/perumahan/${projectId}`}
        />
      )}
    </AppShell>
  );
}
