"use client";

import { Banknote, CalendarClock, Check, Landmark, Wallet } from "lucide-react";
import { formatPaymentMethod } from "@/lib/format";
import type { PublicProjectLayoutId } from "@/lib/public-project-layouts";

export interface ProjectPaymentMethodsProps {
  layoutId: PublicProjectLayoutId;
  methods: string[];
  paymentNote?: string | null;
  emptyLabel?: string;
  className?: string;
}

function renderPaymentIcon(method: string, size = 14) {
  switch (method.toLowerCase()) {
    case "kpr":
      return <Landmark size={size} aria-hidden="true" />;
    case "cash":
      return <Banknote size={size} aria-hidden="true" />;
    case "tempo":
      return <CalendarClock size={size} aria-hidden="true" />;
    default:
      return <Wallet size={size} aria-hidden="true" />;
  }
}

function getPortalChipTone(method: string): string {
  switch (method.toLowerCase()) {
    case "kpr":
      return "border-[#C7D4E8] bg-[#F2F6FC] text-[#1E3A5F] dark:border-[#3B5980]/60 dark:bg-[#132033] dark:text-[#BFD7F5]";
    case "cash":
      return "border-[#B8D8C8] bg-[#EDF6F1] text-[#124231] dark:border-[#245A46]/70 dark:bg-[#0D281E] dark:text-[#86E5BE]";
    case "tempo":
      return "border-[#DECBB0] bg-[#FAF4EA] text-[#6B4616] dark:border-[#6B4E26]/70 dark:bg-[#261D10] dark:text-[#EAC996]";
    default:
      return "border-[#D8D4CA] bg-[#F5F3EE] text-[#1F1C18] dark:border-white/15 dark:bg-white/[0.06] dark:text-[#F5F2EC]";
  }
}

