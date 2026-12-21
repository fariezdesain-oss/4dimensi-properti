import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import {
  isSalesInviteCodeRequired,
  verifySalesInviteCode,
} from "@/lib/invite-code";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(request: Request) {
  const { pathname } = new URL(request.url);
  if (pathname.includes("/sign-up/") && isSalesInviteCodeRequired()) {
    const submittedCode = request.headers.get("x-sales-invite-code");
    if (!verifySalesInviteCode(submittedCode)) {
      return NextResponse.json(
        {
          code: "INVALID_INVITE_CODE",
          message: "Kode undangan tim sales tidak valid.",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "no-store, must-revalidate",
          },
        }
      );
    }
  }

  return handler.POST(request);
}
