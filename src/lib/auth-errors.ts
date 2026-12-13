export function mapAuthErrorToIndonesian(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  context: "login" | "register"
): string {
  const code = error?.code?.toUpperCase() ?? "";
  const msg = (error?.message ?? "").toLowerCase();

  if (
    code.includes("INVALID_EMAIL_OR_PASSWORD") ||
    code.includes("INVALID_PASSWORD") ||
    msg.includes("invalid email or password") ||
    msg.includes("invalid password")
  ) {
    return "Email atau password tidak sesuai. Periksa kembali lalu coba masuk lagi.";
  }

  if (
    code.includes("USER_ALREADY_EXISTS") ||
    msg.includes("already exists") ||
    msg.includes("user already")
  ) {
    return "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.";
  }

  if (code.includes("INVALID_EMAIL") || msg.includes("invalid email")) {
    return "Format email tidak valid.";
  }

  if (
    code.includes("PASSWORD_TOO_SHORT") ||
    msg.includes("password") && msg.includes("short")
  ) {
    return "Password minimal 8 karakter.";
  }

  if (error?.status === 429) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }

  return context === "login"
    ? "Gagal masuk ke akun. Periksa koneksi internet dan coba lagi."
    : "Gagal membuat akun sales. Periksa koneksi internet dan coba lagi.";
}

