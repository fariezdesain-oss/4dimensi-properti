"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  RefreshCw,
  Smartphone,
  SwitchCamera,
} from "lucide-react";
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

interface PhotoCapabilitiesLike {
  imageWidth?: { min?: number; max?: number };
  imageHeight?: { min?: number; max?: number };
}

interface ImageCaptureLike {
  getPhotoCapabilities?: () => Promise<PhotoCapabilitiesLike>;
  takePhoto: (photoSettings?: {
    imageWidth?: number;
    imageHeight?: number;
  }) => Promise<Blob>;
}

type ImageCaptureConstructor = new (track: MediaStreamTrack) => ImageCaptureLike;

interface ExtendedTrackCapabilities extends MediaTrackCapabilities {
  focusMode?: string[];
  exposureMode?: string[];
  whiteBalanceMode?: string[];
}

type ExtendedTrackConstraintSet = MediaTrackConstraintSet & {
  focusMode?: ConstrainDOMString;
  exposureMode?: ConstrainDOMString;
  whiteBalanceMode?: ConstrainDOMString;
};

export function buildHighQualityVideoConstraints(
  facingMode: CameraFacingMode
): MediaTrackConstraints {
  return {
    facingMode: { ideal: facingMode },
    width: { ideal: 4096 },
    height: { ideal: 3072 },
  };
}

export function formatResolutionLabel(width: number, height: number): string {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return "";
  }
  return `${Math.round(width)}x${Math.round(height)} px`;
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

async function optimizeTrackQuality(track: MediaStreamTrack | undefined) {
  if (!track || typeof track.getCapabilities !== "function") return;
  try {
    const caps = track.getCapabilities() as ExtendedTrackCapabilities;
    const advancedEntry: ExtendedTrackConstraintSet = {};
    if (caps.focusMode?.includes("continuous")) {
      advancedEntry.focusMode = "continuous";
    }
    if (caps.exposureMode?.includes("continuous")) {
      advancedEntry.exposureMode = "continuous";
    }
    if (caps.whiteBalanceMode?.includes("continuous")) {
      advancedEntry.whiteBalanceMode = "continuous";
    }
    if (Object.keys(advancedEntry).length > 0) {
      await track.applyConstraints({
        advanced: [advancedEntry as MediaTrackConstraintSet],
      });
    }
  } catch {
    // Beberapa perangkat tidak mendukung kontrol lanjutan; abaikan dengan aman
  }
}

