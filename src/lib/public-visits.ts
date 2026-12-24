import { createHash } from "node:crypto";
import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  projects,
  publicCatalogShares,
  publicLinkVisits,
  publicProjectShares,
  type PublicLinkType,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";

export type VisitorDeviceType = "mobile" | "tablet" | "desktop" | "other";

export interface ParsedVisitorUserAgent {
  deviceType: VisitorDeviceType;
  osName: string;
  browserName: string;
  uaSignature: string;
}

export interface VisitorIdentity {
  visitorKey: string;
  ipHash: string;
  ipMasked: string;
  deviceType: VisitorDeviceType;
  osName: string;
  browserName: string;
  uaSignature: string;
  hasKnownIp: boolean;
}

export interface RecordPublicVisitInput {
  linkType: PublicLinkType;
  shareId: string;
  clientIp: string;
  userAgent: string;
  deviceId?: string | null;
  now?: Date;
}

export interface RecordPublicVisitResult {
  recorded: boolean;
  deduplicated?: boolean;
  reason?: "invalid_id" | "bot" | "not_found";
}

export interface OwnerVisitorListItem {
  id: string;
  linkType: PublicLinkType;
  targetKey: string;
  linkLabel: string;
  visitDate: string;
  deviceType: VisitorDeviceType;
  osName: string;
  browserName: string;
  ipMasked: string;
  hitCount: number;
  firstVisitedAt: string;
  lastVisitedAt: string;
  catalogShareId: string | null;
  projectShareId: string | null;
  projectId: string | null;
}

export interface OwnerVisitorLinkOption {
  targetKey: string;
  linkType: PublicLinkType;
  label: string;
  visitCount: number;
}

export interface OwnerVisitorReport {
  todayWib: string;
  range: {
    from: string | null;
    to: string | null;
  };
  summary: {
    todayCount: number;
    rangeTotal: number;
    catalogCount: number;
    projectCount: number;
    mobileCount: number;
    desktopCount: number;
    otherDeviceCount: number;
  };
  links: OwnerVisitorLinkOption[];
  items: OwnerVisitorListItem[];
}

const DEVICE_ID_RE = /^[a-zA-Z0-9_-]{16,80}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

const BOT_UA_RE =
  /(facebookexternalhit|facebot|telegrambot|slackbot|discordbot|twitterbot|linkedinbot|googlebot|bingbot|yandexbot|baiduspider|duckduckbot|petalbot|applebot|semrushbot|ahrefsbot|mj12bot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|curl\/|wget\/|python-requests|go-http-client|java\/|okhttp|axios\/|node-fetch|undici|crawler|spider|preview|\bbot\b)/i;

const wibDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getWibDateString(date: Date = new Date()): string {
  return wibDateFormatter.format(date);
}

