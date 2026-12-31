import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { formatElapsed, minutesUntil, type Instant } from "@/components/ward-management/ward-clock";
import { lookupCatchment } from "@/components/ward-management/ward-catchment";
import {
  NOT_RECORDED_LABEL,
  TRAVEL_BAND_LABELS,
  TRAVEL_BANDS,
  unitTravelBand,
  type TravelBand,
} from "@/components/ward-management/ward-distance";
import {
  bedCountAgeMinutes,
  candidateReason,
  placementFit,
  referralEligibility,
  staleCountWords,
  type EligibilityVerdict,
  type ReadyBedsLookup,
} from "@/components/ward-management/ward-eligibility";
import {
  HOME_REGION_NOT_RECORDED,
  SUBURB_UNKNOWN_REASONS,
  suburbUnknownLabels,
} from "@/components/ward-management/ward-model";
import {
  EXPECT_RECONSIDER_AFTER_MINUTES,
  OVERDUE_AFTER_ANY_TIER_MINUTES,
  OVERDUE_AFTER_MINUTES_BY_TIER,
} from "@/components/ward-management/ward-operational-defaults";
import { PLACE_NOT_RECORDED, placeDisplayName } from "@/components/ward-management/ward-place-names";
import { unitHasLockedBeds, unitHasOpenBeds } from "@/components/ward-management/ward-bed-designation";
import { AGE_NOT_KNOWN, type ReferralAgeBand } from "@/components/ward-management/ward-model-vocabulary";
import type { CommunityReferralPurpose } from "@/components/ward-management/ward-model-referral-parts";
import type {
  Cohort,
  CommunityDeclineReason,
  Movement,
  Referral,
  DeclineReason,
  ReferralDestination,
  ReferralDestinationKind,
  ReferralPurpose,
  Unit,
  WardReferralDestination,
  ReferralAddressing,
  ReferralState,
  ReferralSuburb,
} from "@/components/ward-management/ward-model";

/**
 * D-30 (owner, 6 October 2026): a transfer from a psychiatric ward at another hospital needs the
 * central bed coordinator to accept it. The receiving ward can still decline, and a move between
 * two wards on the same site is not an inter-hospital transfer. An origin or destination that
 * cannot be placed on a site is treated as another hospital, so the gate fails closed.
 */
export function wardTransferNeedsCoordinator(
  referral: Pick<Referral, "source" | "originUnitId">,
  destinationUnitId: string,
  units: readonly Pick<Unit, "id" | "siteCode">[],
): boolean {
  if (referral.source !== "psychiatric_ward" && referral.source !== "inter_hospital") return false;
  const originSite = units.find((unit) => unit.id === referral.originUnitId)?.siteCode;
  const destinationSite = units.find((unit) => unit.id === destinationUnitId)?.siteCode;
  return originSite === undefined || destinationSite === undefined || originSite !== destinationSite;
}

/**
 * Phase 7 (spec "The front door", D10): every unit in `units`, each paired with its eligibility
 * verdict against `referral` — NEVER a truncated list. The match view lists the beds that accept
 * this referral, and for every bed that does not, the single reason; a coordinator needs to see
 * the whole network, not a shortlist someone else already narrowed.
 *
 * `referralCandidates` never sorts, filters or ranks — it preserves exactly the order `units`
 * arrives in. The caller supplies units in the site table's own order (`allUnits()` in
 * `ward-sites.ts`), the same fixed order the morning page uses. Sorting by suitability here would
 * read as a recommendation, and D10 is explicit that this view shows candidates and a human
 * decides — it never allocates, never ranks, never suggests which bed is best.
 */
/**
 * The referral's own state, DERIVED from its destinations rather than stored beside them.
 *
 * Two homes for one fact is how a referral comes to say "queued" while a destination it holds says
 * "accepted", and nothing notices — so there is one home, and this reads it.
 *
 *   accepted — a destination accepted, AND no non-community destination is still `"queued"` (see
 *              RB5 below for why a still-open ward or ED arm holds this back even when a community
 *              arm has already accepted). FD-22 cancels every other COMPETING (non-community)
 *              destination the moment a non-community one accepts, so there is never a second bed
 *              acceptance.
 *   declined — EVERY destination declined. One ward saying no is not a declined referral (FD-24);
 *              that is the case this function exists to get right.
 *   queued   — anything else, including a referral with one decline and two still waiting, and a
 *              referral whose only accepted arm is a community team while a ward or ED arm is
 *              still waiting to answer.
 *
 * `cancelled` is deliberately not a referral state. A destination is cancelled by somebody else's
 * acceptance; the referral that happened to is accepted, which is the more useful thing to say.
 *
 * ⚠️ **RB5 (item 16): A COMMUNITY ACCEPTANCE IS NEVER A BED ACCEPTANCE WHILE A BED QUESTION IS
 * STILL OPEN.** A community team may now accept its own arm (`ACCEPT_REFERRAL` permits `community`)
 * — but "community referral means a patient is about to be discharged" (owner ruling 2026-09-01,
 * the same one that already exempts a community arm from FD-22 cancellation, in the reducer's
 * `ACCEPT_REFERRAL` case). If accepting it also flipped `referralState` to `"accepted"` while a
 * ward or ED destination is still `"queued"`, every guard that reads this function to mean "a bed
 * is settled" — `RECORD_REFERRER_WITHDRAWAL`'s "already accepted, so it cannot be withdrawn"
 * refusal among them — would wrongly lock out a ward or ED that has not answered yet, over a
 * follow-up commitment that was never competing with them.
 *
 * **But a non-community destination that has already been decided (declined, or cancelled by an
 * earlier acceptance) is not "still open", and must not hold a community acceptance back either** —
 * that is the case a ward already having declined, with the community team then accepting, decides.
 * So the test is narrower than "any non-community destination exists": it is "a non-community
 * destination is still QUEUED, genuinely awaiting an answer". Once none is, a destination that HAS
 * accepted — community included — is the referral's outcome, exactly as it always was.
 */
/**
 * WHICH FRONT-DOOR ROLE SENT THIS REFERRAL — the referrer's own side, for "a referrer may cancel
 * their own referral" (owner, 4 October 2026: the community team and the ED may record a withdrawal
 * "if they are cancelling their referral").
 *
 * Mirrors the one pairing `RECEIVE_REFERRAL` enforces (R9, owner item 23): only `ed_medical` is
 * raised as `ed`; every other source, GP and ward transfer included, is raised as `community`. The
 * referral records no team or department identity beyond that, so this answers at role level only.
 * The one source raised either way (`ed_medical`, which a community intake may also raise) resolves
 * to `ed`; the coordinator can still record that withdrawal for them.
 */
export function referralSenderRole(referral: Referral): "ed" | "community" {
  return referral.source === "ed_medical" ? "ed" : "community";
}

const NON_WITHDRAWABLE_STAGES = ["moving", "arrived", "closed"] as const;

/**
 * S2-14: Whether a movement is still in a withdrawable state.
 * Refuses once the patient is in transit ("moving"), arrived, or closed,
 * or if transport has physically collected the patient.
 */
function movementWithdrawable(movement: Movement): boolean {
  if (movement.closure !== undefined) return false;
  if (movement.transport?.collectedAt !== undefined) return false;
  if ((NON_WITHDRAWABLE_STAGES as readonly string[]).includes(movement.stage)) return false;
  return true;
}

/**
 * Whether the whole-referral withdrawal (`RECORD_REFERRER_WITHDRAWAL` with no `destinationKind`)
 * would be accepted — the reducer's own refusals, read once so a screen does not offer a
 * control the reducer would refuse.
 */
export function referralWithdrawable(referral: Referral, movements?: readonly Movement[]): boolean {
  if (movements) {
    const linkedMovements = movements.filter((m) => m.referralId === referral.id);
    if (linkedMovements.some((m) => !movementWithdrawable(m))) {
      return false;
    }
  }

  if (referralState(referral) === "accepted") return false;
  if (
    referral.destinations?.some(
      (addressing) => addressing.destination.kind !== "community_team" && addressing.withdrawnAt !== undefined,
    )
  ) {
    return false;
  }
  const nonWithdrawn = referral.destinations?.filter((addressing) => addressing.withdrawnAt === undefined) ?? [];
  if (nonWithdrawn.length === 0 || nonWithdrawn.every((addressing) => addressing.state !== "queued")) {
    // Q13 (26 Dec 2026): a referral every ward declined stays listed until a person closes it here.
    return referralAllWardsDeclined(referral);
  }
  return true;
}

/**
 * M14(b) (mechanics and clock audit; D-210 (Josh, 14 Nov 2026)): whether a ward or an emergency
 * department has said yes. A community team's yes never competes for the placement (RB5), so it
 * never makes a ward's own answer "already accepted elsewhere". `referralState` reads "accepted"
 * once a community team has said yes and nothing else is open, which is right for the referral's
 * outcome and wrong for the ward's accept and decline guards.
 */
export function bedPlacementAccepted(referral: Referral): boolean {
  return referral.destinations.some(
    (addressing) => addressing.destination.kind !== "community_team" && addressing.state === "accepted",
  );
}

/** R2-15-07: an ED review request its own ED closed, by recording the arrival or asking for a bed. */
export function edReviewClosedByEd(addressing: Pick<ReferralAddressing, "state" | "closedByEd">): boolean {
  return addressing.state === "cancelled" && addressing.closedByEd !== undefined;
}

/**
 * R2-15-07: closes the ED review still waiting at one department, in the form a ward's acceptance
 * closes it (D-179 item 5): `cancelled`, with the time. Only that ED's own line changes.
 */
export function closeEdReview(
  referral: Referral,
  closedByEd: NonNullable<ReferralAddressing["closedByEd"]>,
  now: Instant,
  edId?: string,
): Referral {
  const closes = (line: ReferralAddressing) =>
    line.destination.kind === "emergency_department" &&
    line.destination.purpose === "psychiatric_review" &&
    (edId === undefined || line.destination.edId === edId) &&
    isAwaitingAnswer(line);
  if (!referral.destinations.some(closes)) return referral;
  return {
    ...referral,
    destinations: referral.destinations.map((line) =>
      closes(line) ? { ...line, state: "cancelled" as const, decidedAt: now, closedByEd } : line,
    ),
  };
}

/**
 * R2-15-07: the ED closed its review and no bed journey now stands for this person, so they are
 * still the ED's: every list of people in the ED or needing a bed must keep them. A journey that
 * did not proceed hands them back, unless the ED recorded an outcome or that they left.
 */
export function edStillHoldsPerson(referral: Referral, movements: readonly Movement[]): boolean {
  return (
    referral.destinations.some(edReviewClosedByEd) &&
    !movements.some(
      (movement) =>
        movement.referralId === referral.id &&
        (movement.closure?.outcome !== "did_not_proceed" ||
          movement.edOutcome !== undefined ||
          movement.leftDepartmentAt !== undefined),
    )
  );
}

function journeyEnded(movement: Movement): boolean {
  return (
    movement.closure !== undefined ||
    movement.stage === "arrived" ||
    movement.edOutcome !== undefined ||
    movement.leftDepartmentAt !== undefined
  );
}

