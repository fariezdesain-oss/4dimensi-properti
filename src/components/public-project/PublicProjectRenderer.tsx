"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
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
import { ProjectPaymentMethods } from "@/components/public-project/ProjectPaymentMethods";
import {
  CountUpNumber,
  PublicHeroItem,
  PublicHeroStagger,
  PublicMotionScope,
  PublicScrollReveal,
} from "@/components/motion";
import { ProjectStatusBadges } from "@/components/public-project/ProjectStatusBadges";
import { PublicPhotoGallery } from "@/components/public-project/PublicPhotoGallery";
import { PublicSalesCard } from "@/components/public-project/PublicSalesCard";
import { SalesAvatar } from "@/components/public-project/SalesAvatar";
import {
  PublicUnitCatalog,
  type PublicUnitCardStyle,
} from "@/components/public-project/PublicUnitCatalog";
import { SiteplanMiniCard } from "@/components/public-project/SiteplanCard";
import { buildWhatsappHref } from "@/lib/brochure/schema";
import {
  formatBuildingStatus,
  formatHousingType,
  formatPhoneNumberId,
} from "@/lib/format";
import {
  formatPropertyType,
  formatUnitPrice,
  normalizePropertyType,
  supportsHousingType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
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
  onOpenHiddenMaps?: () => void;
  onCopyLink?: () => void;
  onShare?: () => void;
  shareBanner?: string | null;
  renderUnits?: (options: PublicUnitSlotOptions) => ReactNode;
  hideInsideSheetTopbar?: boolean;
  hideMobileStickyBar?: boolean;
  compact?: boolean;
  brochureCatalogId?: string | null;
  enableEntranceMotion?: boolean;
}

function getProjectStats(project: PublicProjectDetailData) {
  const units = project.units;
  const totalAvailable = units.reduce((sum, u) => sum + u.unitsAvailable, 0);
  const totalUnits = units.reduce((sum, u) => sum + u.unitsTotal, 0);
  const pricedUnits = units.filter(
    (u): u is typeof u & { price: number } =>
      typeof u.price === "number" && u.price > 0
  );
  const minUnit =
    pricedUnits.length > 0
      ? pricedUnits.reduce((best, curr) =>
          curr.price < best.price ? curr : best
        )
      : null;
  const minPrice = minUnit?.price ?? null;
  const minPriceRentPeriod = minUnit?.rentPeriod ?? null;
  const uniqueMethods = Array.from(
    new Set(project.payments.map((p) => p.method))
  );
  const paymentNote =
    project.paymentNotes?.trim() ||
    project.payments.find(
      (p) => typeof p.notes === "string" && p.notes.trim() !== ""
    )?.notes ||
    null;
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
    minPriceRentPeriod,
    uniqueMethods,
    paymentNote,
    whatsappHref,
    primaryCondition,
  };
}

function MobileStickyBottomBar({
  minPrice,
  minPriceRentPeriod,
  propertyType,
  siteplanUrl,
  onOpenSiteplan,
}: {
  minPrice: number | null;
  minPriceRentPeriod: RentPeriod | null;
  propertyType: PropertyType;
  siteplanUrl: string | null;
  onOpenSiteplan: () => void;
}) {
  if (!siteplanUrl) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden px-4 py-2.5 bg-white/95 dark:bg-[#161513]/95 border-t border-[#E6E3DC] dark:border-white/12 backdrop-blur-md flex items-center justify-between gap-2.5 shadow-[0_-6px_24px_rgba(15,23,20,0.08)]">
      <div className="min-w-0">
        <span className="text-[11px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
          Harga Mulai
        </span>
        <span className="bento-num font-bold text-[15px] truncate block">
          {formatUnitPrice(minPrice, propertyType, minPriceRentPeriod, true)}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSiteplan}
          className="dp-pub-btn dp-pub-btn--sm !min-h-[40px] !px-3"
        >
          <Map size={15} aria-hidden="true" />
          <span>Siteplan</span>
        </button>
      </div>
    </div>
  );
}

