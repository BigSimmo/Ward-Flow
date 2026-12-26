import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GovernanceWorkbench } from "@/components/ward-management/governance-registers";
import {
  AUDIT_EXPORT_HEADER,
  auditEventByLabel,
  auditEventInRange,
  auditExportLines,
} from "@/components/ward-management/governance-audit-filter";
import type { AuditEvent } from "@/components/ward-management/ward-audit";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * D-331 (Josh, 2 Dec 2026): the Governance audit list filters by day and by desk, and exports the
 * filtered list for the governance (coordinator) desk only. Synthetic data only.
 */

const downloaded = vi.hoisted(() => ({ blobs: [] as Blob[] }));
vi.mock("@/components/ward-management/ward-download", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ward-management/ward-download")>()),
  downloadBlob: (blob: Blob) => {
    downloaded.blobs.push(blob);
  },
}));

beforeEach(() => {
  downloaded.blobs = [];
});
afterEach(() => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

function Harness() {
  const flow = useWardFlow();
  return <GovernanceWorkbench movements={flow.movements} units={flow.units} now={NOW_ANCHOR} api={flow} />;
}

function openAudit() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Harness />
    </WardFlowProvider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: /^Audit trail/ }));
}

const rowCount = () => document.querySelectorAll("[data-audit-row]").length;

describe("Audit list filters (D-331)", () => {
  it("adds By and From and To beside the existing filters, and narrows the list", () => {
    openAudit();
    expect(screen.getByTestId("governance-filter-by")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "From date" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "To date" })).toBeInTheDocument();
    const before = rowCount();
    expect(before).toBeGreaterThan(0);

    // A To date long before the session leaves nothing, and Clear filters brings it all back.
    fireEvent.change(screen.getByRole("textbox", { name: "To date" }), { target: { value: "01/01/2000" } });
    expect(rowCount()).toBe(0);
    expect(screen.getByText("No matching events")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rowCount()).toBe(before);

    // A desk filter keeps only that desk's rows.
    fireEvent.click(screen.getByTestId("governance-filter-by"));
    const desk = screen.getAllByRole("option")[0]!;
    fireEvent.click(desk);
    expect(rowCount()).toBeGreaterThan(0);
    expect(rowCount()).toBeLessThanOrEqual(before);
  });
});

describe("Audit list count (N-39)", () => {
  it("counts every row it lists, emergency record openings included", () => {
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    openAudit();
    const heading = document.getElementById("governance-captured-title")!.closest("header, div")!.parentElement!;
    expect(document.querySelector("[data-audit-row]")).not.toBeNull();
    expect(screen.getAllByText(/^Break glass/i).length).toBeGreaterThan(0);
    expect(heading.textContent).toContain(`Captured this session${rowCount()}`);
  });
});

describe("Audit list export (D-331)", () => {
  it("is offered to the coordinator and downloads the filtered rows as fixed labels", async () => {
    openAudit();
    fireEvent.click(screen.getByTestId("governance-audit-share"));
    expect(screen.getByRole("menuitem", { name: "Print list" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Export list" }));
    await waitFor(() => expect(downloaded.blobs).toHaveLength(1));
    const text = await downloaded.blobs[0]!.text();
    expect(text).toContain(AUDIT_EXPORT_HEADER.map((cell) => `"${cell}"`).join(","));
    expect(text).toContain("Synthetic, not clinical records");
  });

  it("is not offered to the access admin desk", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    openAudit();
    expect(screen.queryByTestId("governance-audit-share")).toBeNull();
  });
});

describe("Audit filter helpers", () => {
  const event = {
    at: 1500,
    action: "REFER_TO_UNITS",
    category: "referral",
    actor: { role: "coordinator", actingUnitId: null, attribution: "declared-prototype-role" },
  } as unknown as AuditEvent;
  const dayZero = new Date("2026-12-01T00:00:00+08:00");

  it("names the desk and reads the day range inclusively", () => {
    expect(auditEventByLabel(event)).toBe("Coordinator");
    expect(auditEventInRange(event, "", "", dayZero)).toBe(true);
    expect(auditEventInRange(event, "2026-12-02", "2026-12-02", dayZero)).toBe(true);
    expect(auditEventInRange(event, "2026-12-03", "", dayZero)).toBe(false);
    expect(auditEventInRange({ ...event, at: null } as AuditEvent, "2026-12-02", "", dayZero)).toBe(false);
  });

  it("writes only the header columns", () => {
    const lines = auditExportLines([event], {
      when: () => "t",
      what: () => "w",
      category: () => "c",
      outcome: () => "o",
      review: () => "r",
    });
    expect(lines[0]).toEqual([...AUDIT_EXPORT_HEADER]);
    expect(lines[1]).toEqual(["t", "w", "c", "Coordinator", "o", "r"]);
  });
});
