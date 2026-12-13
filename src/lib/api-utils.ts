import { NextResponse } from "next/server";
import { z, type ZodError } from "zod";

const uuidSchema = z.string().uuid("Format ID tidak valid.");

export function validateUuid(id: string): string | null {
  const parsed = uuidSchema.safeParse(id);
  return parsed.success ? parsed.data : null;
}

export async function parseJsonBody(request: Request): Promise<
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse }
> {
  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Format data JSON tidak valid." },
        { status: 400 }
      ),
    };
  }
}

export function zodErrorResponse(error: ZodError, status = 400) {
  const firstMessage =
    error.issues[0]?.message ?? "Data yang dikirim tidak valid.";
  return NextResponse.json(
    {
      error: firstMessage,
      issues: error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    },
    { status }
  );
}