export function isValidDateInput(
  raw: string | null | undefined
): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  const match = DATE_RE.exec(trimmed);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isLikelyBotUserAgent(ua: string): boolean {
  const trimmed = ua.trim();
  if (!trimmed) return false;
  if (/^whatsapp\//i.test(trimmed)) return true;
  return BOT_UA_RE.test(trimmed);
}

export function parseVisitorUserAgent(ua: string): ParsedVisitorUserAgent {
  const raw = ua.trim();
  if (!raw) {
    return {
      deviceType: "other",
      osName: "Tidak diketahui",
      browserName: "Tidak diketahui",
      uaSignature: "other|unknown|unknown",
    };
  }

  const lower = raw.toLowerCase();

  let osName = "Lainnya";
  if (/windows nt/i.test(raw)) osName = "Windows";
  else if (/ipad/i.test(raw)) osName = "iPadOS";
  else if (/iphone|ipod/i.test(raw)) osName = "iOS";
  else if (/android/i.test(raw)) osName = "Android";
  else if (/cros/i.test(raw)) osName = "ChromeOS";
  else if (/mac os x|macintosh/i.test(raw)) osName = "macOS";
  else if (/linux/i.test(raw)) osName = "Linux";

  let deviceType: VisitorDeviceType = "desktop";
  if (/ipad|tablet|playbook|silk/i.test(raw) || (/android/i.test(raw) && !/mobile/i.test(raw))) {
    deviceType = "tablet";
  } else if (
    /mobi|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini/i.test(raw)
  ) {
    deviceType = "mobile";
  } else if (osName === "Lainnya") {
    deviceType = "other";
  }

  let browserName = "Browser";
  if (lower.includes("whatsapp")) browserName = "WhatsApp";
  else if (lower.includes("line/")) browserName = "Line";
  else if (lower.includes("instagram")) browserName = "Instagram";
  else if (lower.includes("fbav/") || lower.includes("fban/")) browserName = "Facebook";
  else if (lower.includes("edga/") || lower.includes("edgios/") || lower.includes("edg/")) browserName = "Edge";
  else if (lower.includes("samsungbrowser/")) browserName = "Samsung Internet";
  else if (lower.includes("opr/") || lower.includes("opera")) browserName = "Opera";
  else if (lower.includes("ucbrowser/")) browserName = "UC Browser";
  else if (lower.includes("crios/") || lower.includes("chrome/")) browserName = "Chrome";
  else if (lower.includes("fxios/") || lower.includes("firefox/")) browserName = "Firefox";
  else if (lower.includes("safari/") && !lower.includes("chrome/")) browserName = "Safari";
  else if (lower.includes("; wv)") || lower.includes("webview")) browserName = "WebView";

  const uaSignature = `${deviceType}|${osName.toLowerCase()}|${browserName.toLowerCase()}`;
  return {
    deviceType,
    osName,
    browserName,
    uaSignature,
  };
}

export function maskClientIp(rawIp: string): string {
  const cleaned = rawIp.trim();
  if (!cleaned || cleaned.toLowerCase() === "unknown") {
    return "Tidak diketahui";
  }

  const normalized = cleaned.toLowerCase().startsWith("::ffff:")
    ? cleaned.slice(7)
    : cleaned;

  const v4 = IPV4_RE.exec(normalized);
  if (v4) {
    return `${v4[1]}.${v4[2]}.xxx.xxx`;
  }

  if (normalized.includes(":")) {
    const parts = normalized.split(":").filter((p) => p.length > 0);
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}::xxx`;
    }
    if (parts.length === 1) {
      return `${parts[0]}::xxx`;
    }
    return "Tidak diketahui";
  }

  return "Tidak diketahui";
}

function getVisitHashSalt(): string {
  return process.env.BETTER_AUTH_SECRET?.trim() || "dp-public-visit-salt-v1";
}

export function hashVisitorToken(raw: string): string {
  return createHash("sha256")
    .update(`${getVisitHashSalt()}:${raw}`)
    .digest("hex")
    .slice(0, 32);
}

export function sanitizeDeviceId(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return DEVICE_ID_RE.test(trimmed) ? trimmed : null;
}

export function buildVisitorIdentity(input: {
  clientIp: string;
  userAgent: string;
  deviceId?: string | null;
}): VisitorIdentity {
  const parsed = parseVisitorUserAgent(input.userAgent);
  const rawIp = input.clientIp.trim() || "unknown";
  const hasKnownIp = rawIp.toLowerCase() !== "unknown";
  const ipHash = hashVisitorToken(`ip:${rawIp.toLowerCase()}`);
  const ipMasked = maskClientIp(rawIp);
  const validDeviceId = sanitizeDeviceId(input.deviceId);
  const visitorKey = validDeviceId
    ? hashVisitorToken(`dev:${validDeviceId}`)
    : hashVisitorToken(`net:${ipHash}|${parsed.uaSignature}`);

  return {
    visitorKey,
    ipHash,
    ipMasked,
    deviceType: parsed.deviceType,
    osName: parsed.osName,
    browserName: parsed.browserName,
    uaSignature: parsed.uaSignature,
    hasKnownIp,
  };
}

export async function recordPublicLinkVisit(
  input: RecordPublicVisitInput
): Promise<RecordPublicVisitResult> {
  const validShareId = validateUuid(input.shareId);
  if (!validShareId) {
    return { recorded: false, reason: "invalid_id" };
  }

  if (isLikelyBotUserAgent(input.userAgent)) {
    return { recorded: false, reason: "bot" };
  }

  const now = input.now ?? new Date();
  const visitDate = getWibDateString(now);

  let ownerId: string;
  let targetKey: string;
  let catalogShareId: string | null = null;
  let projectShareId: string | null = null;
  let projectId: string | null = null;
  let linkLabelSnapshot: string;

  if (input.linkType === "catalog") {
    const [catalog] = await db
      .select({
        id: publicCatalogShares.id,
        ownerId: publicCatalogShares.ownerId,
        label: publicCatalogShares.label,
        title: publicCatalogShares.title,
      })
      .from(publicCatalogShares)
      .where(eq(publicCatalogShares.id, validShareId))
      .limit(1);

    if (!catalog) {
      return { recorded: false, reason: "not_found" };
    }

    ownerId = catalog.ownerId;
    catalogShareId = catalog.id;
    targetKey = `catalog:${catalog.id}`;
    linkLabelSnapshot =
      catalog.label?.trim() || catalog.title?.trim() || "Katalog Perumahan";
  } else {
    const [share] = await db
      .select({
        id: publicProjectShares.id,
        ownerId: publicProjectShares.ownerId,
        projectId: publicProjectShares.projectId,
        label: publicProjectShares.label,
        isActive: publicProjectShares.isActive,
        projectName: projects.name,
      })
      .from(publicProjectShares)
      .leftJoin(projects, eq(publicProjectShares.projectId, projects.id))
      .where(eq(publicProjectShares.id, validShareId))
      .limit(1);

    if (!share || !share.isActive) {
      return { recorded: false, reason: "not_found" };
    }

    ownerId = share.ownerId;
    projectShareId = share.id;
    projectId = share.projectId;
    targetKey = `project:${share.id}`;
    const trimmedLabel = share.label?.trim();
    const baseName = share.projectName?.trim() || "Detail Perumahan";
    linkLabelSnapshot = trimmedLabel ? `${baseName} (${trimmedLabel})` : baseName;
  }

  const identity = buildVisitorIdentity({
    clientIp: input.clientIp,
    userAgent: input.userAgent,
    deviceId: input.deviceId,
  });

  const duplicateCondition = identity.hasKnownIp
    ? or(
        eq(publicLinkVisits.visitorKey, identity.visitorKey),
        and(
          eq(publicLinkVisits.ipHash, identity.ipHash),
          eq(publicLinkVisits.uaSignature, identity.uaSignature)
        )
      )
    : eq(publicLinkVisits.visitorKey, identity.visitorKey);

  return await db.transaction(async (tx) => {
    const lockKey = `visit:${ownerId}:${targetKey}:${visitDate}:${identity.ipHash}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);

    const [existing] = await tx
      .select({ id: publicLinkVisits.id })
      .from(publicLinkVisits)
      .where(
        and(
          eq(publicLinkVisits.ownerId, ownerId),
          eq(publicLinkVisits.targetKey, targetKey),
          eq(publicLinkVisits.visitDate, visitDate),
          duplicateCondition
        )
      )
      .limit(1);

    if (existing) {
      await tx
        .update(publicLinkVisits)
        .set({
          hitCount: sql`${publicLinkVisits.hitCount} + 1`,
          lastVisitedAt: now,
        })
        .where(eq(publicLinkVisits.id, existing.id));

      return { recorded: false, deduplicated: true };
    }

    const [inserted] = await tx
      .insert(publicLinkVisits)
      .values({
        ownerId,
        linkType: input.linkType,
        catalogShareId,
        projectShareId,
        projectId,
        targetKey,
        linkLabelSnapshot,
        visitDate,
        visitorKey: identity.visitorKey,
        ipHash: identity.ipHash,
        ipMasked: identity.ipMasked,
        uaSignature: identity.uaSignature,
        deviceType: identity.deviceType,
        osName: identity.osName,
        browserName: identity.browserName,
        hitCount: 1,
        firstVisitedAt: now,
        lastVisitedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          publicLinkVisits.ownerId,
          publicLinkVisits.targetKey,
          publicLinkVisits.visitDate,
          publicLinkVisits.visitorKey,
        ],
        set: {
          hitCount: sql`${publicLinkVisits.hitCount} + 1`,
          lastVisitedAt: now,
        },
      })
      .returning({
        id: publicLinkVisits.id,
        hitCount: publicLinkVisits.hitCount,
      });

    const wasNewInsert = (inserted?.hitCount ?? 1) === 1;
    return {
      recorded: wasNewInsert,
      deduplicated: !wasNewInsert,
    };
  });
}

