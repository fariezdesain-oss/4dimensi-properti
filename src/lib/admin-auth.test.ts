import { afterEach, describe, expect, it } from "vitest";
import {
  isAdminEmail,
  isAdminUser,
  PRIMARY_ADMIN_EMAIL,
  resolveEffectiveApprovalStatus,
} from "./admin-auth";

describe("admin-auth", () => {
  const originalAdmins = process.env.ADMIN_EMAILS;

  afterEach(() => {
    if (originalAdmins === undefined) {
      delete process.env.ADMIN_EMAILS;
    } else {
      process.env.ADMIN_EMAILS = originalAdmins;
    }
  });

  it("selalu mengenali 4dimensia@gmail.com sebagai admin utama dan selalu approved", () => {
    expect(PRIMARY_ADMIN_EMAIL).toBe("4dimensia@gmail.com");
    expect(isAdminEmail("4dimensia@gmail.com")).toBe(true);
    expect(isAdminEmail("  4DIMENSIA@GMAIL.COM  ")).toBe(true);
    expect(
      isAdminUser({ email: "4dimensia@gmail.com", role: "sales" })
    ).toBe(true);
    expect(
      resolveEffectiveApprovalStatus({
        email: "4dimensia@gmail.com",
        approvalStatus: "disabled",
      })
    ).toBe("approved");
  });

  it("mendukung email admin tambahan melalui ADMIN_EMAILS", () => {
    process.env.ADMIN_EMAILS = "owner@tim.id, co-admin@tim.id";
    expect(isAdminEmail("owner@tim.id")).toBe(true);
    expect(isAdminEmail("co-admin@tim.id")).toBe(true);
    expect(isAdminEmail("sales@tim.id")).toBe(false);
  });

  it("mengembalikan status efektif yang akurat untuk akun non-admin", () => {
    expect(
      resolveEffectiveApprovalStatus({
        email: "sales@tim.id",
        approvalStatus: "pending",
      })
    ).toBe("pending");
    expect(
      resolveEffectiveApprovalStatus({
        email: "sales@tim.id",
        approvalStatus: "rejected",
      })
    ).toBe("rejected");
    expect(
      resolveEffectiveApprovalStatus({
        email: "sales@tim.id",
        approvalStatus: "disabled",
      })
    ).toBe("disabled");
    expect(
      resolveEffectiveApprovalStatus({
        email: "sales@tim.id",
        approvalStatus: "approved",
      })
    ).toBe("approved");
    expect(
      resolveEffectiveApprovalStatus({
        email: "sales@tim.id",
        approvalStatus: null,
      })
    ).toBe("approved");
  });
});
