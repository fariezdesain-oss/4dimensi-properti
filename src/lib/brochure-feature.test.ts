import { beforeEach, describe, expect, it, vi } from "vitest";
import { appSettings } from "@/db/schema";

const { mockSelect } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: mockSelect,
  },
}));

import {
  brochureFeaturePatchSchema,
  DEFAULT_BROCHURE_FEATURE_ENABLED,
  getUserBrochureFeatureKey,
  isUserBrochureFeatureEnabled,
  parseBrochureFeatureEnabled,
  serializeBrochureFeatureEnabled,
} from "./brochure-feature";

describe("brochure-feature deep module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("membentuk key app_settings unik per akun user", () => {
    expect(getUserBrochureFeatureKey("user-1")).toBe(
      "brochure_feature_enabled:user-1"
    );
    expect(getUserBrochureFeatureKey("sales-abc")).toBe(
      "brochure_feature_enabled:sales-abc"
    );
  });

  it("mem-parse nilai string tersimpan ke boolean dengan default aktif", () => {
    expect(DEFAULT_BROCHURE_FEATURE_ENABLED).toBe(true);
    expect(parseBrochureFeatureEnabled("false")).toBe(false);
    expect(parseBrochureFeatureEnabled("0")).toBe(false);
    expect(parseBrochureFeatureEnabled("FALSE")).toBe(false);
    expect(parseBrochureFeatureEnabled(" off ")).toBe(false);

    expect(parseBrochureFeatureEnabled("true")).toBe(true);
    expect(parseBrochureFeatureEnabled("1")).toBe(true);
    expect(parseBrochureFeatureEnabled("on")).toBe(true);
    expect(parseBrochureFeatureEnabled(null)).toBe(true);
    expect(parseBrochureFeatureEnabled(undefined)).toBe(true);
    expect(parseBrochureFeatureEnabled("")).toBe(true);
    expect(parseBrochureFeatureEnabled("random")).toBe(true);
  });

  it("men-serialisasi boolean ke 'true' atau 'false'", () => {
    expect(serializeBrochureFeatureEnabled(true)).toBe("true");
    expect(serializeBrochureFeatureEnabled(false)).toBe("false");
  });

  it("memvalidasi payload PATCH menggunakan Zod", () => {
    expect(brochureFeaturePatchSchema.safeParse({ enabled: true }).success).toBe(
      true
    );
    expect(
      brochureFeaturePatchSchema.safeParse({ enabled: false }).success
    ).toBe(true);
    expect(
      brochureFeaturePatchSchema.safeParse({ enabled: "true" }).success
    ).toBe(false);
    expect(brochureFeaturePatchSchema.safeParse({}).success).toBe(false);
  });

  it("membaca status fitur brosur per akun dari app_settings", async () => {
    mockSelect.mockImplementationOnce(() => ({
      from: (table: unknown) => {
        expect(table).toBe(appSettings);
        return {
          where: () => ({
            limit: async () => [{ value: "false" }],
          }),
        };
      },
    }));
    expect(await isUserBrochureFeatureEnabled("user-off")).toBe(false);

    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ value: "true" }],
        }),
      }),
    }));
    expect(await isUserBrochureFeatureEnabled("user-on")).toBe(true);

    mockSelect.mockImplementationOnce(() => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }));
    expect(await isUserBrochureFeatureEnabled("user-default")).toBe(true);

    expect(await isUserBrochureFeatureEnabled("   ")).toBe(true);
    expect(mockSelect).toHaveBeenCalledTimes(3);
  });
});

