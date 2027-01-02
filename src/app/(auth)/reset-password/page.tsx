"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { AuthFormStage } from "@/components/auth/AuthSplitShell";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { resetPasswordSchema } from "@/lib/validators";

function ResetPasswordFormContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const urlError = searchParams.get("error")?.trim() ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (urlError || !token) {
    return (
      <div className="flex flex-col gap-3.5">
        <div
          className="bento-banner bento-banner--err"
          data-state="error"
          role="alert"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            Tautan reset password tidak valid atau sudah kedaluwarsa. Silakan
            minta tautan reset baru.
          </span>
        </div>

        <Link
          href="/lupa-password"
          className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block"
        >
          Minta Tautan Reset Baru
        </Link>

        <p
          className="bento-muted text-center"
          style={{ fontSize: "13px", marginTop: "2px" }}
        >
          Ingat password lama Anda?{" "}
          <Link
            href="/masuk"
            className="font-semibold underline-offset-4 hover:underline"
            style={{ color: "var(--vk-color-primary-text)" }}
          >
            Kembali ke halaman masuk
          </Link>
        </p>
      </div>
    );
  }

  if (succeeded) {
    return (
      <div className="flex flex-col gap-3.5">
        <div
          className="bento-banner bento-banner--ok"
          data-state="success"
          role="status"
        >
          <CheckCircle2
            size={18}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Password berhasil diperbarui</span>
            <span>
              Semua sesi login lama di perangkat lain telah dicabut. Silakan
              masuk kembali menggunakan password baru Anda.
            </span>
          </div>
        </div>

        <Link
          href="/masuk"
          className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block"
        >
          Masuk dengan Password Baru
        </Link>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);

    const parsed = resetPasswordSchema.safeParse({
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ??
          "Periksa kembali password baru Anda."
      );
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.resetPassword({
        newPassword: parsed.data.newPassword,
        token,
      });

      if (error) {
        setErrorMsg(mapAuthErrorToIndonesian(error, "reset"));
        return;
      }

      setSucceeded(true);
    } catch {
      setErrorMsg(
        "Koneksi bermasalah saat menyimpan password baru. Silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3.5 lg:gap-3"
      noValidate
    >
      <div className="bento-field">
        <label className="bento-label" htmlFor="reset-new-password">
          Password Baru
        </label>
        <div className="bento-pw">
          <input
            className="bento-input"
            id="reset-new-password"
            name="newPassword"
            type={showNewPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="vk-btn vk-btn--icon"
            onClick={() => setShowNewPassword((prev) => !prev)}
            aria-label={
              showNewPassword
                ? "Sembunyikan password baru"
                : "Tampilkan password baru"
            }
            aria-pressed={showNewPassword}
          >
            {showNewPassword ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="bento-field">
        <label className="bento-label" htmlFor="reset-confirm-password">
          Konfirmasi Password Baru
        </label>
        <div className="bento-pw">
          <input
            className="bento-input"
            id="reset-confirm-password"
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Ulangi password baru"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="vk-btn vk-btn--icon"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? "Sembunyikan konfirmasi password"
                : "Tampilkan konfirmasi password"
            }
            aria-pressed={showConfirmPassword}
          >
            {showConfirmPassword ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div
          className="bento-banner bento-banner--err"
          data-state="error"
          role="alert"
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {loading ? (
        <div
          className="bento-banner bento-banner--info"
          data-state="loading"
          role="status"
        >
          <Loader2
            size={18}
            className="mt-0.5 shrink-0 animate-spin"
            aria-hidden="true"
          />
          <span>Menyimpan password baru dan mengamankan sesi akun...</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block mt-1"
      >
        {loading ? "Menyimpan..." : "Simpan Password Baru"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthFormStage mode="reset">
      <Suspense
        fallback={
          <div
            className="bento-banner bento-banner--info"
            data-state="loading"
            role="status"
          >
            <Loader2
              size={18}
              className="mt-0.5 shrink-0 animate-spin"
              aria-hidden="true"
            />
            <span>Memeriksa tautan reset password...</span>
          </div>
        }
      >
        <ResetPasswordFormContent />
      </Suspense>
    </AuthFormStage>
  );
}
