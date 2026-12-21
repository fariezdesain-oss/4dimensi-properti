import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from "serwist";
import { defaultCache } from "@serwist/turbopack/worker";
import {
  filterInternalAppClients,
  shouldSilenceSystemPush,
} from "@/lib/sw-push-policy";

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
      pathname.startsWith("/api/profile") ||
      pathname.startsWith("/api/settings") ||
      pathname.startsWith("/api/export/") ||
      pathname.startsWith("/api/push/") ||
      pathname.startsWith("/api/public/") ||
      pathname === "/api/projects/my-layouts" ||
      pathname.startsWith("/api/catalog/public-share") ||
      /^\/api\/projects\/[^/]+\/(brochure|public-share|unit-assets|units\/batch)(?:\/|$)/.test(
        pathname
      ),
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url: { pathname } }) =>
      pathname.startsWith("/pengaturan/mcp") ||
      pathname.startsWith("/pengaturan/watermark") ||
      pathname.startsWith("/masuk") ||
      pathname.startsWith("/daftar") ||
      pathname.startsWith("/brosur/") ||
      pathname.startsWith("/publik/") ||
      pathname.startsWith("/katalog/") ||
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
    matcher: ({ sameOrigin, url: { pathname } }) =>
      sameOrigin && pathname.startsWith("/sounds/"),
    handler: new CacheFirst({
      cacheName: "dp-notification-sounds",
      plugins: [
        new ExpirationPlugin({
          maxEntries: 8,
          maxAgeSeconds: 60 * 60 * 24 * 30,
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

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  type?: string;
}

interface PushWindowClient {
  url: string;
  focused?: boolean;
  visibilityState?: DocumentVisibilityState;
  focus: () => Promise<PushWindowClient>;
  navigate?: (url: string) => Promise<PushWindowClient | null>;
  postMessage: (message: unknown) => void;
}

interface PushEventLike extends Event {
  data?: {
    json: () => PushPayload;
    text: () => string;
  } | null;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface NotificationClickEventLike extends Event {
  notification: Notification;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwRegistrationLike extends ServiceWorkerRegistration {
  showNotification: (
    title: string,
    options?: NotificationOptions & {
      vibrate?: number[];
      renotify?: boolean;
      silent?: boolean;
    }
  ) => Promise<void>;
}

const swScope = globalThis as unknown as {
  registration: SwRegistrationLike;
  clients: {
    matchAll: (options?: {
      type?: "window";
      includeUncontrolled?: boolean;
    }) => Promise<PushWindowClient[]>;
    openWindow: (url: string) => Promise<PushWindowClient | null>;
  };
  addEventListener: (
    type: string,
    listener: (event: Event) => void
  ) => void;
};

swScope.addEventListener("push", (rawEvent) => {
  const event = rawEvent as PushEventLike;
  let payload: PushPayload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title?.trim() || "4Dimensi Properti";
  const body =
    payload.body?.trim() || "Ada pembaruan terbaru pada katalog perumahan.";
  const targetUrl = payload.url?.trim() || "/notifikasi";
  const notifType = payload.type?.trim() || "general";
  const tag = payload.tag?.trim() || "dp-notification";

  event.waitUntil(
    (async () => {
      const clients = await swScope.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const internalClients = filterInternalAppClients(clients);
      const silenceOsSound = shouldSilenceSystemPush(internalClients);

      await swScope.registration.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag,
        renotify: true,
        silent: silenceOsSound,
        ...(silenceOsSound
          ? {}
          : {
              vibrate:
                notifType === "low_stock"
                  ? [140, 70, 140, 70, 180]
                  : [110, 50, 160],
            }),
        data: {
          url: targetUrl,
          type: notifType,
        },
      });

      for (const client of internalClients) {
        client.postMessage({
          type: "DP_PUSH_RECEIVED",
          payload: {
            title,
            body,
            url: targetUrl,
            notificationType: notifType,
          },
        });
      }
    })()
  );
});

swScope.addEventListener("notificationclick", (rawEvent) => {
  const event = rawEvent as NotificationClickEventLike;
  event.notification.close();

  const data = (event.notification.data ?? {}) as { url?: string };
  const targetUrl = data.url?.trim() || "/notifikasi";

  event.waitUntil(
    (async () => {
      const clients = await swScope.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const internalClients = filterInternalAppClients(clients);
      for (const client of internalClients) {
        if (typeof client.focus === "function") {
          await client.focus();
          if (typeof client.navigate === "function") {
            try {
              await client.navigate(targetUrl);
            } catch {
              // Abaikan bila navigasi silang origin tidak diizinkan
            }
          }
          return;
        }
      }
      await swScope.clients.openWindow(targetUrl);
    })()
  );
});

