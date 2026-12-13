"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RefreshCw, SwitchCamera } from "lucide-react";
import { AccessibleModal } from "@/components/ui/AccessibleModal";

export type CameraFacingMode = "environment" | "user";

type CameraStatus = "starting" | "ready" | "capturing" | "error";

export interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackFilePicker?: () => void;
  title?: string;
}

export function mapCameraErrorMessage(
  error: unknown,
  isSecureContext = true
): string {
  if (!isSecureContext) {
    return "Akses kamera langsung membutuhkan koneksi aman (HTTPS atau localhost). Gunakan tombol di bawah untuk memilih foto.";
  }

  const name =
    error instanceof Error
      ? error.name
      : typeof error === "object" && error !== null && "name" in error
        ? String((error as { name: unknown }).name)
        : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Izin kamera ditolak oleh browser. Aktifkan izin kamera pada pengaturan situs atau gunakan tombol fallback di bawah.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Kamera tidak ditemukan pada perangkat ini. Gunakan tombol di bawah untuk memilih gambar dari perangkat.";
    case "NotReadableError":
    case "TrackStartError":
      return "Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu tekan Coba Lagi.";
    case "SecurityError":
      return "Akses kamera langsung membutuhkan koneksi aman (HTTPS atau localhost).";
    default:
      return "Kamera tidak dapat dibuka secara langsung di browser ini. Gunakan tombol di bawah untuk memilih foto.";
  }
}

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackFilePicker,
  title = "Ambil Foto Kamera",
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onCloseRef = useRef(onClose);

  const [facingMode, setFacingMode] = useState<CameraFacingMode>("environment");
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stopActiveStream = useCallback(() => {
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopActiveStream();
    onCloseRef.current();
  }, [stopActiveStream]);

  useEffect(() => {
    if (!open) {
      stopActiveStream();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      await Promise.resolve();
      if (cancelled) return;

      stopActiveStream();
      setStatus("starting");
      setErrorMessage(null);

      const isSecure =
        typeof window === "undefined" ? true : window.isSecureContext;

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setStatus("error");
        setErrorMessage(mapCameraErrorMessage(new Error("Unsupported"), isSecure));
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch (err) {
          if (err instanceof Error && err.name === "OverconstrainedError") {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw err;
          }
        }

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // AutoPlay dapat tertahan di beberapa WebView sampai metadata siap
          }
        }

        if (!cancelled) {
          setStatus("ready");
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage(mapCameraErrorMessage(err, isSecure));
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopActiveStream();
    };
  }, [open, facingMode, retryNonce, stopActiveStream]);

  function handleCaptureFrame() {
    const video = videoRef.current;
    if (!video || status !== "ready") return;

    setStatus("capturing");

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 960;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setStatus("error");
      setErrorMessage("Gagal memproses tangkapan kamera. Silakan coba lagi.");
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setStatus("error");
          setErrorMessage("Gagal menyimpan gambar dari kamera. Silakan coba lagi.");
          return;
        }
        const file = new File([blob], `kamera-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        handleClose();
        onCapture(file);
      },
      "image/jpeg",
      0.92
    );
  }

  function handleToggleCamera() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  return (
    <AccessibleModal
      open={open}
      onClose={handleClose}
      title={title}
      maxWidth="540px"
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "4 / 3",
          borderRadius: 12,
          overflow: "hidden",
          background: "#11100E",
          border: "1px solid var(--vk-color-border)",
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: status === "error" ? "none" : "block",
          }}
        />

        {status === "starting" ? (
          <div
            role="status"
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
              color: "#FAF8F5",
              fontSize: 13.5,
              textAlign: "center",
              background: "rgba(17, 16, 14, 0.72)",
            }}
          >
            <span>Membuka kamera langsung...</span>
          </div>
        ) : null}

        {status === "error" ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              padding: 18,
              background: "var(--vk-color-surface)",
              textAlign: "center",
            }}
          >
            <div
              className="bento-banner bento-banner--warn"
              role="alert"
              style={{ width: "100%", textAlign: "left" }}
            >
              <span>{errorMessage ?? "Kamera tidak tersedia."}</span>
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                justifyContent: "center",
                width: "100%",
              }}
            >
              <button
                type="button"
                className="vk-btn vk-btn--lg"
                onClick={() => setRetryNonce((prev) => prev + 1)}
              >
                <RefreshCw aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
              {onFallbackFilePicker ? (
                <button
                  type="button"
                  className="vk-btn vk-btn--primary vk-btn--lg"
                  onClick={() => {
                    stopActiveStream();
                    onFallbackFilePicker();
                  }}
                >
                  <ImagePlus aria-hidden="true" />
                  <span>Pilih dari Kamera / File</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <p className="bento-hint" style={{ margin: 0 }}>
        Mode aktif: {facingMode === "environment" ? "Kamera Belakang" : "Kamera Depan"}.
        Foto otomatis dikompres sebelum diunggah ke Cloudinary.
      </p>

      <div
        className="vk-modal-actions"
        style={{ flexWrap: "wrap", justifyContent: "space-between" }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            className="vk-btn vk-btn--lg"
            disabled={status === "starting" || status === "capturing"}
            onClick={handleToggleCamera}
          >
            <SwitchCamera aria-hidden="true" />
            <span>Ganti Kamera</span>
          </button>
          <button
            type="button"
            className="vk-btn vk-btn--ghost vk-btn--lg"
            onClick={handleClose}
          >
            Batal
          </button>
        </div>

        <button
          type="button"
          className="vk-btn vk-btn--primary vk-btn--lg"
          disabled={status !== "ready"}
          onClick={handleCaptureFrame}
        >
          <Camera aria-hidden="true" />
          <span>{status === "capturing" ? "Memproses..." : "Ambil Foto"}</span>
        </button>
      </div>
    </AccessibleModal>
  );
}
