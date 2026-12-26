"use client";

import { StatusGlyph } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { Movement } from "@/components/ward-management/ward-model";
import { crewClashWith, crewClashWords, type CrewJourney } from "./ward-crew-clash";

/** FR-26: the one line that says a crew looks booked twice. Renders nothing when no clash can be shown. */
export function CrewClashLine({
  journey,
  now,
  className,
  testId,
  nameOf,
}: {
  journey: CrewJourney;
  now: Instant;
  className: string | undefined;
  testId: string;
  /** Names the other journey's patient, on a desk that already lists them. */
  nameOf?: (movement: Movement) => string;
}) {
  const selected = useOptionalWardFlowSelect("movements");
  const other = crewClashWith(journey, selected?.movements ?? [], now);
  if (!other) return null;
  return (
    <p className={className} data-testid={testId} role="status">
      <StatusGlyph tone="warning" size={9} /> {crewClashWords(nameOf?.(other))}
    </p>
  );
}
