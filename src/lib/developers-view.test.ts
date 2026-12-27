import { describe, expect, it } from "vitest";
import {
  canDeleteDeveloper,
  filterAndSortDevelopers,
  hasCompleteDeveloperContact,
  summarizeDevelopers,
  type DeveloperItem,
} from "./developers-view";

const SAMPLE_DEVS: DeveloperItem[] = [
  {
    id: "dev-1",
    name: "PT Citra Asri",
    contactName: "Budi",
    phone: "081234567890",
    notes: "Mitra prioritas",
    updatedAt: "2026-12-20T10:00:00.000Z",
    projectCount: 2,
    totalUnitsAvailable: 5,
    totalUnits: 12,
    projects: [
      {
        id: "proj-1",
        name: "Citra Park Magelang",
        area: "Mertoyudan",
        housingType: "komersil",
        status: "active",
        unitsAvailable: 3,
        unitsTotal: 8,
      },
      {
        id: "proj-2",
        name: "Citra Village",
        area: "Muntilan",
        housingType: "subsidi",
        status: "active",
        unitsAvailable: 2,
        unitsTotal: 4,
      },
    ],
  },
  {
    id: "dev-2",
    name: "Perorangan",
    contactName: "Bu Puji",
    phone: null,
    notes: null,
    updatedAt: "2026-12-27T09:00:00.000Z",
    projectCount: 1,
    totalUnitsAvailable: 9,
    totalUnits: 10,
    projects: [
      {
        id: "proj-3",
        name: "Griya Singosari",
        area: "Kota Magelang",
        housingType: "komersil",
        status: "active",
        unitsAvailable: 9,
        unitsTotal: 10,
      },
    ],
  },
  {
    id: "dev-3",
    name: "CV Amanah Residence",
    contactName: "   ",
    phone: "085700001111",
    notes: "Baru terdaftar",
    updatedAt: "2026-12-10T08:00:00.000Z",
    projectCount: 0,
    totalUnitsAvailable: 0,
    totalUnits: 0,
    projects: [],
  },
];

describe("developers-view helpers", () => {
  it("evaluates contact completeness accurately", () => {
    expect(hasCompleteDeveloperContact(SAMPLE_DEVS[0])).toBe(true);
    expect(hasCompleteDeveloperContact(SAMPLE_DEVS[1])).toBe(false);
    expect(hasCompleteDeveloperContact(SAMPLE_DEVS[2])).toBe(false);
  });

  it("allows deleting only developers without linked projects", () => {
    expect(canDeleteDeveloper(SAMPLE_DEVS[0])).toBe(false);
    expect(canDeleteDeveloper(SAMPLE_DEVS[1])).toBe(false);
    expect(canDeleteDeveloper(SAMPLE_DEVS[2])).toBe(true);
  });

  it("summarizes developer metrics accurately", () => {
    expect(summarizeDevelopers(SAMPLE_DEVS)).toEqual({
      totalDevelopers: 3,
      totalProjects: 3,
      totalUnitsAvailable: 14,
      contactCompleteCount: 1,
      contactIncompleteCount: 2,
    });
  });

  it("searches across developer fields and linked project names/areas", () => {
    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "bu puji",
        filter: "all",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-2"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "muntilan",
        filter: "all",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-1"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "0857",
        filter: "all",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-3"]);
  });

  it("applies all 5 filter modes", () => {
    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "with_projects",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-2", "dev-1"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "without_projects",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-3"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "contact_complete",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-1"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "contact_incomplete",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-3", "dev-2"]);
  });

  it("sorts by all 4 sort keys", () => {
    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "all",
        sort: "name_asc",
      }).map((d) => d.id)
    ).toEqual(["dev-3", "dev-2", "dev-1"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "all",
        sort: "projects_desc",
      }).map((d) => d.id)
    ).toEqual(["dev-1", "dev-2", "dev-3"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "all",
        sort: "units_desc",
      }).map((d) => d.id)
    ).toEqual(["dev-2", "dev-1", "dev-3"]);

    expect(
      filterAndSortDevelopers(SAMPLE_DEVS, {
        query: "",
        filter: "all",
        sort: "updated_desc",
      }).map((d) => d.id)
    ).toEqual(["dev-2", "dev-1", "dev-3"]);
  });
});
