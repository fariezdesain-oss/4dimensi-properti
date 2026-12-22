export function isPasswordResetEmailConfigured(): boolean {
  const url = process.env.GOOGLE_APPS_SCRIPT_MAILER_URL?.trim() ?? "";
  const secret = process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET?.trim() ?? "";
  return Boolean(url && secret);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildPasswordResetEmailContent(params: {
  recipientName?: string | null;
  resetUrl: string;
  appName?: string;
}): { subject: string; textBody: string; htmlBody: string } {
  const appName = params.appName?.trim() || "4Dimensi Properti";
  const recipientName = params.recipientName?.trim() || "";
  const greetingText = recipientName ? `Halo ${recipientName},` : "Halo,";
  const subject = `Reset Password Akun ${appName}`;

  const safeAppName = escapeHtml(appName);
  const safeGreeting = escapeHtml(greetingText);
  const safeResetUrl = escapeHtml(params.resetUrl);

  const textBody = [
    greetingText,
    "",
    `Kami menerima permintaan untuk mengatur ulang password akun ${appName} Anda.`,
    "Klik atau salin tautan berikut ke browser untuk membuat password baru:",
    "",
    params.resetUrl,
    "",
    "Tautan ini hanya berlaku selama 1 jam dan hanya dapat digunakan satu kali.",
    "Jika Anda tidak merasa meminta reset password, abaikan email ini. Password lama Anda tetap aman.",
    "",
    `Salam,`,
    `Tim ${appName}`,
  ].join("\n");

  const htmlBody = `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background-color:#F5F2EC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1D2A24;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E2DDD3;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="background-color:#0F4C3A;padding:18px 24px;color:#FAF8F5;font-size:16px;font-weight:700;letter-spacing:-0.01em;">
          ${safeAppName}
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#1D2A24;">Reset Password Akun</h1>
          <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#33443C;">${safeGreeting}</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#33443C;">
            Kami menerima permintaan untuk mengatur ulang password akun ${safeAppName} Anda. Tekan tombol di bawah ini untuk membuat password baru.
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px;">
            <tr>
              <td style="border-radius:10px;background-color:#0F4C3A;">
                <a href="${safeResetUrl}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;">
                  Buat Password Baru
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#5A6B62;">
            Jika tombol di atas tidak berfungsi, salin dan buka tautan berikut di browser Anda:
          </p>
          <p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;color:#0F4C3A;">
            <a href="${safeResetUrl}" style="color:#0F4C3A;text-decoration:underline;">${safeResetUrl}</a>
          </p>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#5A6B62;">
            Tautan ini berlaku selama <strong>1 jam</strong> dan hanya dapat dipakai <strong>satu kali</strong>.
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#5A6B62;">
            Jika Anda tidak merasa meminta reset password, abaikan email ini. Password lama Anda tidak akan berubah.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;background-color:#FAF8F5;border-top:1px solid #EAE5DC;font-size:11px;color:#6C7A72;">
          Email otomatis dari ${safeAppName}. Mohon tidak membalas email ini.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, textBody, htmlBody };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName?: string | null;
  resetUrl: string;
}): Promise<void> {
  const mailerUrl = process.env.GOOGLE_APPS_SCRIPT_MAILER_URL?.trim() ?? "";
  const mailerSecret = process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET?.trim() ?? "";
  const fromName = process.env.MAILER_FROM_NAME?.trim() || "4Dimensi Properti";

  if (!mailerUrl || !mailerSecret) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        `[mailer] GOOGLE_APPS_SCRIPT_MAILER_URL atau GOOGLE_APPS_SCRIPT_MAILER_SECRET belum disetel. Tautan reset lokal untuk ${params.to}: ${params.resetUrl}`
      );
      return;
    }
    throw new Error(
      "Layanan email reset password (GOOGLE_APPS_SCRIPT_MAILER_URL / GOOGLE_APPS_SCRIPT_MAILER_SECRET) belum dikonfigurasi."
    );
  }

  if (!mailerUrl.startsWith("https://")) {
    throw new Error("GOOGLE_APPS_SCRIPT_MAILER_URL harus menggunakan protokol HTTPS.");
  }

  const { subject, textBody, htmlBody } = buildPasswordResetEmailContent({
    recipientName: params.recipientName,
    resetUrl: params.resetUrl,
    appName: fromName,
  });

  const response = await fetch(mailerUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      secret: mailerSecret,
      to: params.to,
      subject,
      htmlBody,
      textBody,
      fromName,
    }),
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });

  const rawText = await response.text();
  let payload: { ok?: boolean; error?: string } | null = null;
  try {
    payload = JSON.parse(rawText) as { ok?: boolean; error?: string };
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.ok !== true) {
    const detail = payload?.error?.trim();
    throw new Error(
      detail
        ? `Gagal mengirim email reset password melalui Google Apps Script: ${detail}`
        : `Gagal mengirim email reset password melalui Google Apps Script (HTTP ${response.status}).`
    );
  }
}
