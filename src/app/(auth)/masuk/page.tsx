"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthHeroCard } from "@/components/auth/AuthHeroCard";
import { RevealCard } from "@/components/motion";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { loginSchema } from "@/lib/validators";

export default function MasukPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ??
          "Periksa kembali email dan password Anda."
      );
      return;
    }

    setLoading(true);
    try {
      const { error } = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMsg(mapAuthErrorToIndonesian(error, "login"));
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrorMsg(
        "Koneksi bermasalah saat mencoba masuk. Input Anda tetap aman, silakan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="bento-auth">
      <div className="bento-auth-grid">
        <AuthHeroCard
          heading="Masuk ke Katalog Perumahan Tim"
          description="Satu sumber data stok unit, harga, dan foto untuk seluruh tim sales serta jalur MCP pribadi masing-masing agent AI."
          highlights={[
            { label: "Akses Data", value: "Semua sales berbagi 1 katalog" },
            { label: "Koneksi AI", value: "Jalur MCP read-only per sales" },
          ]}
        />

        <RevealCard className="bento-tile" spotlight>
          <div>
            <h2 className="bento-tile-title" style={{ fontSize: "22px" }}>
              Masuk Akun Sales
            </h2>
            <p className="bento-muted">
              Gunakan email dan password terdaftar untuk mencatat input dan
              konfirmasi unit terjual.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="bento-field">
              <label className="bento-label" htmlFor="login-email">
                Email
              </label>
              <input
                className="bento-input"
                id="login-email"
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
              <label className="bento-label" htmlFor="login-password">
                Password
              </label>
              <div className="bento-pw">
                <input
                  className="bento-input"
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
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
                <span>Memverifikasi sesi sales dengan server autentikasi...</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block"
            >
              {loading ? "Memproses..." : "Masuk ke Perumahan"}
            </button>
          </form>

          <div className="bento-row" style={{ marginTop: "4px" }}>
            <span className="bento-muted">Belum punya akun sales?</span>
            <Link href="/daftar" className="vk-btn">
              Daftar Akun Baru
            </Link>
          </div>
        </RevealCard>
      </div>
    </main>
  );
}
