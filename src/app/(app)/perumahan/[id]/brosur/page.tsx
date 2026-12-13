"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  Printer,
  RefreshCw,
  Share2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BrochureContent } from "@/components/perumahan/BrochureContent";
import { formatHousingType } from "@/lib/format";
import type { PublicBrochureProject } from "@/lib/public-brochure";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function BrosurPerumahanPage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ?? "";
  const isValidId = UUID_RE.test(projectId);

  const [project, setProject] = useState<PublicBrochureProject | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    isValidId ? null : "ID perumahan tidak valid."
  );
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const loadBrochure = useCallback(async () => {
    if (!UUID_RE.test(projectId)) {
      setProject(null);
      setErrorMsg("ID perumahan tidak valid.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        project?: {
          id: string;
          name: string;
          developerName: string;
          area: string;
          address: string | null;
          mapsUrl: string | null;
          housingType: "subsidi" | "komersil";
          status: "active" | "sold_out";
          description: string | null;
          coverFullUrl?: string | null;
          coverUrl?: string | null;
          units?: PublicBrochureProject["units"];
          payments?: PublicBrochureProject["payments"];
        };
        error?: string;
      };

      if (!res.ok || !data.project) {
        setErrorMsg(
          data.error ?? "Data brosur perumahan tidak ditemukan atau gagal dimuat."
        );
        return;
      }

      const raw = data.project;
      setProject({
        id: raw.id,
        name: raw.name,
        developerName: raw.developerName,
        area: raw.area,
        address: raw.address,
        mapsUrl: raw.mapsUrl,
        housingType: raw.housingType,
        status: raw.status,
        description: raw.description,
        coverPhotoUrl: raw.coverFullUrl ?? raw.coverUrl ?? null,
        units: (raw.units ?? []).map((u) => ({
          id: u.id,
          blockName: u.blockName,
          typeName: u.typeName,
          buildingStatus: u.buildingStatus,
          unitsAvailable: u.unitsAvailable,
          price: u.price,
        })),
        payments: (raw.payments ?? []).map((p) => ({
          id: p.id,
          method: p.method,
          downPayment: p.downPayment,
          tenorMonths: p.tenorMonths,
          installmentEstimate: p.installmentEstimate,
        })),
      });
    } catch {
      setErrorMsg(
        "Koneksi terputus saat mengambil data brosur. Periksa sinyal lalu tekan Muat Ulang."
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBrochure();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBrochure]);

  function getPublicShareUrl() {
    return `${window.location.origin}/brosur/${projectId}`;
  }

  async function handleCopyLink() {
    setShareMsg(null);
    const url = getPublicShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg(
        "Tautan brosur publik disalin. Pembeli dapat membukanya tanpa login."
      );
    } catch {
      setShareMsg(`Bagikan tautan publik ini secara manual: ${url}`);
    }
  }

  async function handleShare() {
    if (!project) return;
    setShareMsg(null);
    const shareUrl = getPublicShareUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Brosur ${project.name}`,
          text: `${project.name} (${formatHousingType(project.housingType)}) di ${project.area}`,
          url: shareUrl,
        });
        setShareMsg("Tautan brosur publik siap dibagikan.");
        return;
      } catch {
        // Fallback ke salin tautan bila user membatalkan dialog share native
      }
    }
    await handleCopyLink();
  }

  return (
    <AppShell
      title="Brosur Perumahan"
      subtitle={
        project
          ? `${project.name} · Ringkasan publik siap cetak atau dibagikan ke pelanggan`
          : "Memuat ringkasan publik perumahan..."
      }
      backHref={isValidId ? `/perumahan/${projectId}` : "/"}
      backLabel={
        isValidId ? "Kembali ke Detail Perumahan" : "Kembali ke Katalog"
      }
      hideMobileNav
      actions={
        <>
          <Link
            href={`/brosur/${projectId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="vk-btn"
            aria-disabled={!project}
          >
            <ExternalLink aria-hidden="true" />
            <span>Tampilan Publik</span>
          </Link>
          <button
            type="button"
            onClick={handleCopyLink}
            disabled={!project}
            className="vk-btn"
          >
            <Copy aria-hidden="true" />
            <span>Salin Tautan</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={!project}
            className="vk-btn"
          >
            <Share2 aria-hidden="true" />
            <span>Bagikan</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!project}
            className="vk-btn vk-btn--primary vk-btn--lg"
          >
            <Printer aria-hidden="true" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </>
      }
    >
      {shareMsg ? (
        <div className="bento-banner bento-banner--ok no-print mb-3" role="status">
          <span>{shareMsg}</span>
        </div>
      ) : null}

      {loading ? (
        <section
          className="bento-tile bento-tile--soft"
          data-state="loading"
          aria-busy="true"
        >
          <h2 className="bento-tile-title">Menyiapkan Brosur</h2>
          <p className="bento-muted">
            Memuat foto resolusi penuh dan daftar harga terbaru...
          </p>
        </section>
      ) : errorMsg || !project ? (
        <section
          className="bento-tile bento-tile--warm"
          data-state="error"
          role="alert"
        >
          <h2 className="bento-tile-title">Brosur Gagal Dimuat</h2>
          <p className="bento-muted">
            {errorMsg ?? "Data perumahan tidak tersedia."}
          </p>
          <div className="flex flex-wrap gap-2">
            {isValidId ? (
              <button
                type="button"
                onClick={() => void loadBrochure()}
                className="vk-btn"
              >
                <RefreshCw aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            ) : null}
            <Link href="/" className="vk-btn vk-btn--primary">
              Kembali ke Katalog
            </Link>
          </div>
        </section>
      ) : (
        <BrochureContent project={project} />
      )}
    </AppShell>
  );
}
