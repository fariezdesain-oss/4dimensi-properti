"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Home,
  Layers,
  Map,
  MapPin,
  MessageCircle,
  Tag,
  Wallet,
} from "lucide-react";
import { PublicPhotoGallery } from "@/components/public-project/PublicPhotoGallery";
import { PublicProjectTopbar } from "@/components/public-project/PublicProjectTopbar";
import { PublicSalesCard } from "@/components/public-project/PublicSalesCard";
import {
  PublicUnitCatalog,
  type PublicUnitCardStyle,
} from "@/components/public-project/PublicUnitCatalog";
import { SiteplanMiniCard } from "@/components/public-project/SiteplanCard";
import { buildWhatsappHref } from "@/lib/brochure/schema";
import {
  formatBuildingStatus,
  formatHousingType,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import type { PublicProjectDetailData } from "@/lib/public-project";

export interface PublicUnitSlotOptions {
  mode: "wide" | "column";
  cardStyle: PublicUnitCardStyle;
  headingSerif?: boolean;
}

interface PublicProjectRendererProps {
  project: PublicProjectDetailData;
  onOpenLightbox: (index: number) => void;
  onOpenPhotoUrl: (url: string) => void;
  onOpenSiteplan: () => void;
  onCopyLink?: () => void;
  onShare?: () => void;
  shareBanner?: string | null;
  renderUnits?: (options: PublicUnitSlotOptions) => ReactNode;
  hideInsideSheetTopbar?: boolean;
  hideMobileStickyBar?: boolean;
  compact?: boolean;
}

function getInitials(name: string | null | undefined): string {
  if (!name?.trim()) return "PR";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getProjectStats(project: PublicProjectDetailData) {
  const units = project.units;
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const pricedUnits = units
    .map((u) => u.price)
    .filter((p): p is number => typeof p === "number" && p > 0);
  const minPrice = pricedUnits.length > 0 ? Math.min(...pricedUnits) : null;
  const uniqueMethods = Array.from(
    new Set(project.payments.map((p) => p.method))
  );
  const paymentNote =
    project.payments.find(
      (p) => typeof p.notes === "string" && p.notes.trim() !== ""
    )?.notes ?? null;
  const whatsappHref = project.salesContact?.whatsappNumber
    ? buildWhatsappHref(project.salesContact.whatsappNumber, project.name)
    : null;
  const primaryCondition =
    units[0]?.buildingStatus
      ? formatBuildingStatus(units[0].buildingStatus)
      : "Siap Dipasarkan";

  return {
    totalAvailable,
    totalUnits,
    minPrice,
    uniqueMethods,
    paymentNote,
    whatsappHref,
    primaryCondition,
  };
}

function MobileStickyBottomBar({
  minPrice,
  whatsappHref,
  siteplanUrl,
  onOpenSiteplan,
}: {
  minPrice: number | null;
  whatsappHref: string | null;
  siteplanUrl: string | null;
  onOpenSiteplan: () => void;
}) {
  if (!whatsappHref && !siteplanUrl) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden px-4 py-2.5 bg-white/95 dark:bg-[#161513]/95 border-t border-[#E6E3DC] dark:border-white/12 backdrop-blur-md flex items-center justify-between gap-2.5 shadow-[0_-6px_24px_rgba(15,23,20,0.08)]">
      <div className="min-w-0">
        <span className="text-[11px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
          Harga Mulai
        </span>
        <span className="bento-num font-bold text-[15px] truncate block">
          {formatRupiah(minPrice)}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {siteplanUrl ? (
          <button
            type="button"
            onClick={onOpenSiteplan}
            className="dp-pub-btn dp-pub-btn--sm !min-h-[40px] !px-3"
          >
            <Map size={15} aria-hidden="true" />
            <span>Siteplan</span>
          </button>
        ) : null}
        {whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm !min-h-[40px] !px-3.5"
          >
            <MessageCircle size={16} aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function PublicProjectRenderer({
  project,
  onOpenLightbox,
  onOpenPhotoUrl,
  onOpenSiteplan,
  onCopyLink,
  onShare,
  shareBanner,
  renderUnits,
  hideInsideSheetTopbar = false,
  hideMobileStickyBar = false,
  compact = false,
}: PublicProjectRendererProps) {
  const stats = getProjectStats(project);

  const renderUnitSection = (options: PublicUnitSlotOptions) => {
    if (renderUnits) {
      return renderUnits(options);
    }
    return (
      <PublicUnitCatalog
        units={project.units}
        projectName={project.name}
        whatsappNumber={project.salesContact?.whatsappNumber}
        mode={options.mode}
        cardStyle={options.cardStyle}
        headingSerif={options.headingSerif}
        onOpenPhoto={onOpenPhotoUrl}
      />
    );
  };

  const renderLayout = () => {
    switch (project.layoutId) {
      case "editorial_luxury":
        return (
          <div className="flex flex-col gap-5">
            <PublicPhotoGallery
              variant="hero_banner"
              projectName={project.name}
              housingType={project.housingType}
              status={project.status}
              area={project.area}
              address={project.address}
              coverUrl={project.coverUrl}
              photos={project.photos}
              onOpenLightbox={onOpenLightbox}
            />

            {/* Bar Tab & Ringkasan Harga (Persis Ref B) */}
            <nav
              aria-label="Navigasi bagian halaman"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DC] dark:border-white/12 pb-3"
            >
              <div className="flex flex-wrap items-center gap-5 text-[13.5px] font-medium text-[#575049] dark:text-[#B5AEA3]">
                <a
                  href="#galeri-foto"
                  className="pb-3 -mb-[13px] border-b-2 border-[#134E3A] text-[#134E3A] dark:text-[#6EE7B7] dark:border-[#6EE7B7] font-semibold"
                >
                  Ringkasan
                </a>
                <a
                  href="#tentang-perumahan"
                  className="hover:text-[#171412] dark:hover:text-white transition-colors"
                >
                  Deskripsi
                </a>
                <a
                  href="#daftar-unit"
                  className="hover:text-[#171412] dark:hover:text-white transition-colors"
                >
                  Tipe Unit ({project.units.length})
                </a>
                {project.siteplanUrl ? (
                  <button
                    type="button"
                    onClick={onOpenSiteplan}
                    className="bg-transparent border-0 p-0 text-inherit hover:text-[#171412] dark:hover:text-white cursor-pointer font-medium transition-colors"
                  >
                    Siteplan
                  </button>
                ) : null}
                {project.mapsUrl ? (
                  <a
                    href={project.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#171412] dark:hover:text-white transition-colors"
                  >
                    Lokasi
                  </a>
                ) : null}
              </div>

              <div className="bento-num text-[14.5px]">
                <span className="font-bold text-[#171412] dark:text-[#F5F2EC]">
                  Mulai {formatRupiah(stats.minPrice)}
                </span>{" "}
                <span className="text-[#575049] dark:text-[#B5AEA3]">
                  · {stats.totalAvailable} Unit Tersedia
                </span>
              </div>
            </nav>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-6">
                {/* Deskripsi flat di kanvas ivory dengan serif heading (Persis Ref B) */}
                <section id="tentang-perumahan" className="flex flex-col gap-3">
                  <h2 className="font-serif text-[22px] font-bold text-[#18342A] dark:text-[#6EE7B7]">
                    Tentang Perumahan
                  </h2>
                  {project.description ? (
                    <p className="whitespace-pre-wrap break-words leading-[1.72] text-[14.5px] text-[#4A4640] dark:text-[#C5BFB6]">
                      {project.description}
                    </p>
                  ) : (
                    <p className="text-[14px] text-[#575049] dark:text-[#B5AEA3]">
                      Hunian berlokasi strategis di {project.area}. Hubungi tim pemasaran untuk detail lengkap.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {stats.uniqueMethods.map((m) => (
                      <span
                        key={m}
                        className="rounded-full px-3 py-1 text-[12px] font-semibold bg-[#EFECE4] text-[#3B3932] dark:bg-white/10 dark:text-[#F5F2EC]"
                      >
                        {formatPaymentMethod(m)}
                      </span>
                    ))}
                    {stats.paymentNote ? (
                      <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                        {stats.paymentNote}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[13.5px] pt-1 text-[#4A4640] dark:text-[#C5BFB6]">
                    <MapPin size={15} className="shrink-0 text-[#575049] dark:text-[#B5AEA3]" aria-hidden="true" />
                    <span>
                      {project.address ? `${project.area} · ${project.address}` : project.area}
                    </span>
                    {project.mapsUrl ? (
                      <a
                        href={project.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline text-[#134E3A] dark:text-[#6EE7B7]"
                      >
                        Buka Google Maps
                      </a>
                    ) : null}
                  </div>
                </section>

                {project.units.length < 4
                  ? renderUnitSection({
                      mode: "column",
                      cardStyle: "editorial",
                      headingSerif: true,
                    })
                  : null}
              </div>

              {/* Kartu Kontak Sales putih minimalis TANPA mengulang harga (Persis Ref B) */}
              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <aside className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_6px_24px_rgba(23,20,18,0.05)] flex flex-col gap-4">
                  {project.salesContact ? (
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center font-bold text-[13.5px] bg-[#134E3A] text-white">
                        {getInitials(project.salesContact.salesName)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[15px] truncate">
                          {project.salesContact.salesName || "Konsultan Pemasaran"}
                        </p>
                        <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] truncate">
                          {project.salesContact.whatsappNumber
                            ? `Konsultan Pemasaran · ${project.salesContact.whatsappNumber}`
                            : "Konsultan Pemasaran"}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="font-semibold text-[15px]">{project.name}</p>
                      <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                        {project.developerName || project.area}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {stats.whatsappHref ? (
                      <a
                        href={stats.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg w-full justify-center"
                      >
                        <MessageCircle aria-hidden="true" />
                        <span>Hubungi via WhatsApp</span>
                      </a>
                    ) : null}

                    {project.brochureId ? (
                      <Link
                        href={`/brosur/${project.brochureId}`}
                        className="dp-pub-btn w-full justify-center"
                      >
                        <FileText size={15} aria-hidden="true" />
                        <span>Buka Brosur A4</span>
                      </Link>
                    ) : null}
                  </div>
                </aside>

                <SiteplanMiniCard
                  siteplanUrl={project.siteplanUrl}
                  siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                  projectName={project.name}
                  onOpen={onOpenSiteplan}
                  compact
                />
              </div>
            </div>

            {project.units.length >= 4
              ? renderUnitSection({
                  mode: "wide",
                  cardStyle: "editorial",
                  headingSerif: true,
                })
              : null}
          </div>
        );

      case "compact_split":
        return (
          <div className="mx-auto max-w-[1140px] rounded-2xl border border-[#DFDCD3] dark:border-white/12 bg-[#F8F7F4] dark:bg-[#161513] shadow-[0_12px_36px_rgba(23,20,18,0.06)] overflow-hidden">
            {!hideInsideSheetTopbar && onCopyLink && onShare ? (
              <PublicProjectTopbar
                layoutId="compact_split"
                projectName={project.name}
                onCopyLink={onCopyLink}
                onShare={onShare}
                insideSheet
              />
            ) : null}

            <div className="p-4 sm:p-6 flex flex-col gap-5">
              {shareBanner ? (
                <div className="bento-banner bento-banner--ok" role="status">
                  <span>{shareBanner}</span>
                </div>
              ) : null}

              {/* Baris Atas 50/50 (Persis Ref C) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                <div className="min-w-0">
                  <PublicPhotoGallery
                    variant="compact_c"
                    projectName={project.name}
                    housingType={project.housingType}
                    status={project.status}
                    area={project.area}
                    address={project.address}
                    coverUrl={project.coverUrl}
                    photos={project.photos}
                    onOpenLightbox={onOpenLightbox}
                  />
                </div>

                <div className="min-w-0 rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-3.5">
                  <div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span
                        className={`bento-badge ${
                          project.housingType === "subsidi"
                            ? "bento-badge--subsidi"
                            : "bento-badge--komersil"
                        }`}
                      >
                        {formatHousingType(project.housingType)}
                      </span>
                      <span
                        className={`bento-badge ${
                          project.status === "sold_out"
                            ? "bento-badge--danger"
                            : "bento-badge--ok"
                        }`}
                      >
                        {project.status === "sold_out"
                          ? "Habis Terjual"
                          : "Aktif Dijual"}
                      </span>
                    </div>
                    <h2 className="font-serif text-[26px] sm:text-[28px] font-bold leading-tight text-[#171412] dark:text-[#F5F2EC]">
                      {project.name}
                    </h2>
                    <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3] flex items-center gap-1.5 mt-1">
                      <MapPin size={14} className="shrink-0" aria-hidden="true" />
                      <span>
                        {project.address
                          ? `${project.area} · ${project.address}`
                          : project.area}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EAE7DF] dark:border-white/10">
                    <div>
                      <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                        Harga Mulai
                      </span>
                      <span className="bento-num font-bold text-[22px]">
                        {formatRupiah(stats.minPrice)}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#D5D1C8] dark:border-white/20 px-3 py-1 text-[12px] font-semibold">
                      {stats.totalAvailable} / {stats.totalUnits} Unit Tersedia
                    </span>
                  </div>

                  {stats.uniqueMethods.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {stats.uniqueMethods.map((m) => (
                        <span
                          key={m}
                          className="rounded-full border border-[#DCDAD2] bg-[#FAF9F6] dark:border-white/20 dark:bg-white/5 px-2.5 py-0.5 text-[11.5px] font-medium"
                        >
                          {formatPaymentMethod(m)}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-auto pt-3 border-t border-[#EAE7DF] dark:border-white/10 flex flex-col gap-2.5">
                    {project.salesContact ? (
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-[#268558] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(project.salesContact.salesName)}
                        </span>
                        <span className="text-[13px] font-medium truncate">
                          {project.salesContact.salesName || "Tim Pemasaran"}
                          {project.salesContact.whatsappNumber
                            ? ` · ${project.salesContact.whatsappNumber}`
                            : ""}
                        </span>
                      </div>
                    ) : null}

                    {stats.whatsappHref ? (
                      <a
                        href={stats.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dp-pub-btn dp-pub-btn--emerald dp-pub-btn--lg w-full justify-center"
                      >
                        <MessageCircle aria-hidden="true" />
                        <span>Hubungi via WhatsApp</span>
                      </a>
                    ) : null}

                    {project.brochureId || project.mapsUrl ? (
                      <div
                        className={`grid gap-2 ${
                          project.brochureId && project.mapsUrl
                            ? "grid-cols-2"
                            : "grid-cols-1"
                        }`}
                      >
                        {project.brochureId ? (
                          <Link
                            href={`/brosur/${project.brochureId}`}
                            className="dp-pub-btn dp-pub-btn--sm justify-center"
                          >
                            <FileText size={14} aria-hidden="true" />
                            <span>Buka Brosur A4</span>
                          </Link>
                        ) : null}
                        {project.mapsUrl ? (
                          <a
                            href={project.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dp-pub-btn dp-pub-btn--sm justify-center"
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            <span>Google Maps</span>
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Tentang Perumahan + Siteplan full-width row */}
              <div
                className={`grid grid-cols-1 gap-4 items-start ${
                  project.siteplanUrl ? "lg:grid-cols-12" : ""
                }`}
              >
                <section
                  id="tentang-perumahan"
                  className={`${
                    project.siteplanUrl ? "lg:col-span-8" : ""
                  } rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]`}
                >
                  <h2 className="font-serif text-[19px] font-bold">
                    Tentang Perumahan
                  </h2>
                  <p className="whitespace-pre-wrap break-words mt-2 leading-[1.68] text-[14px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian strategis di ${project.area} dengan akses mudah dan pilihan unit terbaik.`}
                  </p>
                  {stats.paymentNote ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] mt-2">
                      Catatan pembayaran: {stats.paymentNote}
                    </p>
                  ) : null}
                </section>

                {project.siteplanUrl ? (
                  <div className="lg:col-span-4">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                    />
                  </div>
                ) : null}
              </div>

              {renderUnitSection({
                mode: "wide",
                cardStyle: "compact_row",
              })}
            </div>
          </div>
        );

      case "architectural_bento":
        return (
          <div className={`flex flex-col ${compact ? "gap-3.5" : "gap-4"}`}>
            {/* Row 1: 50% Foto+Thums / 50% Hero Info Bento Card (Persis Ref D) */}
            <div className={`grid grid-cols-1 lg:grid-cols-2 ${compact ? "gap-3.5" : "gap-4"} items-stretch`}>
              <div className="min-w-0">
                <PublicPhotoGallery
                  variant="bento_d"
                  projectName={project.name}
                  housingType={project.housingType}
                  status={project.status}
                  area={project.area}
                  address={project.address}
                  coverUrl={project.coverUrl}
                  photos={project.photos}
                  onOpenLightbox={onOpenLightbox}
                />
              </div>

              <div className={`min-w-0 rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] ${compact ? "p-4 sm:p-5 gap-3" : "p-5 sm:p-6 gap-4"} shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col justify-between`}>
                <div>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    <span className="rounded-full px-3 py-0.5 text-[11.5px] font-semibold bg-[#FCEEE6] text-[#9A3412] dark:bg-amber-950/70 dark:text-amber-200">
                      {formatHousingType(project.housingType)}
                    </span>
                    <span className="rounded-full px-3 py-0.5 text-[11.5px] font-semibold bg-[#E6F4EE] text-[#134E3A] dark:bg-emerald-950/70 dark:text-emerald-200">
                      {project.status === "sold_out"
                        ? "Habis Terjual"
                        : "Aktif Dijual"}
                    </span>
                  </div>
                  <h2 className="font-serif text-[28px] sm:text-[32px] font-bold leading-[1.15] text-[#171412] dark:text-[#F5F2EC]">
                    {project.name}
                  </h2>
                  <p className="text-[13.5px] text-[#575049] dark:text-[#B5AEA3] flex items-center gap-1.5 mt-1.5">
                    <MapPin
                      size={14}
                      className="shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <span>
                      {project.address
                        ? `${project.area}, ${project.address}`
                        : project.area}
                    </span>
                  </p>
                </div>

                {/* 2 Nested warm-tinted KPI sub-boxes (Persis Ref D) */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="min-w-0 rounded-xl border border-[#EAE8E1] dark:border-white/10 bg-[#F6F5F0] dark:bg-white/[0.04] px-3 sm:px-3.5 py-3">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Harga Mulai
                    </span>
                    <span className="bento-num font-bold text-[13.5px] sm:text-[14.5px] xl:text-[17px] leading-tight whitespace-nowrap mt-0.5 block text-[#171412] dark:text-[#F5F2EC]">
                      {formatRupiah(stats.minPrice)}
                    </span>
                  </div>
                  <div className="min-w-0 rounded-xl border border-[#EAE8E1] dark:border-white/10 bg-[#F6F5F0] dark:bg-white/[0.04] px-3 sm:px-3.5 py-3">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Stok Tersedia
                    </span>
                    <span className="bento-num font-bold text-[13.5px] sm:text-[14.5px] xl:text-[17px] leading-tight whitespace-nowrap mt-0.5 block text-[#171412] dark:text-[#F5F2EC]">
                      {stats.totalAvailable} / {stats.totalUnits} Unit
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {stats.whatsappHref ? (
                    <a
                      href={stats.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg w-full justify-center"
                    >
                      <MessageCircle aria-hidden="true" />
                      <span>Hubungi via WhatsApp</span>
                    </a>
                  ) : null}
                  {project.mapsUrl ? (
                    <a
                      href={project.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dp-pub-btn w-full justify-center"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Buka Lokasi di Google Maps</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Row 2: 3-Column Equal Bento Strip (Persis Ref D) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-2">
                <span className="font-semibold text-[13.5px]">
                  Metode Pembayaran
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {stats.uniqueMethods.length > 0 ? (
                    stats.uniqueMethods.map((m) => (
                      <span
                        key={m}
                        className="rounded-full border border-[#DCDAD2] bg-[#FAF9F6] dark:border-white/20 dark:bg-white/5 px-2.5 py-0.5 text-[11.5px] font-medium"
                      >
                        {formatPaymentMethod(m)}
                      </span>
                    ))
                  ) : (
                    <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      Tanyakan ke konsultan
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#575049] dark:text-[#B5AEA3]">
                  {stats.paymentNote || "Skema pembayaran fleksibel dan mudah."}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-2">
                <span className="font-semibold text-[13.5px]">
                  Lokasi &amp; Akses
                </span>
                <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] flex items-start gap-1.5">
                  <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    {project.address
                      ? `${project.area}, ${project.address}`
                      : project.area}
                  </span>
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
                  {project.mapsUrl ? (
                    <a
                      href={project.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                    >
                      <span>Lihat Rute Maps</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </a>
                  ) : null}
                  {project.siteplanUrl ? (
                    <button
                      type="button"
                      onClick={onOpenSiteplan}
                      className="bg-transparent border-0 p-0 text-[12.5px] font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                    >
                      Lihat Siteplan
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-4 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[#134E3A] text-white font-bold text-[12.5px] flex items-center justify-center shrink-0">
                    {getInitials(project.salesContact?.salesName)}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Konsultan Pemasaran
                    </span>
                    <p className="font-semibold text-[14px] truncate">
                      {project.salesContact?.salesName || "Tim Marketing"}
                    </p>
                    {project.salesContact?.whatsappNumber ? (
                      <p className="bento-num text-[12px] text-[#575049] dark:text-[#B5AEA3] truncate">
                        {project.salesContact.whatsappNumber}
                      </p>
                    ) : null}
                  </div>
                </div>
                {stats.whatsappHref ? (
                  <a
                    href={stats.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm shrink-0"
                  >
                    <span>Chat WA</span>
                  </a>
                ) : null}
              </div>
            </div>

            {/* Row 3: Tentang Perumahan (+ Siteplan bila ada) & Row 4: Daftar Unit Bento Lebar Penuh */}
            <div className="flex flex-col gap-4">
              <div
                className={`grid grid-cols-1 gap-4 items-start ${
                  project.siteplanUrl ? "lg:grid-cols-12" : ""
                }`}
              >
                <section
                  id="tentang-perumahan"
                  className={`${
                    project.siteplanUrl ? "lg:col-span-8" : ""
                  } rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]`}
                >
                  <h2 className="font-serif text-[19px] font-bold">
                    Tentang Perumahan
                  </h2>
                  <p className="whitespace-pre-wrap break-words mt-2.5 leading-[1.7] text-[14px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian modern di ${project.area} yang dirancang untuk kenyamanan keluarga.`}
                  </p>
                </section>
                {project.siteplanUrl ? (
                  <div className="lg:col-span-4">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                    />
                  </div>
                ) : null}
              </div>

              <div className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]">
                {renderUnitSection({
                  mode: "wide",
                  cardStyle: "bento_nested",
                })}
              </div>
            </div>
          </div>
        );

      case "zillow_premier":
        return (
          <div className="flex flex-col gap-6">
            <PublicPhotoGallery
              variant="mosaic_e"
              projectName={project.name}
              housingType={project.housingType}
              status={project.status}
              area={project.area}
              address={project.address}
              coverUrl={project.coverUrl}
              photos={project.photos}
              onOpenLightbox={onOpenLightbox}
              brochureId={project.brochureId}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-5">
                <header>
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <span
                      className={`bento-badge ${
                        project.housingType === "subsidi"
                          ? "bento-badge--subsidi"
                          : "bento-badge--komersil"
                      }`}
                    >
                      {formatHousingType(project.housingType)}
                    </span>
                    <span
                      className={`bento-badge ${
                        project.status === "sold_out"
                          ? "bento-badge--danger"
                          : "bento-badge--ok"
                      }`}
                    >
                      · {project.status === "sold_out" ? "Habis Terjual" : "Aktif Dijual"}
                    </span>
                  </div>
                  <h2 className="font-serif text-[28px] sm:text-[32px] font-bold leading-tight text-[#171412] dark:text-[#F5F2EC]">
                    {project.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2.5 mt-1.5 text-[13.5px]">
                    <span className="text-[#575049] dark:text-[#B5AEA3] flex items-center gap-1">
                      <MapPin size={14} className="shrink-0" aria-hidden="true" />
                      <span>
                        {project.address
                          ? `${project.area}, ${project.address}`
                          : project.area}
                      </span>
                    </span>
                    {project.mapsUrl ? (
                      <a
                        href={project.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#144A35] dark:text-[#6EE7B7] hover:underline"
                      >
                        <span>Buka Google Maps</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </header>

                {/* 4 Kartu KPI ber-ikon (Persis Ref E) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Tag size={12} aria-hidden="true" />
                      <span>Harga Mulai</span>
                    </span>
                    <span className="bento-num font-bold text-[14.5px] mt-1 block">
                      {formatRupiah(stats.minPrice)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Layers size={12} aria-hidden="true" />
                      <span>Status Unit</span>
                    </span>
                    <span className="bento-num font-bold text-[14.5px] mt-1 block">
                      {stats.totalAvailable}/{stats.totalUnits} Tersedia
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Home size={12} aria-hidden="true" />
                      <span>Kondisi</span>
                    </span>
                    <span className="font-semibold text-[14.5px] mt-1 block">
                      {stats.primaryCondition}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Wallet size={12} aria-hidden="true" />
                      <span>Skema Bayar</span>
                    </span>
                    <span className="font-semibold text-[14px] mt-1 block truncate">
                      {stats.uniqueMethods.length > 0
                        ? stats.uniqueMethods.map(formatPaymentMethod).join(" · ")
                        : "Fleksibel"}
                    </span>
                  </div>
                </div>

                {/* Tentang Perumahan flat langsung di kanvas (Persis Ref E) */}
                <section id="tentang-perumahan" className="flex flex-col gap-2">
                  <h3 className="font-serif text-[19px] font-bold">
                    Tentang Perumahan
                  </h3>
                  <p className="whitespace-pre-wrap break-words leading-[1.7] text-[14.5px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian strategis di ${project.area}. Hubungi tim pemasaran untuk detail ketersediaan terbaru.`}
                  </p>
                  {stats.paymentNote ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      Info pembayaran: {stats.paymentNote}
                    </p>
                  ) : null}
                </section>

                {project.units.length < 4
                  ? renderUnitSection({
                      mode: "column",
                      cardStyle: "outlined_cta",
                    })
                  : null}
              </div>

              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicSalesCard
                  variant="dark_forest"
                  minPrice={stats.minPrice}
                  totalAvailable={stats.totalAvailable}
                  totalUnits={stats.totalUnits}
                  salesContact={project.salesContact}
                  whatsappHref={stats.whatsappHref}
                  brochureId={project.brochureId}
                  mapsUrl={project.mapsUrl}
                  siteplanUrl={project.siteplanUrl}
                  onOpenSiteplan={onOpenSiteplan}
                />
                <SiteplanMiniCard
                  siteplanUrl={project.siteplanUrl}
                  siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                  projectName={project.name}
                  onOpen={onOpenSiteplan}
                  compact
                />
              </div>
            </div>

            {project.units.length >= 4
              ? renderUnitSection({
                  mode: "wide",
                  cardStyle: "outlined_cta",
                })
              : null}
          </div>
        );

      case "warm_tropical":
        return (
          <div className="flex flex-col gap-6">
            {/* Header Terpusat Khas Warm Living (Persis Ref F) */}
            <header className="text-center flex flex-col items-center gap-2.5 max-w-[760px] mx-auto">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full px-3 py-0.5 text-[11.5px] font-semibold bg-[#E4EDE7] text-[#134E3A] dark:bg-emerald-950/70 dark:text-emerald-200">
                  {formatHousingType(project.housingType)}
                </span>
                <span
                  className={`rounded-full px-3 py-0.5 text-[11.5px] font-semibold ${
                    project.status === "sold_out"
                      ? "bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200"
                      : "bg-[#EFE5D1] text-[#6B4E16] dark:bg-amber-950/70 dark:text-amber-200"
                  }`}
                >
                  {project.status === "sold_out" ? "Habis Terjual" : "Aktif Dijual"}
                </span>
                <span className="rounded-full px-3 py-0.5 text-[11.5px] font-medium bg-[#ECE7DC] text-[#3F3A32] dark:bg-white/10 dark:text-[#F5F2EC]">
                  {project.area}
                </span>
              </div>

              <h2 className="font-serif text-[30px] sm:text-[38px] font-bold leading-tight tracking-tight text-[#171412] dark:text-[#F5F2EC]">
                {project.name}
              </h2>

              <div className="flex flex-wrap items-center justify-center gap-3 text-[13.5px]">
                <span className="text-[#575049] dark:text-[#B5AEA3] flex items-center gap-1.5">
                  <MapPin size={14} className="shrink-0" aria-hidden="true" />
                  <span>{project.address || project.area}</span>
                </span>
                {project.mapsUrl ? (
                  <a
                    href={project.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dp-pub-btn dp-pub-btn--sm !min-h-[34px] !px-3 !text-[12px]"
                  >
                    <span>Buka di Google Maps</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </header>

            <PublicPhotoGallery
              variant="filmstrip_f"
              projectName={project.name}
              housingType={project.housingType}
              status={project.status}
              area={project.area}
              address={project.address}
              coverUrl={project.coverUrl}
              photos={project.photos}
              onOpenLightbox={onOpenLightbox}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section
                id="tentang-perumahan"
                className="lg:col-span-8 rounded-2xl border border-[#E6DEC8] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 sm:p-6 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-4"
              >
                <div>
                  <h3 className="font-serif text-[20px] font-bold">
                    Tentang Hunian
                  </h3>
                  <p className="whitespace-pre-wrap break-words mt-2 leading-[1.72] text-[14.5px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian tropis modern di ${project.area} dengan pencahayaan alami dan tata ruang nyaman bagi keluarga.`}
                  </p>
                  <ul className="mt-3.5 flex flex-col gap-2 text-[13.5px]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2
                        size={15}
                        className="text-[#134E3A] dark:text-[#6EE7B7] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Kategori {formatHousingType(project.housingType)} di kawasan {project.area}
                      </span>
                    </li>
                    {project.developerName ? (
                      <li className="flex items-center gap-2">
                        <CheckCircle2
                          size={15}
                          className="text-[#134E3A] dark:text-[#6EE7B7] shrink-0"
                          aria-hidden="true"
                        />
                        <span>Dikembangkan oleh {project.developerName}</span>
                      </li>
                    ) : null}
                  </ul>
                </div>

                <div className="pt-4 border-t border-[#EAE2D0] dark:border-white/10 flex flex-col gap-2">
                  <span className="text-[11.5px] font-semibold text-[#575049] dark:text-[#B5AEA3]">
                    Skema Pembayaran
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {stats.uniqueMethods.length > 0 ? (
                      stats.uniqueMethods.map((m) => (
                        <span
                          key={m}
                          className="rounded-full px-3 py-1 text-[12px] font-semibold bg-[#F3EDE0] text-[#3F3A32] dark:bg-white/10 dark:text-[#F5F2EC]"
                        >
                          {formatPaymentMethod(m)}
                        </span>
                      ))
                    ) : (
                      <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                        Konsultasi skema pembayaran dengan sales
                      </span>
                    )}
                  </div>
                  {stats.paymentNote ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      {stats.paymentNote}
                    </p>
                  ) : null}
                </div>
              </section>

              {/* Kartu Harga & Sales beraksen garis atas hijau 4px (Persis Ref F) */}
              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <aside
                  className="rounded-2xl border border-[#E6DEC8] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 sm:p-6 shadow-[0_6px_24px_rgba(23,20,18,0.05)] flex flex-col gap-4"
                  style={{ borderTop: "4px solid #134E3A" }}
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#575049] dark:text-[#B5AEA3] block">
                      Mulai Dari
                    </span>
                    <p className="bento-num text-[26px] font-bold text-[#134E3A] dark:text-[#6EE7B7] leading-tight mt-0.5">
                      {formatRupiah(stats.minPrice)}
                    </p>
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] mt-1">
                      {stats.totalUnits === 0
                        ? "Stok segera diumumkan"
                        : `${stats.totalAvailable} dari ${stats.totalUnits} unit masih tersedia`}
                    </p>
                  </div>

                  {project.salesContact ? (
                    <div className="flex items-center gap-3 pt-3.5 border-t border-[#EAE2D0] dark:border-white/10">
                      <span className="w-11 h-11 rounded-full bg-[#DCEAE1] text-[#134E3A] font-bold text-[13px] flex items-center justify-center shrink-0">
                        {getInitials(project.salesContact.salesName)}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[14.5px] truncate">
                          {project.salesContact.salesName || "Konsultan Pemasaran"}
                        </p>
                        <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] truncate">
                          Konsultan Siap Membantu
                          {project.salesContact.whatsappNumber
                            ? ` · ${project.salesContact.whatsappNumber}`
                            : ""}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    {stats.whatsappHref ? (
                      <a
                        href={stats.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg w-full justify-center"
                      >
                        <MessageCircle aria-hidden="true" />
                        <span>Chat WhatsApp Sekarang</span>
                      </a>
                    ) : null}
                    {project.brochureId ? (
                      <Link
                        href={`/brosur/${project.brochureId}`}
                        className="dp-pub-btn w-full justify-center"
                      >
                        <FileText size={15} aria-hidden="true" />
                        <span>Unduh / Lihat Brosur A4</span>
                      </Link>
                    ) : null}
                  </div>
                </aside>

                <SiteplanMiniCard
                  siteplanUrl={project.siteplanUrl}
                  siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                  projectName={project.name}
                  onOpen={onOpenSiteplan}
                  compact
                />
              </div>
            </div>

            {renderUnitSection({
              mode: "wide",
              cardStyle: "warm_spacious",
              headingSerif: true,
            })}
          </div>
        );

      case "portal_modern":
      default:
        return (
          <div className="flex flex-col gap-5">
            {/* Judul & Alamat di atas Galeri dengan inline link Maps (Persis Ref A) */}
            <header className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`bento-badge ${
                    project.housingType === "subsidi"
                      ? "bento-badge--subsidi"
                      : "bento-badge--komersil"
                  }`}
                >
                  {formatHousingType(project.housingType)}
                </span>
                <span
                  className={`bento-badge ${
                    project.status === "sold_out"
                      ? "bento-badge--danger"
                      : "bento-badge--ok"
                  }`}
                >
                  {project.status === "sold_out" ? "Habis Terjual" : "Aktif Dijual"}
                </span>
                {project.developerName ? (
                  <span className="bento-badge">
                    <Building2 size={12} aria-hidden="true" />
                    <span>{project.developerName}</span>
                  </span>
                ) : null}
              </div>

              <h2 className="font-serif text-[28px] sm:text-[34px] font-bold leading-tight text-[#171412] dark:text-[#F5F2EC]">
                {project.name}
              </h2>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
                <span className="text-[#575049] dark:text-[#B5AEA3] flex items-center gap-1.5">
                  <MapPin size={14} className="shrink-0" aria-hidden="true" />
                  <span>
                    {project.address
                      ? `${project.area}, ${project.address}`
                      : project.area}
                  </span>
                </span>
                {project.mapsUrl ? (
                  <a
                    href={project.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                  >
                    <span>Buka Google Maps</span>
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </header>

            <PublicPhotoGallery
              variant="mosaic_a"
              projectName={project.name}
              housingType={project.housingType}
              status={project.status}
              area={project.area}
              address={project.address}
              coverUrl={project.coverUrl}
              photos={project.photos}
              onOpenLightbox={onOpenLightbox}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-5">
                {/* 1 Strip 3 kolom dengan divider vertikal (Persis Ref A) */}
                <div className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] shadow-[0_2px_10px_rgba(23,20,18,0.03)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE7DF] dark:divide-white/10">
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Harga Mulai
                    </span>
                    <span className="bento-num font-bold text-[16px] mt-0.5 block">
                      {formatRupiah(stats.minPrice)}
                    </span>
                  </div>
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Ketersediaan
                    </span>
                    <span className="bento-num font-bold text-[16px] mt-0.5 block">
                      {stats.totalAvailable} Unit Tersedia
                    </span>
                  </div>
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Metode Bayar
                    </span>
                    <span className="font-semibold text-[14.5px] mt-0.5 block truncate">
                      {stats.uniqueMethods.length > 0
                        ? stats.uniqueMethods.map(formatPaymentMethod).join(" · ")
                        : "Hubungi Sales"}
                    </span>
                  </div>
                </div>

                {/* Tentang Perumahan flat langsung di kanvas tanpa kotak card (Persis Ref A) */}
                <section id="tentang-perumahan" className="flex flex-col gap-2">
                  <h3 className="font-serif text-[19px] font-bold">
                    Tentang Perumahan
                  </h3>
                  <p className="whitespace-pre-wrap break-words leading-[1.7] text-[14.5px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian strategis di ${project.area}. Hubungi konsultan pemasaran untuk informasi detail dan survei lokasi.`}
                  </p>
                  {stats.paymentNote ? (
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
                      Catatan pembayaran: {stats.paymentNote}
                    </p>
                  ) : null}
                </section>

                {project.units.length < 4
                  ? renderUnitSection({
                      mode: "column",
                      cardStyle: "portal",
                    })
                  : null}
              </div>

              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicSalesCard
                  variant="white"
                  minPrice={stats.minPrice}
                  totalAvailable={stats.totalAvailable}
                  totalUnits={stats.totalUnits}
                  salesContact={project.salesContact}
                  whatsappHref={stats.whatsappHref}
                  brochureId={project.brochureId}
                  mapsUrl={project.mapsUrl}
                  siteplanUrl={project.siteplanUrl}
                  onOpenSiteplan={onOpenSiteplan}
                />
                <SiteplanMiniCard
                  siteplanUrl={project.siteplanUrl}
                  siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                  projectName={project.name}
                  onOpen={onOpenSiteplan}
                  compact
                />
              </div>
            </div>

            {project.units.length >= 4
              ? renderUnitSection({
                  mode: "wide",
                  cardStyle: "portal",
                })
              : null}
          </div>
        );
    }
  };

  return (
    <>
      {renderLayout()}
      {!hideMobileStickyBar ? (
        <MobileStickyBottomBar
          minPrice={stats.minPrice}
          whatsappHref={stats.whatsappHref}
          siteplanUrl={project.siteplanUrl}
          onOpenSiteplan={onOpenSiteplan}
        />
      ) : null}
    </>
  );
}
