// Gaps left in the held clinical update: R2-12-06, MR-07, REG-24 and N-18 (synthetic data only).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { deskActionFor, type AlertSubject } from "@/components/ward-management/alerts/alerts-model";
import { handoverSignOffChecks } from "@/components/ward-management/handover/handover-sign-off-checks";
import { movementStatusSentence } from "@/components/ward-management/movement-status-sentence";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { WardEverySquares } from "@/components/ward-management/ward/ward-every-bed-squares";

const reminder = {
  id: `${INBOX_CATEGORIES.silent_ward_reminder.idPrefix}synthetic`,
  title: "No reply from Synthetic Ward",
  movementId: "",
} as InboxItem;

describe("R2-12-06: the ward is not told to chase itself", () => {
  const action = (access: object) =>
    deskActionFor(reminder, {} as AlertSubject, access as Parameters<typeof deskActionFor>[2], undefined);

  it("says Open referral on a ward desk and Chase the ward for the coordinator", () => {
    expect(action({ role: "ward", scope: { kind: "ward", unitIds: ["synthetic"] } }).label).toBe("Open referral");
    expect(action({ role: "coordinator", scope: { kind: "network" } }).label).toBe("Chase the ward");
  });
});

describe("MR-07: the sign-off never reads 0 act now beside someone under Needs watching", () => {
  const text = (watchedActNow: number) =>
    handoverSignOffChecks({
      rows: [],
      wards: [],
      now: 600,
      cutoff: 900,
      dueCount: 0,
      preparedAt: null,
      meetings: [],
      watching: watchedActNow,
      watchedActNow,
    })[0]!.text;

  it("counts them in the act now line", () => {
    expect(text(2)).toBe("2 act now, 2 under Needs watching");
    expect(text(0)).toBe("0 act now, nothing to act on now");
  });
});

describe("REG-24: a run-out pull names the coordinator", () => {
  it("passes the time to the next-step rule", () => {
    const movement = { stage: "pulled", pullExpiresAt: 500, declines: [], referredUnitIds: [] } as unknown as Movement;
    expect(movementStatusSentence(movement, 600)).toContain("Next step: Move or release · Waiting on: Coordinator");
  });
});

describe("N-18: held up is said beside the leaving figure", () => {
  it("adds +1 held up on the ward's squares", () => {
    render(
      <WardEverySquares
        unit={{ cohort: "Adult", beds: 2, lockedBeds: 0, sexDesignation: "mixed" } as never}
        squares={["free", "use"]}
        leavingToday={1}
        heldUpToday={1}
        chips={[]}
        onLeave={[]}
        pulled={0}
        testId="squares"
      />,
    );
    expect(screen.getByTestId("squares")).toHaveTextContent(/1 expected to leave today.*\+1 held up/u);
  });
});
