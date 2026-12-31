import type { WfTone } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { isMissingContactMessage } from "./referral-submission";
import { recipientSummary } from "./ward-referral-drawer-model";

/** What the referral slide-out's footer says, from the inbox through to Send. Moved out of the drawer state hook. */
export function drawerFootStatus(f: {
  view: "new" | "inbox";
  inboxWard: { unit: { name: string }; toDecide: number } | undefined;
  inboxWardCount: number;
  sentReferralId: string | null;
  sentAt: Instant | null;
  now: Instant;
  recipientLabels: string[];
  /** Mock-up U35: names the missing pick ("No ward chosen yet"). */
  destType?: string;
  submissionAwaitingRecord: boolean;
  flowError: string | null;
  confirmationOpen: boolean;
  contactNeeded: number;
  /** The chosen ward that still needs a listed reason, in words, or null. */
  choiceError?: string | null;
  itemsLeft: number;
  itemsTotal: number;
  /** FORM-REF: gaps that warn in Before you send and never stop Send. */
  warningCount: number;
  /** Something is typed that no one else can see yet (a draft lives in this tab only). */
  dirty?: boolean;
}): { tone: WfTone; first: string; second: string; alert?: boolean } {
  if (f.view === "inbox") {
    return {
      tone: "info",
      first: f.inboxWard
        ? `${f.inboxWard.unit.name} inbox · ${f.inboxWard.toDecide} to decide`
        : "No referrals waiting",
      second: `${f.inboxWardCount} ${f.inboxWardCount === 1 ? "ward has" : "wards have"} referrals`,
    };
  }
  if (f.sentReferralId) {
    return {
      tone: "success",
      first: `Sent ${f.sentAt === null ? "" : formatInstantWithDay(f.sentAt, f.now)} · ${f.sentReferralId}`,
      second: `${f.recipientLabels.length} ${f.recipientLabels.length === 1 ? "location" : "locations"} notified`,
    };
  }
  if (f.submissionAwaitingRecord) {
    return {
      tone: "info",
      first: "Referral saved. Its record is not visible yet.",
      second: "Check the Referrals board before sending again.",
    };
  }
  const second = recipientSummary(f.recipientLabels, f.destType);
  // #823: a refused Send's "Enter your name…" line is a snapshot. The live contact count below takes
  // its place, so the warning goes as soon as the contact fields are valid, not at the next Send.
  const contactSnapshot = f.flowError !== null && isMissingContactMessage(f.flowError);
  if (f.flowError && !contactSnapshot) return { tone: "danger", first: f.flowError, second, alert: true };
  // Q27b and P6 (clinical sitting 26 Dec 2026): why Review and send is off.
  if (f.choiceError) return { tone: "warning", first: f.choiceError, second };
  // FORM-REF (Josh, 5 Nov 2026): contact details and the other operational gaps warn, never block.
  if (f.confirmationOpen) {
    return {
      tone: f.contactNeeded ? "warning" : "success",
      first: f.contactNeeded
        ? `Ready to send · ${f.contactNeeded} contact ${f.contactNeeded === 1 ? "detail" : "details"} not recorded`
        : "Ready to send",
      second,
    };
  }
  const progress =
    f.itemsLeft > 0 ? "" : f.warningCount ? `All required items in · ${f.warningCount} not recorded` : "All items in";
  return {
    tone: f.itemsLeft ? "neutral" : f.warningCount ? "warning" : "success",
    // Audit 11 Oct 2026: the same unit as Ready to send, so "4 of 9" and this line agree.
    // Audit three #40: while items are still needed the stepper and the checklist say how many, so
    // the foot names only who it goes to. D-339 smalls (55): half-typed work says "Not sent yet"
    // (DA-066): the rail says the draft is kept in this tab, so "not saved" was untrue.
    first: [progress, f.dirty ? "Not sent yet" : ""].filter(Boolean).join(" · "),
    second,
  };
}

/** P051: the rail heading only claims "Ready to send" once nothing is left. */
export function drawerRailHeading(itemsLeft: number): string {
  return itemsLeft > 0 ? "Before you send" : "Ready to send";
}
