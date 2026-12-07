/**
 * Which bed number each of a ward's bed tiles sits in (v10 pass 3, Bed board).
 *
 * The ward page builds one tile per bed from the ruled bed states (Ready, then leave, pulled,
 * occupied and closed), so a tile's place is its position in that list: its BASELINE. A stay that
 * the Bed board has placed (`Admission.bedNumber`, written by `PLACE_IN_BED`) is recorded in a
 * numbered bed and must sit there instead. Everything else keeps its baseline where it can, so
 * moving one person changes two beds and no others:
 *
 * 1. A tile whose stay has a recorded bed number sits in that bed.
 * 1a. A tile whose stay has a fixed seat (`seatStays`, audit A1-1) sits in that bed when nothing
 *    recorded sits there, so a stay never moves when another bed changes state.
 * 2. Every other tile keeps its baseline bed when nothing recorded or seated sits there.
 * 1b. A tile with a bed kind (`kind`, a Ready tile on a mixed ward, H10) takes the lowest free bed
 *    of that kind (beds 1 to `lockedBeds` are locked) when one is left.
 * 3. A tile pushed out of its baseline takes the lowest bed left over, in the order it came.
 * 4. A bed held for an accepted referral (`heldBedNumber`) keeps a free tile: if the layout put a
 *    taken tile there, it swaps with a free tile that is not itself on a held bed.
 *
 * Pure and total: any input gives every tile exactly one bed from 1 to `items.length`.
 */
export type BedLayoutItem = {
  /** The admission whose stay this tile shows, when there is one. */
  stayAdmissionId?: string;
  /** A free (Ready) tile, the only kind a held bed may carry. */
  free: boolean;
  /** H-0978: a Closed tile, the only kind a bed closed by number (`Unit.closedBeds`) may carry. */
  closed?: boolean;
  /**
   * H10: a Ready tile of this bed kind on a mixed ward takes the lowest free bed of that kind before
   * any tile takes its baseline, so the Ready tiles read the ward's free locked and open figures.
   */
  kind?: "locked" | "open";
};

export function layoutBedNumbers(
  items: readonly BedLayoutItem[],
  recordedBedOf: (admissionId: string) => number | undefined,
  heldBedNumbers: readonly number[] = [],
  seatOf: (admissionId: string) => number | undefined = () => undefined,
  closedBedNumbers: readonly number[] = [],
  lockedBeds = 0,
): number[] {
  const beds = items.length;
  const holder: number[] = new Array<number>(beds + 1).fill(-1);
  const bedOf: number[] = new Array<number>(beds).fill(0);
  const valid = (bed: number | undefined): bed is number =>
    bed !== undefined && Number.isInteger(bed) && bed >= 1 && bed <= beds;

  items.forEach((item, index) => {
    const recorded = item.stayAdmissionId === undefined ? undefined : recordedBedOf(item.stayAdmissionId);
    if (valid(recorded) && holder[recorded] === -1) {
      holder[recorded] = index;
      bedOf[index] = recorded;
    }
  });
  items.forEach((item, index) => {
    if (bedOf[index] !== 0 || item.stayAdmissionId === undefined) return;
    const seat = seatOf(item.stayAdmissionId);
    if (valid(seat) && holder[seat] === -1) {
      holder[seat] = index;
      bedOf[index] = seat;
    }
  });
  // H-0978 / WS-15: a bed closed by number sits on a Closed tile before any tile takes its baseline,
  // so its own number shows as Closed and no other tile is left carrying it.
  for (const bed of closedBedNumbers) {
    if (!valid(bed) || holder[bed] !== -1) continue;
    const index = items.findIndex((item, at) => item.closed === true && bedOf[at] === 0);
    if (index === -1) continue;
    holder[bed] = index;
    bedOf[index] = bed;
  }
  items.forEach((item, index) => {
    if (bedOf[index] !== 0 || item.kind === undefined) return;
    for (let bed = 1; bed <= beds; bed += 1) {
      if (holder[bed] !== -1 || (bed <= lockedBeds ? "locked" : "open") !== item.kind) continue;
      holder[bed] = index;
      bedOf[index] = bed;
      return;
    }
  });
  items.forEach((_, index) => {
    const baseline = index + 1;
    if (bedOf[index] === 0 && holder[baseline] === -1) {
      holder[baseline] = index;
      bedOf[index] = baseline;
    }
  });
  let next = 1;
  items.forEach((_, index) => {
    if (bedOf[index] !== 0) return;
    while (next <= beds && holder[next] !== -1) next += 1;
    holder[next] = index;
    bedOf[index] = next;
  });

  const held = new Set(heldBedNumbers.filter(valid));
  for (const bed of held) {
    const at = holder[bed];
    if (items[at]?.free) continue;
    // The highest free bed that is not itself held, so the low free beds stay where they were.
    const swapBed = holder.findLastIndex(
      (index, candidate) => candidate >= 1 && !held.has(candidate) && items[index]?.free === true,
    );
    if (swapBed === -1) continue;
    const free = holder[swapBed];
    holder[bed] = free;
    holder[swapBed] = at;
    bedOf[free] = bed;
    bedOf[at] = swapBed;
  }
  return bedOf;
}

