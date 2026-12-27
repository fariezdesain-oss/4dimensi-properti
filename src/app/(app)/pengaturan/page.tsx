import { getActiveMcpConnectionForUser } from "@/lib/mcp-connection-server";
import { requireSession } from "@/lib/session";
import { PengaturanClient } from "./PengaturanClient";

export default async function PengaturanPage() {
  const session = await requireSession();
  let initialMcpLoaded = false;
  let initialMcpSlug: string | null = null;
  try {
    const active = await getActiveMcpConnectionForUser(session.user.id);
    initialMcpLoaded = true;
    initialMcpSlug = active?.slug ?? null;
  } catch {
    // Fall back to client loading state if initial DB lookup fails
  }

  return (
    <PengaturanClient
      initialMcpLoaded={initialMcpLoaded}
      initialMcpSlug={initialMcpSlug}
    />
  );
}
