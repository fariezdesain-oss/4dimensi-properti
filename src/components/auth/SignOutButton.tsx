"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { detachCurrentDevicePushSubscription } from "@/lib/push-client";
import { clearAppRuntimeCaches } from "@/lib/pwa-cache";

export function SignOutButton({
  className = "vk-btn vk-btn--danger vk-btn--lg vk-btn--block",
  label = "Keluar dari Akun",
}: {
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      await detachCurrentDevicePushSubscription();
      await clearAppRuntimeCaches();
      await authClient.signOut();
      router.replace("/masuk");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className={className}
    >
      <LogOut aria-hidden="true" />
      <span>{loading ? "Mengakhiri sesi..." : label}</span>
    </button>
  );
}

