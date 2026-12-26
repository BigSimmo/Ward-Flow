/**
 * ONE TRANSPORT PAPERWORK RULE (D-186 item 6, D-187 item 7, D-189 items 8(b) and 9(d); Q6 and Q28
 * of the clinical sign-off sitting, 13 Nov 2026).
 *
 * One rule reads the person's legal status (Legal now, then the booking), their form and both
 * sites, and says whether a transport or transfer order is needed and whether one is on file. The
 * collection check, the forms pack's order slot and the ED booking notice all read it, so there is
 * one order matcher in the app.
 *
 * ⚠️ NOT SIGNED. `TRANSPORT_PAPERWORK` is held as a setting, and its content is today's behaviour
 * until Josh signs the Q28 forms table (D-189 item 8(b)). Every screen that shows the check says
 * "not signed". Its starting content:
 * - a person who is not voluntary, or with no status recorded anywhere, needs an order
 *   (Josh, 9 Oct 2026: a voluntary transfer needs no forms; an unrecorded status still needs them);
 * - a voluntary person needs none;
 * - a same-site move is treated the same as a move between sites (D-187 item 7 leaves it open);
 * - a Form 4A or a Form 4C clears the check, whether it is the recorded form or an uploaded form
 *   (D-187 item 7, D-189 item 9(d)). Form 4B and the forms-pack slot stay open (D-187 item 7).
 *
 * Synthetic prototype. Not legal advice and not validated clinical decision support.
 */
