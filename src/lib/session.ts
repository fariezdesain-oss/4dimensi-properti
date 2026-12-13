import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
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

