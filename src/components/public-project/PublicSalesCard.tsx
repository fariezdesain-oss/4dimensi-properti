"use client";

import Link from "next/link";
import { ExternalLink, FileText, Map, MessageCircle } from "lucide-react";
import { SalesAvatar } from "@/components/public-project/SalesAvatar";
import { formatPhoneNumberId, formatRupiah } from "@/lib/format";
import type { PublicProjectSalesContact } from "@/lib/public-project";

interface PublicSalesCardProps {
  variant: "white" | "dark_forest" | "warm_accent";
  minPrice: number | null;
  totalAvailable: number;
  totalUnits: number;
  salesContact: PublicProjectSalesContact | null;
  whatsappHref: string | null;
  brochureId: string | null;
  brochureCatalogId?: string | null;
  brochureShareId?: string | null;
  mapsUrl: string | null;
  mapsHidden?: boolean;
  onOpenHiddenMaps?: () => void;
  siteplanUrl: string | null;
  onOpenSiteplan?: () => void;
  sticky?: boolean;
}

export function PublicSalesCard({
  variant,
  minPrice,
  totalAvailable,
  totalUnits,
  salesContact,
  whatsappHref,
  brochureId,
  brochureCatalogId,
  brochureShareId,
  mapsUrl,
  mapsHidden = false,
  onOpenHiddenMaps,
  siteplanUrl,
  onOpenSiteplan,
  sticky = false,
}: PublicSalesCardProps) {
  const isDark = variant === "dark_forest";
  const isWarmAccent = variant === "warm_accent";

  const cardClass = isDark
    ? "rounded-2xl border border-[#1E5C43] bg-[#144A35] text-white p-5 sm:p-6 shadow-[0_12px_32px_rgba(20,74,53,0.22)] flex flex-col gap-4"
    : "rounded-2xl border border-[#E6E3DC] dark:border-white/12 bg-white dark:bg-[#1A1815] p-5 sm:p-6 shadow-[0_6px_24px_rgba(23,20,18,0.05)] flex flex-col gap-4";

  const hasBrochure = Boolean(brochureId);
  const hasMaps = Boolean(mapsUrl || (mapsHidden && onOpenHiddenMaps));
  const hasSiteplan = Boolean(siteplanUrl && onOpenSiteplan);

  return (
    <aside
      className={`w-full ${cardClass} ${sticky ? "lg:sticky lg:top-20" : ""}`}
      style={{
        alignSelf: "start",
        ...(isWarmAccent
          ? { borderTop: "4px solid #134E3A" }
          : undefined),
      }}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[12px] font-medium ${
              isDark
                ? "text-emerald-100/80"
                : "text-[#575049] dark:text-[#B5AEA3]"
            }`}
          >
            Harga mulai
          </span>
          <span
            className={`shrink-0 inline-flex items-center rounded-full px-3 py-1 text-[11.5px] font-semibold ${
              isDark
                ? "bg-white/15 text-white border border-white/25"
                : totalAvailable > 0
                  ? "bg-[#E6F4EE] text-[#134E3A] dark:bg-emerald-950/70 dark:text-emerald-200"
                  : "bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200"
            }`}
          >
            {totalUnits === 0
              ? "Segera Hadir"
              : `${totalAvailable} / ${totalUnits} Unit`}
          </span>
        </div>
        <p
          className={`bento-num whitespace-nowrap text-[21px] sm:text-[23px] font-bold leading-tight mt-1 ${
            isDark ? "text-white" : "text-[#171412] dark:text-[#F5F2EC]"
          }`}
        >
          {formatRupiah(minPrice)}
        </p>
      </div>

      {salesContact ? (
        <div
          className={`flex items-center gap-3 pt-3.5 border-t ${
            isDark
              ? "border-white/15"
              : "border-[#EAE7DF] dark:border-white/10"
          }`}
        >
          <SalesAvatar
            name={salesContact.salesName}
            avatarUrl={salesContact.salesAvatarUrl}
            className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center font-bold text-[13px] ${
              isDark
                ? "bg-[#EBF4EE] text-[#144A35]"
                : "bg-[#1B4D3E] text-white"
            }`}
          />
          <div className="min-w-0 flex-1">
            <p
              className={`font-semibold text-[14.5px] truncate ${
                isDark ? "text-white" : "text-[#171412] dark:text-[#F5F2EC]"
              }`}
            >
              {salesContact.salesName || "Konsultan Pemasaran"}
            </p>
            <p
              className={`bento-num text-[12.5px] truncate ${
                isDark
                  ? "text-emerald-100/80"
                  : "text-[#575049] dark:text-[#B5AEA3]"
              }`}
            >
              {salesContact.whatsappNumber
                ? formatPhoneNumberId(salesContact.whatsappNumber)
                : "Konsultan Pemasaran"}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`dp-pub-btn dp-pub-btn--lg dp-pub-sheen w-full justify-center ${
              isDark ? "dp-pub-btn--white" : "dp-pub-btn--primary"
            }`}
          >
            <MessageCircle aria-hidden="true" />
            <span>Hubungi via WhatsApp</span>
          </a>
        ) : null}

        {hasBrochure || hasMaps || hasSiteplan ? (
          <div
            className={`grid gap-2 ${
              hasBrochure && hasMaps ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {brochureId ? (
              <Link
                href={
                  brochureCatalogId
                    ? `/brosur/${brochureId}?fromCatalog=${brochureCatalogId}&fromDetail=1`
                    : brochureShareId
                      ? `/brosur/${brochureId}?fromShare=${brochureShareId}`
                      : `/brosur/${brochureId}`
                }
                className={`dp-pub-btn dp-pub-btn--sm justify-center ${
                  isDark ? "dp-pub-btn--ghost-light" : ""
                }`}
              >
                <FileText size={15} aria-hidden="true" />
                <span>Cek Brosur</span>
              </Link>
            ) : null}
            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                  !hasBrochure ? "!min-h-[40px]" : ""
                } ${isDark ? "dp-pub-btn--ghost-light" : ""}`}
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span>Google Maps</span>
              </a>
            ) : mapsHidden && onOpenHiddenMaps ? (
              <button
                type="button"
                onClick={onOpenHiddenMaps}
                className={`dp-pub-btn dp-pub-btn--sm dp-pub-icon-diag justify-center ${
                  !hasBrochure ? "!min-h-[40px]" : ""
                } ${isDark ? "dp-pub-btn--ghost-light" : ""}`}
              >
                <ExternalLink size={15} aria-hidden="true" />
                <span>Google Maps</span>
              </button>
            ) : null}
            {siteplanUrl && onOpenSiteplan ? (
              <button
                type="button"
                onClick={onOpenSiteplan}
                className={`dp-pub-btn dp-pub-btn--sm justify-center ${
                  hasBrochure && hasMaps ? "col-span-2" : ""
                } ${isDark ? "dp-pub-btn--ghost-light" : ""}`}
              >
                <Map size={15} aria-hidden="true" />
                <span>Lihat Siteplan Kawasan</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
