"use client";

import imageCompression from "browser-image-compression";

export type UploadStage =
  | "compressing"
  | "signing"
  | "uploading"
  | "saving"
  | "done"
  | "error";

export interface UploadProgressInfo {
  stage: UploadStage;
  percent: number;
  message: string;
}

export interface SignedUploadPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

export interface CloudinaryUploadResult {
  cloudinaryPublicId: string;
  url: string;
  width: number | null;
  height: number | null;
  originalSizeKb: number;
  compressedSizeKb: number;
}

function detectOutputMimeType(file: File): string {
  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      const dataUrl = canvas.toDataURL("image/webp");
      if (dataUrl.startsWith("data:image/webp")) {
        return "image/webp";
      }
    } catch {
      // Fallback ke JPEG bila kanvas tidak mendukung WebP
    }
  }
  return file.type === "image/png" ? "image/jpeg" : "image/jpeg";
}

export const DEFAULT_COMPRESSION_OPTIONS = {
  maxWidthOrHeight: 2560,
  maxSizeMB: 4,
  initialQuality: 0.94,
  useWebWorker: true,
} as const;

export async function compressImageForUpload(
  file: File,
  onProgress?: (percent: number) => void
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error(
      `File "${file.name}" bukan gambar. Pilih file JPG, PNG, atau WebP.`
    );
  }

  const targetType = detectOutputMimeType(file);
  const compressed = await imageCompression(file, {
    ...DEFAULT_COMPRESSION_OPTIONS,
    fileType: targetType,
    onProgress: (pct) => {
      onProgress?.(Math.min(100, Math.max(0, Math.round(pct))));
    },
  });

  return compressed;
}

/**
 * Siapkan file logo agar kanal alfa PNG/WebP tetap transparan tanpa dikonversi ke JPEG.
 */
export async function prepareLogoForUpload(
  file: File,
  onProgress?: (percent: number) => void
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error(
      `File "${file.name}" bukan gambar. Pilih file PNG, WebP, atau JPG.`
    );
  }

  if (file.type === "image/png" || file.type === "image/webp") {
    if (file.size <= 4 * 1024 * 1024) {
      onProgress?.(100);
      return file;
    }
    return imageCompression(file, {
      maxWidthOrHeight: 1024,
      maxSizeMB: 4,
      fileType: "image/png",
      useWebWorker: true,
      onProgress: (pct) => {
        onProgress?.(Math.min(100, Math.max(0, Math.round(pct))));
      },
    });
  }

  return compressImageForUpload(file, onProgress);
}

export async function requestCloudinarySignature(
  folder = "data-properti"
): Promise<SignedUploadPayload> {
  const res = await fetch("/api/upload-sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder }),
  });

  const data = (await res.json()) as Partial<SignedUploadPayload> & {
    error?: string;
  };

  if (!res.ok || !data.cloudName || !data.apiKey || !data.signature) {
    throw new Error(
      data.error ?? "Gagal meminta izin upload aman ke server."
    );
  }

  return {
    cloudName: data.cloudName,
    apiKey: data.apiKey,
    timestamp: Number(data.timestamp),
    folder: data.folder ?? folder,
    signature: data.signature,
  };
}

export function uploadToCloudinaryDirect(
  file: File,
  signed: SignedUploadPayload,
  onUploadProgress?: (percent: number) => void
): Promise<{
  public_id: string;
  secure_url: string;
  width?: number;
  height?: number;
}> {
  return new Promise((resolve, reject) => {
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("folder", signed.folder);
    formData.append("signature", signed.signature);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.round((event.loaded / event.total) * 100);
        onUploadProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          public_id?: string;
          secure_url?: string;
          width?: number;
          height?: number;
          error?: { message?: string };
        };

        if (xhr.status >= 200 && xhr.status < 300 && parsed.public_id && parsed.secure_url) {
          resolve({
            public_id: parsed.public_id,
            secure_url: parsed.secure_url,
            width: parsed.width,
            height: parsed.height,
          });
          return;
        }

        reject(
          new Error(
            parsed.error?.message ??
              "Cloudinary menolak unggahan foto. Coba unggah ulang."
          )
        );
      } catch {
        reject(new Error("Respons server upload foto tidak valid."));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Koneksi terputus saat mengunggah foto ke Cloudinary. Periksa sinyal lalu tekan Coba Lagi."
        )
      );
    };

    xhr.send(formData);
  });
}

export async function compressAndUploadPhoto(params: {
  file: File;
  folder?: string;
  onProgress?: (info: UploadProgressInfo) => void;
}): Promise<CloudinaryUploadResult> {
  const { file, folder = "data-properti", onProgress } = params;
  const originalSizeKb = Math.max(1, Math.round(file.size / 1024));

  onProgress?.({
    stage: "compressing",
    percent: 10,
    message: `Mengompres ${file.name} (${originalSizeKb} KB)...`,
  });

  const compressedFile = await compressImageForUpload(file, (pct) => {
    onProgress?.({
      stage: "compressing",
      percent: Math.max(10, Math.round(pct * 0.45)),
      message: `Mengompres gambar ${pct}% (kualitas HD hingga 2560 px)...`,
    });
  });

  const compressedSizeKb = Math.max(1, Math.round(compressedFile.size / 1024));

  onProgress?.({
    stage: "signing",
    percent: 50,
    message: `Hasil kompres ${compressedSizeKb} KB. Meminta izin upload aman...`,
  });

  const signed = await requestCloudinarySignature(folder);

  onProgress?.({
    stage: "uploading",
    percent: 55,
    message: `Mengunggah ${compressedSizeKb} KB ke Cloudinary...`,
  });

  const uploaded = await uploadToCloudinaryDirect(
    compressedFile,
    signed,
    (pct) => {
      onProgress?.({
        stage: "uploading",
        percent: 55 + Math.round(pct * 0.4),
        message: `Mengunggah ke Cloudinary (${pct}%)...`,
      });
    }
  );

  onProgress?.({
    stage: "done",
    percent: 100,
    message: `Foto terkompres (${compressedSizeKb} KB) selesai diunggah.`,
  });

  return {
    cloudinaryPublicId: uploaded.public_id,
    url: uploaded.secure_url,
    width: uploaded.width ?? null,
    height: uploaded.height ?? null,
    originalSizeKb,
    compressedSizeKb,
  };
}

