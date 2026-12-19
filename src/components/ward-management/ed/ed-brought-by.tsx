"use client";

import { useId, useState } from "react";
import { Button, ChipGroup, FilterChip, Segmented, StateLine, type ChoiceItem } from "@/components/wf";
import { crewArrivalMode, type CrewArrivalMode } from "@/components/ward-management/ward-crew-handover";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import {
  REFERRED_BY_KINDS,
  REFERRED_BY_LABELS,
  type Movement,
  type ReferredByKind,
} from "@/components/ward-management/ward-model";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import edStyles from "./ed.module.css";
import styles from "./ed-crew-times.module.css";

const CHOICES: ChoiceItem<CrewArrivalMode>[] = [
  { id: "police", label: "Police" },
  { id: "ambulance", label: "Ambulance" },
];

/**
 * D-141 (Josh, 11 Nov 2026): "Brought by: Police / Ambulance" on an ED arrival, so a person recorded
 * in the department without a seeded mode can have their crew's times typed. Optional, and nothing
 * is chosen for the person: the choice starts empty until it is recorded. Choosing does not save;
 * the Save button records it (`RECORD_ARRIVAL_MODE`), so an arrow key never changes the record.
 */
export function EdBroughtBy({ movement, raise }: { movement: Movement; raise: WardRaise }) {
  const baseId = useId();
  const recorded = crewArrivalMode(movement);
  const [draft, setDraft] = useState<CrewArrivalMode>();
  const [status, setStatus] = useState<string>();
  const save = useWardFormSave(`ed-brought-by:${movement.id}`);
  const chosen = draft ?? recorded;
  const changed = draft !== undefined && draft !== recorded;
  const submit = () => {
    const arrivalMode = draft;
    if (arrivalMode === undefined || !changed || save.pending) return;
    setStatus(undefined);
    save.submit(
      () => raise("RECORD_ARRIVAL_MODE", { movementId: movement.id, arrivalMode }),
      () => {
        setDraft(undefined);
        setStatus("Brought by saved.");
      },
    );
  };
  return (
    <section className={edStyles.pxBlock} aria-labelledby={`${baseId}-title`} data-testid="ward-ed-brought-by">
      <h3 id={`${baseId}-title`}>Brought by</h3>
      <div className={styles.broughtByRow}>
        <Segmented
          label="Brought by"
          items={CHOICES}
          // No pre-selection: an unanswered record matches neither choice (D-141).
          value={(chosen ?? "") as CrewArrivalMode}
          onChange={(id) => {
            setStatus(undefined);
            save.clearError();
            setDraft(id);
          }}
          size="md"
          className={styles.broughtBy}
        />
        {changed ? (
          <Button
            type="button"
            variant="pri"
            aria-disabled={save.pending ? "true" : undefined}
            onClick={submit}
            data-testid="ward-ed-brought-by-save"
          >
            Save
          </Button>
        ) : null}
      </div>
      {recorded === undefined && !changed ? (
        <p className={styles.note}>Optional. Mark it to type the crew&apos;s handover times.</p>
      ) : null}
      {save.error ? (
        <StateLine kind="error" compact title={save.error} />
      ) : status ? (
        <p className={styles.note} role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}

/**
 * Item 116 (Josh, 14 Dec 2026 review): "Referred by", beside "Brought by". Brought by is HOW the
 * person arrived; this is WHO sent them. Optional, nothing chosen for the person, and choosing does
 * not save until Save (`RECORD_REFERRED_BY`). A ward desk never sees it.
 */
export function EdReferredBy({ movement, raise }: { movement: Movement; raise: WardRaise }) {
  const baseId = useId();
  const recorded = movement.referredBy;
  const [draft, setDraft] = useState<ReferredByKind>();
  const [status, setStatus] = useState<string>();
  const save = useWardFormSave(`ed-referred-by:${movement.id}`);
  const chosen = draft ?? recorded;
  const changed = draft !== undefined && draft !== recorded;
  const submit = () => {
    const referredBy = draft;
    if (referredBy === undefined || !changed || save.pending) return;
    setStatus(undefined);
    save.submit(
      () => raise("RECORD_REFERRED_BY", { movementId: movement.id, referredBy }),
      () => {
        setDraft(undefined);
        setStatus("Referred by saved.");
      },
    );
  };
  return (
    <section className={edStyles.pxBlock} aria-labelledby={`${baseId}-title`} data-testid="ward-ed-referred-by">
      <h3 id={`${baseId}-title`}>Referred by</h3>
      <div className={styles.broughtByRow}>
        <ChipGroup label="Referred by" labelledBy={`${baseId}-title`}>
          {REFERRED_BY_KINDS.map((kind) => (
            <FilterChip
              key={kind}
              pressed={chosen === kind}
              onPressedChange={(on) => {
                setStatus(undefined);
                save.clearError();
                if (on) setDraft(kind);
              }}
            >
              {REFERRED_BY_LABELS[kind]}
            </FilterChip>
          ))}
        </ChipGroup>
        {changed ? (
          <Button
            type="button"
            variant="pri"
            aria-disabled={save.pending ? "true" : undefined}
            onClick={submit}
            data-testid="ward-ed-referred-by-save"
          >
            Save
          </Button>
        ) : null}
      </div>
      {recorded === undefined && !changed ? (
        <p className={styles.note}>Optional. Who sent them, not how they came. Wards do not see this.</p>
      ) : null}
      {save.error ? (
        <StateLine kind="error" compact title={save.error} />
      ) : status ? (
        <p className={styles.note} role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}
