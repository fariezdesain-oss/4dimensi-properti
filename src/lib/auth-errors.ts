export function mapAuthErrorToIndonesian(
  error: { code?: string; message?: string; status?: number } | null | undefined,
  context: "login" | "register" | "forgot" | "reset"
): string {
  const code = error?.code?.toUpperCase() ?? "";
  const msg = (error?.message ?? "").toLowerCase();

  if (
    code.includes("INVALID_TOKEN") ||
    code.includes("TOKEN_EXPIRED") ||
    msg.includes("invalid token") ||
    msg.includes("expired")
  ) {
    return "Tautan reset password tidak valid atau sudah kedaluwarsa. Silakan minta tautan baru.";
  }

  if (code.includes("RESET_PASSWORD_DISABLED")) {
    return "Fitur reset password belum aktif di server. Hubungi Admin tim Anda.";
  }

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
    code.includes("INVALID_INVITE_CODE") ||
    msg.includes("kode undangan")
  ) {
    return "Kode undangan tim sales tidak valid. Hubungi admin tim Anda.";
  }

  if (
    code.includes("PASSWORD_TOO_SHORT") ||
    (msg.includes("password") && msg.includes("short"))
  ) {
    return "Password minimal 8 karakter.";
  }

  if (
    code.includes("PASSWORD_TOO_LONG") ||
    (msg.includes("password") && msg.includes("long"))
  ) {
    return "Password maksimal 128 karakter.";
  }

  if (
    code.includes("INVALID_ORIGIN") ||
    msg.includes("invalid origin")
  ) {
    return "Alamat akses (origin) tidak dikenali server autentikasi. Buka aplikasi lewat alamat utama atau muat ulang halaman.";
  }

  if (error?.status === 429) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }

  if (typeof error?.status === "number" && error.status >= 500) {
    return "Terjadi kendala pada server autentikasi. Coba lagi sebentar atau periksa log server.";
  }

  if (context === "forgot") {
    return "Gagal mengirim permintaan reset password. Periksa koneksi internet dan coba lagi.";
  }

  if (context === "reset") {
    return "Gagal menyimpan password baru. Pastikan tautan masih berlaku lalu coba lagi.";
  }

  return context === "login"
    ? "Gagal masuk ke akun. Periksa koneksi internet dan coba lagi."
    : "Gagal membuat akun sales. Periksa koneksi internet dan coba lagi.";
}

