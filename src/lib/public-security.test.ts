import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import {
  isSalesInviteCodeRequired,
  verifySalesInviteCode,
} from "@/lib/invite-code";
import {
  checkPublicRateLimit,
  clearPublicRateLimitStoreForTests,
  isCrossSitePostBlocked,
} from "@/lib/public-rate-limit";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

describe("sanitizeExternalHttpUrl", () => {
  it("mengizinkan protokol http dan https yang valid", () => {
    expect(sanitizeExternalHttpUrl("https://maps.app.goo.gl/abc123")).toBe(
      "https://maps.app.goo.gl/abc123"
    );
    expect(sanitizeExternalHttpUrl("  http://example.com/lokasi  ")).toBe(
      "http://example.com/lokasi"
    );
  });

  it("menolak skema berbahaya dan input tidak valid", () => {
    expect(sanitizeExternalHttpUrl("javascript:alert(1)")).toBeNull();
    expect(
      sanitizeExternalHttpUrl("data:text/html,<script>alert(1)</script>")
    ).toBeNull();
    expect(sanitizeExternalHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(sanitizeExternalHttpUrl("not-a-url")).toBeNull();
    expect(sanitizeExternalHttpUrl("   ")).toBeNull();
    expect(sanitizeExternalHttpUrl(null)).toBeNull();
  });
});

describe("checkPublicRateLimit & isCrossSitePostBlocked", () => {
  afterEach(() => {
    clearPublicRateLimitStoreForTests();
  });

  it("mengizinkan sampai batas limit lalu mengembalikan 429-eligible dengan retryAfterSec", () => {
    const req = new Request("https://app.test/api/public/catalog/123", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    const opts = { bucket: "test_bucket", limit: 2, windowMs: 60_000 };

    expect(checkPublicRateLimit(req, opts, 1_000).allowed).toBe(true);
    expect(checkPublicRateLimit(req, opts, 2_000).allowed).toBe(true);

    const blocked = checkPublicRateLimit(req, opts, 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Setelah jendela waktu berlalu, kembali diizinkan
    expect(checkPublicRateLimit(req, opts, 62_000).allowed).toBe(true);
  });

  it("memblokir POST dengan sec-fetch-site cross-site dan mengizinkan same-origin / kosong", () => {
    expect(
      isCrossSitePostBlocked(
        new Request("https://app.test/api/public/x", {
          method: "POST",
          headers: { "sec-fetch-site": "cross-site" },
        })
      )
    ).toBe(true);
    expect(
      isCrossSitePostBlocked(
        new Request("https://app.test/api/public/x", {
          method: "POST",
          headers: { "sec-fetch-site": "same-origin" },
        })
      )
    ).toBe(false);
    expect(
      isCrossSitePostBlocked(
        new Request("https://app.test/api/public/x", { method: "POST" })
      )
    ).toBe(false);
  });
});

describe("verifySalesInviteCode", () => {
  const originalCode = process.env.SALES_INVITE_CODE;

  afterEach(() => {
    if (originalCode === undefined) {
      delete process.env.SALES_INVITE_CODE;
    } else {
      process.env.SALES_INVITE_CODE = originalCode;
    }
  });

  it("tidak mewajibkan kode saat SALES_INVITE_CODE kosong", () => {
    delete process.env.SALES_INVITE_CODE;
    expect(isSalesInviteCodeRequired()).toBe(false);
    expect(verifySalesInviteCode(null)).toBe(true);
  });

  it("memverifikasi kode secara ketat saat SALES_INVITE_CODE disetel", () => {
    process.env.SALES_INVITE_CODE = "TIM-4D-RAHASIA";
    expect(isSalesInviteCodeRequired()).toBe(true);
    expect(verifySalesInviteCode("TIM-4D-RAHASIA")).toBe(true);
    expect(verifySalesInviteCode("  TIM-4D-RAHASIA  ")).toBe(true);
    expect(verifySalesInviteCode("SALAH")).toBe(false);
    expect(verifySalesInviteCode("")).toBe(false);
    expect(verifySalesInviteCode(undefined)).toBe(false);
  });
});

describe("proxy.ts isolasi publik & security headers", () => {
  it("menghapus cookie & authorization pada /api/public/* dan memasang header keamanan ketat", () => {
    const req = new NextRequest(
      "https://app.test/api/public/catalog/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      {
        headers: {
          cookie: "better-auth.session_token=secret-token",
          authorization: "Bearer secret-bearer",
        },
      }
    );

    const res = proxy(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    // Verifikasi NextResponse.next() menimpa header request tanpa cookie & authorization
    const overrideCookie = res.headers.get("x-middleware-request-cookie");
    const overrideAuth = res.headers.get("x-middleware-request-authorization");
    expect(overrideCookie).toBeNull();
    expect(overrideAuth).toBeNull();
    const overrideHeaders = res.headers.get("x-middleware-override-headers") ?? "";
    expect(overrideHeaders.toLowerCase()).not.toContain("cookie");
    expect(overrideHeaders.toLowerCase()).not.toContain("authorization");
  });

  it("memasang no-referrer, noindex, dan menonaktifkan kamera pada halaman publik", () => {
    for (const path of [
      "/katalog/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "/publik/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "/brosur/cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    ]) {
      const req = new NextRequest(`https://app.test${path}`);
      const res = proxy(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
      expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
      expect(res.headers.get("Cache-Control")).toContain("no-store");
    }
  });

  it("mengarahkan route internal tanpa session cookie ke /masuk dengan security headers", () => {
    const req = new NextRequest("https://app.test/perumahan/baru");
    const res = proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.test/masuk");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Permissions-Policy")).toContain("camera=(self)");
  });
});
