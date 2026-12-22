export function buildWhatsAppResetMessage(params: {
  recipientName: string;
  resetUrl: string;
}): string {
  const name = params.recipientName.trim() || "Rekan Sales";
  return [
    `Halo ${name},`,
    "",
    "Berikut tautan reset password akun 4Dimensi Properti Anda:",
    "",
    params.resetUrl.trim(),
    "",
    "Tautan ini berlaku selama 1 jam dan hanya dapat digunakan satu kali. Mohon segera buat password baru Anda.",
    "",
    "Terima kasih.",
  ].join("\n");
}

export function normalizeIndonesianWhatsAppNumber(
  phone: string | null | undefined
): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  if (!digits.startsWith("62")) {
    return null;
  }
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  return digits;
}
