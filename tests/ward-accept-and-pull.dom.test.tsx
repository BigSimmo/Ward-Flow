// Q4 (D-330): the ward's accept dialog offers "Accept and pull bed" beside "Accept" when a ready bed
// fits now, and records the same two steps. Q2 (D-330): "Sex not recorded" is said, never blocks.
// Synthetic seed data only.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { WardFlowOverride, WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";
import { WardAcceptDialog } from "@/components/ward-management/ward/ward-answer-accept-dialog";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const WARD = unitById("gry-older-adult")!;
const TARGET = "WF-013";
const movement = seedWardFlowState().movements.find((m) => m.id === TARGET)!;

function dialog(props: Partial<Parameters<typeof WardAcceptDialog>[0]>) {
  render(
    <WardAcceptDialog
      movement={movement}
      patientName="SYNTHETIC, Test"
      unitId="rph-adult-secure"
      unitName={WARD.name}
      now={NOW_ANCHOR}
      extended={false}
      holdChoices={[{ extended: false, label: "standard" }]}
      dialogRef={createRef<HTMLDivElement>()}
      onChooseHold={() => {}}
      onCancel={() => {}}
      onConfirm={() => {}}
      {...props}
    />,
  );
  return screen.getByTestId("ward-accept-dialog");
}

describe("accept dialog (Q4, item 8)", () => {
  it("reads Accept referral and Accept, with no Accept and pull bed when no ready bed fits", () => {
    const shown = dialog({ canPullNow: false, onConfirmAndPull: () => {} });
    expect(screen.getByRole("dialog", { name: "Accept referral" })).toBeInTheDocument();
    expect(within(shown).getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(within(shown).queryByRole("button", { name: "Accept and pull bed" })).toBeNull();
    expect(shown).toHaveTextContent("Accepting does not allocate a bed.");
    expect(shown).not.toHaveTextContent(/in principle/u);
  });

  it("offers Accept and pull bed with one ready bed, and its note says so", () => {
    const pull = vi.fn();
    const shown = dialog({ canPullNow: true, onConfirmAndPull: pull });
    expect(shown).toHaveTextContent("Accept does not allocate a bed. Accept and pull bed pulls one now.");
    fireEvent.click(within(shown).getByRole("button", { name: "Accept and pull bed" }));
    expect(pull).toHaveBeenCalledTimes(1);
  });

  it("says Sex not recorded for a Female gender with sex not recorded, and still accepts", () => {
    const confirm = vi.fn();
    const shown = dialog({ movement: { ...movement, gender: "Female", sex: "Not recorded" }, onConfirm: confirm });
    expect(within(shown).getByTestId("ward-answer-sex-not-recorded")).toHaveTextContent(
      "Sex not recorded. Add it to the patient's details when known.",
    );
    fireEvent.click(within(shown).getByRole("button", { name: "Accept" }));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it("says nothing about sex when it is recorded", () => {
    const shown = dialog({ movement: { ...movement, gender: "Female", sex: "Female" } });
    expect(within(shown).queryByTestId("ward-answer-sex-not-recorded")).toBeNull();
  });
});

function Recorder({ events, children }: { events: WardFlowEvent[]; children: ReactNode }) {
  const flow = useWardFlow();
  const dispatch: WardCommandDispatch = (event) => {
    events.push(event);
    return flow.dispatch(event);
  };
  return <WardFlowOverride value={{ ...flow, dispatch }}>{children}</WardFlowOverride>;
}

function mount(unitId: string, events: WardFlowEvent[]) {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <Recorder events={events}>
        <WardScreen unitId={unitId} />
      </Recorder>
    </WardFlowProvider>,
  );
}

describe("Accept and pull bed on the ward home (Q4)", () => {
  it("is not offered on a ward with no ready bed", async () => {
    mount(WARD.id, []);
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    const shown = screen.getByTestId("ward-accept-dialog");
    expect(within(shown).queryByRole("button", { name: "Accept and pull bed" })).toBeNull();
  });

  it("records the accept, then the pull, when a ready bed fits", async () => {
    const events: WardFlowEvent[] = [];
    mount("bty-older-adult", events);
    fireEvent.click(await screen.findByTestId(`ward-accept-${TARGET}`));
    const shown = screen.getByTestId("ward-accept-dialog");
    fireEvent.click(within(shown).getByRole("button", { name: "Accept and pull bed" }));
    await waitFor(() => expect(events.map((event) => event.type)).toContain("PULL_PATIENT"));
    const types = events.map((event) => event.type);
    expect(types.indexOf("ACCEPT_IN_PRINCIPLE")).toBeGreaterThanOrEqual(0);
    expect(types.indexOf("ACCEPT_IN_PRINCIPLE")).toBeLessThan(types.indexOf("PULL_PATIENT"));
  });
});