export function PublicProjectRenderer({
  project,
  onOpenLightbox,
  onOpenPhotoUrl,
  onOpenSiteplan,
  onOpenHiddenMaps,
  renderUnits,
  hideMobileStickyBar = false,
  compact = false,
  brochureCatalogId = null,
  enableEntranceMotion = false,
}: PublicProjectRendererProps) {
  const stats = getProjectStats(project);
  const propType = normalizePropertyType(project.propertyType);
  const minPriceFormatted = formatUnitPrice(
    stats.minPrice,
    propType,
    stats.minPriceRentPeriod,
    true
  );
  const aboutHeading = `Tentang ${formatPropertyType(propType)}`;
  const [activeEditorialTab, setActiveEditorialTab] = useState<
    "ringkasan" | "deskripsi" | "unit"
  >("ringkasan");
  const brochureShareId = brochureCatalogId ? null : project.shareId;
  const brochureHref = project.brochureId
    ? brochureCatalogId
      ? `/brosur/${project.brochureId}?fromCatalog=${brochureCatalogId}&fromDetail=1`
      : brochureShareId
        ? `/brosur/${project.brochureId}?fromShare=${brochureShareId}`
        : `/brosur/${project.brochureId}`
    : null;

  const renderUnitSection = (options: PublicUnitSlotOptions) => {
    if (renderUnits) {
      return renderUnits(options);
    }
    return (
      <PublicUnitCatalog
        units={project.units}
        projectName={project.name}
        propertyType={project.propertyType}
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
          <div key={project.layoutId} className="flex flex-col gap-5">
            <PublicHeroStagger className="flex flex-col gap-5">
              <PublicHeroItem>
                <PublicPhotoGallery
                  variant="hero_banner"
                  projectName={project.name}
                  propertyType={project.propertyType}
                  housingType={project.housingType}
                  status={project.status}
                  area={project.area}
                  address={project.address}
                  coverUrl={project.coverUrl}
                  photos={project.photos}
                  onOpenLightbox={onOpenLightbox}
                />
              </PublicHeroItem>

              {/* Bar Tab & Ringkasan Harga (Persis Ref B) */}
              <PublicHeroItem>
                <nav
                  aria-label="Navigasi bagian halaman"
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-[#E6E3DC] dark:border-white/12 pb-3"
                >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] font-medium text-[#575049] dark:text-[#B5AEA3]">
                <a
                  href="#galeri-foto"
                  onClick={() => setActiveEditorialTab("ringkasan")}
                  aria-current={
                    activeEditorialTab === "ringkasan" ? "location" : undefined
                  }
                  className={`dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 transition-colors ${
                    activeEditorialTab === "ringkasan"
                      ? "border-[#134E3A] text-[#134E3A] dark:text-[#6EE7B7] dark:border-[#6EE7B7] font-semibold"
                      : "border-transparent hover:text-[#171412] dark:hover:text-white"
                  }`}
                >
                  Ringkasan
                </a>
                <a
                  href="#tentang-perumahan"
                  onClick={() => setActiveEditorialTab("deskripsi")}
                  aria-current={
                    activeEditorialTab === "deskripsi" ? "location" : undefined
                  }
                  className={`dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 transition-colors ${
                    activeEditorialTab === "deskripsi"
                      ? "border-[#134E3A] text-[#134E3A] dark:text-[#6EE7B7] dark:border-[#6EE7B7] font-semibold"
                      : "border-transparent hover:text-[#171412] dark:hover:text-white"
                  }`}
                >
                  Deskripsi
                </a>
                <a
                  href="#daftar-unit"
                  onClick={() => setActiveEditorialTab("unit")}
                  aria-current={
                    activeEditorialTab === "unit" ? "location" : undefined
                  }
                  className={`dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 transition-colors ${
                    activeEditorialTab === "unit"
                      ? "border-[#134E3A] text-[#134E3A] dark:text-[#6EE7B7] dark:border-[#6EE7B7] font-semibold"
                      : "border-transparent hover:text-[#171412] dark:hover:text-white"
                  }`}
                >
                  Tipe Unit ({project.units.length})
                </a>
                {project.siteplanUrl ? (
                  <button
                    type="button"
                    onClick={onOpenSiteplan}
                    className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 border-transparent bg-transparent p-0 text-inherit hover:text-[#171412] dark:hover:text-white cursor-pointer font-medium transition-colors"
                  >
                    Siteplan
                  </button>
                ) : null}
                {project.mapsUrl ? (
                  <a
                    href={project.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 border-transparent hover:text-[#171412] dark:hover:text-white transition-colors"
                  >
                    Lokasi
                  </a>
                ) : project.mapsHidden && onOpenHiddenMaps ? (
                  <button
                    type="button"
                    onClick={onOpenHiddenMaps}
                    className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center pb-1 lg:pb-3 lg:-mb-[13px] border-b-2 border-transparent bg-transparent p-0 text-inherit hover:text-[#171412] dark:hover:text-white cursor-pointer font-medium transition-colors"
                  >
                    Lokasi
                  </button>
                ) : null}
              </div>

              <div className="bento-num text-[14.5px]">
                <span className="font-bold text-[#171412] dark:text-[#F5F2EC]">
                  Mulai {minPriceFormatted}
                </span>{" "}
                <span className="text-[#575049] dark:text-[#B5AEA3]">
                  · {stats.totalAvailable} Unit Tersedia
                </span>
              </div>
                </nav>
              </PublicHeroItem>
            </PublicHeroStagger>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-6">
                {/* Deskripsi flat di kanvas ivory dengan serif heading (Persis Ref B) */}
                <PublicScrollReveal
                  as="section"
                  id="tentang-perumahan"
                  className="flex flex-col gap-3"
                >
                  <h2 className="font-serif text-[22px] font-bold text-[#18342A] dark:text-[#6EE7B7]">
                    {aboutHeading}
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

                  <ProjectPaymentMethods
                    layoutId="editorial_luxury"
                    methods={stats.uniqueMethods}
                    paymentNote={stats.paymentNote}
                    className="mt-1"
                  />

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
                        className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center font-semibold underline text-[#134E3A] dark:text-[#6EE7B7]"
                      >
                        Buka Google Maps
                      </a>
                    ) : project.mapsHidden && onOpenHiddenMaps ? (
                      <button
                        type="button"
                        onClick={onOpenHiddenMaps}
                        className="dp-pub-motion-btn dp-pub-no-ripple inline-flex items-center bg-transparent border-0 p-0 cursor-pointer font-semibold underline text-[#134E3A] dark:text-[#6EE7B7]"
                      >
                        Buka Google Maps
                      </button>
                    ) : null}
                  </div>
                </PublicScrollReveal>
              </div>

              {/* Kartu Kontak Sales putih minimalis TANPA mengulang harga (Persis Ref B) */}
              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                  <aside className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_6px_24px_rgba(23,20,18,0.05)] flex flex-col gap-4">
                  {project.salesContact ? (
                    <div className="flex items-center gap-3">
                      <SalesAvatar
                        name={project.salesContact.salesName}
                        avatarUrl={project.salesContact.salesAvatarUrl}
                        className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center font-bold text-[13.5px] bg-[#134E3A] text-white"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[15px] truncate">
                          {project.salesContact.salesName || "Konsultan Pemasaran"}
                        </p>
                        <p className="bento-num text-[12.5px] text-[#575049] dark:text-[#B5AEA3] truncate">
                          {project.salesContact.whatsappNumber
                            ? formatPhoneNumberId(project.salesContact.whatsappNumber)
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

                  {stats.whatsappHref || brochureHref ? (
                    <div className="flex flex-col gap-2">
                      {stats.whatsappHref ? (
                        <a
                          href={stats.whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg dp-pub-sheen w-full justify-center"
                        >
                          <MessageCircle aria-hidden="true" />
                          <span>Hubungi via WhatsApp</span>
                        </a>
                      ) : null}

                      {brochureHref ? (
                        <Link
                          href={brochureHref}
                          className="dp-pub-btn w-full justify-center"
                        >
                          <FileText size={15} aria-hidden="true" />
                          <span>Cek Brosur</span>
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </aside>
                </PublicScrollReveal>

                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                    />
                  </PublicScrollReveal>
                ) : null}
              </div>
            </div>

            {renderUnitSection({
              mode: "wide",
              cardStyle: "editorial",
              headingSerif: true,
            })}
          </div>
        );

      case "compact_split":
        return (
          <div key={project.layoutId} className="flex flex-col gap-5">
              {/* Baris Atas 50/50 (Persis Ref C) */}
              <PublicHeroStagger className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                <PublicHeroItem className="min-w-0">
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
                </PublicHeroItem>

                <PublicHeroItem className="min-w-0 rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-3.5">
                  <div>
                    <ProjectStatusBadges
                      layoutId="compact_split"
                      propertyType={project.propertyType}
                      housingType={project.housingType}
                      status={project.status}
                      className="mb-2"
                    />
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
                        {minPriceFormatted}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#D5D1C8] dark:border-white/20 px-3 py-1 text-[12px] font-semibold">
                      <CountUpNumber value={stats.totalAvailable} /> / <CountUpNumber value={stats.totalUnits} /> Unit Tersedia
                    </span>
                  </div>

                  <ProjectPaymentMethods
                    layoutId="compact_split"
                    methods={stats.uniqueMethods}
                  />

                  <div className="mt-auto pt-3 border-t border-[#EAE7DF] dark:border-white/10 flex flex-col gap-2.5">
                    {project.salesContact ? (
                      <div className="flex items-center gap-2.5">
                        <SalesAvatar
                          name={project.salesContact.salesName}
                          avatarUrl={project.salesContact.salesAvatarUrl}
                          className="w-8 h-8 rounded-full bg-[#268558] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold leading-tight truncate">
                            {project.salesContact.salesName || "Tim Pemasaran"}
                          </p>
                          {project.salesContact.whatsappNumber ? (
                            <p className="bento-num text-[12px] text-[#575049] dark:text-[#B5AEA3] truncate">
                              {formatPhoneNumberId(project.salesContact.whatsappNumber)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {stats.whatsappHref ? (
                      <a
                        href={stats.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dp-pub-btn dp-pub-btn--emerald dp-pub-btn--lg dp-pub-sheen w-full justify-center"
                      >
                        <MessageCircle aria-hidden="true" />
                        <span>Hubungi via WhatsApp</span>
                      </a>
                    ) : null}

                    {project.brochureId || project.mapsUrl || (project.mapsHidden && onOpenHiddenMaps) ? (
                      <div
                        className={`grid gap-2 ${
                          project.brochureId && (project.mapsUrl || (project.mapsHidden && onOpenHiddenMaps))
                            ? "grid-cols-2"
                            : "grid-cols-1"
                        }`}
                      >
                        {brochureHref ? (
                          <Link
                            href={brochureHref}
                            className="dp-pub-btn dp-pub-btn--sm justify-center"
                          >
                            <FileText size={14} aria-hidden="true" />
                            <span>Cek Brosur</span>
                          </Link>
                        ) : null}
                        {project.mapsUrl ? (
                          <a
                            href={project.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                              !brochureHref ? "!min-h-[40px]" : ""
                            }`}
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            <span>Google Maps</span>
                          </a>
                        ) : project.mapsHidden && onOpenHiddenMaps ? (
                          <button
                            type="button"
                            onClick={onOpenHiddenMaps}
                            className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                              !brochureHref ? "!min-h-[40px]" : ""
                            }`}
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            <span>Google Maps</span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </PublicHeroItem>
              </PublicHeroStagger>

              {/* Tentang Perumahan + Siteplan full-width row */}
              <div
                className={`grid grid-cols-1 gap-4 items-start ${
                  project.siteplanUrl ? "lg:grid-cols-12" : ""
                }`}
              >
                <PublicScrollReveal
                  as="section"
                  id="tentang-perumahan"
                  interactive
                  hoverY={-2}
                  className={`${
                    project.siteplanUrl ? "lg:col-span-8" : ""
                  } rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]`}
                >
                  <h2 className="font-serif text-[19px] font-bold">
                    {aboutHeading}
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
                </PublicScrollReveal>

                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} className="lg:col-span-4 rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                    />
                  </PublicScrollReveal>
                ) : null}
              </div>

              {renderUnitSection({
                mode: "wide",
                cardStyle: "compact_row",
              })}
          </div>
        );

      case "architectural_bento":
        return (
          <div key={project.layoutId} className={`flex flex-col ${compact ? "gap-3.5" : "gap-4"}`}>
            {/* Row 1: 50% Foto+Thums / 50% Hero Info Bento Card (Persis Ref D) */}
            <PublicHeroStagger className={`grid grid-cols-1 lg:grid-cols-2 ${compact ? "gap-3.5" : "gap-4"} items-stretch`}>
              <PublicHeroItem className="min-w-0">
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
              </PublicHeroItem>

              <PublicHeroItem className={`min-w-0 rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] ${compact ? "p-4 sm:p-5 gap-3" : "p-5 sm:p-6 gap-4"} shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col justify-between`}>
                <div>
                  <ProjectStatusBadges
                    layoutId="architectural_bento"
                    propertyType={project.propertyType}
                    housingType={project.housingType}
                    status={project.status}
                    className="mb-2.5"
                  />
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
                      {minPriceFormatted}
                    </span>
                  </div>
                  <div className="min-w-0 rounded-xl border border-[#EAE8E1] dark:border-white/10 bg-[#F6F5F0] dark:bg-white/[0.04] px-3 sm:px-3.5 py-3">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Stok Tersedia
                    </span>
                    <span className="bento-num font-bold text-[13.5px] sm:text-[14.5px] xl:text-[17px] leading-tight whitespace-nowrap mt-0.5 block text-[#171412] dark:text-[#F5F2EC]">
                      <CountUpNumber value={stats.totalAvailable} /> / <CountUpNumber value={stats.totalUnits} /> Unit
                    </span>
                  </div>
                </div>

                {stats.whatsappHref ||
                project.brochureId ||
                project.mapsUrl ||
                (project.mapsHidden && onOpenHiddenMaps) ? (
                <div className="flex flex-col gap-2">
                  {stats.whatsappHref ? (
                    <a
                      href={stats.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg dp-pub-sheen w-full justify-center"
                    >
                      <MessageCircle aria-hidden="true" />
                      <span>Hubungi via WhatsApp</span>
                    </a>
                  ) : null}
                  {project.brochureId || project.mapsUrl || (project.mapsHidden && onOpenHiddenMaps) ? (
                    <div
                      className={`grid gap-2 ${
                        project.brochureId && (project.mapsUrl || (project.mapsHidden && onOpenHiddenMaps))
                          ? "grid-cols-2"
                          : "grid-cols-1"
                      }`}
                    >
                      {brochureHref ? (
                        <Link
                          href={brochureHref}
                          className="dp-pub-btn justify-center"
                        >
                          <FileText size={14} aria-hidden="true" />
                          <span>Cek Brosur</span>
                        </Link>
                      ) : null}
                      {project.mapsUrl ? (
                        <a
                          href={project.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="dp-pub-btn dp-pub-icon-diag justify-center"
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          <span>Google Maps</span>
                        </a>
                      ) : project.mapsHidden && onOpenHiddenMaps ? (
                        <button
                          type="button"
                          onClick={onOpenHiddenMaps}
                          className="dp-pub-btn dp-pub-icon-diag justify-center"
                        >
                          <ExternalLink size={14} aria-hidden="true" />
                          <span>Google Maps</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                ) : null}
              </PublicHeroItem>
            </PublicHeroStagger>

            {/* Row 2: 3-Column Equal Bento Strip (Persis Ref D) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] px-4 py-3 shadow-[0_2px_10px_rgba(23,20,18,0.03)]">
                <ProjectPaymentMethods
                  layoutId="architectural_bento"
                  methods={stats.uniqueMethods}
                  paymentNote={stats.paymentNote}
                  emptyLabel="Tanyakan ke konsultan"
                />
              </PublicScrollReveal>

              <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] px-4 py-3 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-1.5">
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
                {project.mapsUrl ? (
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={project.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-right inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                    >
                      <span>Lihat Rute Maps</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </a>
                  </div>
                ) : project.mapsHidden && onOpenHiddenMaps ? (
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={onOpenHiddenMaps}
                      className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-right inline-flex cursor-pointer items-center gap-1 bg-transparent border-0 p-0 text-[12.5px] font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                    >
                      <span>Lihat Rute Maps</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </PublicScrollReveal>

              <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] px-4 py-3 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SalesAvatar
                    name={project.salesContact?.salesName}
                    avatarUrl={project.salesContact?.salesAvatarUrl}
                    className="w-10 h-10 rounded-full bg-[#134E3A] text-white font-bold text-[12.5px] flex items-center justify-center shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[14px] leading-tight truncate">
                      {project.salesContact?.salesName || "Tim Marketing"}
                    </p>
                    {project.salesContact?.whatsappNumber ? (
                      <p className="bento-num text-[12px] text-[#575049] dark:text-[#B5AEA3] truncate mt-0.5">
                        {formatPhoneNumberId(project.salesContact.whatsappNumber)}
                      </p>
                    ) : null}
                  </div>
                </div>
                {stats.whatsappHref ? (
                  <a
                    href={stats.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--sm dp-pub-sheen shrink-0"
                  >
                    <span>Chat WA</span>
                  </a>
                ) : null}
              </PublicScrollReveal>
            </div>

            {/* Row 3: Tentang Perumahan (+ Siteplan bila ada) & Row 4: Daftar Unit Bento Lebar Penuh */}
            <div className="flex flex-col gap-4">
              <div
                className={`grid grid-cols-1 gap-4 items-start ${
                  project.siteplanUrl ? "lg:grid-cols-12" : ""
                }`}
              >
                <PublicScrollReveal
                  as="section"
                  id="tentang-perumahan"
                  interactive
                  hoverY={-2}
                  className={`${
                    project.siteplanUrl ? "lg:col-span-8" : ""
                  } rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]`}
                >
                  <h2 className="font-serif text-[19px] font-bold">
                    {aboutHeading}
                  </h2>
                  <p className="whitespace-pre-wrap break-words mt-2.5 leading-[1.7] text-[14px] text-[#4A4640] dark:text-[#C5BFB6]">
                    {project.description ||
                      `Hunian modern di ${project.area} yang dirancang untuk kenyamanan keluarga.`}
                  </p>
                </PublicScrollReveal>
                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} className="lg:col-span-4 rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                    />
                  </PublicScrollReveal>
                ) : null}
              </div>

              <PublicScrollReveal className="rounded-2xl border border-[#E5E4DE] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 shadow-[0_2px_10px_rgba(23,20,18,0.03)]">
                {renderUnitSection({
                  mode: "wide",
                  cardStyle: "bento_nested",
                })}
              </PublicScrollReveal>
            </div>
          </div>
        );

      case "zillow_premier":
        return (
          <div key={project.layoutId} className="flex flex-col gap-6">
            <PublicHeroStagger>
              <PublicHeroItem>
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
                />
              </PublicHeroItem>
            </PublicHeroStagger>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-5">
                <PublicScrollReveal as="header">
                  <ProjectStatusBadges
                    layoutId="zillow_premier"
                    propertyType={project.propertyType}
                    housingType={project.housingType}
                    status={project.status}
                    className="mb-2"
                  />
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
                        className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-diag inline-flex items-center gap-1 font-semibold text-[#144A35] dark:text-[#6EE7B7] hover:underline"
                      >
                        <span>Buka Google Maps</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    ) : project.mapsHidden && onOpenHiddenMaps ? (
                      <button
                        type="button"
                        onClick={onOpenHiddenMaps}
                        className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-diag inline-flex cursor-pointer items-center gap-1 bg-transparent border-0 p-0 font-semibold text-[#144A35] dark:text-[#6EE7B7] hover:underline"
                      >
                        <span>Buka Google Maps</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </PublicScrollReveal>

                {/* 4 Kartu KPI ber-ikon (Persis Ref E) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Tag size={12} aria-hidden="true" />
                      <span>Harga Mulai</span>
                    </span>
                    <span className="bento-num font-bold text-[14.5px] mt-1 block">
                      {minPriceFormatted}
                    </span>
                  </PublicScrollReveal>
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Layers size={12} aria-hidden="true" />
                      <span>Status Unit</span>
                    </span>
                    <span className="bento-num font-bold text-[14.5px] mt-1 block">
                      <CountUpNumber value={stats.totalAvailable} />/<CountUpNumber value={stats.totalUnits} /> Tersedia
                    </span>
                  </PublicScrollReveal>
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Home size={12} aria-hidden="true" />
                      <span>Kondisi</span>
                    </span>
                    <span className="font-semibold text-[14.5px] mt-1 block">
                      {stats.primaryCondition}
                    </span>
                  </PublicScrollReveal>
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-xl border border-[#E2E5E3] dark:border-white/12 bg-white dark:bg-[#1A1815] p-3.5 shadow-[0_2px_8px_rgba(20,74,53,0.03)]">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[#575049] dark:text-[#B5AEA3] font-medium">
                      <Wallet size={12} aria-hidden="true" />
                      <span>Skema Bayar</span>
                    </span>
                    <ProjectPaymentMethods
                      layoutId="zillow_premier"
                      methods={stats.uniqueMethods}
                      emptyLabel="Fleksibel"
                      className="mt-1"
                    />
                  </PublicScrollReveal>
                </div>

                {/* Tentang Perumahan flat langsung di kanvas (Persis Ref E) */}
                <PublicScrollReveal
                  as="section"
                  id="tentang-perumahan"
                  className="flex flex-col gap-2"
                >
                  <h3 className="font-serif text-[19px] font-bold">
                    {aboutHeading}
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
                </PublicScrollReveal>
              </div>

              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicScrollReveal interactive hoverY={-2} cardTone="forest" className="rounded-2xl">
                  <PublicSalesCard
                    variant="dark_forest"
                    minPrice={stats.minPrice}
                    totalAvailable={stats.totalAvailable}
                    totalUnits={stats.totalUnits}
                    salesContact={project.salesContact}
                    whatsappHref={stats.whatsappHref}
                    brochureId={project.brochureId}
                    brochureCatalogId={brochureCatalogId}
                    brochureShareId={brochureShareId}
                    mapsUrl={project.mapsUrl}
                    mapsHidden={project.mapsHidden}
                    onOpenHiddenMaps={onOpenHiddenMaps}
                    siteplanUrl={null}
                  />
                </PublicScrollReveal>
                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} cardTone="forest" className="rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                      variant="dark_forest"
                    />
                  </PublicScrollReveal>
                ) : null}
              </div>
            </div>

            {renderUnitSection({
              mode: "wide",
              cardStyle: "outlined_cta",
            })}
          </div>
        );

      case "warm_tropical":
        return (
          <div key={project.layoutId} className="flex flex-col gap-6">
            <PublicHeroStagger className="flex flex-col gap-6">
              {/* Header Terpusat Khas Warm Living (Persis Ref F) */}
              <PublicHeroItem
                as="header"
                className="text-center flex flex-col items-center gap-2.5 max-w-[760px] mx-auto"
              >
              <ProjectStatusBadges
                layoutId="warm_tropical"
                propertyType={project.propertyType}
                housingType={project.housingType}
                status={project.status}
                area={project.area}
              />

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
                    className="dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag !min-h-[34px] !px-3 !text-[12px]"
                  >
                    <span>Buka di Google Maps</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : project.mapsHidden && onOpenHiddenMaps ? (
                  <button
                    type="button"
                    onClick={onOpenHiddenMaps}
                    className="dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag !min-h-[34px] !px-3 !text-[12px]"
                  >
                    <span>Buka di Google Maps</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              </PublicHeroItem>

              <PublicHeroItem>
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
              </PublicHeroItem>
            </PublicHeroStagger>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <PublicScrollReveal
                as="section"
                id="tentang-perumahan"
                interactive
                hoverY={-2}
                className="lg:col-span-8 rounded-2xl border border-[#E6DEC8] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 sm:p-6 shadow-[0_2px_10px_rgba(23,20,18,0.03)] flex flex-col gap-4"
              >
                <div>
                  <h3 className="font-serif text-[20px] font-bold">
                    {aboutHeading}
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
                        Kategori{" "}
                        {supportsHousingType(propType)
                          ? formatHousingType(project.housingType)
                          : formatPropertyType(propType)}{" "}
                        di kawasan {project.area}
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

                <ProjectPaymentMethods
                  layoutId="warm_tropical"
                  methods={stats.uniqueMethods}
                  paymentNote={stats.paymentNote}
                  emptyLabel="Konsultasi skema pembayaran dengan sales"
                />
              </PublicScrollReveal>

              {/* Kartu Harga & Sales beraksen garis atas hijau 4px (Persis Ref F) */}
              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                  <aside
                    className="rounded-2xl border border-[#E6DEC8] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 sm:p-6 shadow-[0_6px_24px_rgba(23,20,18,0.05)] flex flex-col gap-4"
                    style={{ borderTop: "4px solid #134E3A" }}
                  >
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#575049] dark:text-[#B5AEA3] block">
                      Mulai Dari
                    </span>
                    <p className="bento-num text-[26px] font-bold text-[#134E3A] dark:text-[#6EE7B7] leading-tight mt-0.5">
                      {minPriceFormatted}
                    </p>
                    <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] mt-1">
                      {stats.totalUnits === 0
                        ? "Stok segera diumumkan"
                        : `${stats.totalAvailable} dari ${stats.totalUnits} unit masih tersedia`}
                    </p>
                  </div>

                  {project.salesContact ? (
                    <div className="flex items-center gap-3 pt-3.5 border-t border-[#EAE2D0] dark:border-white/10">
                      <SalesAvatar
                        name={project.salesContact.salesName}
                        avatarUrl={project.salesContact.salesAvatarUrl}
                        className="w-11 h-11 rounded-full bg-[#DCEAE1] text-[#134E3A] font-bold text-[13px] flex items-center justify-center shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[14.5px] truncate">
                          {project.salesContact.salesName || "Konsultan Pemasaran"}
                        </p>
                        <p className="bento-num text-[12.5px] text-[#575049] dark:text-[#B5AEA3] truncate">
                          {project.salesContact.whatsappNumber
                            ? formatPhoneNumberId(project.salesContact.whatsappNumber)
                            : "Konsultan Siap Membantu"}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {stats.whatsappHref ||
                  brochureHref ||
                  project.mapsUrl ||
                  (project.mapsHidden && onOpenHiddenMaps) ? (
                    <div className="flex flex-col gap-2">
                      {stats.whatsappHref ? (
                        <a
                          href={stats.whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="dp-pub-btn dp-pub-btn--primary dp-pub-btn--lg dp-pub-sheen w-full justify-center"
                        >
                          <MessageCircle aria-hidden="true" />
                          <span>Chat WhatsApp Sekarang</span>
                        </a>
                      ) : null}
                      {brochureHref ||
                      project.mapsUrl ||
                      (project.mapsHidden && onOpenHiddenMaps) ? (
                        <div
                          className={`grid gap-2 ${
                            brochureHref &&
                            (project.mapsUrl ||
                              (project.mapsHidden && onOpenHiddenMaps))
                              ? "grid-cols-2"
                              : "grid-cols-1"
                          }`}
                        >
                          {brochureHref ? (
                            <Link
                              href={brochureHref}
                              className={`dp-pub-btn dp-pub-btn--sm justify-center ${
                                !project.mapsUrl &&
                                !(project.mapsHidden && onOpenHiddenMaps)
                                  ? "!min-h-[40px]"
                                  : ""
                              }`}
                            >
                              <FileText size={15} aria-hidden="true" />
                              <span>Cek Brosur</span>
                            </Link>
                          ) : null}
                          {project.mapsUrl ? (
                            <a
                              href={project.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                                !brochureHref ? "!min-h-[40px]" : ""
                              }`}
                            >
                              <ExternalLink size={15} aria-hidden="true" />
                              <span>Google Maps</span>
                            </a>
                          ) : project.mapsHidden && onOpenHiddenMaps ? (
                            <button
                              type="button"
                              onClick={onOpenHiddenMaps}
                              className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                                !brochureHref ? "!min-h-[40px]" : ""
                              }`}
                            >
                              <ExternalLink size={15} aria-hidden="true" />
                              <span>Google Maps</span>
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </aside>
                </PublicScrollReveal>

                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                    />
                  </PublicScrollReveal>
                ) : null}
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
          <div key={project.layoutId} className="flex flex-col gap-5">
            <PublicHeroStagger className="flex flex-col gap-5">
              {/* Judul & Alamat di atas Galeri dengan inline link Maps (Persis Ref A) */}
              <PublicHeroItem as="header" className="flex flex-col gap-1.5">
              <ProjectStatusBadges
                layoutId="portal_modern"
                propertyType={project.propertyType}
                housingType={project.housingType}
                status={project.status}
                developerName={project.developerName}
              />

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
                    className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-diag inline-flex items-center gap-1 font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                  >
                    <span>Buka Google Maps</span>
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : project.mapsHidden && onOpenHiddenMaps ? (
                  <button
                    type="button"
                    onClick={onOpenHiddenMaps}
                    className="dp-pub-motion-btn dp-pub-no-ripple dp-pub-icon-diag inline-flex cursor-pointer items-center gap-1 bg-transparent border-0 p-0 font-semibold text-[#134E3A] dark:text-[#6EE7B7] hover:underline"
                  >
                    <span>Buka Google Maps</span>
                    <ExternalLink size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              </PublicHeroItem>

              <PublicHeroItem>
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
              </PublicHeroItem>
            </PublicHeroStagger>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="min-w-0 lg:col-span-8 flex flex-col gap-5">
                {/* 1 Strip 3 kolom dengan divider vertikal (Persis Ref A) */}
                <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] shadow-[0_2px_10px_rgba(23,20,18,0.03)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE7DF] dark:divide-white/10">
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Harga Mulai
                    </span>
                    <span className="bento-num font-bold text-[16px] mt-0.5 block">
                      {minPriceFormatted}
                    </span>
                  </div>
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Ketersediaan
                    </span>
                    <span className="bento-num font-bold text-[16px] mt-0.5 block">
                      <CountUpNumber value={stats.totalAvailable} /> Unit Tersedia
                    </span>
                  </div>
                  <div className="p-4">
                    <span className="text-[11.5px] font-medium text-[#575049] dark:text-[#B5AEA3] block">
                      Metode Bayar
                    </span>
                    <ProjectPaymentMethods
                      layoutId="portal_modern"
                      methods={stats.uniqueMethods}
                      emptyLabel="Hubungi Sales"
                      className="mt-1.5"
                    />
                  </div>
                </PublicScrollReveal>

                {/* Tentang Perumahan flat langsung di kanvas tanpa kotak card (Persis Ref A) */}
                <PublicScrollReveal
                  as="section"
                  id="tentang-perumahan"
                  className="flex flex-col gap-2"
                >
                  <h3 className="font-serif text-[19px] font-bold">
                    {aboutHeading}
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
                </PublicScrollReveal>
              </div>

              <div className="min-w-0 lg:col-span-4 flex flex-col gap-3.5 lg:sticky lg:top-20">
                <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                  <PublicSalesCard
                    variant="white"
                    minPrice={stats.minPrice}
                    totalAvailable={stats.totalAvailable}
                    totalUnits={stats.totalUnits}
                    salesContact={project.salesContact}
                    whatsappHref={stats.whatsappHref}
                    brochureId={project.brochureId}
                    brochureCatalogId={brochureCatalogId}
                    brochureShareId={brochureShareId}
                    mapsUrl={project.mapsUrl}
                    mapsHidden={project.mapsHidden}
                    onOpenHiddenMaps={onOpenHiddenMaps}
                    siteplanUrl={null}
                  />
                </PublicScrollReveal>
                {project.siteplanUrl ? (
                  <PublicScrollReveal interactive hoverY={-2} className="rounded-2xl">
                    <SiteplanMiniCard
                      siteplanUrl={project.siteplanUrl}
                      siteplanThumbnailUrl={project.siteplanThumbnailUrl}
                      projectName={project.name}
                      onOpen={onOpenSiteplan}
                      compact
                    />
                  </PublicScrollReveal>
                ) : null}
              </div>
            </div>

            {renderUnitSection({
              mode: "wide",
              cardStyle: "portal",
            })}
          </div>
        );
    }
  };

  return (
    <PublicMotionScope enabled={enableEntranceMotion}>
      {renderLayout()}
      {!hideMobileStickyBar ? (
        <MobileStickyBottomBar
          minPrice={stats.minPrice}
          minPriceRentPeriod={stats.minPriceRentPeriod}
          propertyType={propType}
          siteplanUrl={project.siteplanUrl}
          onOpenSiteplan={onOpenSiteplan}
        />
      ) : null}
    </PublicMotionScope>
  );
}