/** H-0978: a bed closed by number from `from` until it reopened (`to`), or still closed (`Infinity`). */
export type BedClosureSpan = { bedNumber: number; from: number; to: number };

/** The parts of an admission `seatStays` reads. */
export type SeatedStay = {
  id: string;
  state: string;
  pulledAt: number | null;
  arrivedAt: number | null;
  leftAt: number | null;
  bedKind?: "locked" | "open";
  /** The bed the Bed board recorded for this stay (`Admission.bedNumber`), reserved for its span. */
  bedNumber?: number;
};

/** When a stay took its bed in the replay: its pull, else its arrival. */
export function seatStart(stay: Pick<SeatedStay, "pulledAt" | "arrivedAt">): number {
  return stay.pulledAt ?? stay.arrivedAt ?? Number.NEGATIVE_INFINITY;
}

/** The replay's order: by when the bed was taken, then by id, so the same records give the same beds. */
export function seatReplayOrder(left: { start: number; id: string }, right: { start: number; id: string }): number {
  return left.start === right.start ? (left.id < right.id ? -1 : left.id > right.id ? 1 : 0) : left.start - right.start;
}

/**
 * A FIXED bed number for every stay on one ward (audit A1-1, 13 Oct 2026). Before this, a stay
 * without a recorded bed sat at its tile's position in the state-sorted list, so recording one
 * departure or one absence moved other people to new bed numbers: a wrong-bed hazard.
 *
 * Each stay is seated when it first took a bed (`pulledAt`, else `arrivedAt`) in the lowest bed
 * free at that instant, replaying this ward's stays in time order, and its bed is freed when it
 * left (`leftAt`). A stay's bed therefore depends only on what happened before it took the bed:
 * a later departure, absence, pull or arrival never moves it, and the same records always give
 * the same beds (it survives a reload). A stay that took a locked bed (`bedKind`) on a mixed ward
 * is seated in the locked beds (1 to `lockedBeds`) only, an open one in the open beds only (H10).
 * Waitlisted stays hold no bed. A stay that finds no free bed of its kind is left out, and the
 * layout gives it the lowest bed left over. A current stay is never seated in a bed another overlapping stay has
 * recorded (`bedNumber`): otherwise the layout pins the recorded stay there, moves the other to a
 * leftover bed, and the other jumps back to its seat when the recorded one leaves. The recorded
 * stay itself keeps its replay seat, so a Bed board move reflows nobody else's seat.
 */
