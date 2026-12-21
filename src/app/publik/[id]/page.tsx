"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PublicProjectDetailView } from "@/components/public-project/PublicProjectDetailView";
import {
  PUBLIC_PROJECT_LAYOUT_IDS,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function PublicProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const shareOrProjectId = params?.id ?? "";
  const isValidId = UUID_RE.test(shareOrProjectId);

  const [queryState, setQueryState] = useState<{
    ready: boolean;
    previewLayout: PublicProjectLayoutId | null;
    fromCatalogId: string | null;
  }>({
    ready: false,
    previewLayout: null,
    fromCatalogId: null,
  });

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const raw = sp.get("previewLayout");
    const rawFromCatalog = sp.get("fromCatalog");
    const validCatalogId =
      rawFromCatalog && UUID_RE.test(rawFromCatalog) ? rawFromCatalog : null;
    const validPreview =
      raw && (PUBLIC_PROJECT_LAYOUT_IDS as readonly string[]).includes(raw)
        ? (raw as PublicProjectLayoutId)
        : null;

    const timer = window.setTimeout(() => {
      setQueryState({
        ready: true,
        previewLayout: validPreview,
        fromCatalogId: validCatalogId,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const querySuffix = queryState.fromCatalogId
    ? `?fromCatalog=${encodeURIComponent(queryState.fromCatalogId)}`
    : "";

  return (
    <PublicProjectDetailView
      isValidId={isValidId}
      fetchUrl={
        queryState.ready
          ? `/api/public/project/${shareOrProjectId}${querySuffix}`
          : ""
      }
      mapsRequestUrl={`/api/public/project/${shareOrProjectId}/maps-request${querySuffix}`}
      mapsAccessUrl={`/api/public/project/${shareOrProjectId}/maps-access${querySuffix}`}
      backToCatalogHref={
        queryState.fromCatalogId ? `/katalog/${queryState.fromCatalogId}` : null
      }
      brochureCatalogId={queryState.fromCatalogId}
      previewLayout={queryState.previewLayout}
    />
  );
}