export async function getOwnerVisitorReport(options: {
  ownerId: string;
  type?: "all" | PublicLinkType;
  from?: string | null;
  to?: string | null;
  targetKey?: string | null;
  limit?: number;
}): Promise<OwnerVisitorReport> {
  const todayWib = getWibDateString();
  let from = isValidDateInput(options.from) ? options.from.trim() : null;
  let to = isValidDateInput(options.to) ? options.to.trim() : null;
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  const limit = Math.min(200, Math.max(1, Math.trunc(options.limit ?? 100)));

  const rangeConditions = [eq(publicLinkVisits.ownerId, options.ownerId)];
  if (from) rangeConditions.push(gte(publicLinkVisits.visitDate, from));
  if (to) rangeConditions.push(lte(publicLinkVisits.visitDate, to));
  const rangeWhere = and(...rangeConditions);

  const listConditions = [...rangeConditions];
  if (options.type === "catalog" || options.type === "project") {
    listConditions.push(eq(publicLinkVisits.linkType, options.type));
  }
  const cleanTargetKey = options.targetKey?.trim();
  if (cleanTargetKey) {
    listConditions.push(eq(publicLinkVisits.targetKey, cleanTargetKey));
  }
  const listWhere = and(...listConditions);

  const [todayRows, summaryRows, linkRows, itemRows] = await Promise.all([
    db
      .select({
        count: sql<number>`count(*)::int`,
      })
      .from(publicLinkVisits)
      .where(
        and(
          eq(publicLinkVisits.ownerId, options.ownerId),
          eq(publicLinkVisits.visitDate, todayWib)
        )
      ),
    db
      .select({
        rangeTotal: sql<number>`count(*)::int`,
        catalogCount: sql<number>`count(*) filter (where ${publicLinkVisits.linkType} = 'catalog')::int`,
        projectCount: sql<number>`count(*) filter (where ${publicLinkVisits.linkType} = 'project')::int`,
        mobileCount: sql<number>`count(*) filter (where ${publicLinkVisits.deviceType} in ('mobile', 'tablet'))::int`,
        desktopCount: sql<number>`count(*) filter (where ${publicLinkVisits.deviceType} = 'desktop')::int`,
        otherDeviceCount: sql<number>`count(*) filter (where ${publicLinkVisits.deviceType} not in ('mobile', 'tablet', 'desktop'))::int`,
      })
      .from(publicLinkVisits)
      .where(rangeWhere),
    db
      .select({
        targetKey: publicLinkVisits.targetKey,
        linkType: publicLinkVisits.linkType,
        label: sql<string>`max(${publicLinkVisits.linkLabelSnapshot})`,
        visitCount: sql<number>`count(*)::int`,
      })
      .from(publicLinkVisits)
      .where(rangeWhere)
      .groupBy(publicLinkVisits.targetKey, publicLinkVisits.linkType)
      .orderBy(sql`count(*) desc`),
    db
      .select({
        id: publicLinkVisits.id,
        linkType: publicLinkVisits.linkType,
        targetKey: publicLinkVisits.targetKey,
        linkLabel: publicLinkVisits.linkLabelSnapshot,
        visitDate: publicLinkVisits.visitDate,
        deviceType: publicLinkVisits.deviceType,
        osName: publicLinkVisits.osName,
        browserName: publicLinkVisits.browserName,
        ipMasked: publicLinkVisits.ipMasked,
        hitCount: publicLinkVisits.hitCount,
        firstVisitedAt: publicLinkVisits.firstVisitedAt,
        lastVisitedAt: publicLinkVisits.lastVisitedAt,
        catalogShareId: publicLinkVisits.catalogShareId,
        projectShareId: publicLinkVisits.projectShareId,
        projectId: publicLinkVisits.projectId,
      })
      .from(publicLinkVisits)
      .where(listWhere)
      .orderBy(desc(publicLinkVisits.firstVisitedAt))
      .limit(limit),
  ]);

  const summaryRow = summaryRows[0];
  return {
    todayWib,
    range: { from, to },
    summary: {
      todayCount: todayRows[0]?.count ?? 0,
      rangeTotal: summaryRow?.rangeTotal ?? 0,
      catalogCount: summaryRow?.catalogCount ?? 0,
      projectCount: summaryRow?.projectCount ?? 0,
      mobileCount: summaryRow?.mobileCount ?? 0,
      desktopCount: summaryRow?.desktopCount ?? 0,
      otherDeviceCount: summaryRow?.otherDeviceCount ?? 0,
    },
    links: linkRows,
    items: itemRows.map((row) => ({
      ...row,
      deviceType:
        row.deviceType === "mobile" ||
        row.deviceType === "tablet" ||
        row.deviceType === "desktop"
          ? row.deviceType
          : "other",
      firstVisitedAt: row.firstVisitedAt.toISOString(),
      lastVisitedAt: row.lastVisitedAt.toISOString(),
    })),
  };
}
