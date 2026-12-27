import { getActiveMcpConnectionForUser } from "@/lib/mcp-connection-server";
import { requireSession } from "@/lib/session";
import { PengaturanMcpClient } from "./PengaturanMcpClient";

export default async function PengaturanMcpPage() {
  const session = await requireSession();
  let initialLoaded = false;
  let initialConnection = null;
  try {
    initialConnection = await getActiveMcpConnectionForUser(session.user.id);
    initialLoaded = true;
  } catch {
    // Fall back to client loading state if initial DB lookup fails
  }

  return (
    <PengaturanMcpClient
      initialLoaded={initialLoaded}
      initialConnection={initialConnection}
    />
  );
}