/** R2-15-07: nothing on this referral waits for an answer, because the ED closed its review. */
export function referralClosedByEd(referral: Referral): boolean {
  return (
    referral.destinations.some(edReviewClosedByEd) &&
    !referral.destinations.some((addressing) => addressing.state === "accepted" || isAwaitingAnswer(addressing))
  );
}

export function referralState(referral: Referral): ReferralState {
  const nonCommunityStillOpen = referral.destinations.some(
    (addressing) => addressing.destination.kind !== "community_team" && isAwaitingAnswer(addressing),
  );
  // While a bed question is genuinely still open, a community arm's own answer cannot be the
  // referral's outcome -- so it is excluded from "decisive" and only the non-community arms (which,
  // by definition here, include the still-open one) decide. Once nothing non-community is open,
  // every arm -- community included -- is back in play.
  const decisive = nonCommunityStillOpen
    ? referral.destinations.filter((addressing) => addressing.destination.kind !== "community_team")
    : referral.destinations;
  if (decisive.some((addressing) => addressing.state === "accepted")) return "accepted";
  // A withdrawn arm (O-17.11: `withdrawnAt` set, `state` still "queued") is settled, not awaiting an
  // answer -- so it neither holds the referral "queued" nor counts as a decline. "Declined" needs at
  // least one genuine decline and no arm left genuinely awaiting an answer; a referral whose arms are
  // all withdrawn (no decline at all) stays "queued", never "declined by all".
  if (
    decisive.length > 0 &&
    decisive.some((addressing) => addressing.state === "declined") &&
    // An ED that took the person in did not decline them.
    !decisive.some(edReviewClosedByEd) &&
    decisive.every((addressing) => !isAwaitingAnswer(addressing))
  ) {
    return "declined";
  }
  return "queued";
}

/**
 * Audit 2 E-12: the referrer withdrew this referral and nothing on it is still awaiting an answer
 * or accepted. `referralState` keeps such a referral "queued" (or "declined" when one arm had
 * already declined), which is right for its counts but wrong as a description of it.
 */
export function referralWithdrawn(referral: Referral): boolean {
  return (
    referral.destinations.some((addressing) => addressing.withdrawnAt !== undefined) &&
    !referral.destinations.some((addressing) => addressing.state === "accepted" || isAwaitingAnswer(addressing))
  );
}

/**
 * R-BEDS-13, widened by the clinical sitting (26 Dec 2026, Q13): a referral that every asked ward
 * declined stays in the coordinator's queue until it is placed, closed or handed back, whoever sent
 * it, so someone is still asked to find a bed. Derived from the record alone (no new record):
 * declined, nothing accepted or withdrawn.
 * Kept here, beside `referralState`, so the shell's count reads it without the board's modules.
 */
export function referralAllWardsDeclined(referral: Referral): boolean {
  const wards = referral.destinations.filter((arm) => arm.destination.kind === "psychiatric_ward");
  const closedAt = referral.closedAfterDeclines?.at;
  // A person closed it after the last answer; a ward asked and declining since then opens it again.
  if (closedAt !== undefined && wards.every((arm) => (arm.decidedAt ?? 0) <= closedAt)) return false;
  return (
    wards.length > 0 &&
    referralState(referral) === "declined" &&
    !referralWithdrawn(referral) &&
    wards.every((arm) => arm.state === "declined" || arm.withdrawnAt !== undefined)
  );
}

/**
 * ONE DESTINATION, STILL AWAITING AN ANSWER. `state === "queued"` alone is not enough.
 *
 * `RECORD_REFERRER_WITHDRAWAL` stamps `withdrawnAt` on every destination still `queued` at that
 * moment and deliberately leaves `state` untouched (O-17.11, see that event's own reducer case):
 * exactly one switch in `src` covers `addressing.state` and it carries no `never` guard, so a
 * fifth state would have bought almost no compiler help — every existing `=== "queued"` comparison
 * would silently keep its old meaning, and a withdrawn destination would go on reading as open,
 * expected, or worklisted forever. `withdrawnAt` is a FIELD, not a state, and it changes nothing
 * by default — which is exactly why every reader deciding "is this still open" must opt in here
 * rather than repeating `addressing.withdrawnAt === undefined` inline.
 *
 * This is the one home for that opt-in. `referralState` above, and `edExpectsFor`, `edArrivedFor`,
 * `edReferralsFor` and `referralQueueOrder` below, all read it; `referralAddressingStateLabel` checks the same field
 * directly for the same reason, and `isAwaitingTeamAnswer` (`community-derivations.ts`) delegates
 * here rather than holding a second copy of the rule.
 */
export function isAwaitingAnswer(addressing: Pick<ReferralAddressing, "state" | "withdrawnAt">): boolean {
  return addressing.state === "queued" && addressing.withdrawnAt === undefined;
}

/**
 * R2-3-20: every ward asked has declined, whatever sent the referral. A withdrawn ask is not an
 * answer and is left out; a ward still to answer, or one that accepted, makes this false.
 */
export function everyAskedWardDeclined(referral: Pick<Referral, "destinations">): boolean {
  const asked = referral.destinations.filter(
    (arm) => arm.destination.kind === "psychiatric_ward" && arm.withdrawnAt === undefined,
  );
  return asked.length > 0 && asked.every((arm) => arm.state === "declined");
}

/**
 * When this referral was decided: the LATEST decision across its destinations.
 *
 * Latest rather than earliest, because the board sorts "most recently decided first" and a
 * referral is not finished with until its last destination has answered or been cancelled. A
 * referral with no decided destination has no decided time, and says so with `undefined` rather
 * than a zero that would sort as the beginning of the demo day.
 */
export function referralDecidedAt(referral: Referral): Instant | undefined {
  const times = referral.destinations
    .map((addressing) => addressing.decidedAt ?? addressing.withdrawnAt)
    .filter((at): at is Instant => at !== undefined);
  return times.length > 0 ? Math.max(...times) : undefined;
}

/** The destination that accepted, preferring the bed/ward acceptance. FD-22 no longer guarantees
 *  "at most one": the community arm is exempt from cancellation and from the second-acceptance
 *  refusal (RB5), so a ward+community referral can hold TWO accepted arms. A community acceptance is
 *  discharge follow-up, never the bed placement — so the non-community acceptance (the ward/ED answer
 *  that names the placement) is reported first, and a community acceptance is the outcome only when
 *  no non-community arm accepted. */
export function acceptedAddressing(referral: Referral): ReferralAddressing | undefined {
  return (
    referral.destinations.find(
      (addressing) => addressing.state === "accepted" && addressing.destination.kind !== "community_team",
    ) ?? referral.destinations.find((addressing) => addressing.state === "accepted")
  );
}

/** Every destination that declined, in the order the referral holds them. Plural because FD-24
 *  lets several decline while the referral stays live, and a screen showing only the first would
 *  be hiding refusals that were actually given. */
export function declinedAddressings(referral: Referral): ReferralAddressing[] {
  return referral.destinations.filter((addressing) => addressing.state === "declined");
}

/** Every destination cancelled by somebody else accepting (FD-22). Never a decision by anyone —
 *  see `ReferralAddressing`. */
export function cancelledAddressings(referral: Referral): ReferralAddressing[] {
  return referral.destinations.filter((addressing) => addressing.state === "cancelled");
}

/** Where a referral was sent, for display. Never a decision — see `referralState` for that. */
export function referralDestinationLabels(referral: Referral): string[] {
  return referral.destinations.map((addressing) => referralDestinationLabel(addressing.destination));
}

/** Human label for where a referral is addressed. Exhaustive by `switch` on the union, so a fifth
 *  destination cannot be added without this failing to compile. */
export function referralDestinationLabel(destination: ReferralDestination): string {
  if (destination.kind === "psychiatric_ward" && destination.unitId) {
    // F-41 (A9-32): the ward's name, never its internal id ("Ward · rph-older-adult"). The id shows
    // only for a ward the network does not list. Name only, through the one place-name reader
    // (single-source guard).
    const name = placeDisplayName(destination.unitId);
    return name === PLACE_NOT_RECORDED ? `Ward · ${destination.unitId}` : name;
  }
  // ⚠️ AN ED DESTINATION CARRIES ITS PURPOSE INTO EVERY LABEL, ON THE OWNER'S RULING OF
  // 2026-09-03: "it is not a bed request when a patient is referred to the ED from community or
  // from another ED doctor."
  //
  // This function used to return the KIND alone, so a declined ED row rendered as
  // "Emergency department: No suitable bed" whatever the referral had actually asked for — a
  // request for psychiatric review, read back as a refused bed.
  //
  // ⚠️ THE RULE WAS ALREADY WRITTEN DOWN AND THIS CALLER DID NOT FOLLOW IT.
  // `referralPurposeLabel` below states it as a SAFETY rule, not a presentational one: every row
  // showing an ED referral must show the purpose, because since the FD-18 correction every
  // referral is declinable — so a declinable row with no stated purpose is indistinguishable from
  // a bed request. That is the conflation the whole `purpose` axis exists to prevent, and the
  // label that every board composes its rows from was the one place still dropping it.
  //
  // Derived from `referralPurposeLabel`, never respelled here — one home for that wording, so the
  // ED's own screen and every board that names a destination cannot drift apart.
  if (destination.kind === "emergency_department") {
    // ⚠️ PARENTHESES, NOT AN EM DASH, and the reason is visible only in situ: the boards prefix
    // these lines with their own em dash — "Also refused — <label>: <reason>" — so a dash here
    // produced "Also refused — Emergency department — For psychiatric review: ...", where the
    // two dashes carry different meanings and the reader has to guess which clause is which.
    return `${referralDestinationKindLabel(destination.kind)} (${inParentheses(referralPurposeLabel(destination.purpose))})`;
  }
  // D-74: a community arm says what it is for too, so a follow-up is never read as an admission ask.
  if (destination.kind === "community_team") {
    return `${referralDestinationKindLabel(destination.kind)} (${inParentheses(communityReferralPurposeLabel(communityPurposeOf(destination)))})`;
  }
  // Item 28 (D-305): one phrase everywhere for the arm the bed coordinator places.
  if (destination.coordinatorToPlace) return COORDINATOR_TO_PLACE;
  return referralDestinationKindLabel(destination.kind);
}

