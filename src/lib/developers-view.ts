import type { PropertyType } from "@/lib/property-type";

export type DeveloperHousingType = "subsidi" | "komersil" | "campuran";
export type DeveloperProjectStatus = "active" | "sold_out";

export interface DeveloperProjectSummary {
  id: string;
  name: string;
  area: string;
  propertyType?: PropertyType;
  housingType: DeveloperHousingType;
  status: DeveloperProjectStatus;
  unitsAvailable: number;
  unitsBooked?: number;
  unitsTotal: number;
}

export interface DeveloperItem {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  notes: string | null;
  updatedAt?: string;
  projectCount: number;
  totalUnitsAvailable: number;
  totalUnits: number;
  projects: DeveloperProjectSummary[];
}

export type DeveloperFilterKey =
  | "all"
  | "with_projects"
  | "without_projects"
  | "contact_complete"
  | "contact_incomplete";

export type DeveloperSortKey =
  | "name_asc"
  | "projects_desc"
  | "units_desc"
  | "updated_desc";

export interface DeveloperSummary {
  totalDevelopers: number;
  totalProjects: number;
  totalUnitsAvailable: number;
  contactCompleteCount: number;
  contactIncompleteCount: number;
}

export function hasCompleteDeveloperContact(
  dev: Pick<DeveloperItem, "contactName" | "phone">
): boolean {
  return Boolean(dev.contactName?.trim() && dev.phone?.trim());
}

export function canDeleteDeveloper(
  dev: Pick<DeveloperItem, "projectCount">
): boolean {
  return dev.projectCount === 0;
}

export function summarizeDevelopers(
  developers: readonly DeveloperItem[]
): DeveloperSummary {
  let totalProjects = 0;
  let totalUnitsAvailable = 0;
  let contactCompleteCount = 0;

  for (const dev of developers) {
    totalProjects += dev.projectCount;
    totalUnitsAvailable += dev.totalUnitsAvailable;
    if (hasCompleteDeveloperContact(dev)) {
      contactCompleteCount += 1;
    }
  }

  return {
    totalDevelopers: developers.length,
    totalProjects,
    totalUnitsAvailable,
    contactCompleteCount,
    contactIncompleteCount: developers.length - contactCompleteCount,
  };
}

function compareByName(a: DeveloperItem, b: DeveloperItem): number {
  return a.name.localeCompare(b.name, "id", { sensitivity: "base" });
}

export function filterAndSortDevelopers(
  developers: readonly DeveloperItem[],
  options: {
    query: string;
    filter: DeveloperFilterKey;
    sort: DeveloperSortKey;
  }
): DeveloperItem[] {
  const q = options.query.trim().toLowerCase();

  const filtered = developers.filter((dev) => {
    if (options.filter === "with_projects" && dev.projectCount === 0) {
      return false;
    }
    if (options.filter === "without_projects" && dev.projectCount > 0) {
      return false;
    }
    if (
      options.filter === "contact_complete" &&
      !hasCompleteDeveloperContact(dev)
    ) {
      return false;
    }
    if (
      options.filter === "contact_incomplete" &&
      hasCompleteDeveloperContact(dev)
    ) {
      return false;
    }

    if (!q) return true;

    const matchDev =
      dev.name.toLowerCase().includes(q) ||
      (dev.contactName ?? "").toLowerCase().includes(q) ||
      (dev.phone ?? "").toLowerCase().includes(q) ||
      (dev.notes ?? "").toLowerCase().includes(q);
    if (matchDev) return true;

    return dev.projects.some(
      (proj) =>
        proj.name.toLowerCase().includes(q) ||
        proj.area.toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    if (options.sort === "projects_desc") {
      return b.projectCount - a.projectCount || compareByName(a, b);
    }
    if (options.sort === "units_desc") {
      return (
        b.totalUnitsAvailable - a.totalUnitsAvailable || compareByName(a, b)
      );
    }
    if (options.sort === "updated_desc") {
      const timeA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const timeB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      const safeA = Number.isNaN(timeA) ? 0 : timeA;
      const safeB = Number.isNaN(timeB) ? 0 : timeB;
      return safeB - safeA || compareByName(a, b);
    }
    return compareByName(a, b);
  });
}
