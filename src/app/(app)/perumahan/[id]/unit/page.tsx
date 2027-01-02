"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { History, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { usePageLoading } from "@/components/loading/GlobalLoadingProvider";
import { CountUpNumber, RevealCard, RevealSection } from "@/components/motion";
import { ProjectUnitsPanel } from "@/components/perumahan/ProjectUnitsPanel";
import type { UnitItem } from "@/components/perumahan/UnitFormModal";
import { normalizePropertyType, type PropertyType } from "@/lib/property-type";
import { useRealtimeSync } from "@/lib/use-realtime-sync";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function KelolaUnitPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";

  const [projectName, setProjectName] = useState("Properti");
  const [propertyType, setPropertyType] = useState<PropertyType>("perumahan");
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [loading, setLoading] = useState(true);
  usePageLoading(loading, "Memuat daftar unit...");
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadUnits = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }

      if (!UUID_RE.test(projectId)) {
        setUnits([]);
        setLoadError("ID properti tidak valid.");
        if (!silent) setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          project?: {
            name?: string;
            propertyType?: PropertyType;
            units?: UnitItem[];
          };
          error?: string;
        };
        if (!res.ok || !data.project) {
          if (!silent) {
            setLoadError(
              data.error ??
                "Gagal memuat daftar unit properti. Periksa koneksi lalu coba lagi."
            );
          }
          return;
        }
        setProjectName(data.project.name ?? "Properti");
        setPropertyType(normalizePropertyType(data.project.propertyType));
        setUnits(data.project.units ?? []);
      } catch {
        if (!silent) {
          setLoadError(
            "Koneksi terputus saat memuat unit properti. Periksa jaringan lalu ketuk Coba Lagi."
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [projectId]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUnits();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnits]);

  useRealtimeSync(
    () => loadUnits({ silent: true }),
    { enabled: UUID_RE.test(projectId), intervalMs: 15_000 }
  );

  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);

  return (
    <AppShell
      title="Kelola Unit Properti"
      subtitle={`${projectName} · Tambah, ubah, hapus, atau perbarui status unit`}
      backHref={`/perumahan/${projectId}`}
      backLabel="Kembali ke Detail Properti"
      hasMobileFab
      actions={
        <Link
          href="/riwayat"
          className="vk-btn w-full justify-center max-lg:!min-h-[42px] lg:w-auto"
        >
          <History aria-hidden="true" />
          <span>Lihat Riwayat</span>
        </Link>
      }
    >
      <div className="bento-grid mb-4">
        <RevealSection className="bento-span-4">
          <RevealCard className="bento-tile bento-tile--ink">
            <span className="bento-badge bento-badge--ink">Stok Properti</span>
            <p className="bento-kpi" style={{ color: "#FFFFFF" }}>
              <CountUpNumber value={totalAvailable} /> / <CountUpNumber value={totalUnits} />
            </p>
            <p className="bento-muted">
              Unit tersedia saat ini dari {units.length} kelompok tipe unit.
            </p>
          </RevealCard>
        </RevealSection>

        <RevealSection className="bento-span-8">
          <RevealCard className="bento-tile">
            <h2 className="bento-tile-title">Pengelolaan Unit Perum</h2>
            <p className="bento-muted">
              Kelola seluruh blok dan tipe unit pada properti{" "}
              <strong>{projectName}</strong>. Setiap pembaruan langsung
              disinkronkan ke katalog, brosur, dan jalur MCP AI.
            </p>
          </RevealCard>
        </RevealSection>
      </div>

      {loading ? (
        <div className="bento-tile" data-state="loading" role="status">
          <h2 className="bento-tile-title">Memuat Daftar Unit</h2>
          <p className="bento-muted">
            Mengambil daftar blok dan tipe unit terbaru dari server...
          </p>
        </div>
      ) : null}

      {loadError ? (
        <div className="bento-tile" data-state="error" role="alert">
          <h2 className="bento-tile-title">Gagal Memuat Daftar Unit</h2>
          <p className="bento-muted">{loadError}</p>
          <div>
            <button
              type="button"
              onClick={() => void loadUnits()}
              className="vk-btn vk-btn--primary"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      ) : null}

      {!loading && !loadError ? (
        <ProjectUnitsPanel
          projectId={projectId}
          projectName={projectName}
          propertyType={propertyType}
          units={units}
          onUnitsChanged={(nextUnits) => setUnits(nextUnits)}
        />
      ) : null}

      {!loading && !loadError ? (
        <Link
          href={`/perumahan/${projectId}/unit/tambah?from=unit`}
          className="vk-btn vk-mobile-fab"
          aria-label="Tambah Unit"
        >
          <Plus aria-hidden="true" />
          <span>Unit</span>
        </Link>
      ) : null}
    </AppShell>
  );
}
