"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { mapAuthErrorToIndonesian } from "@/lib/auth-errors";
import { loginSchema } from "@/lib/validators";

export function LoginForm({
  onSwitchToRegister,
}: {
  onSwitchToRegister?: () => void;
}) {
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
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 lg:gap-3" noValidate>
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
          <div className="flex items-center justify-between gap-2">
            <label className="bento-label" htmlFor="login-password">
              Password
            </label>
            <Link
              href="/lupa-password"
              className="text-xs font-semibold underline-offset-4 hover:underline py-1"
              style={{ color: "var(--vk-color-primary-text)" }}
            >
              Lupa password?
            </Link>
          </div>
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
          className="vk-btn vk-btn--primary vk-btn--lg vk-btn--block mt-1"
        >
          {loading ? "Memproses..." : "Masuk ke Katalog"}
        </button>
      </form>

      <p
        className="bento-muted text-center"
        style={{ fontSize: "13px", marginTop: "2px" }}
      >
        Baru bergabung di tim sales?{" "}
        <Link
          href="/daftar"
          data-no-loader
          onClick={(e) => {
            if (onSwitchToRegister && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              onSwitchToRegister();
            }
          }}
          className="font-semibold underline-offset-4 hover:underline"
          style={{ color: "var(--vk-color-primary-text)" }}
        >
          Daftar akun baru
        </Link>
      </p>
    </>
  );
}
