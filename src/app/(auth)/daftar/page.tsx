"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthHeroCard } from "@/components/auth/AuthHeroCard";
import { RevealCard } from "@/components/motion";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { registerSchema } from "@/lib/validators";

export default function DaftarPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
      const confirmIssue = parsed.error.issues.find((i) =>
        i.path.includes("confirmPassword")
      );
      if (confirmIssue) {
        setConfirmError(confirmIssue.message);
      } else {
        setErrorMsg(
          parsed.error.issues[0]?.message ?? "Periksa kembali isian formulir."
        );
      }
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMsg(mapAuthErrorToIndonesian(error, "register"));
        return;
      }

      setSuccessMsg(
        "Akun berhasil dibuat. Mengarahkan ke Katalog Perumahan..."
      );
      router.replace("/");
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
    <main className="bento-auth">
      <div className="bento-auth-grid">
        <AuthHeroCard
          heading="Daftar Akun Sales Baru"
          description="Setiap sales memiliki akun sendiri agar riwayat input perumahan, konfirmasi unit terjual, dan jalur MCP pribadi tercatat jelas."
          highlights={[
            { label: "Katalog Tim", value: "Akses langsung seluruh perumahan" },
            { label: "Jalur MCP", value: "URL & API key pribadi per sales" },
          ]}
        />

        <RevealCard className="bento-tile" spotlight>
          <div>
            <h2 className="bento-tile-title" style={{ fontSize: "22px" }}>
              Lengkapi Data Sales
            </h2>
            <p className="bento-muted">
              Nama Anda akan tampil di riwayat pembaruan data dan notifikasi
              unit terjual.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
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
              <label className="bento-label" htmlFor="reg-pw">
                Password
              </label>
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
                    showPassword
                      ? "Sembunyikan password"
                      : "Tampilkan password"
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
              <span className="bento-hint">
                Gunakan kombinasi huruf dan angka minimal 8 karakter.
              </span>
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
              className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block"
            >
              {loading ? "Memproses..." : "Buat Akun Sales"}
            </button>
          </form>

          <div className="bento-row">
            <span className="bento-muted">Sudah memiliki akun?</span>
            <Link href="/masuk" className="vk-btn">
              Kembali ke Masuk
            </Link>
          </div>
        </RevealCard>
      </div>
    </main>
  );
}
