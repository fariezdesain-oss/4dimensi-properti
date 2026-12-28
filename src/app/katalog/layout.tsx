import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicPwaAddressBar } from "@/components/pwa/PublicPwaAddressBar";

export const metadata: Metadata = {
  title: "Katalog Properti | 4Dimensi Properti",
  description: "Daftar pilihan properti dan ketersediaan unit terbaru.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  openGraph: {
    title: "Katalog Properti | 4Dimensi Properti",
    description: "Daftar pilihan properti dan ketersediaan unit terbaru.",
    type: "website",
  },
};

export default function PublicCatalogLayout({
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
