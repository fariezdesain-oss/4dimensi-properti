"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PublicProjectDetailView } from "@/components/public-project/PublicProjectDetailView";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function PublicProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const shareOrProjectId = params?.id ?? "";
  const isValidId = UUID_RE.test(shareOrProjectId);

  const [queryState, setQueryState] = useState<{
    ready: boolean;
    fromCatalogId: string | null;
  }>({
    ready: false,
    fromCatalogId: null,
  });

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const rawFromCatalog = sp.get("fromCatalog");
    const validCatalogId =
      rawFromCatalog && UUID_RE.test(rawFromCatalog) ? rawFromCatalog : null;

    const timer = window.setTimeout(() => {
      setQueryState({
        ready: true,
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
      visitTracking={
        queryState.ready && isValidId
          ? queryState.fromCatalogId
            ? { linkType: "catalog", shareId: queryState.fromCatalogId }
            : { linkType: "project", shareId: shareOrProjectId }
          : null
      }
    />
  );
}
