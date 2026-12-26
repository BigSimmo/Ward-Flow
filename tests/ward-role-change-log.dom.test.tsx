import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RoleChangeLog } from "@/components/ward-management/settings/role-change-log";
import {
  DEMO_ADMIN_ID,
  localRevoke,
  readLocalAccessAdmin,
} from "@/components/ward-management/shell/ward-access-admin-store";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import {
  SharedAccessContext,
  type SharedAccessApi,
} from "@/components/ward-management/shell/ward-shared-access-context";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { readRoleChanges } from "@/components/ward-management/ward-shared-activity-audit";

/** REG-73: role changes are listed under Governance's Access log. Synthetic data only. */
const asDesk = (access: Parameters<typeof setWardAccess>[0]) =>
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess(access);
  });

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
});

describe("role changes in Governance (REG-73)", () => {
  it("shows a role removed in this tab first, with who did it", () => {
    asDesk({ role: "admin", scope: { kind: "statewide" } });
    const role = readLocalAccessAdmin(NOW_ANCHOR).memberships.find((each) => each.actorId === "demo-staff-b")!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <RoleChangeLog />
      </WardFlowProvider>,
    );
    const desk = { access: { role: "admin", scope: { kind: "statewide" } }, actorId: DEMO_ADMIN_ID } as const;
    act(() => {
      expect(localRevoke(desk, role.id, NOW_ANCHOR, { unitIds: [] } as never)).toBeNull();
    });
    const first = screen.getAllByTestId("ward-role-change-row")[0]!;
    expect(first).toHaveTextContent("Role or cover ended: ED clinician");
    expect(first).toHaveTextContent("Demo staff B. By You (demo access admin)");
  });

  it("lists the server's own record on the signed-in site, and nothing for a desk that is not sent it", async () => {
    asDesk({ role: "coordinator", scope: { kind: "statewide" } });
    const event = (at: string) => ({
      sequence: "9",
      action: "ACCESS_GRANT",
      outcome: "accepted",
      actor_id: "1a2b3c4d-0000-4000-8000-000000000000",
      committed_at: at,
      changes: {
        actorId: "9f9f9f9f-0000-4000-8000-000000000000",
        role: "ward",
        scope: { kind: "ward", unitIds: ["fsh-adult-secure"] },
      },
    });
    function Shared() {
      const { dayZero } = useWardFlow();
      const at = new Date(dayZero.getTime() + (NOW_ANCHOR - 5) * 60_000).toISOString();
      const ask = vi.fn(async () => ({
        response: { ok: true } as Response,
        value: { events: [event(at), { ...event(at), sequence: "8", action: "PULL_PATIENT" }] },
      }));
      return (
        <SharedAccessContext value={value(() => readRoleChanges(ask as never))}>
          <RoleChangeLog />
        </SharedAccessContext>
      );
    }
    let kept: { api: SharedAccessApi; actorId: string } | null = null;
    const value = (read: () => ReturnType<typeof readRoleChanges>) =>
      (kept ??= { api: { readRoleChanges: read } as unknown as SharedAccessApi, actorId: "someone" });
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Shared />
      </WardFlowProvider>,
    );
    const rows = await within(screen.getByTestId("ward-role-change-log")).findAllByTestId("ward-role-change-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Role given: Nurse in charge, FSH Adult Secure");
    expect(rows[0]).toHaveTextContent("Account 9f9f9f9f. By Account 1a2b3c4d");
    asDesk({ role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } });
    expect(screen.queryByTestId("ward-role-change-log")).toBeNull();
  });
});
