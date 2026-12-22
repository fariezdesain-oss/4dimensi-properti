import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { isPublicApiPath, isPublicSharePath } from "@/lib/public-paths";

const PUBLIC_AUTH_PATHS = [
  "/masuk",
  "/daftar",
  "/lupa-password",
  "/reset-password",
];

function buildContentSecurityPolicy(isProd: boolean): string {
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https://res.cloudinary.com data: blob:",
    "connect-src 'self' https://res.cloudinary.com https://api.cloudinary.com",
    "media-src 'self' data: blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function applySecurityHeaders(
  response: NextResponse,
  pathname: string
): NextResponse {
  const isProd = process.env.NODE_ENV === "production";
  const publicShare = isPublicSharePath(pathname);
  const publicApi = isPublicApiPath(pathname);

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Content-Security-Policy",
    buildContentSecurityPolicy(isProd)
  );

  if (isProd) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains"
    );
  }

  if (publicShare || publicApi) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set(
      "X-Robots-Tag",
      "noindex, nofollow, noarchive, nosnippet"
    );
    response.headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=()"
    );
    response.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0, must-revalidate"
    );
    if (publicApi) {
      response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
      response.headers.set("Vary", "Origin");
    }
  } else {
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set(
      "Permissions-Policy",
      "camera=(self), microphone=(), geolocation=(), payment=()"
    );
  }

  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicApiPath(pathname)) {
    const sanitizedHeaders = new Headers(request.headers);
    sanitizedHeaders.delete("cookie");
    sanitizedHeaders.delete("authorization");
    return applySecurityHeaders(
      NextResponse.next({
        request: { headers: sanitizedHeaders },
      }),
      pathname
    );
  }

  if (isPublicSharePath(pathname)) {
    return applySecurityHeaders(NextResponse.next(), pathname);
  }

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/serwist/") ||
    pathname === "/offline" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname === "/icon.png" ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/sounds/") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico"
  ) {
    return applySecurityHeaders(NextResponse.next(), pathname);
  }

  const sessionCookie = getSessionCookie(request);
  const isPublicAuthPage = PUBLIC_AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  if (!sessionCookie && !isPublicAuthPage) {
    return applySecurityHeaders(
      NextResponse.redirect(new URL("/masuk", request.url)),
      pathname
    );
  }

  return applySecurityHeaders(NextResponse.next(), pathname);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images/|icons/|sounds/|manifest.json|favicon.ico|icon.png).*)",
  ],
};
