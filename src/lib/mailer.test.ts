import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildPasswordResetEmailContent,
  escapeHtml,
  isPasswordResetEmailConfigured,
  sendPasswordResetEmail,
} from "./mailer";

describe("mailer (Google Apps Script Web App)", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    delete process.env.GOOGLE_APPS_SCRIPT_MAILER_URL;
    delete process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET;
    delete process.env.MAILER_FROM_NAME;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("escapeHtml mengamankan karakter HTML berbahaya", () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;"
    );
  });

  it("buildPasswordResetEmailContent menyertakan URL dan melakukan escape nama penerima", () => {
    const content = buildPasswordResetEmailContent({
      recipientName: `<img src=x onerror=alert(1)>`,
      resetUrl: "https://contoh.vercel.app/reset-password?token=abc&v=1",
    });

    expect(content.subject).toBe("Reset Password Akun 4Dimensi Properti");
    expect(content.textBody).toContain(
      "https://contoh.vercel.app/reset-password?token=abc&v=1"
    );
    expect(content.htmlBody).toContain(
      "&lt;img src=x onerror=alert(1)&gt;"
    );
    expect(content.htmlBody).not.toContain("<img src=x onerror=alert(1)>");
    expect(content.htmlBody).toContain(
      "https://contoh.vercel.app/reset-password?token=abc&amp;v=1"
    );
    expect(content.textBody).not.toContain("—");
    expect(content.htmlBody).not.toContain("—");
  });

  it("isPasswordResetEmailConfigured mengembalikan true hanya jika URL dan secret terisi", () => {
    expect(isPasswordResetEmailConfigured()).toBe(false);
    process.env.GOOGLE_APPS_SCRIPT_MAILER_URL =
      "https://script.google.com/macros/s/abc/exec";
    expect(isPasswordResetEmailConfigured()).toBe(false);
    process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET = "rahasia-panjang-32-karakter";
    expect(isPasswordResetEmailConfigured()).toBe(true);
  });

  it("sendPasswordResetEmail mencatat warning di non-production jika env belum disetel", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      sendPasswordResetEmail({
        to: "sales@contoh.id",
        recipientName: "Budi",
        resetUrl: "http://localhost:3000/reset-password?token=dev-token",
      })
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledOnce();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sendPasswordResetEmail melempar error di production jika env belum disetel", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    await expect(
      sendPasswordResetEmail({
        to: "sales@contoh.id",
        recipientName: "Budi",
        resetUrl: "https://app.contoh.id/reset-password?token=prod-token",
      })
    ).rejects.toThrow("belum dikonfigurasi");
  });

  it("sendPasswordResetEmail mengirim POST JSON ke Google Apps Script saat dikonfigurasi", async () => {
    process.env.GOOGLE_APPS_SCRIPT_MAILER_URL =
      "https://script.google.com/macros/s/abc/exec";
    process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET = "secret-rahasia";
    process.env.MAILER_FROM_NAME = "Tim 4Dimensi";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await sendPasswordResetEmail({
      to: "sales@contoh.id",
      recipientName: "Sari",
      resetUrl: "https://app.contoh.id/reset-password?token=tok123",
    });

    expect(fetchSpy).toHaveBeenCalledOnce();
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://script.google.com/macros/s/abc/exec");
    expect(init?.method).toBe("POST");
    const sentBody = JSON.parse(String(init?.body)) as Record<string, string>;
    expect(sentBody.secret).toBe("secret-rahasia");
    expect(sentBody.to).toBe("sales@contoh.id");
    expect(sentBody.fromName).toBe("Tim 4Dimensi");
    expect(sentBody.textBody).toContain("tok123");
  });

  it("sendPasswordResetEmail melempar error tanpa membocorkan secret bila respons gagal", async () => {
    process.env.GOOGLE_APPS_SCRIPT_MAILER_URL =
      "https://script.google.com/macros/s/abc/exec";
    process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET = "super-secret-value";

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      sendPasswordResetEmail({
        to: "sales@contoh.id",
        resetUrl: "https://app.contoh.id/reset-password?token=tok123",
      })
    ).rejects.toThrow("Unauthorized");
  });

  it("sendPasswordResetEmail menolak URL non-HTTPS", async () => {
    process.env.GOOGLE_APPS_SCRIPT_MAILER_URL = "http://insecure.example/exec";
    process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET = "secret-rahasia";

    await expect(
      sendPasswordResetEmail({
        to: "sales@contoh.id",
        resetUrl: "https://app.contoh.id/reset-password?token=tok123",
      })
    ).rejects.toThrow("HTTPS");
  });
});
