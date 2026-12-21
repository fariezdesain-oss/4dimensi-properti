import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicPwaAddressBar } from "@/components/pwa/PublicPwaAddressBar";

export const metadata: Metadata = {
  title: "Detail Perumahan | 4Dimensi Properti",
  description: "Informasi spesifikasi, harga, dan ketersediaan unit perumahan.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  openGraph: {
    title: "Detail Perumahan | 4Dimensi Properti",
    description: "Informasi spesifikasi, harga, dan ketersediaan unit perumahan.",
    type: "website",
  },
};

export default function PublicProjectLayout({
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
