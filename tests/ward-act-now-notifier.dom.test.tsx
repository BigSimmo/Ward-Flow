import { act, fireEvent, render, screen } from "@testing-library/react";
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
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { WARD_CLOSURE_REASONS } from "@/components/ward-management/capacity/ward-closure";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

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
