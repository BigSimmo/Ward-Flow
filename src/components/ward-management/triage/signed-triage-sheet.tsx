"use client";

/**
 * A signed triage, to read only (clinical sitting 26 Dec 2026, Q3): everything signing saved, in
 * words, with who signed it and when. A signed triage keeps codes only, so there is no typed text
 * here. Opened from the patient page and from New referral; nothing on it can be changed.
 */
import { DrawerFacts, PanelDrawer } from "@/components/wf";
import { triageLegalWords } from "@/components/ward-management/ward-recorded-facts";

import { PSOLIS_ACTIONS, PSOLIS_PROBLEMS, REFERRAL_TYPES, VENUES } from "./triage-psolis-lists";
import { REVIEW, TIER_LONG, type TriageSignedRecord } from "./triage-record";
import { FACTOR_NAME } from "./triage-risk-data";
import { triageSignedLine } from "./triage-signed-line";

const NOT_RECORDED = "Not recorded";
const REVIEW_NAME: Readonly<Record<string, string>> = Object.fromEntries(REVIEW);

type CodeList = readonly (readonly [code: string, name: string, ...rest: (string | null)[]])[];

function named(list: CodeList, code: string | null | undefined): string {
  return list.find(([key]) => key === code)?.[1] ?? NOT_RECORDED;
}

function factors(record: TriageSignedRecord, part: string): string {
  return (
    record.riskFlags
      .filter((key) => key.includes(part))
      .map((key) => FACTOR_NAME[key] ?? key)
      .join(", ") || "None marked present"
  );
}

/** Older rows hold no problems or actions at all, which is not the same as none chosen. */
function codes(list: CodeList, chosen: readonly string[] | undefined): string {
  if (chosen === undefined) return NOT_RECORDED;
  return chosen.length ? chosen.map((code) => named(list, code)).join(", ") : "None chosen";
}

export function SignedTriageSheet({
  record,
  dayZero,
  onClose,
}: {
  record: TriageSignedRecord;
  dayZero: Date;
  onClose: () => void;
}) {
  return (
    <PanelDrawer
      open
      onClose={onClose}
      title="Signed triage"
      subtitle={triageSignedLine(record, dayZero)}
      closeLabel="Close signed triage"
      testId="ward-signed-triage-sheet"
    >
      <DrawerFacts
        items={[
          { label: "Urgency", value: `${record.urgency}, ${TIER_LONG[record.urgency].toLowerCase()}` },
          { label: "Outcome", value: record.outcome },
          { label: "Legal status", value: triageLegalWords(record) },
          { label: "Current risk", value: factors(record, ".now.") },
          { label: "Past risk", value: factors(record, ".bg.") },
          { label: "Review risk by", value: REVIEW_NAME[record.review] ?? NOT_RECORDED },
          { label: "Problems", value: codes(PSOLIS_PROBLEMS, record.problems) },
          { label: "Action plan", value: codes(PSOLIS_ACTIONS, record.actions) },
          { label: "Venue", value: named(VENUES, record.venue) },
          { label: "Referral type", value: named(REFERRAL_TYPES, record.referralType) },
        ]}
      />
    </PanelDrawer>
  );
}
