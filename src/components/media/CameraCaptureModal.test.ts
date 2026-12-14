import { describe, expect, it } from "vitest";
import {
  buildHighQualityVideoConstraints,
  formatResolutionLabel,
  mapCameraErrorMessage,
} from "./CameraCaptureModal";

function makeNamedError(name: string): Error {
  const err = new Error(name);
  err.name = name;
  return err;
}

describe("mapCameraErrorMessage", () => {
  it("memetakan NotAllowedError dan PermissionDeniedError ke pesan izin kamera", () => {
    const msg1 = mapCameraErrorMessage(makeNamedError("NotAllowedError"));
    const msg2 = mapCameraErrorMessage(makeNamedError("PermissionDeniedError"));

    expect(msg1).toContain("Izin kamera ditolak");
    expect(msg2).toBe(msg1);
    expect(msg1).not.toContain("—");
  });

  it("memetakan NotFoundError saat perangkat tidak memiliki kamera", () => {
    const msg = mapCameraErrorMessage(makeNamedError("NotFoundError"));

    expect(msg).toContain("Kamera tidak ditemukan");
    expect(msg).not.toContain("—");
  });

  it("memetakan NotReadableError saat kamera dipakai aplikasi lain", () => {
    const msg = mapCameraErrorMessage(makeNamedError("NotReadableError"));

    expect(msg).toContain("aplikasi lain");
    expect(msg).not.toContain("—");
  });

  it("memetakan SecurityError dan konteks tidak aman ke pesan HTTPS", () => {
    const securityErrMsg = mapCameraErrorMessage(makeNamedError("SecurityError"));
    const insecureMsg = mapCameraErrorMessage(new Error("Unsupported"), false);

    expect(securityErrMsg).toContain("HTTPS");
    expect(insecureMsg).toContain("HTTPS");
    expect(insecureMsg).not.toContain("—");
  });

  it("mengembalikan pesan fallback yang jelas untuk error tak dikenal", () => {
    const msg = mapCameraErrorMessage({ message: "unknown" });

    expect(msg).toContain("tombol di bawah");
    expect(msg).not.toContain("—");
  });
});

describe("buildHighQualityVideoConstraints & formatResolutionLabel", () => {
  it("meminta resolusi ideal sensor tertinggi perangkat sesuai facingMode", () => {
    expect(buildHighQualityVideoConstraints("environment")).toEqual({
      facingMode: { ideal: "environment" },
      width: { ideal: 4096 },
      height: { ideal: 3072 },
    });
    expect(buildHighQualityVideoConstraints("user")).toEqual({
      facingMode: { ideal: "user" },
      width: { ideal: 4096 },
      height: { ideal: 3072 },
    });
  });

  it("memformat label resolusi dengan aman untuk nilai valid maupun tidak valid", () => {
    expect(formatResolutionLabel(3840, 2160)).toBe("3840x2160 px");
    expect(formatResolutionLabel(1280.4, 720.2)).toBe("1280x720 px");
    expect(formatResolutionLabel(0, 720)).toBe("");
    expect(formatResolutionLabel(-1, 1080)).toBe("");
  });
});
