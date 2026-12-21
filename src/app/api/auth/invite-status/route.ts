import { NextResponse } from "next/server";
import { isSalesInviteCodeRequired } from "@/lib/invite-code";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { required: isSalesInviteCodeRequired() },
    {
      headers: {
        "Cache-Control": "no-store, must-revalidate",
      },
    }
  );
}
