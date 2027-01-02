"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AuthFormStage } from "@/components/auth/AuthSplitShell";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { forgotPasswordSchema } from "@/lib/validators";

export default function LupaPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Periksa kembali alamat email Anda."
      );
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo,
      });

      if (error) {
        setErrorMsg(mapAuthErrorToIndonesian(error, "forgot"));
        return;
      }

      setSubmitted(true);
    } catch {
      setErrorMsg(
        "Koneksi bermasalah saat mengirim permintaan reset password. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <AuthFormStage mode="forgot">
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
            <span className="font-semibold">Permintaan reset telah diproses</span>
            <span>
              Jika email <strong>{email.trim()}</strong> terdaftar di sistem,
              kami telah mengirimkan tautan reset password yang berlaku selama 1
              jam dan hanya dapat dipakai satu kali.
            </span>
          </div>
        </div>

        <p className="bento-muted" style={{ fontSize: "13px", lineHeight: 1.55 }}>
          Belum melihat email masuk? Periksa folder <strong>Spam</strong> atau{" "}
          <strong>Promosi</strong>. Jika Anda anggota tim sales dan kesulitan
          membuka email, minta Admin mengirimkan tautan reset melalui WhatsApp.
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <Link
            href="/masuk"
            className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block"
          >
            Kembali ke Halaman Masuk
          </Link>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setErrorMsg(null);
            }}
            className="vk-btn vk-btn--lg vk-btn--block"
          >
            Kirim ke Email Lain
          </button>
        </div>
      </div>
      </AuthFormStage>
    );
  }

  return (
    <AuthFormStage mode="forgot">
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3.5 lg:gap-3"
      noValidate
    >
      <div className="bento-field">
        <label className="bento-label" htmlFor="forgot-email">
          Email Akun
        </label>
        <input
          className="bento-input"
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nama@perusahaan.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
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
          <span>Memproses permintaan tautan reset password...</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block mt-1"
      >
        {loading ? "Mengirim..." : "Kirim Tautan Reset"}
      </button>

      <p
        className="bento-muted text-center"
        style={{ fontSize: "13px", marginTop: "2px" }}
      >
        Tidak bisa mengakses email? Minta Admin membuatkan tautan reset via
        WhatsApp dari panel Kelola Tim Sales.
      </p>
    </form>
    </AuthFormStage>
  );
}