import { TRANSPORT_PAPERWORK_STATUS_WORDS } from "@/components/ward-management/ward-transport-exception-words";
import { isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { formatInstantWithDay, isClockBreached, type Instant } from "@/components/ward-management/ward-clock";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import type { Movement, MovementUploadedForm, TransportLegalStatus } from "@/components/ward-management/ward-model";

/** Whether a job needs the transport paperwork, read from Legal now first, then the booking. */
export type PackRequirement = "required" | "not_required" | "unknown";

/** How the two ends of a move relate. "not_known" when either site is not recorded. */
type TransportSites = "same_site" | "different_site" | "not_known";

export type TransportPaperworkRow = {
  requirement: PackRequirement;
  sites: TransportSites;
  orderNeeded: boolean;
};

const REQUIREMENTS: readonly PackRequirement[] = ["required", "unknown", "not_required"];
const SITES: readonly TransportSites[] = ["same_site", "different_site", "not_known"];

/**
 * The paperwork table. Not signed (D-189 item 8(b)); Josh signs the real table at a later sitting
 * (Q28). One site rule is ruled (K15, Josh 4 Dec 2026): a move inside one site skips the order check.
 * Other rows are today's behaviour: a voluntary transfer needs no order, anything else does.
 */
export const TRANSPORT_PAPERWORK: {
  status: "not signed";
  /** The form codes that clear the order check (D-187 item 7). */
  acceptedOrderCodes: readonly string[];
  rows: readonly TransportPaperworkRow[];
} = {
  status: "not signed",
  acceptedOrderCodes: ["4A", "4C"],
  rows: REQUIREMENTS.flatMap((requirement) =>
    SITES.map((sites) => ({
      requirement,
      sites,
      orderNeeded: requirement !== "not_required" && sites !== "same_site",
    })),
  ),
};

export { TRANSPORT_PAPERWORK_STATUS_WORDS };

/** The one order matcher: an uploaded form named for one of the accepted codes. Group 1 is the code. */
export const TRANSPORT_ORDER_PATTERN = new RegExp(
  String.raw`\bForm\s*(${TRANSPORT_PAPERWORK.acceptedOrderCodes.join("|")})\b`,
  "i",
);

/**
 * The transport status the legal form in force gives (Legal now), by the named "not voluntary"
 * rule (D-186 item 4): a voluntary patient travels voluntarily; a person referred, detained or an
 * involuntary inpatient travels involuntarily. Undefined only when the record holds no status.
 */
export function legalNowTransportStatus(movement: Pick<Movement, "legalStatus">): TransportLegalStatus | undefined {
  if (movement.legalStatus === undefined) return undefined;
  return isNotVoluntary(movement.legalStatus) ? "involuntary" : "voluntary";
}

/**
 * Whether this job needs the transport forms pack, read from the legal form in force (Legal now)
 * and the booking. Josh, 9 Oct 2026: a voluntary transfer needs no forms; an unrecorded status
 * still needs the pack. Audit A4-12: Legal now decides first, so an unrecorded booking for a
 * voluntary patient no longer asks for the forms. "unknown" is a job with no status anywhere.
 */
export function packRequirement(movement: Pick<Movement, "legalStatus" | "transport">): PackRequirement {
  const inForce = legalNowTransportStatus(movement);
  const booked = movement.transport?.transportLegalStatus;
  if (inForce === "involuntary" || booked === "involuntary") return "required";
  if (inForce === "voluntary" || booked === "voluntary") return "not_required";
  return "unknown";
}

function transportSites(originSiteCode: string | undefined, destinationSiteCode: string | undefined) {
  if (originSiteCode === undefined || destinationSiteCode === undefined) return "not_known" as const;
  return originSiteCode === destinationSiteCode ? ("same_site" as const) : ("different_site" as const);
}

/**
 * Whether this move needs a transport or transfer order, from the table above: the person's legal
 * status (Legal now, then the booking) and both sites.
 */
export function transportOrderNeeded(
  movement: Pick<Movement, "legalStatus" | "transport">,
  originSiteCode: string | undefined,
  destinationSiteCode: string | undefined,
): boolean {
  const requirement = packRequirement(movement);
  const sites = transportSites(originSiteCode, destinationSiteCode);
  const row = TRANSPORT_PAPERWORK.rows.find((entry) => entry.requirement === requirement && entry.sites === sites);
  // A missing row asks for the order: the check warns rather than decides.
  return row?.orderNeeded ?? true;
}

/** The latest uploaded transport or transfer order, if any. */
export function uploadedTransportOrder(movement: Pick<Movement, "uploadedForms">): MovementUploadedForm | undefined {
  const forms = movement.uploadedForms ?? [];
  for (let index = forms.length - 1; index >= 0; index -= 1) {
    if (TRANSPORT_ORDER_PATTERN.test(forms[index]!.formName)) return forms[index];
  }
  return undefined;
}

/**
 * D-392 (Josh, 6 Dec 2026): true when the order on file is only an upload nobody has recorded as
 * sighted (no accepted order code is recorded). The check still passes; the words say "Uploaded, not sighted".
 */
export function uploadedTransportOrderUnsighted(movement: Pick<Movement, "legalForm" | "uploadedForms">): boolean {
  const position = currentLegalPosition(movement);
  const recorded = position.ended ? undefined : position.form?.code;
  if (recorded !== undefined && TRANSPORT_PAPERWORK.acceptedOrderCodes.includes(recorded)) return false;
  const order = uploadedTransportOrder(movement);
  return order !== undefined && !order.sighted;
}

/**
 * H-31 (Josh, 5 Dec 2026): the order check in words once a person records that they sighted the
 * latest uploaded order: "Sighted by J. Citizen at 3:42 pm". Undefined while nobody has. It says who
 * and when; it does not change whether the check passes (the paperwork rule above decides that).
 */
export function transportOrderSightedWords(
  movement: Pick<Movement, "uploadedForms">,
  now: Instant,
): string | undefined {
  const sighted = uploadedTransportOrder(movement)?.sighted;
  return sighted ? `Sighted by ${sighted.name} at ${formatInstantWithDay(sighted.at, now)}` : undefined;
}

/** Whether an accepted order is on file: the recorded form, or an uploaded form (D-189 item 9(d)). */
export function transportOrderOnFile(movement: Pick<Movement, "legalForm" | "uploadedForms">): boolean {
  // Audit H4: a form a person recorded as ended is history, so it is not the order on file.
  const position = currentLegalPosition(movement);
  const recorded = position.ended ? undefined : position.form?.code;
  if (recorded !== undefined && TRANSPORT_PAPERWORK.acceptedOrderCodes.includes(recorded)) return true;
  return uploadedTransportOrder(movement) !== undefined;
}

/**
 * D-332 (Josh, 2 Dec 2026), item 8: a recorded transport or transfer order whose typed end time has
 * passed still clears the check, but says so in words, as D-210 item 7 does ("Form 4C ended 3:42 pm").
 * Information only, never a block. Undefined when no such order is recorded, a person recorded it
 * ended, no end time is typed or it has not passed. Typed times only; nothing is calculated.
 */
export function transportOrderEndedWords(
  movement: Pick<Movement, "legalForm">,
  now: Instant,
  dayZero?: Date,
): string | undefined {
  const position = currentLegalPosition(movement);
  const code = position.ended ? undefined : position.form?.code;
  if (code === undefined || !TRANSPORT_PAPERWORK.acceptedOrderCodes.includes(code)) return undefined;
  if (position.dueAt === undefined || !isClockBreached(position.dueAt, now)) return undefined;
  return `Form ${code} ended ${typedClock(position.dueAt, now, dayZero)}`;
}

/** Whether the order check is open: an order is needed and none is on file. */
export function transportOrderMissing(
  movement: Pick<Movement, "legalStatus" | "transport" | "legalForm" | "uploadedForms">,
  originSiteCode: string | undefined,
  destinationSiteCode: string | undefined,
): boolean {
  return transportOrderNeeded(movement, originSiteCode, destinationSiteCode) && !transportOrderOnFile(movement);
}
