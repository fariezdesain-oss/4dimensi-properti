import { describe, expect, it } from "vitest";
import {
  filterProjectsByQuery,
  formatProjectOptionLabel,
  type ProjectSearchOption,
} from "./ProjectSearchSelect";

const SAMPLE_PROJECTS: ProjectSearchOption[] = [
  { id: "p1", name: "Griya Asri", area: "Kota Magelang" },
  { id: "p2", name: "Griya Asri", area: "Cibinong" },
  { id: "p3", name: "Harmoni Residence", area: "Kab. Magelang" },
  { id: "p4", name: "Villa Melati", area: "Sentul" },
];

describe("ProjectSearchSelect helpers", () => {
  describe("formatProjectOptionLabel", () => {
    it("formats name and area when area is provided", () => {
      expect(
        formatProjectOptionLabel({ name: "Griya Asri", area: "Kota Magelang" })
      ).toBe("Griya Asri (Kota Magelang)");
    });

    it("returns name only when area is empty or whitespace", () => {
      expect(formatProjectOptionLabel({ name: "Griya Asri", area: "" })).toBe(
        "Griya Asri"
      );
      expect(
        formatProjectOptionLabel({ name: "Griya Asri", area: "   " })
      ).toBe("Griya Asri");
    });
  });

  describe("filterProjectsByQuery", () => {
    it("returns all projects in original order when query is empty or whitespace", () => {
      expect(filterProjectsByQuery(SAMPLE_PROJECTS, "")).toEqual(
        SAMPLE_PROJECTS
      );
      expect(filterProjectsByQuery(SAMPLE_PROJECTS, "   ")).toEqual(
        SAMPLE_PROJECTS
      );
    });

    it("matches name case-insensitively by substring", () => {
      expect(filterProjectsByQuery(SAMPLE_PROJECTS, "griya").map((p) => p.id)).toEqual([
        "p1",
        "p2",
      ]);
      expect(filterProjectsByQuery(SAMPLE_PROJECTS, "MELATI").map((p) => p.id)).toEqual([
        "p4",
      ]);
    });

    it("matches area case-insensitively by substring", () => {
      expect(
        filterProjectsByQuery(SAMPLE_PROJECTS, "magelang").map((p) => p.id)
      ).toEqual(["p1", "p3"]);
    });

    it("matches multi-word tokens across both name and area", () => {
      expect(
        filterProjectsByQuery(SAMPLE_PROJECTS, "griya magelang").map((p) => p.id)
      ).toEqual(["p1"]);
    });

    it("returns empty array when no project matches", () => {
      expect(filterProjectsByQuery(SAMPLE_PROJECTS, "surabaya")).toEqual([]);
    });
  });
});

