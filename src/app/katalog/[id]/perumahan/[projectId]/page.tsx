"use client";

import { useParams } from "next/navigation";
import { PublicProjectDetailView } from "@/components/public-project/PublicProjectDetailView";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function CatalogBoundProjectDetailPage() {
  const params = useParams<{ id: string; projectId: string }>();
  const catalogId = params?.id ?? "";
  const projectId = params?.projectId ?? "";
  const isValidId = UUID_RE.test(catalogId) && UUID_RE.test(projectId);

  return (
    <PublicProjectDetailView
      isValidId={isValidId}
      fetchUrl={`/api/public/catalog/${catalogId}/project/${projectId}`}
      mapsRequestUrl={`/api/public/catalog/${catalogId}/project/${projectId}/maps-request`}
      mapsAccessUrl={`/api/public/catalog/${catalogId}/project/${projectId}/maps-access`}
      backToCatalogHref={UUID_RE.test(catalogId) ? `/katalog/${catalogId}` : null}
      brochureCatalogId={UUID_RE.test(catalogId) ? catalogId : null}
      invalidMessage="Tautan detail perumahan dari katalog tidak valid."
      visitTracking={
        isValidId ? { linkType: "catalog", shareId: catalogId } : null
      }
    />
  );
}
