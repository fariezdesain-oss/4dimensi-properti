"use client";

import { usePathname } from "next/navigation";
import { SerwistProvider } from "@serwist/turbopack/react";
import type { ReactNode } from "react";
import { isPublicSharePath } from "@/lib/public-paths";

export function SerwistClientProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (isPublicSharePath(pathname)) {
    return <>{children}</>;
  }

  return (
    <SerwistProvider
      swUrl="/serwist/sw.js"
      options={{ scope: "/" }}
      cacheOnNavigation={false}
      disable={process.env.NODE_ENV !== "production"}
    >
      {children}
    </SerwistProvider>
  );
}
