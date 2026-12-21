import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicPwaAddressBar } from "@/components/pwa/PublicPwaAddressBar";

export const metadata: Metadata = {
  title: "Brosur Perumahan | 4Dimensi Properti",
  description: "Brosur digital perumahan siap bagikan dan cetak.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  openGraph: {
    title: "Brosur Perumahan | 4Dimensi Properti",
    description: "Brosur digital perumahan siap bagikan dan cetak.",
    type: "website",
  },
};

export default function PublicBrochureLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <PublicPwaAddressBar />
      {children}
    </>
  );
}
