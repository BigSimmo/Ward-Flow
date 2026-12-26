import { HoldUpChaseText } from "@/components/ward-management/ward-hold-up-chase-text";
import { Ambulance } from "lucide-react";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { holdUpLine } from "./discharge-hold-ups";
import pageStyles from "./discharges-third-edition.module.css";

/** The reasons as a red tag, each without its "Awaiting". Shared with a held-up stay with no release (N-07). */
export function HoldUpTag({ holdUps }: { holdUps: readonly string[] }) {
  const words = holdUps.map((word) => word.replace(/^Awaiting (\w)/, (_, first: string) => first.toUpperCase()));
  return <span className={pageStyles.blockerTag}>{holdUpLine(words)}</span>;
}

/**
 * A held-up row's "Held up by" cell: every listed reason (PJ-11, D-764) without its "Awaiting", then
 * what it waits on and its stage. Icon rules (3 Nov 2026): the tag carries no triangle; the one
 * act-now mark is the overdue date.
 */
export function HoldUpCell({ release, holdUps }: { release: BedRelease; holdUps: readonly string[] }) {
  return (
    <span className={pageStyles.blockerCell}>
      <HoldUpTag holdUps={holdUps} />
      <HoldUpChaseText admissionId={release.admissionId} className={pageStyles.personMeta} />
      <span className={pageStyles.personMeta}>
        {release.waitingOn ? (
          <>
            <Ambulance size={12} className={pageStyles.inlineIcon} aria-hidden="true" /> {release.waitingOn}
            {" · "}
          </>
        ) : null}
        {release.state === "confirmed" ? "Confirmed" : "Expected"}
      </span>
    </span>
  );
}
