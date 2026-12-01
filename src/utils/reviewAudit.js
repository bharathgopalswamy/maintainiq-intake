// Review audit: for every editable field, what the AI suggested and what the
// reviewer finally confirmed. This is the evidence of human oversight — it
// shows which suggestions were accepted as-is and which were corrected.
// Pure functions, so the comparison rules are easy to unit test.

// Fields the reviewer can edit, in the order they appear on the review form.
// `key` is the field name in the analysis returned by the API (and in the
// review form). Labels match the form so the audit reads the same way.
export const AUDIT_FIELDS = [
  { key: "requestTitle", label: "Request title" },
  { key: "location", label: "Location" },
  { key: "assetCategory", label: "Asset category" },
  { key: "asset", label: "Affected asset" },
  { key: "problemType", label: "Problem type" },
  { key: "suggestedPriority", label: "Priority" },
  { key: "accessRestriction", label: "Access restriction" },
  { key: "requiredSkill", label: "Required skill" },
  { key: "suggestedDuration", label: "Duration" },
  { key: "description", label: "Work description" },
];

/**
 * Value used to compare and record a field: text is trimmed and missing
 * values become "". Leading/trailing spaces are not a real change, so typing
 * a space and deleting it again is not counted as an edit.
 */
export function normalizeAuditValue(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

/**
 * Builds one audit row per editable field.
 *
 * @param {object} suggestion - the analysis exactly as the API returned it
 * @param {object} reviewed   - the review form's current values
 * @returns {{ field, label, aiSuggestion, finalValue, changed }[]}
 */
export function buildReviewAudit(suggestion = {}, reviewed = {}) {
  return AUDIT_FIELDS.map(({ key, label }) => {
    const aiSuggestion = normalizeAuditValue(suggestion[key]);
    const finalValue = normalizeAuditValue(reviewed[key]);

    return {
      field: key,
      label,
      aiSuggestion,
      finalValue,
      changed: aiSuggestion !== finalValue,
    };
  });
}

/** Field names whose final value differs from the AI suggestion, in form order. */
export function changedFields(audit) {
  return audit.filter((row) => row.changed).map((row) => row.field);
}
