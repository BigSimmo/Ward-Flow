import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/bedchart", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: navigation.push }),
}));

import {
  ACT_NOW_NOTIFICATIONS_STORAGE_KEY,
  setActNowNotificationPreference,
} from "@/components/ward-management/shell/ward-act-now-notifications";
import { WardActNowNotifier } from "@/components/ward-management/shell/ward-act-now-notifier";
import { WardAccessScope } from "@/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { WARD_CLOSURE_REASONS } from "@/components/ward-management/capacity/ward-closure";
import { NOW_ANCHOR, edById } from "@/components/ward-management/ward-sites";

/**
 * Stream A, 9 Oct 2026: the act-now notifier follows the Tasks drawer's role gate. Since the device
 * audit (11 Oct 2026) that gate is the signed-in person (`WARD_SHELL_ROLE`), not the route.
 */
const NOW = NOW_ANCHOR;
const shown: string[] = [];

/** Closes a ward holding an accepted person, which is the coordinator's alert (26 Dec 2026, Q18). */
function CloseAnAcceptingWard() {
  const { movements, units, dispatch } = useWardFlow();
  const accepted = movements.find(
    (m) =>
      !m.closure &&
      m.stage === "accepted_awaiting_bed" &&
      units.some((unit) => unit.id === m.acceptedUnitId && !unit.isClosed),
  );
  return (
    <button
      type="button"
      onClick={() => {
        if (!accepted?.acceptedUnitId) return;
        dispatch({
          type: "CLOSE_WARD_TO_ADMISSIONS",
          role: "coordinator",
          now: NOW,
          unitId: accepted.acceptedUnitId,
          reason: WARD_CLOSURE_REASONS[0].id,
        });
      }}
    >
      Close a ward
    </button>
  );
}

function BreachAForm() {
  const { movements, dispatch } = useWardFlow();
  const movement = movements.find((m) => !m.closure && m.legalForm && m.legalForm.dueAt === undefined);
  return (
    <button
      type="button"
      onClick={() => {
        if (!movement) return;
        dispatch({
          type: "RECORD_LEGAL_FORM_EXPIRY",
          role: "coordinator",
          now: NOW,
          movementId: movement.id,
          dueAt: NOW - 30,
        });
      }}
    >
      Breach a form
    </button>
  );
}

async function renderAt(pathname: string, press = "Close a ward") {
  navigation.pathname = pathname;
  render(
    <WardFlowProvider initialNow={NOW}>
      <CloseAnAcceptingWard />
      <BreachAForm />
      <WardActNowNotifier />
    </WardFlowProvider>,
  );
  // Let the provider adopt (or decline) the saved session, which sets the notifier's baseline.
  await act(async () => {});
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: press }));
  });
}

beforeEach(() => {
  shown.length = 0;
  const Fake = function (this: { onclick: null; close: () => void }, title: string, options: NotificationOptions) {
    shown.push(`${title}: ${options.body}`);
    this.onclick = null;
    this.close = () => {};
  } as unknown as { permission: NotificationPermission };
  Fake.permission = "granted";
  vi.stubGlobal("Notification", Fake);
  setActNowNotificationPreference(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.removeItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY);
  window.sessionStorage.clear();
});

describe("act-now notifier", () => {
  it("notifies the coordinator's route of a new act-now alert, once, with no patient name", async () => {
    await renderAt("/bedchart");
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatch(/^BedChart: act now: .*Synthetic demo data\.$/);
  });

  // Clinical sitting 26 Dec 2026, Q17 and Q18: a form's end time is the ED's or the ward's alert, so it
  // stays on the coordinator's Alerts page and sends the coordinator no notification.
  it("does not notify the coordinator of an alert another desk owns", async () => {
    await renderAt("/bedchart", "Breach a form");
    expect(shown).toEqual([]);
  });

  // Device audit (11 Oct 2026): Tasks is the signed-in person's list on every page
  // (`WARD_SHELL_ROLE`), so a ward or community page no longer silences the coordinator's alerts.
  it.each(["/bedchart/ward/rph-adult-secure", "/bedchart/community"])(
    "notifies on %s too, because the signed-in coordinator's Tasks follow them there",
    async (pathname) => {
      await renderAt(pathname);
      expect(shown).toHaveLength(1);
    },
  );
});

// L17-4 (D-347, R2-46-14): the ward, ED and bed manager desks are told of their own red rows too.
describe("act-now notifier on the other desks", () => {
  const target = seedWardFlowState().movements.find(
    (movement) => !movement.closure && movement.legalForm && !movement.legalForm.dueAt && movement.originEdId,
  )!;
  const otherEd = target.originEdId === "rph-ed" ? "fsh-ed" : "rph-ed";
  const comingToAWard = seedWardFlowState().movements.find(
    (movement) => !movement.closure && movement.stage === "moving" && movement.acceptedUnitId && movement.legalForm,
  )!;

  /** The passed form is laid over the live state, because a site bed manager may not record one. */
  function Desk({ movementId }: { movementId: string }) {
    const flow = useWardFlow();
    const [passed, setPassed] = useState(false);
    const movements = useMemo(
      () =>
        passed
          ? flow.movements.map((movement) =>
              movement.id === movementId
                ? { ...movement, legalForm: { ...movement.legalForm!, dueAt: NOW - 30 } }
                : movement,
            )
          : flow.movements,
      [passed, flow.movements, movementId],
    );
    return (
      <WardFlowOverride value={{ ...flow, movements }}>
        <button onClick={() => setPassed(true)}>Pass the end time</button>
        <WardAccessScope>
          <WardActNowNotifier />
        </WardAccessScope>
      </WardFlowOverride>
    );
  }

  async function shownFor(access: WardAccess, movementId = target.id) {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess(access);
    });
    render(
      <WardFlowProvider initialNow={NOW}>
        <Desk movementId={movementId} />
      </WardFlowProvider>,
    );
    await act(async () => {});
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Pass the end time" }));
    });
    return shown.length;
  }

  afterEach(() => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", null);
      resetWardAccessStoreForTests();
    });
  });

  it("tells the person's own ED", async () => {
    expect(await shownFor({ role: "ed", scope: { kind: "ed", edId: target.originEdId! } })).toBe(1);
  });

  // Clinical sitting 26 Dec 2026, Q17 and Q18: a bed manager owns no alert, so none is sent to them.
  it("does not tell the bed manager of the person's site", async () => {
    const siteCode = edById(target.originEdId)!.siteCode;
    expect(await shownFor({ role: "bed_manager", scope: { kind: "site", siteCode } } as WardAccess)).toBe(0);
  });

  // Q18: the sender keeps a person's form until they are admitted.
  it("does not tell the ward that accepted the person while they are still with the sender", async () => {
    const access: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [comingToAWard.acceptedUnitId!] } };
    expect(await shownFor(access, comingToAWard.id)).toBe(0);
  });

  it("does not tell another ED or the transport desk", async () => {
    expect(await shownFor({ role: "ed", scope: { kind: "ed", edId: otherEd } })).toBe(0);
    cleanup();
    expect(await shownFor({ role: "officer", scope: { kind: "jobs" } } as WardAccess)).toBe(0);
  });
});
