import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion";
import { SerwistClientProvider } from "@/components/pwa/SerwistClientProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["500", "600", "700"],
});

function resolveMetadataBase(): URL {
  const rawUrl =
    process.env.BETTER_AUTH_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (rawUrl) {
    try {
      return new URL(rawUrl);
    } catch {
      // Fallback ke localhost bila env belum valid
    }
  }
  return new URL("http://localhost:3000");
}

export const viewport: Viewport = {
  themeColor: "#0F294A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "Data Properti | Katalog Perumahan Tim Sales",
  description:
    "Aplikasi PWA database perumahan untuk tim sales properti dengan jalur MCP read-only untuk agent AI.",
  manifest: "/manifest.json",
  applicationName: "Data Properti",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Data Properti",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    title: "Data Properti | Katalog Perumahan Tim Sales",
    description:
      "Aplikasi PWA database perumahan untuk tim sales properti dengan jalur MCP read-only untuk agent AI.",
    siteName: "Data Properti",
    locale: "id_ID",
    type: "website",
    images: [
      {
        url: "/icons/icon-512.png",
        width: 512,
        height: 512,
        alt: "Logo Bento Roof Data Properti",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetBrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <SerwistClientProvider>
          <MotionProvider>{children}</MotionProvider>
        </SerwistClientProvider>
      </body>
    </html>
  );
}