export function ProjectPaymentMethods({
  layoutId,
  methods,
  paymentNote,
  emptyLabel,
  className = "",
}: ProjectPaymentMethodsProps) {
  switch (layoutId) {
    // Gaya B: Editorial Properti Mewah (Architectural Hairline Ledger)
    case "editorial_luxury":
      if (methods.length === 0 && !paymentNote) return null;
      return (
        <div
          className={`border-y border-[#E2DDD2] dark:border-white/12 py-3 flex flex-col gap-2 ${className}`}
        >
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#635A50] dark:text-[#B5AEA3]">
            Skema Pembayaran
          </span>
          {methods.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {methods.map((m, idx) => (
                <span
                  key={m}
                  className={`inline-flex items-baseline gap-2 ${
                    idx > 0
                      ? "sm:border-l sm:border-[#E2DDD2] sm:dark:border-white/15 sm:pl-4"
                      : ""
                  }`}
                >
                  <span className="font-mono text-[10.5px] font-semibold text-[#7A5424] dark:text-[#E4C796]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[13.5px] font-semibold text-[#18342A] dark:text-[#F5F2EC]">
                    {formatPaymentMethod(m)}
                  </span>
                </span>
              ))}
            </div>
          ) : null}
          {paymentNote ? (
            <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3] leading-relaxed">
              {paymentNote}
            </p>
          ) : null}
        </div>
      );

    // Gaya C: Katalog Ringkas (Unified Segmented Payment Rail)
    case "compact_split":
      if (methods.length === 0) return null;
      return (
        <div className={`flex items-center ${className}`}>
          <div className="flex sm:inline-flex w-full sm:w-auto flex-nowrap items-stretch rounded-lg border border-[#DDD8CE] dark:border-white/15 bg-[#F7F6F2] dark:bg-white/[0.04] overflow-hidden">
            <span className="inline-flex shrink-0 items-center whitespace-nowrap px-1.5 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-semibold text-[#575049] dark:text-[#B5AEA3] bg-[#EFECE4] dark:bg-white/[0.07] border-r border-[#DDD8CE] dark:border-white/15">
              Pembayaran
            </span>
            {methods.map((m) => (
              <span
                key={m}
                className="inline-flex flex-auto sm:flex-initial items-center justify-center gap-0.5 sm:gap-1.5 whitespace-nowrap px-1 sm:px-2.5 py-1.5 text-[10.5px] sm:text-[12px] font-semibold text-[#171412] dark:text-[#F5F2EC] bg-white dark:bg-[#1A1815] border-r last:border-r-0 border-[#DDD8CE] dark:border-white/15"
              >
                <Check
                  size={12}
                  className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#135D3E] dark:text-[#6EE7B7] shrink-0"
                  aria-hidden="true"
                />
                <span>{formatPaymentMethod(m)}</span>
              </span>
            ))}
          </div>
        </div>
      );

    // Gaya D: Developer Showcase Bento (Nested Architectural Micro-Tiles)
    case "architectural_bento": {
      const gridColsClass =
        methods.length === 1
          ? "grid-cols-1"
          : methods.length === 2
            ? "grid-cols-2"
            : "grid-cols-3";
      return (
        <div className={`flex flex-col gap-2 h-full ${className}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[13.5px] text-[#171412] dark:text-[#F5F2EC]">
              Metode Pembayaran
            </span>
            {methods.length > 0 ? (
              <span className="bento-num rounded-[5px] bg-[#EDF5F0] text-[#134E3A] dark:bg-[#0D2A20] dark:text-[#6EE7B7] px-2 py-0.5 text-[11px] font-semibold">
                {methods.length} Opsi
              </span>
            ) : null}
          </div>

          {methods.length > 0 ? (
            <div className={`grid ${gridColsClass} gap-2`}>
              {methods.map((m) => (
                <div
                  key={m}
                  className="min-w-0 rounded-lg border border-[#EAE8E1] dark:border-white/10 bg-[#F6F5F0] dark:bg-white/[0.04] px-2.5 py-1.5 flex items-center justify-center gap-1.5"
                >
                  <span className="text-[#134E3A] dark:text-[#6EE7B7] shrink-0">
                    {renderPaymentIcon(m, 13)}
                  </span>
                  <span className="text-[12px] font-bold text-[#171412] dark:text-[#F5F2EC] leading-none truncate">
                    {formatPaymentMethod(m)}
                  </span>
                </div>
              ))}
            </div>
          ) : !paymentNote ? (
            <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
              {emptyLabel ?? "Tanyakan ke konsultan"}
            </span>
          ) : null}

          <p className="mt-auto text-[11.5px] leading-snug text-[#575049] dark:text-[#B5AEA3]">
            {paymentNote || "Skema pembayaran fleksibel dan mudah."}
          </p>
        </div>
      );
    }

    // Gaya F: Hunian Hangat / Warm Living (Warm Organic Soft-Cards)
    case "warm_tropical":
      return (
        <div
          className={`pt-4 border-t border-[#EAE2D0] dark:border-white/10 flex flex-col gap-2.5 ${className}`}
        >
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#7A5424] dark:text-[#E7C68E]">
            Skema Pembayaran
          </span>
          {methods.length > 0 ? (
            <div className="flex flex-nowrap sm:flex-wrap gap-1.5 sm:gap-2.5">
              {methods.map((m) => (
                <div
                  key={m}
                  className="flex-auto sm:flex-initial inline-flex items-center justify-center sm:justify-start gap-1 sm:gap-2.5 rounded-xl border border-[#E6DEC8] dark:border-white/12 bg-[#FAF6EE] dark:bg-white/[0.04] px-1.5 sm:px-3 py-1.5 sm:py-2"
                >
                  <span className="w-5 h-5 sm:w-7 sm:h-7 rounded-md sm:rounded-lg bg-[#E6EFE9] text-[#134E3A] dark:bg-[#0D2A20] dark:text-[#6EE7B7] inline-flex items-center justify-center shrink-0">
                    {renderPaymentIcon(m, 14)}
                  </span>
                  <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#171412] dark:text-[#F5F2EC] whitespace-nowrap">
                    {formatPaymentMethod(m)}
                  </span>
                </div>
              ))}
            </div>
          ) : !paymentNote ? (
            <span className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
              {emptyLabel ?? "Konsultasi skema pembayaran dengan sales"}
            </span>
          ) : null}
          {paymentNote ? (
            <p className="text-[12.5px] text-[#575049] dark:text-[#B5AEA3]">
              {paymentNote}
            </p>
          ) : null}
        </div>
      );

    // Gaya E: Galeri Lebar & Kartu Hijau (Clean Single-Line KPI Typography)
    case "zillow_premier": {
      if (methods.length === 0) {
        return (
          <span className={`font-semibold text-[14px] block ${className}`}>
            {emptyLabel ?? "Fleksibel"}
          </span>
        );
      }
      const joinedLabel = methods.map(formatPaymentMethod).join(" / ");
      return (
        <span
          className={`block whitespace-nowrap truncate text-[12.5px] font-semibold leading-snug tracking-[-0.01em] text-[#171412] dark:text-[#F5F2EC] ${className}`}
          title={joinedLabel}
        >
          {methods.map((m, idx) => (
            <span key={m}>
              {idx > 0 ? (
                <span
                  className="mx-1 text-[#144A35]/50 dark:text-[#6EE7B7]/50 font-normal select-none"
                  aria-hidden="true"
                >
                  /
                </span>
              ) : null}
              {formatPaymentMethod(m)}
            </span>
          ))}
        </span>
      );
    }

    // Gaya A: Portal Properti Modern (Crisp Outlined Portal Mini-Chips)
    case "portal_modern":
    default:
      if (methods.length === 0) {
        return (
          <span className={`font-semibold text-[14.5px] block ${className}`}>
            {emptyLabel ?? "Hubungi Sales"}
          </span>
        );
      }
      return (
        <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
          {methods.map((m) => (
            <span
              key={m}
              className={`bento-num inline-flex items-center rounded-[5px] border px-2.5 py-1 text-[11.5px] font-bold tracking-[0.02em] leading-none ${getPortalChipTone(m)}`}
            >
              {formatPaymentMethod(m)}
            </span>
          ))}
        </div>
      );
  }
}
