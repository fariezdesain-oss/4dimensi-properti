import { describe, expect, it } from "vitest";
import {
  buildVisitorIdentity,
  getWibDateString,
  isLikelyBotUserAgent,
  isValidDateInput,
  maskClientIp,
  parseVisitorUserAgent,
  sanitizeDeviceId,
} from "./public-visits";

describe("getWibDateString & isValidDateInput", () => {
  it("mengonversi UTC ke tanggal WIB (+07:00) dengan tepat", () => {
    expect(getWibDateString(new Date("2026-12-23T16:59:59.000Z"))).toBe(
      "2026-12-23"
    );
    expect(getWibDateString(new Date("2026-12-23T17:00:00.000Z"))).toBe(
      "2026-12-24"
    );
  });

  it("memvalidasi format tanggal YYYY-MM-DD", () => {
    expect(isValidDateInput("2026-12-23")).toBe(true);
    expect(isValidDateInput("2026-02-30")).toBe(false);
    expect(isValidDateInput("23-12-2026")).toBe(false);
    expect(isValidDateInput(null)).toBe(false);
  });
});

describe("maskClientIp", () => {
  it("menyamarkan IPv4, IPv4-mapped IPv6, IPv6, dan nilai kosong", () => {
    expect(maskClientIp("103.47.123.45")).toBe("103.47.xxx.xxx");
    expect(maskClientIp("::ffff:192.168.1.9")).toBe("192.168.xxx.xxx");
    expect(maskClientIp("2001:db8:85a3::8a2e:370:7334")).toBe(
      "2001:db8::xxx"
    );
    expect(maskClientIp("unknown")).toBe("Tidak diketahui");
    expect(maskClientIp("")).toBe("Tidak diketahui");
  });
});

describe("parseVisitorUserAgent & isLikelyBotUserAgent", () => {
  it("mengenali perangkat HP Android Chrome", () => {
    const parsed = parseVisitorUserAgent(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
    );
    expect(parsed.deviceType).toBe("mobile");
    expect(parsed.osName).toBe("Android");
    expect(parsed.browserName).toBe("Chrome");
    expect(parsed.uaSignature).toBe("mobile|android|chrome");
  });

  it("mengenali perangkat PC Windows Edge", () => {
    const parsed = parseVisitorUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
    );
    expect(parsed.deviceType).toBe("desktop");
    expect(parsed.osName).toBe("Windows");
    expect(parsed.browserName).toBe("Edge");
  });

  it("memfilter bot preview WhatsApp dan crawler umum namun mengizinkan browser in-app WhatsApp", () => {
    expect(isLikelyBotUserAgent("WhatsApp/2.24.1 A")).toBe(true);
    expect(isLikelyBotUserAgent("facebookexternalhit/1.1")).toBe(true);
    expect(isLikelyBotUserAgent("Googlebot/2.1")).toBe(true);
    const waInApp =
      "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.25";
    expect(isLikelyBotUserAgent(waInApp)).toBe(false);
    expect(parseVisitorUserAgent(waInApp).browserName).toBe("WhatsApp");
    expect(
      isLikelyBotUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe(false);
  });
});

describe("buildVisitorIdentity & sanitizeDeviceId", () => {
  it("menjaga konsistensi visitorKey dari deviceId meski IP berubah", () => {
    const a = buildVisitorIdentity({
      clientIp: "103.47.10.1",
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Mobile Safari/537.36 Chrome/130.0.0.0",
      deviceId: "device-uuid-1234567890",
    });
    const b = buildVisitorIdentity({
      clientIp: "114.122.99.5",
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Mobile Safari/537.36 Chrome/130.0.0.0",
      deviceId: "device-uuid-1234567890",
    });
    expect(a.visitorKey).toBe(b.visitorKey);
    expect(a.ipHash).not.toBe(b.ipHash);
    expect(a.ipMasked).toBe("103.47.xxx.xxx");
    expect(b.ipMasked).toBe("114.122.xxx.xxx");
  });

  it("menolak deviceId pendek atau berkarakter tidak aman", () => {
    expect(sanitizeDeviceId("short")).toBeNull();
    expect(sanitizeDeviceId("bad chars !@#$%^&*()")).toBeNull();
    expect(sanitizeDeviceId("valid_device-id_12345678")).toBe(
      "valid_device-id_12345678"
    );
  });
});
