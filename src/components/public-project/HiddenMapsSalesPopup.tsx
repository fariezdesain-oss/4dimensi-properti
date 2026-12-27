"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, MessageCircle, X } from "lucide-react";
import { SalesAvatar } from "@/components/public-project/SalesAvatar";
import { formatPhoneNumberId } from "@/lib/format";
import { buildWhatsappHref } from "@/lib/brochure/schema";
import type { PublicProjectSalesContact } from "@/lib/public-project";
import type { PublicProjectLayoutId } from "@/lib/public-project-layouts";

export const HIDDEN_MAPS_POPUP_DURATION_MS = 3500;

interface PopupTheme {
  card: string;
  headerStrip: string | null;
  titleFont: string;
  muted: string;
  badge: string;
  avatar: string;
  cta: string;
  closeBtn: string;
  progressTrack: string;
  progressFill: string;
  divider: string;
}

function getPopupTheme(layoutId: PublicProjectLayoutId): PopupTheme {
  switch (layoutId) {
    case "editorial_luxury":
      return {
        card: "rounded-2xl border border-[#DFD2BA] dark:border-[#4A3D29] bg-[#FAF9F5] dark:bg-[#181715] text-[#171412] dark:text-[#F5F2EC] shadow-[0_18px_48px_rgba(23,20,18,0.2)]",
        headerStrip: null,
        titleFont: "font-serif tracking-[-0.015em]",
        muted: "text-[#5E5447] dark:text-[#B9B0A2]",
        badge:
          "bg-[#F5ECE0] text-[#7A4E16] border border-[#E5D3B3] dark:bg-[#2A2215] dark:text-[#E6BC73] dark:border-[#4A3A20]",
        avatar: "bg-[#8A5A1E] text-white",
        cta: "border dp-btn-obsidian-luxury dp-pub-sheen",
        closeBtn:
          "text-[#6B5F4E] hover:bg-black/5 dark:text-[#B9B0A2] dark:hover:bg-white/10",
        progressTrack: "bg-[#E9E0CF] dark:bg-[#2D271E]",
        progressFill: "bg-[#8A5A1E] dark:bg-[#D9A85B]",
        divider: "border-[#E6DBC7] dark:border-white/10",
      };
    case "compact_split":
      return {
        card: "rounded-xl border border-[#D8E2DC] dark:border-[#2B3E34] bg-white dark:bg-[#171A18] text-[#171412] dark:text-[#F5F2EC] shadow-[0_14px_34px_rgba(20,30,24,0.18)]",
        headerStrip: null,
        titleFont: "font-sans tracking-[-0.01em]",
        muted: "text-[#525854] dark:text-[#B3B9B5]",
        badge:
          "bg-[#E8F4EE] text-[#1E6B47] dark:bg-emerald-950/70 dark:text-emerald-200",
        avatar: "bg-[#268558] text-white",
        cta: "border dp-btn-emerald-luxury dp-pub-sheen",
        closeBtn:
          "text-[#575049] hover:bg-black/5 dark:text-[#B5AEA3] dark:hover:bg-white/10",
        progressTrack: "bg-[#E5ECE8] dark:bg-[#232B26]",
        progressFill: "bg-[#268558] dark:bg-[#4ADE80]",
        divider: "border-[#E6ECE8] dark:border-white/10",
      };
    case "architectural_bento":
      return {
        card: "rounded-xl border border-[#DCE4DF] dark:border-[#2C3E35] bg-white dark:bg-[#161917] text-[#171412] dark:text-[#F5F2EC] shadow-[0_16px_40px_rgba(27,77,62,0.16)] overflow-hidden",
        headerStrip:
          "bg-[#EDF3EF] dark:bg-[#1D2A24] border-b border-[#DCE4DF] dark:border-[#2C3E35] px-4 py-2",
        titleFont: "font-sans tracking-[-0.01em]",
        muted: "text-[#515C56] dark:text-[#B1BDB6]",
        badge:
          "bg-white text-[#1B4D3E] border border-[#CFE0D6] dark:bg-[#13241D] dark:text-[#86E5BE] dark:border-[#245A46]",
        avatar: "bg-[#1B4D3E] text-white",
        cta: "border dp-btn-emerald-luxury dp-pub-sheen",
        closeBtn:
          "text-[#4A5B52] hover:bg-black/5 dark:text-[#B5AEA3] dark:hover:bg-white/10",
        progressTrack: "bg-[#DCE4DF] dark:bg-[#24322B]",
        progressFill: "bg-[#1B4D3E] dark:bg-[#6EE7B7]",
        divider: "border-[#E3EAE6] dark:border-white/10",
      };
    case "zillow_premier":
      return {
        card: "rounded-2xl border border-[#1E5C43] bg-[#144A35] text-white shadow-[0_20px_50px_rgba(12,48,34,0.42)]",
        headerStrip: null,
        titleFont: "font-sans tracking-[-0.015em]",
        muted: "text-emerald-100/85",
        badge: "bg-white/15 text-emerald-100 border border-white/25",
        avatar: "bg-[#EBF4EE] text-[#144A35]",
        cta: "border dp-pub-btn--white dp-pub-sheen",
        closeBtn: "text-emerald-100/80 hover:bg-white/10",
        progressTrack: "bg-white/15",
        progressFill: "bg-[#6EE7B7]",
        divider: "border-white/15",
      };
    case "warm_tropical":
      return {
        card: "rounded-3xl border border-[#E6D9C3] dark:border-[#41372A] bg-[#FBF7F0] dark:bg-[#1F1B16] text-[#171412] dark:text-[#F5F2EC] shadow-[0_18px_46px_rgba(90,62,27,0.18)]",
        headerStrip: null,
        titleFont: "font-serif tracking-[-0.01em]",
        muted: "text-[#625648] dark:text-[#BDB2A3]",
        badge:
          "bg-[#F3E7D3] text-[#7A4E16] dark:bg-[#332717] dark:text-[#E6BC73]",
        avatar: "bg-[#1E5631] text-white",
        cta: "border dp-btn-emerald-luxury dp-pub-sheen",
        closeBtn:
          "text-[#6B5D4D] hover:bg-black/5 dark:text-[#BDB2A3] dark:hover:bg-white/10",
        progressTrack: "bg-[#EAE0CE] dark:bg-[#332B21]",
        progressFill: "bg-[#8A5A1E] dark:bg-[#D9A85B]",
        divider: "border-[#E9DEC9] dark:border-white/10",
      };
    case "portal_modern":
    default:
      return {
        card: "rounded-2xl border border-[#E6E3DC] dark:border-white/15 bg-white dark:bg-[#1A1815] text-[#171412] dark:text-[#F5F2EC] shadow-[0_16px_42px_rgba(23,20,18,0.18)]",
        headerStrip: null,
        titleFont: "font-sans tracking-[-0.01em]",
        muted: "text-[#575049] dark:text-[#B5AEA3]",
        badge:
          "bg-[#E6F4EE] text-[#134E3A] dark:bg-emerald-950/70 dark:text-emerald-200",
        avatar: "bg-[#134E3A] text-white",
        cta: "border dp-btn-emerald-luxury dp-pub-sheen",
        closeBtn:
          "text-[#575049] hover:bg-black/5 dark:text-[#B5AEA3] dark:hover:bg-white/10",
        progressTrack: "bg-[#EAE7DF] dark:bg-white/10",
        progressFill: "bg-[#134E3A] dark:bg-[#6EE7B7]",
        divider: "border-[#EAE7DF] dark:border-white/10",
      };
  }
}

