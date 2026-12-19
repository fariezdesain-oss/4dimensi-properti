import { describe, expect, it } from "vitest";
import { withCorsCacheKey } from "./shared";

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