/** Review 5 Nov 2026: a purpose read mid-line takes a small first letter: "(for psychiatric review)". */
function inParentheses(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/** D-74: a community arm's purpose; an arm saved before D-74 reads as follow-up. */
export function communityPurposeOf(destination: { purpose?: CommunityReferralPurpose }): CommunityReferralPurpose {
  return destination.purpose ?? "follow_up";
}

/** D-74: the words for each community purpose, the same on every screen. */
export function communityReferralPurposeLabel(purpose: CommunityReferralPurpose): string {
  return purpose === "assess_for_admission" ? "Assess for admission" : "Community follow-up";
}

/**
 * The same label, from a KIND alone — for the one caller that legitimately holds a kind and
 * nothing else.
 *
 * **This exists because the alternative was a fabricated destination, and that fabrication became a
 * compile error the moment the ED arm gained `edId` and `purpose`.** `labelFor`
 * (`referral-destination-options.ts`) holds a kind while the referrer has not yet answered the bed
 * questions, and satisfied the whole-destination parameter above by inventing one — a ward arm
 * filled with `SEXES[0]` and two `false`s, or a bare `{ kind }` for the other two. The comment
 * there said the invented value "reaches nothing but the `switch` on `kind`", which was true and is
 * exactly the problem: a value nobody chose, correct only for as long as nothing read it.
 *
 * No label has ever depended on anything but the kind, so this is the honest signature and the
 * function above is now a one-line adapter for callers holding a whole destination. Still
 * exhaustive by `switch`, so a fourth kind cannot be added without this failing to compile.
 */
export function referralDestinationKindLabel(kind: ReferralDestinationKind): string {
  switch (kind) {
    case "psychiatric_ward":
      return "Psychiatric ward";
    case "emergency_department":
      return "Emergency department";
    case "community_team":
      return "Community team";
  }
}

/**
 * WHY a referral was addressed to an emergency department, in words a clinician reads.
 *
 * ⚠️ **EVERY ROW SHOWING AN ED REFERRAL MUST SHOW THIS, and it is a safety rule rather than a
 * presentational preference.** The spec's `FD-18` correction (2026-08-30) is explicit: the three ED
 * flows are no longer told apart by what they forbid — every referral is declinable, the ward's
 * medical notification included — so the only thing distinguishing them is **what the row is FOR.**
 * A declinable row with no stated purpose is indistinguishable from a bed request, which is the
 * conflation the whole `purpose` axis exists to prevent.
 *
 * Exhaustive by `switch` over `REFERRAL_PURPOSES`, so a fourth purpose cannot reach a screen
 * without a human deciding what it is called there.
 */
export function referralPurposeLabel(purpose: ReferralPurpose): string {
  switch (purpose) {
    case "bed":
      return "Asking for a bed";
    case "psychiatric_review":
      return "For psychiatric review";
    case "medical_assessment":
      return "For medical assessment";
  }
}

/** The ED arm, named so signatures can require it — the same service `WardReferralDestination`
 *  performs for the ward arm, and derived from the union rather than restated. */
type EdReferralDestination = Extract<ReferralDestination, { kind: "emergency_department" }>;

/**
 * One referral as an emergency department's own board sees it: the referral, the single addressing
 * that names THIS department, and that addressing's destination already narrowed to the ED arm.
 *
 * The narrowed arm is carried rather than re-derived because every consumer needs `purpose` and
 * none of them should have to re-run the narrowing to get it — a screen that re-narrows is a screen
 * that can narrow differently.
 */
export type EdAddressedReferral = {
  readonly referral: Referral;
  readonly addressing: ReferralAddressing;
  readonly destination: EdReferralDestination;
};

/**
 * Every referral addressed to ONE department for ONE purpose, still waiting for that department to
 * answer. The one selector both ED-hub lists are built from.
 *
 * ⚠️ **TWO FIELDS, NEVER ONE, AND THAT IS THE `FD-18` GUARD ITSELF.** A ward→ED medical
 * notification and ED psychiatry's self-addressed review request carry the SAME `edId` — they are
 * raised by parties at the same hospital, about a patient in the same department — and differ only
 * in `purpose`. Matching on `edId` alone drops the ward's medical notification straight into the
 * psychiatry inbox, and it does so silently, because every other field agrees.
 *
 * ⚠️ **AND THE WORKAROUND THIS REPLACES, FOUND AND REFUSED RATHER THAN SHIPPED** (recorded on
 * `REFERRAL_PURPOSES` in `ward-model.ts`): inferring "addressed to itself" from
 * `originSiteCode === department.siteCode`. That compiles, reads correctly, and is wrong on exactly
 * the case the spec names, because a psychiatric ward at the same hospital shares the site code.
 * **`originSiteCode` is not read here and must never be.**
 *
 * **Scoped to `queued`**, because both lists are worklists: an addressing that has already answered
 * is not something this department still owes anybody. `referralState` is deliberately NOT
 * consulted — `FD-24` means another destination declining leaves this one live, and reading the
 * referral's derived overall state here would hide a review this department still has to do behind
 * a ward's refusal somewhere else.
 *
 * **Ordered by `raisedAt`, earliest first, and that is a comparison between two stored instants —
 * it reads no clock and computes no duration.** The elapsed figures the hub shows come from
 * `referralClocks` below, which takes a single `now` from the caller for exactly that reason.
 *
 * ⚠️ This sentence used to end *"see this screen's own note on why no elapsed figure appears on
 * it"* — and that note has been deleted, so the pointer named a place that no longer existed. It is
 * the comments-that-recruit failure: a comment whose truth lives in ANOTHER file decays when that
 * file changes and nothing local ever goes red. Reported by Ward Referrals, who owns the screen.
 */
/**
 * Whether this person is IN the emergency department, as the model can currently tell.
 *
 * 🔴 **`inDepartmentAt ?? triagedAt`, AND THE IMPLICATION RUNS ONE WAY ONLY.** Triage implies
 * presence — nobody is triaged in absentia — so a triaged referral has arrived whether or not any
 * clinician pressed the button. **The converse is false: an arrival says nothing about whether
 * triage has happened**, which is the whole reason `RECORD_ARRIVED_IN_DEPARTMENT` exists as a
 * separate fact. ⚠️ **Do not "tidy" this into a two-way alias.** The moment arrival is read as
 * implying triage, a patient marked present on the ambulance ramp becomes triaged by inference, and
 * the department clock starts from a triage that never happened.
 *
 * ⚠️ **AND IT MUST NOT BE READ AS `inDepartmentAt` ALONE.** Every referral that predates the expects
 * work records presence through `triagedAt` and carries no `inDepartmentAt` at all, so dropping the
 * fallback turns each of them into an expect on first render — **silently, because an empty
 * Referrals list beside a full Expects list is exactly what this feature is built to be able to
 * show.** There is no state of that screen that would look wrong.
 *
 * 🔴 **THIS SENTENCE USED TO COUNT THEM — "all four ED-addressed referrals in the seed" — AND MY OWN
 * NEXT COMMIT MADE IT FALSE.** Seeding the two demonstration expects took the population to six, of
 * which two are deliberately untriaged. Two commits apart, same author, same afternoon. **The count
 * was never the load-bearing part; the one-way implication is.** Written without a number now, so
 * the next row cannot age it — see `ward-movements.ts` for the rows themselves, which state their
 * own absence rather than being counted from here
 */
export function hasArrivedInDepartment(referral: Pick<Referral, "inDepartmentAt" | "triagedAt">): boolean {
  return (referral.inDepartmentAt ?? referral.triagedAt) !== undefined;
}

/**
 * How long an expect may wait before the screen asks somebody to reconsider it.
 *
 * **72 hours, and the figure is the product owner's own, given on 2026-09-07:** *"If it has been 72
 * hours, flag it to reconsider."* ⚠️ **A FLAG TO RECONSIDER — never a removal, never an alert.** The
 * patient stays on the list; the row says a human needs to make a decision about them. **A referral
 * that quietly disappeared because software decided nobody was coming is precisely the wrong
 * behaviour**, and any threshold not given by him would have been invented.
 */
export { EXPECT_RECONSIDER_AFTER_MINUTES };

/**
 * The EXPECTS for one emergency department's psychiatry team — referred here, not here yet.
 *
 * Product owner, 2026-09-07: *"any patient referred to an ED, i.e. from community, who is not
 * physically in the ED but on the way at some point is an expect"*, and *"When expects arrive and
 * are marked as arrived, they become referrals."*
 *
 * ⚠️ **AN ACCEPTED REFERRAL IS STILL AN EXPECT, WHICH IS WHY THIS CANNOT REUSE `edReferralsFor`.**
 * That selector is a worklist and keeps only `queued` rows, so a row leaves it the moment somebody
 * answers. **Accepting a referral does not make anybody arrive** — and if expects behaved that way,
 * a patient would vanish from every screen in the gap between "we have accepted them" and "they
 * have walked in", which is exactly the gap where people are forgotten. Owner's ruling, same date.
 *
 * A DECLINED row is not an expect: nobody is on their way to a department that said no.
 *
 * ⚠️ **ORDERED BY WAIT TIME, OLDEST FIRST — HIS INSTRUCTION, NOT MINE.** I recommended urgency
 * first and then wait; he answered *"Order by wait time"*. Recorded here because a later reader
 * would otherwise read the absence of urgency ordering as an oversight and "fix" it.
 */
export function edExpectsFor(
  referrals: readonly Referral[],
  edId: string,
  purpose: ReferralPurpose,
  movements: readonly Movement[] = [],
): EdAddressedReferral[] {
  const expects: EdAddressedReferral[] = [];
  for (const referral of referrals) {
    if (hasArrivedInDepartment(referral)) continue;
    for (const addressing of referral.destinations) {
      const destination = addressing.destination;
      if (destination.kind !== "emergency_department") continue;
      if (destination.edId !== edId) continue;
      if (destination.purpose !== purpose) continue;
      // ⚠️ `accepted` is admitted on its own terms (an accepted addressing is still an
      // expect until arrival). Anything else must be an addressing still awaiting an answer — a
      // withdrawn one, though still `state === "queued"`, is neither.
      // R2-15-07: nor does asking for a bed make anybody arrive.
      const held = edReviewClosedByEd(addressing) && edStillHoldsPerson(referral, movements.filter(journeyEnded));
      if (addressing.state !== "accepted" && !isAwaitingAnswer(addressing) && !held) continue;
      expects.push({ referral, addressing, destination });
    }
  }
  return expects.sort((a, b) => a.referral.raisedAt - b.referral.raisedAt || byRecordOrder(a.referral, b.referral));
}

/**
 * The people who are HERE — the mirror of `edExpectsFor` over the SAME population, split by arrival.
 *
 * 🔴 **THIS EXISTS BECAUSE A PATIENT COULD FALL BETWEEN THE TWO LISTS, AND IT TOOK ONE CLICK.**
 * `edExpectsFor` admits `queued` AND `accepted` — the owner ruled that accepting does not make
 * anybody arrive. The ED screen's Referrals list was built on `edReferralsFor`, a WORKLIST that
 * admits `queued` only. So an ACCEPTED referral whose patient had arrived was excluded from Expects
 * (they are here) and excluded from Referrals (not queued): **present in the building and on
 * neither list.** The Expects row offers "Mark arrived" on accepted rows and the reducer has no
 * state guard, so one click on an accepted expect made that patient invisible to the department
 * treating them.
 *
 * ⚠️ **AND THE PARTITION GUARD DID NOT SEE IT**, because its coverage population was built from
 * `state === "queued"` alone — the same narrowing as the bug. Found by an adversarial review that
 * EXECUTED these selectors against the real seed instead of reading the test.
 *
 * **The two selectors now take one population and one predicate, from opposite sides.** That is
 * what makes "nobody in both, nobody in neither" true by construction rather than by agreement
 * between two filters somebody has to keep in step.
 */
export function edArrivedFor(
  referrals: readonly Referral[],
  edId: string,
  purpose: ReferralPurpose,
  movements: readonly Movement[] = [],
): EdAddressedReferral[] {
  const here: EdAddressedReferral[] = [];
  for (const referral of referrals) {
    if (!hasArrivedInDepartment(referral)) continue;
    for (const addressing of referral.destinations) {
      const destination = addressing.destination;
      if (destination.kind !== "emergency_department") continue;
      if (destination.edId !== edId) continue;
      if (destination.purpose !== purpose) continue;
      // ⚠️ same admission rule as `edExpectsFor` above, over the arrived half of the split.
      // R2-15-07: the arrival closed the request, not the person's need. They stay here until a bed
      // journey stands for them on the board.
      const held = edReviewClosedByEd(addressing) && edStillHoldsPerson(referral, movements);
      if (addressing.state !== "accepted" && !isAwaitingAnswer(addressing) && !held) continue;
      here.push({ referral, addressing, destination });
    }
  }
  return here.sort((a, b) => a.referral.raisedAt - b.referral.raisedAt || byRecordOrder(a.referral, b.referral));
}

export function edReferralsFor(
  referrals: readonly Referral[],
  edId: string,
  purpose: ReferralPurpose,
): EdAddressedReferral[] {
  const addressed: EdAddressedReferral[] = [];
  for (const referral of referrals) {
    for (const addressing of referral.destinations) {
      const destination = addressing.destination;
      if (destination.kind !== "emergency_department") continue;
      if (destination.edId !== edId) continue;
      if (destination.purpose !== purpose) continue;
      // ⚠️ this worklist admits `queued` only, and a withdrawn addressing — still
      // `state === "queued"` under O-17.11 — is not something this department still owes anybody.
      if (!isAwaitingAnswer(addressing)) continue;
      addressed.push({ referral, addressing, destination });
    }
  }
  return addressed.sort((a, b) => a.referral.raisedAt - b.referral.raisedAt || byRecordOrder(a.referral, b.referral));
}

/**
 * The mirror of `edReferralsFor` above: every addressing at this department, for this purpose,
 * that has ALREADY ANSWERED — `state !== "queued"` — sorted most-recently-decided first.
 *
 * ⚠️ **A SECOND FUNCTION, DELIBERATELY, NOT A PARAMETER ON `edReferralsFor`.** That function's
 * `queued` scoping is a stated contract its own doc comment names, and the worklist it feeds
 * depends on it staying exactly that narrow. Widening it with a flag would mean every existing
 * caller now has to keep passing the value that preserves today's behaviour — one thing done
 * wrong being one thing away from every inbox on this screen. Duplicating the four-condition match
 * here keeps `edReferralsFor` untouched and keeps this selector's own contract equally narrow: it
 * shows only what has been decided, never what is still waiting.
 *
 * Owner ruling 7, 2026-09-01: a clinician who declines a referral currently has no way to see what
 * they decided once the row leaves the worklist — the row simply disappears, with no undo and
 * nothing on screen to check a mistake against. This selector is what a "recently answered"
 * section renders from.
 *
 * `recentlyDecidedReferrals` above cannot serve this purpose: it keys off `referralState`, the
 * referral's OVERALL derived state, so under `FD-24` an ED addressing that has just declined while
 * a sibling destination stays queued would leave `referralState` at `"queued"` and this referral
 * would never appear there. It is also global rather than scoped to one department and one
 * purpose, and a clinician's "recently answered" list must be both.
 *
 * Sorted on `addressing.decidedAt`, the same field `edId`/`purpose` are read from — never
 * `referral.raisedAt` (that would be "recently referred", not "recently answered") and never
 * `referralDecidedAt`'s cross-destination max (this list already reads one addressing, not the
 * whole referral). `decidedAt` is optional on the type; an addressing missing it sorts last rather
 * than first or throwing, the same defensive-fixture allowance `recentlyDecidedReferrals` makes.
 */
export function edAnsweredReferralsFor(
  referrals: readonly Referral[],
  edId: string,
  purpose: ReferralPurpose,
): EdAddressedReferral[] {
  const answered: EdAddressedReferral[] = [];
  for (const referral of referrals) {
    for (const addressing of referral.destinations) {
      const destination = addressing.destination;
      if (destination.kind !== "emergency_department") continue;
      if (destination.edId !== edId) continue;
      if (destination.purpose !== purpose) continue;
      // The ED's own closure is not an answer it gave, so there is nothing here to check (R2-15-07).
      if (addressing.state === "queued" || edReviewClosedByEd(addressing)) continue;
      answered.push({ referral, addressing, destination });
    }
  }
  return answered.sort((a, b) => (b.addressing.decidedAt ?? -Infinity) - (a.addressing.decidedAt ?? -Infinity));
}

/**
 * The person facts a screen may show for this referral, in display order.
 *
 * `sex` appears only for a ward referral, because it is HELD only there — it sits on the ward arm
 * to be matched against a bed's designation, and a referral to an ED, a medical ward or a community
 * team never carried it. A screen showing a blank where it would have been is showing the truth.
 *
 * Exists so no screen reaches into `destination` itself. Three of them used to read `referral.sex`
 * directly; each would now need its own narrowing, and one of them forgetting is how a
 * "not held here" becomes a crash or an empty cell nobody can explain.
 */
export function referralPersonFacts(referral: Referral): string[] {
  const ward = referral.destinations.find((addressing) => addressing.destination.kind === "psychiatric_ward");
  return ward && ward.destination.kind === "psychiatric_ward"
    ? [referral.ageBand, ward.destination.sex, referral.homeRegion ?? HOME_REGION_NOT_RECORDED]
    : [referral.ageBand, referral.homeRegion ?? HOME_REGION_NOT_RECORDED];
}

/**
 * The same facts, with the absent sex STATED rather than dropped. For the referral board only.
 *
 * 🔴 **WHY THIS IS A SEPARATE FUNCTION AND NOT A FIX TO THE ONE ABOVE — the difference is a privacy
 * ruling, not a style preference.**
 *
 * Ward Lead ruled on 2026-09-06 that the phone card must state the absence in words, the same way
 * `referralSexCell` does for the table, because a shorter list hides the absence rather than
 * reporting it. That ruling is right and is applied here.
 *
 * ⚠️ **BUT `referralPersonFacts` FEEDS FIVE SURFACES, AND ONE OF THEM IS AN EMERGENCY DEPARTMENT
 * SCREEN CARRYING AN EXPLICIT OWNER RULING.** `ward-referral-visibility.ts` records it: because the
 * helper returns a sex only when a ward arm exists, an ED rendering those facts already learns THAT
 * a ward was asked — one bit, in shipped code, and *"the owner was told that when he was asked, and
 * the ruling records it… No fix is scheduled for it and none should be opened."*
 *
 * **Emitting "not a ward referral" from the shared helper would not add a bit — it would turn a bit
 * a careful reader could INFER into a sentence every reader is TOLD.** That is a change in what a
 * department is disclosed, on the one surface whose disclosure the owner was consulted about, made
 * as a side effect of a copy ruling about a phone card. So the board gets its own function and the
 * ED screen keeps the behaviour the owner approved.
 *
 * If the two should converge, that is the owner's call and not an implementer's — the same shape as
 * every other question on these screens.
 */
export function referralPersonFactsStatingSex(referral: Referral): string[] {
  const ward = referral.destinations.find((addressing) => addressing.destination.kind === "psychiatric_ward");
  return ward && ward.destination.kind === "psychiatric_ward"
    ? [referral.ageBand, ward.destination.sex, referral.homeRegion ?? HOME_REGION_NOT_RECORDED]
    : [referral.ageBand, SEX_NOT_HELD, referral.homeRegion ?? HOME_REGION_NOT_RECORDED];
}

/**
 * The sex cell for a table with a fixed Sex column.
 *
 * ⚠️ **WORDS WHERE THE FACT IS NOT HELD, NOT AN EM DASH.** This returned `"—"` until 2026-09-05,
 * with the reasoning that a dash *"is a different statement from an empty cell and reads as one"* —
 * which is true as far as it goes, and stops one step short. **A dash says "nothing here" and this
 * cell has a specific, explainable reason:** `sex` sits on the ward arm, to be matched against a
 * bed's designation, so a referral that asks for no bed never carried one. That is a fact about the
 * REQUEST, and a reader who sees a dash cannot tell it from missing data.
 *
 * ⚠️ **THE SAME RULE IS ALREADY ENFORCED ON THIS FUNCTION'S SIBLING, IN THIS FILE.**
 * `tests/ward-referral-clocks.test.ts` asserts `REFERRAL_CLOCK_TERMS.notInDepartment` is neither a
 * digit nor `"—"`, for the same reason — and its wording, `"not in department yet"`, is the idiom
 * followed here: lower case, a term rather than a sentence, no full stop, screens compose the
 * layout. **One screen family enforcing the rule on one absent value and printing a dash for the
 * other is the drift a house rule exists to stop.**
 *
 * Pinned by `tests/ward-referral-sex-cell.test.ts`, which fails on a dash, on a blank, and on the
 * ward case losing its real value.
 */
export function referralSexCell(referral: Referral): string {
  const ward = referral.destinations.find((addressing) => addressing.destination.kind === "psychiatric_ward");
  return ward && ward.destination.kind === "psychiatric_ward" ? ward.destination.sex : SEX_NOT_HELD;
}

/** What the Sex column says when no bed was asked for, so the fact was never recorded. A term, in
 *  the idiom of `REFERRAL_CLOCK_TERMS` — exported so a test and a screen cannot spell it apart. */
export const SEX_NOT_HELD = "not a ward referral";

export function referralCandidates(
  referral: Referral,
  ward: WardReferralDestination,
  units: Unit[],
  now: Instant,
  /** H7 (D-210 (Josh, 14 Nov 2026)): the shared Ready, from `sharedReadyLookup`. */
  ready?: ReadyBedsLookup,
): { unit: Unit; verdict: EligibilityVerdict }[] {
  return units
    .filter((unit) => ward.unitId === undefined || ward.unitId === unit.id)
    .map((unit) => ({ unit, verdict: referralEligibility(referral, ward, unit, now, ready) }));
}

export type ReferralCandidate = { unit: Unit; verdict: EligibilityVerdict };

/**
 * Item 28 (D-305): the one phrase for a ward request the referrer could not address, because no
 * ward matched, so the bed coordinator places it. Every screen that names the recipient uses this.
 */
export const COORDINATOR_TO_PLACE = "Bed coordinator to place";
/** Item 28: the Wards step's second line when no ward matches. */
export const COORDINATOR_TO_PLACE_LINE = "This referral goes to the bed coordinator to place.";
/** Item 28: the recipient summary line for the coordinator arm. */
export const COORDINATOR_TO_PLACE_RECIPIENT = "To the bed coordinator";
/** Item 28 refusals (D-305), one constant each so a screen and a test cannot spell them apart. */
export const COORDINATOR_TO_PLACE_SENDER_REFUSAL =
  "Only an emergency department or a community team sends a referral to the bed coordinator to place.";
export const COORDINATOR_TO_PLACE_WARD_MATCHES_REFUSAL = "A ward now matches this referral. Choose the ward.";
export const COORDINATOR_TO_PLACE_WARD_ANSWER_REFUSAL =
  "This referral was sent to the bed coordinator to place. The coordinator records the ward's answer.";

/**
 * Item 28 (D-305): the wards that match a ward request's need, one test for the form and the
 * reducer. A ward matches when its cohort is the person's and its bed security is the one asked
 * for, leaving out the sending ward. A ward closed to admissions never matches, because a send to
 * it is refused (`closedToAdmissionsRefusal`; Josh's answer to question 2, 30 Nov 2026).
 */
export function wardsMatchingNeed(
  units: readonly Unit[],
  need: { cohort: ReferralAgeBand; secure: boolean; exceptUnitId?: string },
): Unit[] {
  return units.filter(
    (unit) =>
      cohortOffered(unit, need.cohort) &&
      // REG-179: a ward with both kinds of bed matches either need.
      (need.secure ? unitHasLockedBeds(unit) : unitHasOpenBeds(unit)) &&
      unit.id !== need.exceptUnitId &&
      !unit.isClosed,
  );
}

/** Q28b (clinical sitting 26 Dec 2026): with the age not known, no ward is left out by age. */
export function cohortOffered(unit: Pick<Unit, "cohort">, ageBand: ReferralAgeBand): boolean {
  return ageBand === AGE_NOT_KNOWN || unit.cohort === ageBand;
}

/**
 * Q28b: the age group a bed journey starts with. A journey always has one, so when the referral says
 * the age is not known it takes the accepting ward's; the referral keeps "Age not known".
 */
export function journeyCohort(ageBand: ReferralAgeBand, unit: Pick<Unit, "cohort">): Cohort {
  return ageBand === AGE_NOT_KNOWN ? unit.cohort : ageBand;
}

/** Item 28: a ward arm the bed coordinator places, not yet accepted into a ward. */
export function awaitsCoordinatorPlacement(
  addressing: Pick<ReferralAddressing, "destination" | "acceptedUnitId">,
): boolean {
  return (
    addressing.destination.kind === "psychiatric_ward" &&
    addressing.destination.coordinatorToPlace === true &&
    addressing.acceptedUnitId === undefined
  );
}

/**
 * Decision D-32 (6 October 2026): the referral queue is ordered by waiting time, longest first
 * (earliest `raisedAt`), so nobody is jumped ahead of a person who has waited longer. A tie between
 * referrals raised at the same moment breaks by id, the same as `queueOrder` (H-0330). Urgency stays
 * visible on each row for the clinician to weigh. Scoped to `"queued"` only — an accepted or declined referral has already
 * left the queue a coordinator is working, the same reason `queueOrder` scopes to `isOpen`
 * movements only.
 */
export function referralQueueOrder(referrals: Referral[]): Referral[] {
  return referrals
    .filter(
      (referral) =>
        // ⚠️ `referralState` alone is not enough. It reports "queued" for a referral whose
        // only destinations have all been withdrawn (none accepted, none declined), because
        // withdrawal never touches `state` (O-17.11). Nothing is left for a coordinator to work,
        // so it must not stay on the queue — hence the added check that at least one destination
        // is still genuinely awaiting an answer.
        referralState(referral) === "queued" && referral.destinations.some(isAwaitingAnswer),
    )
    .sort((a, b) => a.raisedAt - b.raisedAt || byRecordOrder(a, b));
}

/**
 * The coordinator's queue: everything still awaiting a ward's answer, plus (R-BEDS-13, Q13) a
 * referral every asked ward declined, which stays until someone places, closes or hands it back.
 * Home, the menu badge and the Referrals board read this one list so their counts agree.
 */
export function coordinatorReferralQueue(referrals: Referral[]): Referral[] {
  return [...referralQueueOrder(referrals), ...referrals.filter(referralAllWardsDeclined)].sort(
    (a, b) => a.raisedAt - b.raisedAt || byRecordOrder(a, b),
  );
}

/**
 * The referral board's "recently decided" section is a DISPLAY truncation, not a domain rule, so
 * it gets its own constant rather than reusing one that means something else. Owner ruling,
 * 2026-09-02: this list holds exactly ten.
 *
 * ⚠️ **NOT `PARALLEL_REFERRAL_CAP` (`ward-model.ts`, = 3).** That constant caps how many
 * destinations one referral may be addressed to in a single act (FD-21) — a domain rule about
 * addressing. This constant caps how many rows a screen renders — a display rule about a list.
 * The two have never had the same value and reusing one for the other was found and fixed on this
 * screen's sibling (the shortlist panel's own display limit had borrowed `PARALLEL_REFERRAL_CAP`);
 * before this constant existed, `recentlyDecidedReferrals` below had no limit at all rather than a
 * borrowed one, which is the defect this constant closes.
 */
export const RECENTLY_DECIDED_DISPLAY_LIMIT = 10;

/**
 * Task 5: every referral no longer queued (`"accepted"` or `"declined"`), most recently decided
 * first — the board's second section, so a coordinator can see what just happened without
 * hunting through the whole history. A referral somehow missing `decidedAt` (the type marks it
 * optional; `ACCEPT_REFERRAL`/`DECLINE_REFERRAL` always set it, but a defensively-authored
 * fixture is not bound to) sorts last rather than throwing or silently coming first.
 *
 * Capped at `RECENTLY_DECIDED_DISPLAY_LIMIT` (owner ruling, 2026-09-02) — the sort above runs
 * over EVERY decided referral first, and only the truncation to ten happens after, so the ten
 * shown are always the ten most recently decided by `decidedAt`, never the first ten this array
 * happened to hold before sorting.
 */
export function recentlyDecidedReferrals(referrals: Referral[]): Referral[] {
  return decidedReferrals(referrals)
    .sort((a, b) => (referralDecidedAt(b) ?? -Infinity) - (referralDecidedAt(a) ?? -Infinity))
    .slice(0, RECENTLY_DECIDED_DISPLAY_LIMIT);
}

/**
 * Every referral that has been decided, uncapped — the denominator behind the board's heading.
 *
 * 🔴 **THE BOARD'S HEADING READ "Recently decided (10)" WHILE EIGHTEEN HAD BEEN DECIDED.** The
 * count it printed was `decided.length` on the list AFTER `.slice(0, RECENTLY_DECIDED_DISPLAY_LIMIT)`,
 * so it named the display cap while reading as a total. It was correct for months only because the
 * seed sat below the cap; the day the seed crossed ten, the same expression started making a claim
 * about how much has happened out of a number that only describes how much is shown.
 *
 * ⚠️ **ONE PREDICATE, USED TWICE — deliberately.** `recentlyDecidedReferrals` above now filters
 * through this function rather than repeating `referralState(referral) !== "queued"`, because the
 * shown count and the total must never be able to disagree about what "decided" means. Two copies
 * of a rule with only one updated is the shape that shipped this defect's sibling on the capacity
 * board the same day (census §8).
 */
export function decidedReferrals(referrals: Referral[]): Referral[] {
  return referrals.filter((referral) => {
    const state = referralState(referral);
    if (state !== "queued" || referralClosedByEd(referral)) return true;
    return (
      referral.destinations.length > 0 &&
      referral.destinations.every((addressing) => addressing.withdrawnAt !== undefined)
    );
  });
}

/**
 * "Waiting since" — the figure this task's brief says must be prominent on the board, because
 * length of wait carries the moral weight the urgency-led ordering above does not capture on its
 * own. Mirrors `elapsedLabel` (`ward-derivations.ts`) exactly, for `Referral.raisedAt` rather
 * than `Movement.openedAt` — same `formatElapsed`/`minutesUntil` pair, so a referral's wait and a
 * movement's wait are never worded two different ways.
 */
export function referralWaitLabel(referral: Referral, now: Instant): string {
  return formatElapsed(minutesUntil(now, referral.raisedAt));
}

/**
 * The two clocks `P9-D2` asks for, computed together from ONE `now`.
 *
 * The owner's decision, 2026-08-30: every wait carries **time in department (from triage)** and
 * **time since referral to mental health**, side by side. **The gap between them is the signal** —
 * it says whether the delay sits upstream of mental health or with them, which one clock can only
 * obscure. He rejected referral-only (a patient waits hours before anyone refers, and the screen
 * shows a short wait) and triage-only (mental health looks slow for a delay it could not act on).
 *
 * ⚠️ **`inDepartment` IS `undefined`, NEVER `0`, FOR SOMEONE NOT YET THERE** — `P9-D7`. A community
 * expect sits on the to-see board before arriving, and *"a not-yet-arrived expect showing '0m in
 * department' reads as 'just arrived', which is the opposite of the truth."* Returning a number
 * here would let any screen print it correctly and still lie; returning nothing forces the screen
 * to say the clock does not exist yet.
 *
 * ⚠️ **ONE `now` FOR BOTH, and that is not a tidiness point.** The out-of-area board read two
 * clocks for one comparison on this same model and disagreed with itself. Both durations below are
 * measured against the single `now` the caller passes, and `tests/ward-referral-clocks.test.ts`
 * proves it with a referral triaged at the instant it was raised: two clock sources cannot both
 * report those as equal.
 *
 * **`sinceReferral` STOPS when the person reaches the department after being referred** (`P9-D7`
 * via `P9-F3`: the referral clock runs only until the patient arrives). For someone already there
 * when the referral was raised there is nothing left to end — their triage is in the past — so it
 * keeps running, and `sinceReferralRunning` says which of the two a screen is showing. A stopped
 * duration rendered like a live one is the same class of lie as the zero above.
 *
 * ⚠️ **THE RULING SAYS ARRIVAL AND THE FIELD SAYS TRIAGE, AND THEY ARE DIFFERENT EVENTS.** A patient
 * arrives, waits, and is triaged some time later. `triagedAt` is the closest thing recorded and the
 * arithmetic is unaffected — but **no screen may word either clock as "arrived"**; see
 * `Referral.triagedAt`'s own comment.
 */
export type ReferralClocks = {
  /** Minutes from `raisedAt`; stops at `triagedAt` when the person arrived after being referred. */
  sinceReferral: number;
  /** Whether `sinceReferral` is still counting. A screen must not word a stopped clock as a wait. */
  sinceReferralRunning: boolean;
  /** Minutes since arrival in the department (`inDepartmentAt ?? triagedAt`), or `undefined` when
   *  this person is not there yet. */
  inDepartment: number | undefined;
  /** When staff pressed "Mark arrived" (`inDepartmentAt`); absent when only triage is recorded. */
  markedArrivedAt?: Instant;
};

/**
 * The words a screen uses for the two clocks, so the honest phrasing is the CHEAP one.
 *
 * ⚠️ **This exists because a comment asking screens not to say "arrived" is exactly what already
 * failed.** The field was named `triagedAt` and my own doc comment beside it said "arrival" three
 * times; a reader copying the comment would have written *"arrived 14:20"* on the first screen to
 * render it, asserting a fact this model does not hold. **The name was honest and the prose was
 * not, and prose is the half that gets copied.** So the vocabulary is a value that can be checked
 * rather than a rule that must be remembered — `tests/ward-referral-clocks.test.ts` fails on any
 * term containing "arriv".
 *
 * Terms, not layout: how a hub arranges the two numbers is that screen's decision, and this
 * deliberately does not format them.
 */
export const REFERRAL_CLOCK_TERMS = {
  /** The department clock, while it runs. */
  inDepartment: "in department",
  /** The referral clock, while it runs. */
  sinceReferral: "since referral",
  /** The referral clock once triage has stopped it — a span, not a wait still being served. */
  sinceReferralStopped: "referral to triage",
  /** What a screen says instead of a duration when the person is not in the department yet. */
  notInDepartment: "not in department yet",
} as const;

/**
 * Whether the catchment source recognises this suburb as a PLACE.
 *
 * ⚠️ **Resolved against the real table, never checked for non-emptiness** — the same move as `edId`
 * resolving against the real network. `"12 Wellington St, Perth"` is a non-empty string and would
 * pass a length check, putting a street address into the one field whose entire defence is that it
 * is coarser than one (`PD-3`: a suburb identifies a service area, not a dwelling).
 *
 * ⚠️ **"KNOWN" IS NOT "HAS A CATCHMENT", and conflating the two would refuse real patients.** A
 * suburb the table lists with no follow-up clinic recorded is a real place; so is one whose two
 * documents disagree (`CM-2`'s five contradictions). Both are recordable. Whether anybody can be
 * ROUTED from there is a different question, asked later, by `lookupCatchment` itself — which
 * answers it honestly rather than by refusing the referral.
 *
 * Lives here rather than in `ward-catchment.ts` only because that module is owned by another
 * session tonight; it is built entirely on that module's public API and belongs beside it.
 */
export function referralSuburbIsKnown(name: string): boolean {
  // `typeof` rather than a truthiness check, and not because the type says otherwise: three suites
  // hand the reducer a `RECEIVE_REFERRAL` payload through an `as never` cast with no suburb on it
  // at all, and `undefined.trim()` is a CRASH rather than a refusal. A validator that throws on the
  // input it exists to reject is worse than no validator, because the rejection path is the one
  // nobody exercises.
  if (typeof name !== "string" || name.trim().length === 0) return false;
  const lookup = lookupCatchment(name);
  // Every state except `unknown` means the table has a row. `unknown` splits: one reason is "not in
  // the table at all", the other is "in the table, but the source records no clinic on it" — and
  // the second IS a known place. Reading `state !== "unknown"` alone would refuse it.
  return lookup.state !== "unknown" || lookup.reason === "suburb-in-source-table-but-no-follow-up-clinic-recorded";
}

/**
 * Whether a whole `ReferralSuburb` answer is one the front door accepts.
 *
 * ⚠️ **"Not known" is an ACCEPTED answer, not a failure to answer**, and that distinction is the
 * entire reason this type is a union. A patient of no fixed abode, or one police brought in at 3am
 * with no recorded address, must be referable — they are, if anything, MORE likely to need a bed.
 * See `ReferralSuburb`'s own doc comment for the hour this was not true.
 */
export function referralSuburbIsAnswered(suburb: ReferralSuburb | undefined): boolean {
  if (suburb === null || typeof suburb !== "object") return false;
  if (suburb.kind === "unknown") return SUBURB_UNKNOWN_REASONS.includes(suburb.reason);
  return suburb.kind === "named" && referralSuburbIsKnown(suburb.name);
}

/**
 * What a screen shows for a suburb, including when there is not one.
 *
 * One home for the wording, for the same reason `REFERRAL_CLOCK_TERMS` and
 * `withdrawalReasonLabels` are: every surface that invents its own phrase for absence invents a
 * slightly different one, and "—" beside a real suburb reads as a rendering bug rather than a fact
 * about the patient.
 */
export function referralSuburbLabel(suburb: ReferralSuburb): string {
  return suburb.kind === "named" ? suburb.name : suburbUnknownLabels[suburb.reason];
}

export function referralClocks(
  referral: Pick<Referral, "raisedAt" | "triagedAt"> & Partial<Pick<Referral, "inDepartmentAt">>,
  now: Instant,
): ReferralClocks {
  const { raisedAt, triagedAt, inDepartmentAt } = referral;
  // Clinical sitting 26 Dec 2026, Q28e: time in the department starts at the recorded arrival, not at
  // triage, and matches `hasArrivedInDepartment`. Triage stands in only when no arrival is recorded.
  const arrivedAt = inDepartmentAt ?? triagedAt;
  // Triage ends the referral wait only when it came AFTER the referral. `>= raisedAt` rather than
  // `> raisedAt` so a referral raised and triaged in the same minute counts as reached, which is
  // what a reader would say happened.
  const triagedAfterReferral = triagedAt !== undefined && triagedAt >= raisedAt;
  const referralEnd = triagedAfterReferral ? triagedAt : now;

  return {
    // `Math.max(0, …)` for the same reason `formatElapsed` never prints a negative: a fixture
    // authored at a future anchor, or a re-anchor that moves `now` backwards, must not put
    // "-20m waiting" on a board.
    sinceReferral: Math.max(0, minutesUntil(referralEnd, raisedAt)),
    sinceReferralRunning: !triagedAfterReferral,
    inDepartment: arrivedAt === undefined ? undefined : Math.max(0, minutesUntil(now, arrivedAt)),
    ...(inDepartmentAt === undefined ? {} : { markedArrivedAt: inDepartmentAt }),
  };
}

/**
 * Overdue once the running referral clock passes its tier's target or the any-tier ceiling. Josh's
 * own defaults, not legal limits (D-22, D-24). Lives here so Home and the referral list share it.
 */
export function isReferralOverdue(
  referral: Pick<Referral, "raisedAt" | "triagedAt" | "urgency">,
  now: Instant,
): boolean {
  const clocks = referralClocks(referral, now);
  return (
    clocks.sinceReferralRunning &&
    (clocks.sinceReferral >= OVERDUE_AFTER_MINUTES_BY_TIER[referral.urgency] ||
      clocks.sinceReferral >= OVERDUE_AFTER_ANY_TIER_MINUTES)
  );
}

/** D-338 item 4: an unanswered referral never closes by itself; after this long (72 hours, the any-tier ceiling) it reads "Needs a decision". */
export const NEEDS_DECISION_AFTER_MINUTES = OVERDUE_AFTER_ANY_TIER_MINUTES;

/**
 * D-338 item 4, as Josh clarified on 5 Dec 2026: the 72 hours count from the referral time until ANY
 * ward answers (accepts or declines). Triage does not stop this clock, unlike the referral clock
 * `referralClocks` keeps for the overdue tier.
 */
export function referralNeedsDecision(referral: Pick<Referral, "raisedAt" | "destinations">, now: Instant): boolean {
  const destinations = referral.destinations ?? [];
  const answered = destinations.some(
    (destination) => destination.state === "accepted" || destination.state === "declined",
  );
  // A withdrawn or cancelled referral is closed: nothing is left to decide.
  const open = destinations.length === 0 || destinations.some(isAwaitingAnswer);
  return !answered && open && Math.max(0, minutesUntil(now, referral.raisedAt)) >= NEEDS_DECISION_AFTER_MINUTES;
}

/**
 * Whether this unit has ever confirmed its allocatable bed count — mirrors
 * `ward-morning-rollup.ts`'s own private `hasConfirmedAllocatable` exactly (see that function's
 * doc comment for why the check is `typeof … === "number" && Number.isFinite(…)` rather than a
 * truthiness or `!== undefined` test: the type says `confirmedAt` is always an `Instant`, but a
 * defensively-authored fixture is not bound to honour that, and treating `NaN` or `0` as a real
 * timestamp would silently misreport freshness). Kept local rather than imported — front-door
 * matching must not depend on the morning-rollup feature's module for an unrelated reason to
 * change (see `referralEligibility`'s own doc comment on why matching stays independent of
 * unrelated models).
 */
export function hasConfirmedCapacity(unit: Unit): boolean {
  const confirmedAt = unit.allocatable?.confirmedAt;
  return typeof confirmedAt === "number" && Number.isFinite(confirmedAt);
}

/**
 * The single reason the match view shows for a unit that does not accept this referral —
 * `candidateReason` (`ward-eligibility.ts`), with exactly one override. That function's raw
 * `capacity_freshness` gate detail reads `Last confirmed NaN min ago — stale` for a unit that has
 * NEVER confirmed its allocatable count (see `hasConfirmedCapacity` above): `now -
 * undefined` is `NaN`, and a coordinator must never read a fabricated number where the true
 * answer is "nobody has ever confirmed this". "Never confirmed" states that fact plainly instead
 * — never "0", which would read as a real, if scarce, confirmed count.
 */
/**
 * WHY NOBODY CAN TAKE THIS PATIENT — and the distinction the one banner could not make.
 *
 * 🔴 **"No unit accepts this referral right now" IS TWO DIFFERENT SITUATIONS IN ONE SENTENCE, AND
 * THE WORD DOING THE DAMAGE IS "right now".** It asserts temporality — that this may be different
 * at four o'clock — which is true when every ward is simply full, and **false when no ward in the
 * network is a clinical or legal match.** A coordinator reading it in the second case waits for a
 * bed to free up that will change nothing.
 *
 * **MEASURED 2026-09-06, on the shipped fixture, not hypothetically.** `RF-001` is the one referral
 * with zero accepting units: 23 candidates, **22 fail on `age` and one on `security`. Not one
 * fails on a bed being unavailable.** So the live screen tells a coordinator to wait for capacity
 * on a referral where capacity is not the problem and never was.
 *
 * ⚠️ **A FIRST PROBE OF THIS SAID THE BANNER WAS UNREACHABLE.** It passed `referral.destination`
 * where the screen passes `wardAddressing(referral).destination`, and returned an empty list —
 * plausibly, with no error. The banner is reachable; the question had been asked wrongly.
 *
 * ⚠️ **THREE CLASSES, NOT TWO, AND THE THIRD IS THE ONE THAT INVITES A FALSEHOOD.**
 * `capacity_freshness` means the ward has never confirmed its count — **"nobody knows", which is
 * not "full"**. Counting it as a bed shortage would state fullness no ward has recorded, which is
 * the same defect as "right now" pointing the other way. It is counted separately and worded
 * separately.
 *
 * ⚠️ **THE FIRST FAILING GATE, matching `matchReason` EXACTLY.** A candidate can fail several
 * gates; that function reports the first, and so does this. If the two disagreed, the counts in
 * the banner would not add up to the reasons listed underneath it — and a coordinator checking one
 * against the other would find the screen contradicting itself.
 */
export type NoBedBreakdown = {
  /** Every candidate on the shortlist. Equals the sum of the three below. */
  total: number;
  /** Failed on `allocatable_bed`: this ward would take the patient and has no bed. */
  noBedFree: number;
  /**
   * H8: every check passes except that this ward's bed count is old (`stale_count`). Not the same as
   * full, and not "never confirmed" unless that is the fact.
   */
  capacityUnknown: number;
  /**
   * The newest of those old counts, in minutes, so a sentence can say "not confirmed a bed count in
   * N min" truthfully of every one of them. `undefined` when none of them has ever confirmed one.
   */
  staleSinceMinutes?: number;
  /** Failed on anything else — clinical, legal, cohort, security, a prior decline. */
  notSuitable: number;
};

/**
 * `undefined` when at least one unit accepts, because then there is no "nobody can take this" to
 * explain — the screen lists the accepting units instead. Also `undefined` for an empty shortlist,
 * which is a different situation with its own sentence (see `referral-match.tsx`).
 */
export function noBedBreakdown(candidates: ReferralCandidate[], now?: Instant): NoBedBreakdown | undefined {
  if (candidates.length === 0) return undefined;
  if (candidates.some(candidateAccepts)) return undefined;

  let noBedFree = 0;
  let capacityUnknown = 0;
  let notSuitable = 0;
  let staleSinceMinutes: number | undefined;
  // H8 and H9 (D-210 (Josh, 14 Nov 2026)): counted by the shared classifier, not by the first
  // failing check, so a full locked side or a bay-mix check that only lacks Ready beds counts as
  // "turns on a bed", and `matchReason` below names the same deciding check.
  for (const candidate of candidates) {
    const kind = placementFit(candidate.verdict).kind;
    if (kind === "no_bed") noBedFree += 1;
    else if (kind === "stale_count") {
      capacityUnknown += 1;
      const age = now === undefined ? undefined : bedCountAgeMinutes(candidate.unit, now);
      if (age !== undefined) staleSinceMinutes = Math.min(staleSinceMinutes ?? age, age);
    } else notSuitable += 1;
  }
  return {
    total: candidates.length,
    noBedFree,
    capacityUnknown,
    notSuitable,
    ...(staleSinceMinutes === undefined ? {} : { staleSinceMinutes }),
  };
}

/**
 * Whether a bed becoming free could change this answer — the single fact the word "right now"
 * claims, isolated so no screen has to infer it from three counts.
 *
 * ⚠️ `capacityUnknown` counts as YES. A ward that has never confirmed its numbers might have a bed;
 * saying nothing will change would be as unfounded as saying something will.
 */
export function aFreeBedCouldChangeThis(breakdown: NoBedBreakdown): boolean {
  return breakdown.noBedFree > 0 || breakdown.capacityUnknown > 0;
}

export function matchReason(candidate: ReferralCandidate, now?: Instant): string {
  if (!candidate.verdict.eligible) {
    // H8: the shared classifier's deciding check, so the reason matches the group the row is in.
    const fit = placementFit(candidate.verdict);
    if (fit.kind === "stale_count") {
      if (!hasConfirmedCapacity(candidate.unit)) {
        return `${candidate.unit.name} has never confirmed its allocatable bed count`;
      }
      if (now !== undefined) return staleCountWords(candidate.unit, now);
    }
    if (fit.gate) return fit.gate.detail;
  }
  return candidateReason(candidate.verdict);
}

/**
 * The structural question the match view must answer before the operational one: does ANY unit
 * ANYWHERE in the network run this referral's age band at all? `units` here is always the full
 * network (`referralCandidates` never truncates it — see that function's own doc comment), so
 * this is a real structural fact, never a fact about a shortlist. When this is `false`, "no bed
 * available" would misstate an operational shortage as the true structural gap it is — see this
 * module's own consumer (`referral-match.tsx`) for the exact wording rule.
 *
 * KNOWN LIMIT, recorded rather than fixed (fix round C, review finding M10). This counts a
 * FORENSIC unit as satisfying the age band, and D7 says a forensic bed is never offered to
 * anyone. So a cohort whose only unit were forensic would read as an operational shortage ("No
 * unit accepts this referral right now") for a bed that will never be offered at all — the
 * structural/operational confusion this function exists to prevent, in the one case it does not
 * catch. It is NOT reachable on the shipped fixture: the network's single forensic unit
 * (`brm-adult-secure`) is Adult, and the network holds many other Adult units. The fix is one
 * clause (`&& !unit.forensic`), but it changes which banner a coordinator reads on a clinical
 * surface, so it is left for the owner to authorise rather than taken here — the same rule that
 * required the `sex_mix` correction in `ward-eligibility.ts` to be flagged before it was made.
 */
export function networkHasCohort(referral: Referral, units: Unit[]): boolean {
  return units.some((unit) => cohortOffered(unit, referral.ageBand));
}

/**
 * The one spelling of a decline reason, for every screen that offers or reports one.
 *
 * Display labels only — never a picker's own option set, which is always
 * `REFERRAL_DECLINE_REASONS` itself (same convention as `community-screen.tsx`'s `REFERRAL_SOURCE_LABELS`):
 * a reason missing from this map still renders, via each consumer's `??` fallback, just less
 * prettily. It lives here rather than in `referral-match.tsx` because the board now reports the
 * reason on a decided row as well (review finding I3), and two components spelling one label
 * separately is the defect class this phase has already paid for four times.
 *
 * These are CATEGORY NAMES for an administrative outcome. They carry no figure, timeframe or
 * threshold of any kind, and `tests/ward-referral-model.test.ts` sweeps the VALUES a coordinator
 * actually reads — not merely the enum keys — for a digit, and pins this map's key set to
 * `REFERRAL_DECLINE_REASONS` exactly.
 */
export const DECLINE_REASON_LABELS: Record<DeclineReason, string> = {
  no_suitable_bed: "No suitable bed",
  age_band_not_provided_here: "Age band not provided here",
  sex_designation_unavailable: "Sex designation unavailable",
  secure_bed_unavailable: "Locked bed unavailable",
  belongs_to_another_service: "Belongs to another service",
  referred_elsewhere: "Referred elsewhere",
  // D-78: the ward-only reasons, in the wording the ward screens already used.
  specialling_unavailable: "Specialling unavailable",
  acuity_mix: "Acuity mix",
  capability_mismatch: "Capability mismatch",
  bed_pulled_for_earlier_referral: "Bed pulled for earlier referral",
  /*
   * ⚠️ PLACEHOLDER WORDING. THE OWNER HAS NOT CHOSEN THIS SENTENCE.
   *
   * He chose the SHAPE — a catch-all a ward picks deliberately, never free text — when asked what
   * a ward should do when its real reason is not on the list. The example wording he was shown was
   * illustrative, so no sentence here is his, and this one is mine.
   *
   * ⚠️ TWO PROPERTIES, BOTH LEARNED BY GETTING IT WRONG, AND BOTH MUST SURVIVE ANY REWORDING.
   *
   * ⚠️ 1. IT ASSERTS NO PAST ACT. The first draft was "Another clinical reason — discussed with
   * the referrer". That second half does real work — it stops a catch-all becoming the lazy
   * default that hollows out the other six within a month — but it puts into the record a claim
   * that A CONVERSATION HAPPENED, and nothing here knows whether it did. A ward picking this
   * because it is the only option left would file a discussion it never had, and in any later
   * review of a person's care that record would read as evidence the conversation took place.
   * Same fabricated-record defect as the pre-selected "no suitable bed" this list was just fixed
   * for — about a clinical interaction rather than a bed. A next step cannot be false at the
   * moment it is recorded; a past act can.
   *
   * ⚠️ 2. IT INSTRUCTS NOBODY IN PARTICULAR, because this label has THREE readers and my own
   * second draft failed on that. "Another reason — see the coordinator" renders on
   * `referral-board.tsx:65` — THE COORDINATOR'S OWN BOARD — where it tells a coordinator to go and
   * see themselves. It also renders at `ed-screen.tsx:1175` and `referral-match.tsx:458`. A
   * sentence written for one reader and displayed to another is the same failure as a refusal
   * telling a nurse to record a reason on a screen with no control to record one.
   *
   * So it describes a property of the DECLINE rather than an obligation on a READER — the same
   * move that turned an engine refusal from an instruction into a state, for the same reason.
   * Drafted by Ward Verifier after it withdrew its own first version; the third render site is
   * mine, found when I checked its measurement rather than accepting it.
   */
  another_reason: "Another reason — needs follow-up",
};

/**
 * 🔴 **THE COMMUNITY TEAM'S OWN DECLINE WORDING — A SECOND LIST BY OWNER RULING (O-16.6), NEVER A
 * WIDENING OF THE ONE ABOVE.**
 *
 * ⚠️ **These two maps sit in one file and that is exactly where a future reader consolidates them.**
 * `COMMUNITY_DECLINE_REASONS`' own doc comment (`ward-model.ts`) carries the measurement that forbids
 * it: **zero overlap in meaning across seven bed-placement concepts and four community ones**, with
 * the near-pair named — `belongs_to_another_service` says *this is not our service*,
 * `already_open_to_another_community_team` says *a peer team already holds this person*. **Different
 * claims. A wrong reason is worse than a blunt one.**
 *
 * ✅ **Every word below is the approved drawing's own, copied and not retyped** — seven of the first
 * edition's panel names differed from their drawings because somebody typed them from memory, and
 * the test that caught it failed against a correct screen.
 *
 * 🔴 **THERE IS NO WITHDRAWAL ENTRY HERE AND ITS ABSENCE IS A RULING, NOT AN OMISSION** — O-18.1.
 * The drawing's fifth row is fed by the withdrawal field (O-17.11), because a withdrawal is the
 * sender saying never mind and a decline is the service saying no.
 */
export const COMMUNITY_DECLINE_REASON_LABELS: Record<CommunityDeclineReason, string> = {
  outside_the_teams_catchment: "Outside the team's catchment area",
  needs_inpatient_care_not_community_follow_up: "Assessed as needing inpatient care, not community follow up",
  client_declined_or_could_not_be_contacted: "Client declined the referral, or could not be contacted",
  already_open_to_another_community_team: "Already open to another community team",
};

/**
 * WHAT AN ADDRESSING'S STATE MEANS, in one plain sentence — the one home for this wording, so a
 * refusal and an automatic cancellation are never spelled two different ways on two screens.
 * Owner ruling, 2026-09-01: **"'Refused' and 'cancelled because somewhere else said yes' are shown
 * differently.' The model records both; only refusals are ever displayed. Ruled: show both,
 * labelled differently. Nobody refused that patient and the record must not imply anyone did."**
 *
 * ⚠️ **`declined` AND `cancelled` READ AS OPPOSITES AND MUST NOT BE WORDED ALIKE.** `declined`
 * means a service looked at this referral and said no; `cancelled` means nobody looked at all — a
 * different destination accepted the same referral first (`FD-22`) and this one was closed out
 * automatically as a CONSEQUENCE, never a decision. A shared or vague wording ("Not proceeding",
 * "Closed") would let a cancelled addressing read as a refusal by the service it names, which it
 * never was.
 *
 * Exhaustive by `switch` on `ReferralAddressingState` — the same discipline
 * `referralDestinationKindLabel` above already holds to. There is no `default`, so a fifth state
 * is a compile error here (`tsc` fails on this function directly) rather than a screen quietly
 * rendering a blank cell for it.
 *
 * `accepted` and `queued` are deliberately bare. This is the one home for the STATE word alone,
 * not for a richer sentence a specific screen builds from more than the state — the match view's
 * decided panel names the accepting UNIT, which nothing here has any way to know, and keeps that
 * one branch of its own for exactly that reason.
 *
 * Never reads `decidedBy`: absent by design on a `cancelled` addressing (see `ReferralAddressing`
 * above — "nobody decided it: it is a consequence of an acceptance, not an act"), and reading it
 * here would invite a `"Not recorded"` fallback that reads as though a decision happened.
 */
export function referralAddressingStateLabel(addressing: ReferralAddressing): string {
  // ⚠️ CHECKED BEFORE THE SWITCH, DELIBERATELY NOT A FIFTH CASE ON IT. `withdrawnAt` is a
  // FIELD, not a state (O-17.11) — `RECORD_REFERRER_WITHDRAWAL` leaves `state` at `"queued"` and
  // stamps this instead, so a switch keyed on `state` alone would keep reading a withdrawn
  // addressing as "Queued." forever. See `isAwaitingAnswer` above for the one home of this check.
  if (addressing.withdrawnAt !== undefined) return "Withdrawn by the referrer.";
  if (addressing.state === "queued" && addressing.waitlistedAt !== undefined) return "Waitlisted.";
  switch (addressing.state) {
    case "accepted":
      return "Accepted.";
    case "cancelled":
      if (addressing.closedByEd === "arrived") return "Closed. The patient arrived in the department.";
      if (addressing.closedByEd === "bed_request") return "Closed. The department asked for a ward bed.";
      return "Cancelled — this referral was accepted somewhere else.";
    case "declined": {
      // Mirrors `refusalLines()` in `referral-board.tsx` exactly, including its spelling of the
      // no-reason gap ("Reason not recorded") — one home for the state word, and no third
      // rendering of the same gap. `DECLINE_REFERRAL` requires a reason today, so this branch is
      // unreachable, but this function is now the shared home two screens call into, and a
      // reason-less declined addressing must never render as `"Declined — undefined."`
      //
      // ⚠️ **TWO LABEL MAPS, NOT ONE — O-16.6, community-decline engine fix, 2026-09-17.**
      // `addressing.declineReason` is `ReferralDeclineReason | CommunityDeclineReason` now that a
      // `community_team` addressing can carry a real community reason, so this checks
      // `COMMUNITY_DECLINE_REASON_LABELS` as well — the same `as Record<string, string>` fallback
      // shape `refusalLines()` already uses for this identical problem.
      const reason = addressing.declineReason;
      const label = reason
        ? ((DECLINE_REASON_LABELS as Record<string, string>)[reason] ??
          (COMMUNITY_DECLINE_REASON_LABELS as Record<string, string>)[reason] ??
          reason)
        : "Reason not recorded";
      return `Declined — ${label}.`;
    }
    case "queued":
      return "Waiting.";
  }
}

/**
 * Phase 8 (spec D8, Task 3). One band group: the band, and the candidates whose unit sits in it.
 *
 * `"not_recorded"` is a GROUP KEY, never a label — the one spelling a coordinator reads is
 * `NOT_RECORDED_LABEL` (`ward-distance.ts`), like every other band label on every other screen.
 *
 * Deliberately carries no count field. The two figures each heading shows — how many units are in
 * the band, and how many of those accept this referral — are `candidates.length` and
 * `candidates.filter((candidate) => candidate.verdict.eligible).length`: arithmetic over facts
 * already in this group, derived where they are rendered rather than frozen here. Nothing is
 * hidden by that choice, and it keeps this type a pure rearrangement of the caller's list.
 */
export type TravelBandGroup = { band: TravelBand | "not_recorded"; candidates: ReferralCandidate[] };

/**
 * The group order, derived from `TRAVEL_BANDS` and never hand-written. A parallel list of band
 * names is how two screens end up disagreeing about what bands exist — the same discipline
 * `TRAVEL_BAND_LABELS` holds to.
 *
 * `"not_recorded"` sits last because a gap is not a distance and cannot be placed among them, not
 * because it is far. Nothing in this order ranks anything: `TRAVEL_BANDS`' own doc comment records
 * that `air_transport_only` sits last "for grouping order and for nothing else".
 */
const TRAVEL_BAND_GROUP_ORDER: readonly (TravelBand | "not_recorded")[] = [...TRAVEL_BANDS, "not_recorded"];

/**
 * Phase 8 (spec D8, Task 3): the candidate list rearranged by how far each bed is from where this
 * person lives. A PURE REARRANGEMENT of a list somebody else computed — it adds nothing, removes
 * nothing and decides nothing.
 *
 * Three properties, each pinned by a test in `tests/ward-travel-grouping.test.ts`, because the
 * defining hazard of this phase is grouping quietly becoming ranking and that never arrives as a
 * decision — it arrives as a small helpful sort inside a group, or a group promoted to the top
 * because it is the useful one:
 *
 *  1. **Nothing is lost.** Every candidate lands in exactly one group. The key expression below is
 *     total over `TRAVEL_BAND_GROUP_ORDER` by construction — `unitTravelBand` returns
 *     `TravelBand | undefined`, and `undefined` maps to `"not_recorded"` — so there is no branch a
 *     candidate can fall out of and no bucket to be forgotten. A bed whose band the fixture does
 *     not record is SHOWN as unrecorded, never dropped and never guessed at.
 *  2. **Nothing is reordered inside a group.** `filter` preserves the caller's order, which is the
 *     site table's own order (`allUnits()` in `ward-sites.ts`), the same fixed order the morning
 *     page and the match view already use. There is no comparator here to tune.
 *  3. **Always exactly five groups, empty ones included.** An omitted group is worse than an empty
 *     one: "there is nothing within an hour" is the answer a coordinator came for, and a group
 *     that vanishes when it is empty cannot give it.
 *
 * Distance NEVER gates. Grouping is all this does — `ward-eligibility.ts` knows nothing about a
 * band and has no `travel_time` gate, so a bed three hours away that accepts this referral still
 * says so and still carries its Accept control.
 *
 * The band is looked up per call and never stored — not here, not on a `Referral`, not in a cache.
 * A stored band would outlive the day `ward-travel-bands.ts`'s placeholder values are replaced
 * with checked ones, which is precisely what must not happen.
 *
 * KNOWN LIMIT the signature cannot enforce, recorded rather than papered over: this groups the list
 * it is GIVEN, so "nothing is lost" is a property relative to its own input and not a guarantee
 * that every unit in the network reached it. `referralCandidates` above never truncates, and
 * `tests/ward-travel-grouping.test.ts` asserts separately that the grouped total equals the full
 * unit count — that second test, not this function, is what stops a later screen quietly handing
 * it three units of many.
 */
export function groupCandidatesByTravelBand(referral: Referral, candidates: ReferralCandidate[]): TravelBandGroup[] {
  return TRAVEL_BAND_GROUP_ORDER.map((band) => ({
    band,
    candidates: candidates.filter((candidate) => (unitTravelBand(referral, candidate.unit) ?? "not_recorded") === band),
  }));
}

/**
 * The ONE spelling of "this bed accepts this referral", for every surface that shows or counts
 * one. A row's styling, a row's wording, a group heading's count and any future summary all ask
 * this, so a heading can never mean something subtly different by "accepts" than the row beneath
 * it means. Three screens once each held their own copy of a single label and two of them
 * disagreed; the fix that was learned there is one exported function, not two files agreeing.
 *
 * It reads the verdict already on the candidate and NEVER recomputes eligibility. That is the
 * whole point — see `travelBandGroupCounts` below for why recomputation is the specific way these
 * numbers come apart.
 */
export function candidateAccepts(candidate: ReferralCandidate): boolean {
  return candidate.verdict.eligible;
}

/**
 * The two figures a band group's heading carries (owner decision, 2026-08-29): how many units are
 * in this band, and how many of those accept this referral.
 *
 * **Why this is a shared function rather than arithmetic each screen does for itself.** Two
 * surfaces will show band groups — the match view, and later the network diagram — and "how many
 * of these accept this referral" is a VERDICT, not arithmetic. Two components each deciding what
 * "accepts" means is how this project ended up with three screens holding their own copy of one
 * label, two of which disagreed.
 *
 * **Why it takes the GROUP and not `(referral, units, now)`.** This is the structural guarantee,
 * not a convention: taking the group means the only thing it can count is the very
 * `ReferralCandidate` objects the rows beneath the heading render, reading the `verdict` already
 * computed for each. It is not possible to write a heading that disagrees with its own rows,
 * because there is no second verdict for it to disagree with. A signature taking `now` would
 * permit exactly that divergence — `referralEligibility`'s `capacity_freshness` gate is
 * time-dependent, so a heading recomputed even a moment after the rows could legitimately report a
 * different number for the same beds, and nothing would look wrong in either place.
 *
 * **It counts what is present, never what is missing.** Two positive facts about the beds in this
 * band. There is deliberately no completeness figure, no tally of what the fixture failed to
 * record, and nothing that reads as a shortfall — an absence is shown by the not-recorded group
 * being present and populated, never by a number here. `accepting` is a subset of `units` and is
 * the only ratio these two ever form; neither is related to `outOfAreaLedger`'s counts, which
 * share no denominator with these or with each other.
 *
 * An empty group returns zeroes, and callers still render it: "none within an hour" is the answer
 * a coordinator came for, and a heading that vanishes when its count is zero cannot give it.
 */
export type TravelBandGroupCounts = { units: number; accepting: number };

export function travelBandGroupCounts(group: TravelBandGroup): TravelBandGroupCounts {
  return { units: group.candidates.length, accepting: group.candidates.filter(candidateAccepts).length };
}

/*
 * Phase 8, Task 8. The three pieces of wording a band group's heading and empty state are made of,
 * lifted out of the match view when the network diagram became a SECOND surface that draws band
 * groups.
 *
 * They are shared functions rather than markup written once per screen for the reason this project
 * keeps paying for: three screens once each held their own copy of one label and two of them
 * disagreed. A heading spelled in two components is a heading that can drift in one of them, and a
 * coordinator comparing the diagram against the match view would have no way to tell which spelling
 * was the intended one. The band LABELS themselves still come from `ward-distance.ts` and are not
 * re-spelled here — this only fixes how a group key maps to one, and how the two counts read.
 */

/** The one spelling of a band group's heading, for a real band and for the gap alike.
 *  `NOT_RECORDED_LABEL` is what a coordinator reads; `"not_recorded"` is only ever a key. An
 *  unrecorded band NEVER renders blank — a blank cell in a distance column is read as "close". */
export function travelBandGroupLabel(band: TravelBandGroup["band"]): string {
  return band === "not_recorded" ? NOT_RECORDED_LABEL : TRAVEL_BAND_LABELS[band];
}

// The out-of-area ledger lives in its own file (line cap, 18 Oct 2026), re-exported here.
export { outOfAreaLedger, type OutOfAreaEntry } from "@/components/ward-management/ward-referrals-out-of-area";