interface HiddenMapsSalesPopupProps {
  openKey: number;
  layoutId: PublicProjectLayoutId;
  projectName: string;
  area: string;
  salesContact: PublicProjectSalesContact | null;
  onClose: () => void;
}

export function HiddenMapsSalesPopup(props: HiddenMapsSalesPopupProps) {
  if (props.openKey <= 0) return null;
  return <HiddenMapsSalesPopupBody key={props.openKey} {...props} />;
}

function HiddenMapsSalesPopupBody({
  openKey,
  layoutId,
  projectName,
  area,
  salesContact,
  onClose,
}: HiddenMapsSalesPopupProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const remainingRef = useRef(HIDDEN_MAPS_POPUP_DURATION_MS);
  const startRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (paused) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const elapsed = Date.now() - startRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      return;
    }

    startRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onCloseRef.current();
    }, Math.max(0, remainingRef.current));

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [paused]);

  const theme = getPopupTheme(layoutId);
  const salesName = salesContact?.salesName?.trim() || "Kontak Resmi";
  const waHref = salesContact?.whatsappNumber
    ? buildWhatsappHref(salesContact.whatsappNumber, projectName)
    : null;
  const customWaHref = waHref
    ? `${waHref.split("?")[0]}?text=${encodeURIComponent(
        `Halo ${salesName}, saya tertarik dengan ${projectName} di ${area}. Boleh minta share lokasi Google Maps-nya?`
      )}`
    : null;

  const body = (
    <div className={theme.headerStrip ? "p-4 flex flex-col gap-3" : "p-4 flex flex-col gap-3"}>
      {!theme.headerStrip ? (
        <div className="flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${theme.badge}`}
          >
            <MapPin size={12} aria-hidden="true" />
            <span>Info Lokasi</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup info lokasi"
            className={`dp-pub-motion-btn -mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent ${theme.closeBtn}`}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-col gap-0.5">
        <p className={`text-[14.5px] font-bold leading-snug ${theme.titleFont}`}>
          Dapatkan Titik Lokasi Akurat
        </p>
        <p className={`text-[12.5px] leading-relaxed ${theme.muted}`}>
          Hubungi kontak kami untuk share titik Google Maps <strong className="font-semibold">{projectName}</strong> beserta panduan arah &amp; jadwal kunjungan.
        </p>
      </div>

      <div className={`flex items-center gap-2.5 border-t pt-2.5 ${theme.divider}`}>
        <SalesAvatar
          name={salesContact?.salesName}
          avatarUrl={salesContact?.salesAvatarUrl}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${theme.avatar}`}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold leading-tight">
            {salesName}
          </p>
          <p className={`bento-num truncate text-[12px] mt-0.5 ${theme.muted}`}>
            {salesContact?.whatsappNumber
              ? formatPhoneNumberId(salesContact.whatsappNumber)
              : "Info Lokasi & Kunjungan"}
          </p>
        </div>
      </div>

      {customWaHref ? (
        <a
          href={customWaHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`dp-pub-motion-btn inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold no-underline ${theme.cta}`}
        >
          <MessageCircle size={15} aria-hidden="true" />
          <span>Minta Lokasi via WhatsApp</span>
        </a>
      ) : null}
    </div>
  );

  return (
    <div
      key={openKey}
      role="dialog"
      aria-live="polite"
      aria-label="Info kontak untuk share lokasi Google Maps"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-3 right-3 z-[120] sm:bottom-5 sm:left-auto sm:right-5 sm:w-[350px]"
    >
      <div className={`relative overflow-hidden ${theme.card}`}>
        {theme.headerStrip ? (
          <div className={`flex items-center justify-between gap-2 ${theme.headerStrip}`}>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${theme.badge}`}
            >
              <MapPin size={12} aria-hidden="true" />
              <span>Info Lokasi</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup info lokasi"
              className={`dp-pub-motion-btn inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent ${theme.closeBtn}`}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {body}

        <div className={`h-[3px] w-full ${theme.progressTrack}`} aria-hidden="true">
          <div
            className={`h-full w-full origin-left ${theme.progressFill}`}
            style={{
              animationName: "dp-hidden-maps-shrink",
              animationDuration: `${HIDDEN_MAPS_POPUP_DURATION_MS}ms`,
              animationTimingFunction: "linear",
              animationFillMode: "forwards",
              animationPlayState: paused ? "paused" : "running",
            }}
          />
        </div>
      </div>

      <style>{`@keyframes dp-hidden-maps-shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }`}</style>
    </div>
  );
}

