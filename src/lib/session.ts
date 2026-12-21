import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  isAdminUser,
  resolveEffectiveApprovalStatus,
} from "@/lib/admin-auth";
import { auth } from "@/lib/auth";

export type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

export async function getServerSession(): Promise<AuthSession> {
  try {
    return await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    return null;
  }
}

export async function requireSession() {
  const session = await getServerSession();
  if (!session) {
    redirect("/masuk");
  }
  const approvalStatus = resolveEffectiveApprovalStatus(session.user);
  if (approvalStatus !== "approved") {
    redirect("/menunggu-persetujuan");
  }
  return session;
}

export async function requireApiSession(requestHeaders?: Headers) {
  try {
    const hdrs = requestHeaders ?? (await headers());
    const session = await auth.api.getSession({
      headers: hdrs,
    });
    if (!session) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
          { status: 401 }
        ),
      };
    }
    const approvalStatus = resolveEffectiveApprovalStatus(session.user);
    if (approvalStatus !== "approved") {
      return {
        session: null,
        errorResponse: NextResponse.json(
          {
            error:
              "Akun Anda belum disetujui atau sedang dinonaktifkan oleh Admin.",
            code: "ACCOUNT_NOT_APPROVED",
            approvalStatus,
          },
          { status: 403 }
        ),
      };
    }
    return { session, errorResponse: null };
  } catch {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Gagal memverifikasi sesi. Silakan masuk kembali." },
        { status: 401 }
      ),
    };
  }
}

export async function requireAdminApiSession(requestHeaders?: Headers) {
  const result = await requireApiSession(requestHeaders);
  if (!result.session) {
    return result;
  }
  if (!isAdminUser(result.session.user)) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Akses ditolak. Hanya Admin yang dapat melakukan tindakan ini." },
        { status: 403 }
      ),
    };
  }
  return result;
}
