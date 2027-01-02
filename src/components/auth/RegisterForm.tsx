"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { registerSchema } from "@/lib/validators";

function getPasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!pw) {
    return { score: 0, label: "" };
  }
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 11) score += 1;

  if (score <= 1) {
    return {
      score: 1,
      label: pw.length < 8 ? "Lemah (minimal 8 karakter)" : "Cukup dasar",
    };
  }
  if (score === 2) {
    return { score: 2, label: "Cukup kuat" };
  }
  return { score: 3, label: "Kuat" };
}

export function RegisterForm({
  onSwitchToLogin,
}: {
  onSwitchToLogin?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteRequired, setInviteRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/invite-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { required?: boolean } | null) => {
        if (active && data?.required === true) {
          setInviteRequired(true);
        }
      })
      .catch(() => {
        // Bila gagal memeriksa status kode undangan, server tetap memvalidasi saat submit
      });
    return () => {
      active = false;
    };
  }, []);

  const strength = getPasswordStrength(password);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setConfirmError(null);
    setSuccessMsg(null);

    const parsed = registerSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      if (firstIssue?.path.includes("confirmPassword")) {
        setConfirmError(firstIssue.message);
      } else {
        setErrorMsg(
          firstIssue?.message ?? "Periksa kembali isian formulir."
        );
      }
      return;
    }

    if (inviteRequired && !inviteCode.trim()) {
      setErrorMsg("Kode undangan tim sales wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        ...(inviteCode.trim()
          ? {
              fetchOptions: {
                headers: {
                  "x-sales-invite-code": inviteCode.trim(),
                },
              },
            }
          : {}),
      });

      if (error) {
        setErrorMsg(mapAuthErrorToIndonesian(error, "register"));
        return;
      }

      setSuccessMsg(
        "Akun berhasil dibuat. Mengarahkan ke halaman status persetujuan Admin..."
      );
      router.replace("/menunggu-persetujuan");
      router.refresh();
    } catch {
      setErrorMsg(
        "Koneksi bermasalah saat mendaftar. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 lg:gap-2.5" noValidate>
        <div className="bento-field">
          <label className="bento-label" htmlFor="reg-nama">
            Nama Lengkap
          </label>
          <input
            className="bento-input"
            id="reg-nama"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Contoh: Rina Kusuma"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="reg-email">
            Email
          </label>
          <input
            className="bento-input"
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@perusahaan.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="bento-field">
          <div className="flex items-center justify-between gap-2">
            <label className="bento-label" htmlFor="reg-pw">
              Password
            </label>
            {password.length > 0 ? (
              <span
                className="text-xs font-semibold"
                style={{
                  color:
                    strength.score <= 1
                      ? "var(--vk-color-accent-text)"
                      : "var(--vk-color-primary-text)",
                }}
              >
                {strength.label}
              </span>
            ) : null}
          </div>
          <div className="bento-pw">
            <input
              className="bento-input"
              id="reg-pw"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="vk-btn vk-btn--icon"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Sembunyikan password" : "Tampilkan password"
              }
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </button>
          </div>
          {password.length > 0 ? (
            <div className="dp-pw-bars" aria-label="Indikator kekuatan password">
              {[1, 2, 3].map((step) => {
                const filled = strength.score >= step;
                const fillColor =
                  strength.score === 1
                    ? "var(--vk-color-accent)"
                    : "var(--vk-color-success)";
                return (
                  <span
                    key={step}
                    className="dp-pw-bar"
                    style={filled ? { backgroundColor: fillColor } : undefined}
                  />
                );
              })}
            </div>
          ) : (
            <span className="bento-hint">
              Gunakan kombinasi huruf dan angka minimal 8 karakter.
            </span>
          )}
        </div>

        <div className="bento-field">
          <label className="bento-label" htmlFor="reg-pw2">
            Konfirmasi Password
          </label>
          <div className="bento-pw">
            <input
              className="bento-input"
              id="reg-pw2"
              name="confirm_password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Ketik ulang password"
              value={confirmPassword}
              onChange={(e) => {
                const next = e.target.value;
                setConfirmPassword(next);
                if (next && next !== password) {
                  setConfirmError("Konfirmasi password tidak cocok.");
                } else {
                  setConfirmError(null);
                }
              }}
              required
            />
            <button
              type="button"
              className="vk-btn vk-btn--icon"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm
                  ? "Sembunyikan konfirmasi password"
                  : "Tampilkan konfirmasi password"
              }
              aria-pressed={showConfirm}
            >
              {showConfirm ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </button>
          </div>
          {confirmError ? (
            <span className="bento-err" data-state="error" role="alert">
              {confirmError}
            </span>
          ) : null}
        </div>

        {inviteRequired ? (
          <div className="bento-field">
            <label className="bento-label" htmlFor="reg-invite">
              Kode Undangan Tim Sales
            </label>
            <input
              className="bento-input"
              id="reg-invite"
              name="invite_code"
              type="text"
              autoComplete="one-time-code"
              placeholder="Masukkan kode undangan dari admin"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
          </div>
        ) : null}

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
            <span>Membuat akun sales dan menyiapkan sesi aktif...</span>
          </div>
        ) : null}

        {successMsg ? (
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
            <span>{successMsg}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block mt-1"
        >
          {loading ? "Memproses..." : "Buat Akun & Masuk"}
        </button>
      </form>

      <p
        className="bento-muted text-center"
        style={{ fontSize: "13px", marginTop: "2px" }}
      >
        Sudah memiliki akun?{" "}
        <Link
          href="/masuk"
          data-no-loader
          onClick={(e) => {
            if (onSwitchToLogin && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              onSwitchToLogin();
            }
          }}
          className="font-semibold underline-offset-4 hover:underline"
          style={{ color: "var(--vk-color-primary-text)" }}
        >
          Masuk di sini
        </Link>
      </p>
    </>
  );
}
