import type { Metadata, Viewport } from "next";
import {
  Fraunces,
  IBM_Plex_Mono,
  Montserrat,
  PT_Serif,
  Plus_Jakarta_Sans,
  Poppins,
  Source_Sans_3,
} from "next/font/google";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion";
import { SerwistClientProvider } from "@/components/pwa/SerwistClientProvider";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const poppins = Poppins({
  subsets: ["latin"],
  variable: "--font-poppins",
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const sourceSans3 = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

const ptSerif = PT_Serif({
  subsets: ["latin"],
  variable: "--font-pt-serif",
  weight: ["400", "700"],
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF8F5" },
    { media: "(prefers-color-scheme: dark)", color: "#11100E" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "4Dimensi Properti | Katalog Perumahan Tim Sales",
  description:
    "Aplikasi PWA database perumahan untuk tim sales properti dengan jalur MCP read-only untuk agent AI.",
  manifest: "/manifest.json",
  applicationName: "4Dimensi Properti",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "4Dimensi Properti",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    title: "4Dimensi Properti | Katalog Perumahan Tim Sales",
    description:
      "Aplikasi PWA database perumahan untuk tim sales properti dengan jalur MCP read-only untuk agent AI.",
    siteName: "4Dimensi Properti",
    locale: "id_ID",
    type: "website",
    images: [
      {
        url: "/icons/icon-512.png",
        width: 512,
        height: 512,
        alt: "Logo 4Dimensi Properti",
      },
    ],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('dp-theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${fraunces.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable} ${montserrat.variable} ${poppins.variable} ${sourceSans3.variable} ${ptSerif.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full">
        <SerwistClientProvider>
          <MotionProvider>{children}</MotionProvider>
        </SerwistClientProvider>
      </body>
    </html>
  );
}
