import { describe, expect, it } from "vitest";
import { mapAuthErrorToIndonesian } from "./auth-errors";

describe("mapAuthErrorToIndonesian", () => {
  it("menerjemahkan galat kredensial masuk ke bahasa Indonesia", () => {
    expect(
      mapAuthErrorToIndonesian(
        { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" },
        "login"
      )
    ).toBe(
      "Email atau password tidak sesuai. Periksa kembali lalu coba masuk lagi."
    );
  });

  it("menerjemahkan galat email sudah terdaftar ke bahasa Indonesia", () => {
    expect(
      mapAuthErrorToIndonesian(
        { code: "USER_ALREADY_EXISTS", message: "User already exists" },
        "register"
      )
    ).toBe(
      "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain."
    );
  });
});

