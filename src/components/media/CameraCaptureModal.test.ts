import { describe, expect, it } from "vitest";
import { mapCameraErrorMessage } from "./CameraCaptureModal";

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