export function seatStays(
  beds: number,
  stays: readonly SeatedStay[],
  lockedBeds = 0,
  closures: readonly BedClosureSpan[] = [],
  includeEnded = false,
): Map<string, number> {
  type Span = { id: string; start: number; end: number; kind?: "locked" | "open"; recorded?: number };
  const spans: Span[] = stays.flatMap((stay) => {
    if (stay.state === "waitlisted") return [];
    const start = seatStart(stay);
    const end =
      stay.state === "pulled" || stay.state === "occupied" ? Number.POSITIVE_INFINITY : (stay.leftAt ?? start);
    const recorded =
      stay.bedNumber !== undefined && Number.isInteger(stay.bedNumber) && stay.bedNumber >= 1 && stay.bedNumber <= beds
        ? stay.bedNumber
        : undefined;
    return end > start || end === Number.POSITIVE_INFINITY
      ? [{ id: stay.id, start, end, kind: stay.bedKind, recorded }]
      : [];
  });
  const reservations = spans.filter((span) => span.recorded !== undefined);
  // Audit 24-1, B-01: a recorded stay is never pushed by another's reservation. The layout pins it
  // to its recorded bed, so its replay seat only holds a place; evicting that seat retroactively
  // cascaded, and a second Bed board move shifted untouched people up one bed.
  const reservedAgainst = (bed: number, span: Span) =>
    span.end === Number.POSITIVE_INFINITY &&
    span.recorded === undefined &&
    reservations.some(
      (other) => other !== span && other.recorded === bed && other.start < span.end && span.start < other.end,
    );
  spans.sort(seatReplayOrder);
  const seats = new Map<string, number>();
  const taken: (Span | undefined)[] = new Array<Span | undefined>(beds + 1).fill(undefined);
  const mixed = lockedBeds > 0 && lockedBeds < beds;
  // H-0978 / WS-15: a stay is never seated in a bed that was closed by number while it held one.
  // The reducer refuses closing a bed a stay sits in, so this never moves a stay seated earlier.
  const closedFor = (bed: number, span: Span) =>
    closures.some((closure) => closure.bedNumber === bed && closure.from < span.end && span.start < closure.to);
  const firstFree = (from: number, to: number, span: Span) => {
    for (let bed = from; bed <= to; bed += 1)
      if (taken[bed] === undefined && !reservedAgainst(bed, span) && !closedFor(bed, span)) return bed;
    return 0;
  };
  for (const span of spans) {
    for (let bed = 1; bed <= beds; bed += 1) {
      const holder = taken[bed];
      if (holder !== undefined && holder.end <= span.start) taken[bed] = undefined;
    }
    // D-210 (Josh, 14 Nov 2026), H10: a stay with a recorded bed kind on a mixed ward is seated in
    // that kind's beds only. When none is free it is left out (`bedKindSeatConflicts` names it as a
    // conflict) rather than put in the other kind's numbers, where its tile would read the wrong kind.
    let bed = 0;
    if (mixed && span.kind === "locked") bed = firstFree(1, lockedBeds, span);
    else if (mixed && span.kind === "open") bed = firstFree(lockedBeds + 1, beds, span);
    else bed = firstFree(1, beds, span);
    if (bed === 0) continue;
    taken[bed] = span;
    if (includeEnded || span.end === Number.POSITIVE_INFINITY) seats.set(span.id, bed);
  }
  return seats;
}

/**
 * Every stay's fixed seat on one ward, from exactly the inputs the Bed board uses: the ward's stays,
 * its released pull spans (audit 24-1 CS2-03) and its beds closed by number (H-0978). The roster and
 * the reducer's `SET_BED_CLOSED` both read this, so they never disagree about which bed is taken.
 */
export function wardStaySeats(
  unit: {
    id: string;
    beds: number;
    lockedBeds: number;
    releasedPullSpans?: readonly (Omit<SeatedStay, "id" | "state" | "arrivedAt"> & { admissionId: string })[];
    closedBeds?: readonly { bedNumber: number; at: number; reopenedAt?: number }[];
    /** F-150: stays this desk is not sent, as seat history on its copy (`Unit.seatHistoryStays`). */
    seatHistoryStays?: readonly SeatedStay[];
  },
  admissions: readonly (SeatedStay & { unitId: string })[],
  /** Also return the seat an ended stay held (used to find the bed a discharge vacated). */
  includeEnded = false,
): Map<string, number> {
  const releasedSpans = (unit.releasedPullSpans ?? []).map((span) => ({
    ...span,
    id: `released:${span.admissionId}`,
    state: "released",
    arrivedAt: null,
  }));
  const mixed = unit.lockedBeds > 0 && unit.lockedBeds < unit.beds;
  return seatStays(
    unit.beds,
    [
      ...admissions.filter((admission) => admission.unitId === unit.id),
      ...(unit.seatHistoryStays ?? []),
      ...releasedSpans,
    ],
    mixed ? unit.lockedBeds : 0,
    (unit.closedBeds ?? []).map((mark) => ({
      bedNumber: mark.bedNumber,
      from: mark.at,
      to: mark.reopenedAt ?? Number.POSITIVE_INFINITY,
    })),
    includeEnded,
  );
}
