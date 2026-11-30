import { describe, expect, it } from "vitest";
import {
  AUDIT_FIELDS,
  buildReviewAudit,
  changedFields,
  normalizeAuditValue,
} from "../utils/reviewAudit.js";
import { makeAnalysis } from "../test/fixtures.js";

describe("normalizeAuditValue", () => {
  it("trims text and turns missing values into empty strings", () => {
    expect(normalizeAuditValue("  Room 204 ")).toBe("Room 204");
    expect(normalizeAuditValue(undefined)).toBe("");
    expect(normalizeAuditValue(null)).toBe("");
  });
});

describe("buildReviewAudit", () => {
  it("has one row per editable field, in form order", () => {
    const audit = buildReviewAudit(makeAnalysis(), makeAnalysis());

    expect(audit.map((row) => row.field)).toEqual(AUDIT_FIELDS.map((f) => f.key));
    expect(audit).toHaveLength(10);
  });

  it("marks every field as accepted when nothing was changed", () => {
    const audit = buildReviewAudit(makeAnalysis(), makeAnalysis());

    expect(audit.every((row) => row.changed === false)).toBe(true);
    expect(changedFields(audit)).toEqual([]);
  });

  it("records the AI suggestion and the final value of a corrected field", () => {
    const audit = buildReviewAudit(
      makeAnalysis(),
      makeAnalysis({ location: "Packaging Line 3", suggestedPriority: "Medium" })
    );

    expect(audit.find((row) => row.field === "location")).toEqual({
      field: "location",
      label: "Location",
      aiSuggestion: "Packaging Line 2",
      finalValue: "Packaging Line 3",
      changed: true,
    });
    expect(changedFields(audit)).toEqual(["location", "suggestedPriority"]);
  });

  it("does not count added spaces as a change", () => {
    const audit = buildReviewAudit(
      makeAnalysis(),
      makeAnalysis({ location: "  Packaging Line 2  " })
    );

    expect(changedFields(audit)).toEqual([]);
  });

  it("counts filling in a field the AI left blank as a change", () => {
    const audit = buildReviewAudit(
      makeAnalysis({ asset: "" }),
      makeAnalysis({ asset: "Conveyor motor" })
    );

    expect(audit.find((row) => row.field === "asset")).toMatchObject({
      aiSuggestion: "",
      finalValue: "Conveyor motor",
      changed: true,
    });
  });

  it("does not modify the objects it compares", () => {
    const suggestion = makeAnalysis({ location: " Line 2 " });
    const reviewed = makeAnalysis();
    const before = JSON.stringify([suggestion, reviewed]);

    buildReviewAudit(suggestion, reviewed);

    expect(JSON.stringify([suggestion, reviewed])).toBe(before);
  });
});
