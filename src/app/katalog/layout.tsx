import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicPwaAddressBar } from "@/components/pwa/PublicPwaAddressBar";

export const metadata: Metadata = {
  title: "Katalog Perumahan | 4Dimensi Properti",
  description: "Daftar pilihan perumahan dan ketersediaan unit terbaru.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  openGraph: {
    title: "Katalog Perumahan | 4Dimensi Properti",
    description: "Daftar pilihan perumahan dan ketersediaan unit terbaru.",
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
