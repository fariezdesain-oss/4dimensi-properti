"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { SignOutButton } from "@/components/auth/SignOutButton";
import type { UserApprovalStatus } from "@/lib/admin-auth";

export function PendingApprovalActions({
  status = "pending",
  adminLabel = "Admin",
}: {
  status?: UserApprovalStatus;
  adminLabel?: string;
}) {
  const router = useRouter();
  const inFlightRef = useRef(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "info" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;

    const checkSilently = async () => {
      if (!active || inFlightRef.current || document.visibilityState === "hidden") {
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      inFlightRef.current = true;
      try {
        const res = await fetch("/api/account/approval-check", {
          method: "GET",
          cache: "no-store",
        });
        if (!active) return;
        if (res.status === 401) {
          router.replace("/masuk");
          router.refresh();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as { approved?: boolean };
        if (active && data.approved) {
          router.replace("/");
          router.refresh();
        }
      } catch {
        // Biarkan senyap saat offline
      } finally {
        inFlightRef.current = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void checkSilently();
    }, 20_000);
    const handleFocus = () => {
      void checkSilently();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [router]);

  async function handleCheckStatus() {
    if (checking) return;
    setChecking(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/account/approval-check", {
        method: "POST",
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/masuk");
        router.refresh();
        return;
      }
      const data = (await res.json()) as {
        approved?: boolean;
        notified?: boolean;
        throttled?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({
          tone: "err",
          text: data.error ?? "Gagal memeriksa status akun. Silakan coba lagi.",
        });
        return;
      }
      if (data.approved) {
        router.replace("/");
        router.refresh();
        return;
      }
      if (data.notified) {
        const actionLabel =
          status === "disabled"
            ? "permintaan aktivasi kembali"
            : status === "rejected"
              ? "permintaan peninjauan ulang"
              : "pengingat persetujuan";
        setFeedback({
          tone: "ok",
          text: `Status akun masih belum aktif. Notifikasi ${actionLabel} sudah dikirim ke ${adminLabel}.`,
        });
        return;
      }
      if (data.throttled) {
        setFeedback({
          tone: "info",
          text: "Status akun masih belum aktif. Notifikasi ke Admin baru saja dikirim, silakan tunggu beberapa saat.",
        });
        return;
      }
      setFeedback({
        tone: "info",
        text: "Status akun masih belum aktif. Silakan tunggu konfirmasi dari Admin.",
      });
    } catch {
      setFeedback({
        tone: "err",
        text: "Koneksi terputus saat memeriksa status akun. Silakan coba lagi.",
      });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {feedback ? (
        <div
          className={`bento-banner ${
            feedback.tone === "ok"
              ? "bento-banner--ok"
              : feedback.tone === "err"
                ? "bento-banner--err"
                : "bento-banner--info"
          }`}
          role={feedback.tone === "err" ? "alert" : "status"}
        >
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={() => void handleCheckStatus()}
          disabled={checking}
          className="vk-btn vk-btn--primary vk-btn--lg flex-1"
        >
          <RefreshCw
            size={17}
            className={checking ? "animate-spin" : ""}
            aria-hidden="true"
          />
          <span>{checking ? "Memeriksa..." : "Periksa Status"}</span>
        </button>
        <SignOutButton
          className="vk-btn vk-btn--lg flex-1"
          label="Keluar dari Akun"
        />
      </div>
    </div>
  );
}
