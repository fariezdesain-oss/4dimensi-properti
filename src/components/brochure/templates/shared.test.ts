import { describe, expect, it } from "vitest";
import {
  DEFAULT_BROCHURE_LOGO_URL,
  resolveBrochureLogoUrl,
  withCorsCacheKey,
} from "./shared";

describe("resolveBrochureLogoUrl", () => {
  it("returns the official gold default logo when logoUrl is null, undefined, or blank", () => {
    expect(DEFAULT_BROCHURE_LOGO_URL).toBe("/icons/logo-mark.png");
    expect(resolveBrochureLogoUrl(null)).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl(undefined)).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl("")).toBe(DEFAULT_BROCHURE_LOGO_URL);
    expect(resolveBrochureLogoUrl("   ")).toBe(DEFAULT_BROCHURE_LOGO_URL);
  });

  it("returns the trimmed custom logo URL when provided", () => {
    expect(
      resolveBrochureLogoUrl(
        "  https://res.cloudinary.com/demo/image/upload/v1/logo.png  "
      )
    ).toBe("https://res.cloudinary.com/demo/image/upload/v1/logo.png");
  });
});

describe("withCorsCacheKey", () => {
  it("appends cors=1 to http and https image URLs to avoid non-CORS cache collisions", () => {
    expect(
      withCorsCacheKey(
        "https://res.cloudinary.com/demo/image/upload/v1/cover.webp"
      )
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/v1/cover.webp?cors=1"
    );

    expect(
      withCorsCacheKey("https://example.com/photo.jpg?w=800&q=80")
    ).toBe("https://example.com/photo.jpg?w=800&q=80&cors=1");

    expect(withCorsCacheKey("http://example.com/photo.png")).toBe(
      "http://example.com/photo.png?cors=1"
    );
  });

  it("leaves data, blob, and relative URLs untouched", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    expect(withCorsCacheKey(dataUrl)).toBe(dataUrl);
    expect(withCorsCacheKey("blob:https://app.local/123")).toBe(
      "blob:https://app.local/123"
    );
    expect(withCorsCacheKey("/images/cover.png")).toBe("/images/cover.png");
  });

  it("returns invalid URL strings safely unchanged", () => {
    expect(withCorsCacheKey("https://[invalid")).toBe("https://[invalid");
  });
});

