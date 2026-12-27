"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { CameraCaptureModal } from "@/components/media/CameraCaptureModal";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import { getAvatarUrl } from "@/lib/cloudinary-urls";
import { useDraftUploads } from "@/lib/draft-uploads";
import { compressAndUploadPhoto } from "@/lib/image-upload";
import { OFFLINE_MUTATION_MESSAGE, useOnlineStatus } from "@/lib/use-online-status";
import { emitRealtimeDataUpdate } from "@/lib/use-realtime-sync";
import { profileUpdateSchema } from "@/lib/validators";

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export interface ProfileEditModalProps {
  open: boolean;
  initialName: string;
  initialPhone: string | null;
  initialImage: string | null;
  email: string;
  onClose: () => void;
  onSaved: (updated: {
    name: string;
    phone: string | null;
    image: string | null;
  }) => void;
}

function ProfileEditModalBody({
  initialName,
  initialPhone,
  initialImage,
  email,
  onClose,
  onSaved,
  onBusyChange,
}: Omit<ProfileEditModalProps, "open"> & {
  onBusyChange?: (busy: boolean) => void;
}) {
  const isOnline = useOnlineStatus();
  const draftUploads = useDraftUploads();
  const draftPublicIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(initialImage);
  const [imgFailed, setImgFailed] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBusy = uploading || saving;

  useEffect(() => {
    onBusyChange?.(isBusy);
    return () => {
      onBusyChange?.(false);
    };
  }, [isBusy, onBusyChange]);

  async function handleUploadFile(file: File) {
    setErrorMsg(null);
    setUploadMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    setUploading(true);
    try {
      const uploaded = await compressAndUploadPhoto({
        file,
        folder: "data-properti/profil",
        assetCategory: "profile",
        onProgress: (info) => {
          setUploadMsg(info.message);
        },
      });
      draftUploads.replace(
        draftPublicIdRef.current,
        uploaded.cloudinaryPublicId
      );
      draftPublicIdRef.current = uploaded.cloudinaryPublicId;
      setImageUrl(uploaded.url);
      setImgFailed(false);
      setUploadMsg("Foto siap disimpan. Klik Simpan Profil untuk menerapkan.");
    } catch (error) {
      setUploadMsg(null);
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Gagal mengunggah foto profil."
      );
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleUploadFile(file);
    }
  }

  function handleRemovePhoto() {
    if (draftPublicIdRef.current) {
      void draftUploads.discard(draftPublicIdRef.current);
      draftPublicIdRef.current = null;
    }
    setImageUrl(null);
    setImgFailed(false);
    setUploadMsg(null);
    setErrorMsg(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);

    if (!isOnline) {
      setErrorMsg(OFFLINE_MUTATION_MESSAGE);
      return;
    }

    const parsed = profileUpdateSchema.safeParse({
      name,
      phone,
      image: imageUrl,
    });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Periksa kembali isian profil Anda."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: parsed.data.name,
          phone: parsed.data.phone ?? null,
          image: parsed.data.image ?? null,
        }),
      });
      const data = (await res.json()) as {
        user?: {
          id: string;
          name: string;
          email: string;
          image: string | null;
          phone?: string | null;
        };
        error?: string;
      };

      if (!res.ok || !data.user) {
        setErrorMsg(data.error ?? "Gagal menyimpan perubahan profil.");
        return;
      }

      draftUploads.commit();
      draftPublicIdRef.current = null;
      emitRealtimeDataUpdate();
      onSaved({
        name: data.user.name,
        phone: data.user.phone ?? null,
        image: data.user.image,
      });
      onClose();
    } catch {
      setErrorMsg(
        "Koneksi terputus saat menyimpan profil. Perubahan Anda belum terkirim."
      );
    } finally {
      setSaving(false);
    }
  }

  const avatarSrc = imageUrl ? getAvatarUrl(imageUrl) : null;

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-2xl font-extrabold text-white"
              style={{
                backgroundColor: "var(--vk-color-primary)",
                fontFamily: "var(--vk-font-display)",
              }}
            >
              {avatarSrc && !imgFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarSrc}
                  alt={`Foto profil ${name || "Sales"}`}
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span aria-hidden="true">{getInitials(name || initialName)}</span>
              )}
            </div>

            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <span className="bento-label">Foto Profil</span>
              {uploadMsg ? (
                <span className="bento-hint" style={{ margin: 0 }}>
                  {uploadMsg}
                </span>
              ) : (
                <span className="bento-hint" style={{ margin: 0 }}>
                  Format JPG, PNG, atau WebP. Otomatis dipotong rapi berbentuk kotak.
                </span>
              )}
            </div>
          </div>

          <div
            className={`grid w-full min-w-0 gap-2 ${
              imageUrl ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="vk-btn vk-btn--primary w-full min-w-0 justify-center !gap-1.5 !px-2 !text-[12px] sm:!text-[13px]"
            >
              {uploading ? (
                <Loader2 size={15} className="shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus size={15} className="shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{imageUrl ? "Ganti Foto" : "Pilih Foto"}</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setCameraOpen(true)}
              className="vk-btn w-full min-w-0 justify-center !gap-1.5 !px-2 !text-[12px] sm:!text-[13px]"
            >
              <Camera size={15} className="shrink-0" aria-hidden="true" />
              <span className="truncate">Kamera</span>
            </button>
            {imageUrl ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRemovePhoto}
                className="vk-btn w-full min-w-0 justify-center !gap-1.5 !px-2 !text-[12px] sm:!text-[13px]"
                style={{ color: "var(--vk-color-danger-text)" }}
              >
                <Trash2 size={15} className="shrink-0" aria-hidden="true" />
                <span className="truncate">Hapus Foto</span>
              </button>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleFileChange}
          />
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="profile-name-input">
            Nama Lengkap *
          </label>
          <input
            id="profile-name-input"
            type="text"
            className="bento-input"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Masukkan nama lengkap Anda"
            maxLength={80}
            disabled={isBusy}
            required
          />
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="profile-phone-input">
            Nomor Kontak / WhatsApp
          </label>
          <input
            id="profile-phone-input"
            type="tel"
            className="bento-input"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Contoh: 083110396009"
            maxLength={40}
            disabled={isBusy}
          />
          <span className="bento-hint">
            Otomatis mengisi dan memperbarui kontak sales di semua halaman
            publik (Katalog, Detail, dan Brosur).
          </span>
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="profile-email-readonly">
            Email Akun
          </label>
          <input
            id="profile-email-readonly"
            type="email"
            className="bento-input"
            value={email}
            disabled
            readOnly
          />
          <span className="bento-hint">
            Email login tidak diubah dari sini.
          </span>
        </div>

        {errorMsg ? (
          <div className="bento-banner bento-banner--err" role="alert">
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <div className="vk-modal-actions" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="vk-btn vk-btn--lg"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isBusy}
            className="vk-btn vk-btn--primary vk-btn--lg"
          >
            {saving ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>Simpan Profil</span>
            )}
          </button>
        </div>
      </form>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        title="Ambil Foto Profil"
        onCapture={(file) => {
          setCameraOpen(false);
          void handleUploadFile(file);
        }}
      />
    </>
  );
}

export function ProfileEditModal({
  open,
  initialName,
  initialPhone,
  initialImage,
  email,
  onClose,
  onSaved,
}: ProfileEditModalProps) {
  const [isBusy, setIsBusy] = useState(false);

  return (
    <AccessibleModal
      open={open}
      onClose={() => !isBusy && onClose()}
      title="Edit Profil Sales"
      maxWidth="480px"
      closeOnBackdropClick={false}
    >
      {open ? (
        <ProfileEditModalBody
          key={`${initialName}:${initialPhone ?? ""}:${initialImage ?? ""}`}
          initialName={initialName}
          initialPhone={initialPhone}
          initialImage={initialImage}
          email={email}
          onClose={onClose}
          onSaved={onSaved}
          onBusyChange={setIsBusy}
        />
      ) : null}
    </AccessibleModal>
  );
}
