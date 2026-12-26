// R2-11-6 (Josh, 26 Dec 2026): once the same legal form saves for the same patient, its old "Not
// recorded" message closes. Another form's, or another patient's, stays. Synthetic data only.
import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { forgetJourneyUndoToasts, legalFormStepAbout } from "@/components/ward-management/ward-undo-journey-toasts";
import { ToastProvider, useToast } from "@/components/wf";

type Outcome = { status: "accepted" | "refused"; message?: string };
let send: (about: string, success: string, outcome: Outcome) => void = () => undefined;

function Page() {
  const toast = useToast();
  const { offer } = useUndoableStep({
    dispatch: () => undefined,
    rejections: [],
    now: 0,
    routeRole: "ed",
    toast,
  } as unknown as Parameters<typeof useUndoableStep>[0]);
  useEffect(() => {
    send = (refusalAbout, success, completion) =>
      offer({ success, refusalAbout } as Parameters<typeof offer>[0], { completion } as Parameters<typeof offer>[1]);
  });
  return null;
}

afterEach(() => {
  cleanup();
  forgetJourneyUndoToasts();
});

const about = (movementId: string, code: string) => legalFormStepAbout("written", movementId, code);
const say = (key: string, words: string, outcome: Outcome) => act(async () => send(key, words, outcome));

describe("a legal form's old Not recorded message", () => {
  it("closes when that form saves for that patient, and no other message does", async () => {
    render(
      <ToastProvider>
        <Page />
      </ToastProvider>,
    );
    await say(about("WF-1", "3C"), "a", { status: "refused", message: "First refusal" });
    await say(about("WF-1", "3A"), "b", { status: "refused", message: "Other form refusal" });
    await say(about("WF-2", "3C"), "c", { status: "refused", message: "Other patient refusal" });
    expect(screen.getByText(/First refusal/u)).toBeInTheDocument();

    await say(about("WF-1", "3C"), "Form 3C recorded", { status: "accepted" });
    expect(screen.queryByText(/First refusal/u)).toBeNull();
    expect(screen.getByText(/Other form refusal/u)).toBeInTheDocument();
    expect(screen.getByText(/Other patient refusal/u)).toBeInTheDocument();
  });
});
