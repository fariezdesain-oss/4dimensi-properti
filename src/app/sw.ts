import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import {
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from "serwist";
import { defaultCache } from "@serwist/turbopack/worker";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

interface SwGlobalScope {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
}

const swGlobal = globalThis as unknown as SwGlobalScope;

const catalogRuntimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ request }) => request.method !== "GET",
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url: { pathname } }) =>
      pathname.startsWith("/api/auth/") ||
      pathname.startsWith("/api/mcp") ||
      pathname.startsWith("/api/upload-sign") ||
      pathname.startsWith("/api/notifications") ||
      pathname.startsWith("/api/settings") ||
      pathname.startsWith("/api/export/") ||
      pathname.startsWith("/api/push/") ||
      pathname.startsWith("/api/public/") ||
      pathname === "/api/projects/my-layouts" ||
      /^\/api\/projects\/[^/]+\/(brochure|public-share|unit-assets|units\/batch)(?:\/|$)/.test(
        pathname
      ),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url: { pathname } }) =>
      pathname.startsWith("/pengaturan/mcp") ||
      pathname.startsWith("/masuk") ||
      pathname.startsWith("/daftar") ||
      pathname.startsWith("/brosur/") ||
      pathname.startsWith("/publik/") ||
      pathname.startsWith("/serwist/"),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ request, sameOrigin, url: { pathname } }) =>
      request.method === "GET" &&
      sameOrigin &&
      (pathname.startsWith("/api/projects") ||
        pathname.startsWith("/api/developers") ||
        pathname.startsWith("/api/history")),
    handler: new NetworkFirst({
      cacheName: "catalog-read-apis",
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({
          maxEntries: 64,
          maxAgeSeconds: 86400,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
  {
    matcher: ({ url }) => url.hostname === "res.cloudinary.com",
    handler: new StaleWhileRevalidate({
      cacheName: "cloudinary-images",
      plugins: [
        new ExpirationPlugin({
          maxEntries: 120,
          maxAgeSeconds: 604800,
          maxAgeFrom: "last-used",
        }),
      ],
    }),
  },
  ...defaultCache,
];

const serwist = new Serwist({
  precacheEntries: swGlobal.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: catalogRuntimeCaching,
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

