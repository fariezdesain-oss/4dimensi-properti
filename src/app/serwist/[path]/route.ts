import { createSerwistRoute } from "@serwist/turbopack";

const offlineRevision =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
  process.env.NEXT_BUILD_ID ||
  "v2";

export const {
  dynamic,
  dynamicParams,
  revalidate,
  generateStaticParams,
  GET,
} = createSerwistRoute({
  additionalPrecacheEntries: [{ url: "/offline", revision: offlineRevision }],
  swSrc: "src/app/sw.ts",
});

