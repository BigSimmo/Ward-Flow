"use client";

import { useState } from "react";
import { Button } from "@/components/wf";
import type { RestrictivePracticeEpisode, WardIncident } from "../restrictive-practice/ward-restrictive-practice";
import type { Unit } from "../ward-model";
import { CorrectEpisodeDialog, CorrectIncidentDialog } from "./correction-dialogs-lazy";

/** Q11: the coordinator's correction of an entry too old for the ward's own page, from Governance. */
export function CoordinatorCorrectButton({
  unit,
  who,
  ...entry
}: { unit: Unit; who: string } & ({ episode: RestrictivePracticeEpisode } | { incident: WardIncident })) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Correct: ${who}`}
        data-testid="governance-restrictive-correct"
      >
        Correct
      </Button>
      {!open ? null : "episode" in entry ? (
        <CorrectEpisodeDialog unit={unit} episode={entry.episode} role="coordinator" who={who} onClose={close} />
      ) : (
        <CorrectIncidentDialog unit={unit} incident={entry.incident} role="coordinator" onClose={close} />
      )}
    </>
  );
}
