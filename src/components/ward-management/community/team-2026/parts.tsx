/*
 * Small pieces the locked community team design repeats (design/community-team-2026-11). Ported
 * from the mock-up's helpers as React, wearing the kit's own components where the kit has one.
 */

import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import type { ReactNode } from "react";
import { SrOnly, StatusGlyph, type WfTone } from "@/components/wf";
import { STAFF_BY_ID, staffName, type DemoClient } from "./midland-demo";
import t from "./team-2026.module.css";

export function Person({ name, umrn, sub }: { name: string; umrn: string; sub?: string }) {
  return (
    <div className={t.person}>
      <span className={t.name}>{name}</span>
      <span className={t.sub}>
        <span className={t.mono}>{umrn}</span>
        {sub ? ` · ${sub}` : ""}
      </span>
    </div>
  );
}

export function Tag({ tone, children, glyph = true }: { tone: WfTone; children: ReactNode; glyph?: boolean }) {
  return (
    <span className={t.tag} data-tone={tone}>
      {glyph ? <StatusGlyph tone={tone} size={12} /> : null}
      {children}
    </span>
  );
}

export function Initials({ id, className }: { id: string; className?: string }) {
  return <span className={`${t.av} ${className ?? ""}`}>{STAFF_BY_ID[id]?.ini}</span>;
}

/** Case manager cell: avatar and full name, or "Psychiatrist only", or a Not allocated tag. */
export function CaseManagerCell({ client }: { client: Pick<DemoClient, "cm" | "psychOnly"> }) {
  if (client.cm) {
    return (
      <span className={t.cm}>
        <Initials id={client.cm} />
        {staffName(client.cm)}
      </span>
    );
  }
  if (client.psychOnly) return <span className={t.muted}>Psychiatrist only</span>;
  return <Tag tone="warning">Not allocated</Tag>;
}

/** "Not seen in 4 weeks", its length read from the clinical values list (RR-27, 26 Dec 2026). */
export const NOT_SEEN_WORDS = `Not seen in ${CLINICAL_VALUES.notSeenPrompt.value / 7} weeks`;

/** Days since last seen: four weeks or more (case managed) carries the one warning mark. */
export function SeenCell({ client }: { client: Pick<DemoClient, "seen" | "psychOnly"> }) {
  const { seen, psychOnly } = client;
  if (seen == null) return <span className={t.muted}>Not yet</span>;
  if (seen >= CLINICAL_VALUES.notSeenPrompt.value && !psychOnly) {
    return (
      <span className={t.strong}>
        <StatusGlyph tone="warning" size={12} />
        {seen}d
      </span>
    );
  }
  return <>{seen >= 35 ? `${Math.round(seen / 7)} weeks` : `${seen}d`}</>;
}

/** REG-290 (clinical sitting, 26 Dec 2026): the order's form and its typed end, "Form 5A, ends 16 Nov". */
export function ctoWords(client: Pick<DemoClient, "ctoForm" | "legalD">): string {
  return `Form ${client.ctoForm}${client.legalD ? `, ${client.legalD.replace(/^Ends/u, "ends")}` : ""}`;
}

/** An order the team's own "CTO review due" list picks out carries the one amber mark. */
export function CtoEnd({ client }: { client: Pick<DemoClient, "ctoForm" | "legalD" | "flags"> }) {
  return (
    <>
      {(client.flags ?? []).includes("ctoDue") ? (
        <>
          <StatusGlyph tone="warning" size={9} /> <SrOnly>CTO review due, </SrOnly>
        </>
      ) : null}
      {ctoWords(client)}
    </>
  );
}

/** Initials of a "Surname, Given" name, given name first. */
export function initialsOf(name: string): string {
  return name
    .replace("Dr ", "")
    .split(", ")
    .map((part) => part[0] ?? "")
    .reverse()
    .join("");
}
