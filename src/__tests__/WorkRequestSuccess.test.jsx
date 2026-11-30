import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WorkRequestSuccess from "../components/WorkRequestSuccess.jsx";
import * as exporter from "../utils/exportWorkRequest.js";
import { makePayload } from "../test/fixtures.js";

function renderSuccess(payload = makePayload()) {
  const user = userEvent.setup();
  const onCreateAnother = vi.fn();
  render(<WorkRequestSuccess payload={payload} onCreateAnother={onCreateAnother} />);
  return { user, onCreateAnother };
}

describe("WorkRequestSuccess", () => {
  it("summarises the verified request", () => {
    renderSuccess();

    // Scope to the summary cards: the audit table repeats some values.
    const summary = within(screen.getByText("Request ID").parentElement.parentElement);
    expect(summary.getByText("WR-12345678")).toBeInTheDocument();
    expect(summary.getByText("Verified")).toBeInTheDocument();
    expect(summary.getByText("High")).toBeInTheDocument();
    expect(summary.getByText("Mechanical Technician")).toBeInTheDocument();
  });

  it("shows the review audit: original report, AI suggestion and final value", () => {
    renderSuccess();

    expect(
      screen.getByRole("heading", { name: "Original report, AI suggestion and final value" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Conveyor on Packaging Line 2 stopped, oil under the motor.")
    ).toBeInTheDocument();
    expect(screen.getByText("1 of 2 fields changed by reviewer")).toBeInTheDocument();

    const table = screen.getByRole("table");
    const locationRow = within(table).getByRole("row", { name: /Location/ });
    expect(within(locationRow).getByText("Line 2")).toBeInTheDocument();
    expect(within(locationRow).getByText("Packaging Line 2")).toBeInTheDocument();
    expect(within(locationRow).getByText("Changed")).toBeInTheDocument();

    const priorityRow = within(table).getByRole("row", { name: /Priority/ });
    expect(within(priorityRow).getByText("Accepted")).toBeInTheDocument();
  });

  it("shows 'Blank' when the AI left a field empty", () => {
    renderSuccess(
      makePayload({
        reviewAudit: [
          { field: "asset", label: "Affected asset", aiSuggestion: "", finalValue: "Pump", changed: true },
        ],
      })
    );

    const row = within(screen.getByRole("table")).getByRole("row", { name: /Affected asset/ });
    expect(within(row).getByText("Blank")).toBeInTheDocument();
  });

  it("downloads the review audit as its own CSV", async () => {
    const download = vi.spyOn(exporter, "downloadTextFile").mockImplementation(() => {});
    const { user } = renderSuccess();

    await user.click(screen.getByRole("button", { name: "Download audit CSV" }));

    const [content, fileName, mimeType] = download.mock.calls[0];
    expect(fileName).toBe("WR-12345678-audit.csv");
    expect(mimeType).toBe("text/csv;charset=utf-8");
    expect(content.startsWith("Request ID,Field,AI Suggestion,Final Value,Changed")).toBe(true);
  });

  it("hides the audit for a record that has none", () => {
    renderSuccess(makePayload({ reviewAudit: undefined }));

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download audit CSV" })).not.toBeInTheDocument();
  });

  it("downloads the request as CSV named after the request ID", async () => {
    const download = vi.spyOn(exporter, "downloadTextFile").mockImplementation(() => {});
    const { user } = renderSuccess();

    await user.click(screen.getByRole("button", { name: "Download CSV" }));

    const [content, fileName, mimeType] = download.mock.calls[0];
    expect(fileName).toBe("WR-12345678.csv");
    expect(mimeType).toBe("text/csv;charset=utf-8");
    expect(content.startsWith("Request ID,Status,")).toBe(true);
  });

  it("downloads the request as JSON", async () => {
    const download = vi.spyOn(exporter, "downloadTextFile").mockImplementation(() => {});
    const payload = makePayload();
    const { user } = renderSuccess(payload);

    await user.click(screen.getByRole("button", { name: "Download JSON" }));

    const [content, fileName, mimeType] = download.mock.calls[0];
    expect(fileName).toBe("WR-12345678.json");
    expect(mimeType).toBe("application/json");
    expect(JSON.parse(content)).toEqual(payload);
  });

  it("confirms when the JSON is copied", async () => {
    const { user } = renderSuccess();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    await user.click(screen.getByRole("button", { name: "Copy JSON" }));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("JSON copied to clipboard.");
  });

  it("explains what to do when the clipboard is blocked", async () => {
    const { user } = renderSuccess();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    await user.click(screen.getByRole("button", { name: "Copy JSON" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Copy failed. Use Download JSON instead."
    );
  });

  it("starts a new request", async () => {
    const { user, onCreateAnother } = renderSuccess();

    await user.click(screen.getByRole("button", { name: "Create another request" }));

    expect(onCreateAnother).toHaveBeenCalledTimes(1);
  });
});
