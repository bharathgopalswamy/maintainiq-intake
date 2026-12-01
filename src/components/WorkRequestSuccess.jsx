import { useState } from "react";
import {
  downloadTextFile,
  exportFileName,
  reviewAuditToCsv,
  workRequestToCsv,
  workRequestToJson,
} from "../utils/exportWorkRequest.js";

function WorkRequestSuccess({ payload, onCreateAnother }) {
  const [copyStatus, setCopyStatus] = useState("");

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(workRequestToJson(payload));
      setCopyStatus("JSON copied to clipboard.");
    } catch {
      // Clipboard access can be blocked (no HTTPS, browser permission).
      setCopyStatus("Copy failed. Use Download JSON instead.");
    }
  };

  const downloadJson = () => {
    downloadTextFile(
      workRequestToJson(payload),
      exportFileName(payload, "json"),
      "application/json"
    );
  };

  const downloadCsv = () => {
    downloadTextFile(
      workRequestToCsv(payload),
      exportFileName(payload, "csv"),
      "text/csv;charset=utf-8"
    );
  };

  const downloadAuditCsv = () => {
    downloadTextFile(
      reviewAuditToCsv(payload),
      exportFileName(payload, "csv", "audit"),
      "text/csv;charset=utf-8"
    );
  };

  const reviewAudit = Array.isArray(payload.reviewAudit) ? payload.reviewAudit : [];
  const changedCount = reviewAudit.filter((row) => row.changed).length;

  return (
    <section className="success-layout">
      <div className="panel success-panel">
        <div className="success-icon">✓</div>

        <p className="eyebrow">Verification complete</p>
        <h2>Structured work request created</h2>

        <p>
          The natural-language report was converted into structured CMMS data
          and approved by a human.
        </p>

        <div className="success-details">
          <div>
            <span>Request ID</span>
            <strong>{payload.requestId}</strong>
          </div>

          <div>
            <span>Status</span>
            <strong>{payload.status}</strong>
          </div>

          <div>
            <span>Priority</span>
            <strong>{payload.workOrder.priority}</strong>
          </div>

          <div>
            <span>Required skill</span>
            <strong>{payload.workOrder.requiredSkill}</strong>
          </div>
        </div>

        <div className="export-actions" role="group" aria-label="Export options">
          <button
            type="button"
            className="secondary-button"
            onClick={copyPayload}
          >
            Copy JSON
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={downloadJson}
          >
            Download JSON
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={downloadCsv}
          >
            Download CSV
          </button>

          {reviewAudit.length > 0 && (
            <button
              type="button"
              className="secondary-button"
              onClick={downloadAuditCsv}
            >
              Download audit CSV
            </button>
          )}
        </div>

        <p className="export-status" role="status">
          {copyStatus}
        </p>

        <button
          type="button"
          className="primary-button create-another-button"
          onClick={onCreateAnother}
        >
          Create another request
        </button>
      </div>

      <div className="panel payload-panel">
        <div className="payload-heading">
          <div>
            <p className="eyebrow">Integration output</p>
            <h3>CMMS-ready JSON payload</h3>
          </div>

          <span className="verified-badge">Human verified</span>
        </div>

        <pre>{JSON.stringify(payload, null, 2)}</pre>
      </div>

      {reviewAudit.length > 0 && (
        <div className="panel review-audit-panel">
          <div className="payload-heading">
            <div>
              <p className="eyebrow">Review audit</p>
              <h3>Original report, AI suggestion and final value</h3>
            </div>

            <span className="audit-count">
              {changedCount} of {reviewAudit.length} fields changed by reviewer
            </span>
          </div>

          {payload.originalReport && (
            <div className="original-report">
              <span className="original-report-label">Original report</span>
              <blockquote>{payload.originalReport}</blockquote>
            </div>
          )}

          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">AI suggestion</th>
                  <th scope="col">Final value</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {reviewAudit.map((row) => (
                  <tr key={row.field} className={row.changed ? "is-changed" : ""}>
                    <th scope="row">{row.label}</th>
                    <td>{row.aiSuggestion || <em>Blank</em>}</td>
                    <td>{row.finalValue || <em>Blank</em>}</td>
                    <td>
                      <span className={row.changed ? "edited-badge" : "accepted-badge"}>
                        {row.changed ? "Changed" : "Accepted"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export default WorkRequestSuccess;