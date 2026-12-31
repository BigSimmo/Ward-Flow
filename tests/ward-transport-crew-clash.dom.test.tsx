/**
 * @vitest-environment jsdom
 *
 * FR-26 (Josh, 26 Dec 2026): a warning, never a block, when one crew is on two journeys whose recorded
 * times overlap. The CAD number is the only recorded crew identifier. Synthetic data only.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransportBookingForm } from "@/components/ward-management/transport/transport-booking-form";
import { crewClashWith, type CrewJourney } from "@/components/ward-management/ward-crew-clash";
import { CrewClashLine } from "@/components/ward-management/ward-crew-clash-line";
import { TYPED_TEXT_NOT_KEPT } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement, TransportJob } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { formatClock24 } from "@/components/ward-management/ward-clock";

const NOW = NOW_ANCHOR;
const board = vi.hoisted(() => ({ movements: [] as unknown[] }));
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useOptionalWardFlowSelect: (key: string) => (key === "movements" ? board : null),
}));
afterEach(cleanup);

function journey(id: string, job: Partial<TransportJob>): CrewJourney {
  return {
    id,
    transport: { id: `T-${id}`, provider: "Ambulance service", escortRequired: false, cadNumber: "CAD-4471", ...job },
  };
}
const clash = (a: Partial<TransportJob>, b: Partial<TransportJob>) =>
  crewClashWith(journey("a", a), [journey("a", a), journey("b", b)], NOW)?.id;

describe("one crew on two journeys (FR-26)", () => {
  it("warns when the same CAD number is on two journeys at overlapping recorded times", () => {
    expect(clash({ enRouteAt: NOW - 20 }, { enRouteAt: NOW - 5 })).toBe("b");
    expect(clash({ enRouteAt: NOW - 20, estimatedAt: NOW + 40 }, { estimatedAt: NOW + 30 })).toBe("b");
    expect(clash({ estimatedAt: NOW + 30 }, { enRouteAt: NOW - 20, estimatedAt: NOW + 40 })).toBe("b");
    expect(clash({ estimatedAt: NOW + 30 }, { estimatedAt: NOW + 30, cadNumber: "cad 4471" })).toBe("b");
  });

  it("asks about two pick-ups booked less than 30 minutes apart", () => {
    expect(clash({ estimatedAt: NOW + 30 }, { estimatedAt: NOW + 45 })).toBe("b");
  });

  it("claims nothing when the times do not meet or are not recorded", () => {
    expect(clash({ estimatedAt: NOW + 30 }, { estimatedAt: NOW + 61 })).toBeUndefined();
    expect(clash({ enRouteAt: NOW - 20 }, {})).toBeUndefined();
    expect(clash({}, {})).toBeUndefined();
  });

  it("claims nothing for a different or missing crew, or a journey that is over", () => {
    const moving = { enRouteAt: NOW - 20 };
    expect(clash(moving, { ...moving, cadNumber: "CAD-4472" })).toBeUndefined();
    expect(
      clash(moving, { ...moving, provider: "Patient transport service" as TransportJob["provider"] }),
    ).toBeUndefined();
    expect(clash({ ...moving, cadNumber: undefined }, { ...moving, cadNumber: undefined })).toBeUndefined();
    expect(
      clash({ ...moving, cadNumber: TYPED_TEXT_NOT_KEPT }, { ...moving, cadNumber: TYPED_TEXT_NOT_KEPT }),
    ).toBeUndefined();
    expect(clash(moving, { ...moving, arrivedAt: NOW - 1 })).toBeUndefined();
    expect(clash(moving, { ...moving, cancelledAt: NOW - 1 })).toBeUndefined();
  });

  it("says so on both jobs, naming the other only where the desk gives names", () => {
    const pair = [journey("a", { enRouteAt: NOW - 20 }), journey("b", { enRouteAt: NOW - 5 })];
    board.movements = pair;
    render(
      <>
        <CrewClashLine journey={pair[0]!} now={NOW} className="" testId="first" />
        <CrewClashLine journey={pair[1]!} now={NOW} className="" testId="second" nameOf={() => "Example, Person"} />
      </>,
    );
    expect(screen.getByTestId("first")).toHaveTextContent(
      "Same CAD number and overlapping time as another journey. Check the crew is not booked twice.",
    );
    expect(screen.getByTestId("second")).toHaveTextContent("as the journey for Example, Person.");
  });

  it("warns on the booking form and still lets the booking be saved", () => {
    board.movements = [journey("b", { enRouteAt: NOW - 5, estimatedAt: NOW + 60 })];
    const record = seedWardFlowState().movements.find((movement) => !movement.transport && !movement.closure)!;
    const onSubmit = vi.fn();
    render(
      <TransportBookingForm
        answers={{
          provider: "Ambulance service",
          escortRequired: false,
          escortType: undefined,
          cadNumber: "CAD-4471",
          transportLegalStatus: "voluntary",
          estimatedTime: formatClock24(NOW + 30),
          estimatedDay: undefined,
        }}
        onAnswers={() => {}}
        legalReason=""
        onLegalReason={() => {}}
        record={{ ...record, legalStatus: "Voluntary", legalForm: undefined, pullExpiresAt: undefined } as Movement}
        patientName="Example, Person"
        now={NOW}
        testIds={{ prefix: "t" }}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByTestId("t-transport-cad-crew-clash")).toHaveTextContent(/overlapping time as another journey/);
    screen.getByTestId("t-book-transport-confirm").click();
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