async function captureHardwareStillPhoto(
  track: MediaStreamTrack | undefined
): Promise<Blob | null> {
  if (
    typeof window === "undefined" ||
    !track ||
    track.readyState !== "live"
  ) {
    return null;
  }

  const ImageCaptureCtor = (
    window as unknown as { ImageCapture?: ImageCaptureConstructor }
  ).ImageCapture;
  if (typeof ImageCaptureCtor !== "function") {
    return null;
  }

  try {
    const capture = new ImageCaptureCtor(track);
    let settings: { imageWidth?: number; imageHeight?: number } | undefined;

    if (typeof capture.getPhotoCapabilities === "function") {
      try {
        const photoCaps = await capture.getPhotoCapabilities();
        const maxW = photoCaps.imageWidth?.max;
        const maxH = photoCaps.imageHeight?.max;
        if (
          typeof maxW === "number" &&
          maxW > 0 &&
          typeof maxH === "number" &&
          maxH > 0
        ) {
          settings = { imageWidth: maxW, imageHeight: maxH };
        }
      } catch {
        // Fallback ke takePhoto() standar jika capabilities gagal dibaca
      }
    }

    const blob = settings
      ? await capture.takePhoto(settings)
      : await capture.takePhoto();

    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

function extensionForMime(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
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
  const openRef = useRef(open);

  const [facingMode, setFacingMode] = useState<CameraFacingMode>("environment");
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolution, setResolution] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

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
      setResolution(null);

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
            video: buildHighQualityVideoConstraints(facingMode),
            audio: false,
          });
        } catch (err) {
          if (err instanceof Error && err.name === "OverconstrainedError") {
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: facingMode } },
                audio: false,
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
            }
          } else {
            throw err;
          }
        }

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        await optimizeTrackQuality(videoTrack);

        if (cancelled) {
          stopMediaStream(stream);
          return;
        }

        const trackSettings = videoTrack?.getSettings?.();
        if (
          trackSettings?.width &&
          trackSettings?.height &&
          trackSettings.width > 0 &&
          trackSettings.height > 0
        ) {
          setResolution({
            width: trackSettings.width,
            height: trackSettings.height,
          });
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // AutoPlay dapat tertahan di beberapa WebView sampai metadata siap
          }
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            setResolution({
              width: video.videoWidth,
              height: video.videoHeight,
            });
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

  async function handleCaptureFrame() {
    const video = videoRef.current;
    if (!video || status !== "ready") return;

    setStatus("capturing");

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    const stillBlob = await captureHardwareStillPhoto(videoTrack);
    if (!openRef.current) return;
    if (stillBlob) {
      const mimeType = stillBlob.type || "image/jpeg";
      const file = new File(
        [stillBlob],
        `kamera-${Date.now()}.${extensionForMime(mimeType)}`,
        { type: mimeType }
      );
      handleClose();
      onCapture(file);
      return;
    }

    const width = video.videoWidth || resolution?.width || 1920;
    const height = video.videoHeight || resolution?.height || 1080;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setStatus("error");
      setErrorMessage("Gagal memproses tangkapan kamera. Silakan coba lagi.");
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!openRef.current) return;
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
      0.96
    );
  }

  function handleToggleCamera() {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }

  const resLabel = resolution
    ? formatResolutionLabel(resolution.width, resolution.height)
    : "";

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
          onLoadedMetadata={() => {
            const v = videoRef.current;
            if (v && v.videoWidth > 0 && v.videoHeight > 0) {
              setResolution({ width: v.videoWidth, height: v.videoHeight });
            }
          }}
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
            <span>Membuka kamera langsung resolusi terbaik...</span>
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
        Mode aktif: {facingMode === "environment" ? "Kamera Belakang" : "Kamera Depan"}
        {resLabel ? ` (${resLabel})` : ""}. Kualitas mengikuti sensor terbaik
        perangkat Anda.
      </p>

      <div className="vk-modal-actions vk-modal-actions--camera">
        <div className="vk-modal-actions--camera-secondary">
          <button
            type="button"
            className="vk-btn vk-btn--lg vk-camera-btn-switch"
            disabled={status === "starting" || status === "capturing"}
            onClick={handleToggleCamera}
          >
            <SwitchCamera aria-hidden="true" />
            <span>Ganti Kamera</span>
          </button>
          {onFallbackFilePicker && status !== "error" ? (
            <button
              type="button"
              className="vk-btn vk-btn--lg vk-camera-btn-native"
              disabled={status === "capturing"}
              onClick={() => {
                stopActiveStream();
                onFallbackFilePicker();
              }}
            >
              <Smartphone aria-hidden="true" />
              <span>Kamera Bawaan HP</span>
            </button>
          ) : null}
          <button
            type="button"
            className="vk-btn vk-btn--ghost vk-btn--lg vk-camera-btn-cancel"
            onClick={handleClose}
          >
            Batal
          </button>
        </div>

        <button
          type="button"
          className="vk-btn vk-btn--primary vk-btn--lg"
          disabled={status !== "ready"}
          onClick={() => {
            void handleCaptureFrame();
          }}
        >
          <Camera aria-hidden="true" />
          <span>{status === "capturing" ? "Memproses..." : "Ambil Foto"}</span>
        </button>
      </div>
    </AccessibleModal>
  );
}
