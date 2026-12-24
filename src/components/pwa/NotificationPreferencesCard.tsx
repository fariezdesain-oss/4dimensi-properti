"use client";

import { useEffect, useState } from "react";
import { BellRing, ChevronDown, Download, Send, Volume2, VolumeX } from "lucide-react";
import { CollapsibleMotion } from "@/components/motion";
import {
  NOTIFICATION_SOUND_FILES,
  isNotificationSoundEnabled,
  playNotificationChime,
  setNotificationSoundEnabled,
} from "@/lib/notification-sound";
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  isWebPushSupported,
  subscribeCurrentDeviceToPush,
  unsubscribeCurrentDeviceFromPush,
} from "@/lib/push-client";

interface NotificationPreferencesCardProps {
  compact?: boolean;
  collapsible?: boolean;
  defaultMinimized?: boolean;
}

export function NotificationPreferencesCard({
  compact = false,
  collapsible = false,
  defaultMinimized = false,
}: NotificationPreferencesCardProps) {
  const [minimized, setMinimized] = useState(collapsible && defaultMinimized);
  const [androidGuideOpen, setAndroidGuideOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [pushSupported, setPushSupported] = useState(true);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const syncInitial = async () => {
      setSoundEnabled(isNotificationSoundEnabled());
      const supported = isWebPushSupported();
      setPushSupported(supported);
      setPermission(getNotificationPermission());

      if (supported) {
        const sub = await getCurrentPushSubscription();
        setSubscribed(Boolean(sub));
      }

      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            vapidPublicKey?: string | null;
          };
          setVapidPublicKey(data.vapidPublicKey ?? null);
        }
      } catch {
        // Biarkan senyap saat offline
      }
    };

    const timer = window.setTimeout(() => {
      void syncInitial();
    }, 0);

    const onSoundChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === "boolean") {
        setSoundEnabled(detail.enabled);
      }
    };
    window.addEventListener("vk:notification-sound-changed", onSoundChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(
        "vk:notification-sound-changed",
        onSoundChanged
      );
    };
  }, []);

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setNotificationSoundEnabled(next);
    setErrorMsg(null);
    setStatusMsg(
      next
        ? "Suara ring notifikasi khas diaktifkan."
        : "Suara ring notifikasi dimatikan."
    );
    if (next) {
      playNotificationChime("default", true);
    }
  }

  function handleTestSound() {
    setErrorMsg(null);
    const played = playNotificationChime("default", true);
    if (played) {
      setStatusMsg("Memutar suara ring khas 4Dimensi Properti.");
    } else {
      setErrorMsg(
        "Browser memblokir audio otomatis. Coba ketuk tombol sekali lagi."
      );
    }
  }

  async function handleEnablePush() {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!vapidPublicKey) {
      setErrorMsg(
        "Kunci VAPID belum terdeteksi di server. Restart server atau isi env Vercel terlebih dahulu."
      );
      return;
    }
    setBusy(true);
    try {
      const result = await subscribeCurrentDeviceToPush(vapidPublicKey);
      setPermission(getNotificationPermission());
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      setSubscribed(true);
      setStatusMsg(
        "Notifikasi latar belakang HP berhasil diaktifkan pada perangkat ini."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisablePush() {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      await unsubscribeCurrentDeviceFromPush();
      setSubscribed(false);
      setStatusMsg("Notifikasi latar belakang HP dinonaktifkan di perangkat ini.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal mengirim tes push.");
        return;
      }
      setStatusMsg(
        `Tes notifikasi push terkirim ke ${data.sent ?? 1} perangkat terdaftar.`
      );
    } catch {
      setErrorMsg("Koneksi terputus saat mengirim tes push.");
    } finally {
      setBusy(false);
    }
  }

  const pushBadgeLabel = !pushSupported
    ? "Perlu PWA / HTTPS"
    : subscribed
      ? "Push HP Aktif"
      : permission === "denied"
        ? "Izin Ditolak"
        : "Belum Aktif";

  const pushBadgeClass = subscribed
    ? "bento-badge--ok"
    : permission === "denied"
      ? "bento-badge--danger"
      : "bento-badge--warn";

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <BellRing
            size={16}
            className="mt-0.5 shrink-0 text-[var(--vk-color-primary)]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="bento-tile-title !text-[15px] sm:!text-[16px] leading-snug">
              Notifikasi HP &amp; Suara Ring Khas
            </h2>
            <CollapsibleMotion open={!minimized}>
              <p className="bento-muted mt-0.5 !text-[12.5px] leading-snug">
                Terima info CRUD, booking, terjual, dan stok menipis walau
                aplikasi sedang idle di latar belakang.
              </p>
            </CollapsibleMotion>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`bento-badge shrink-0 !text-[11px] ${pushBadgeClass}`}>
            {pushBadgeLabel}
          </span>
          {collapsible ? (
            <button
              type="button"
              onClick={() => setMinimized((prev) => !prev)}
              aria-expanded={!minimized}
              aria-label={
                minimized
                  ? "Tampilkan pengaturan notifikasi HP"
                  : "Sembunyikan pengaturan notifikasi HP"
              }
              title={minimized ? "Tampilkan pengaturan" : "Sembunyikan pengaturan"}
              className="vk-btn !h-9 !w-9 sm:!h-8 sm:!w-8 !min-h-0 !rounded-full !p-0 justify-center"
            >
              <ChevronDown
                size={16}
                className={`transition-transform duration-300 ${minimized ? "" : "rotate-180"}`}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>
      </div>

      <CollapsibleMotion
        open={!minimized}
        innerClassName={
          compact ? "flex flex-col gap-2.5 pt-2.5" : "flex flex-col gap-3 pt-3"
        }
      >
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {subscribed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDisablePush()}
                className="vk-btn col-span-2 w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:col-span-1 sm:w-auto"
              >
                <BellRing aria-hidden="true" />
                <span>{busy ? "Memproses..." : "Nonaktifkan Notif HP"}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || !pushSupported || permission === "denied"}
                onClick={() => void handleEnablePush()}
                className="vk-btn vk-btn--primary col-span-2 w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:col-span-1 sm:w-auto"
              >
                <BellRing aria-hidden="true" />
                <span>{busy ? "Mengaktifkan..." : "Aktifkan Notif HP"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleSound}
              className="vk-btn w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto"
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? (
                <Volume2 aria-hidden="true" />
              ) : (
                <VolumeX aria-hidden="true" />
              )}
              <span>{soundEnabled ? "Suara: Aktif" : "Suara: Mati"}</span>
            </button>

            <button
              type="button"
              onClick={handleTestSound}
              className="vk-btn w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto"
            >
              <span>Tes Suara</span>
            </button>

            <a
              href={NOTIFICATION_SOUND_FILES.default}
              download="4Dimensi-Properti-Notif.wav"
              className={`vk-btn ${subscribed ? "" : "col-span-2 sm:col-span-1 "}w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto`}
            >
              <Download aria-hidden="true" />
              <span>Unduh Nada (.wav)</span>
            </a>

            {subscribed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTestPush()}
                className="vk-btn vk-btn--accent w-full justify-center max-lg:!min-h-[42px] max-lg:!px-3 max-lg:!text-[12.5px] sm:w-auto"
              >
                <Send aria-hidden="true" />
                <span>Tes Push HP</span>
              </button>
            ) : null}
          </div>

          {!compact ? (
            <div className="flex flex-col gap-1.5 text-[12px] text-[#575049] dark:text-[#B5AEA3] leading-relaxed">
              <p>
                Saat aplikasi terbuka, suara default HP otomatis dibungkam dan
                hanya suara ring asli 4Dimensi Properti yang berbunyi. Saat
                aplikasi tertutup di latar belakang, Android/iOS memakai suara
                channel notifikasi browser beserta pola getar khas. Di
                iPhone/iPad (iOS 16.4+), pasang ke Layar Utama terlebih dahulu
                agar izin Push muncul.
              </p>
              <div className="rounded-xl border border-[#E6E1D8] bg-[#FAF8F5] px-3 py-2 dark:border-[#2D2924] dark:bg-[#1A1815]">
                <button
                  type="button"
                  onClick={() => setAndroidGuideOpen((prev) => !prev)}
                  aria-expanded={androidGuideOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-semibold text-[#171412] dark:text-[#F5F2EC]"
                >
                  <span>
                    Cara pasang suara asli di Android saat aplikasi tertutup
                    (sekali atur)
                  </span>
                  <ChevronDown
                    size={15}
                    className={`shrink-0 transition-transform duration-300 ${androidGuideOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                <CollapsibleMotion
                  open={androidGuideOpen}
                  innerClassName="pt-1.5"
                >
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>
                      Ketuk tombol <strong>Unduh Nada (.wav)</strong> di atas
                      lalu kirim/simpan ke folder <em>Notifications</em> HP
                      Anda.
                    </li>
                    <li>
                      Tekan lama notifikasi dari 4Dimensi Properti (atau buka{" "}
                      <em>Info Aplikasi Chrome → Notifikasi → Situs</em>) lalu
                      pilih channel situs ini.
                    </li>
                    <li>
                      Pilih <strong>Suara</strong> dan atur ke file{" "}
                      <code>4Dimensi-Properti-Notif.wav</code>.
                    </li>
                  </ol>
                </CollapsibleMotion>
              </div>
            </div>
          ) : null}

          {statusMsg ? (
            <div className="bento-banner bento-banner--ok" role="status">
              <span>{statusMsg}</span>
            </div>
          ) : null}

          {errorMsg ? (
            <div className="bento-banner bento-banner--err" role="alert">
              <span>{errorMsg}</span>
            </div>
          ) : null}
      </CollapsibleMotion>
    </div>
  );
}
