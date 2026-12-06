"use client";

/**
 * D-339 item 1 (RP7): one plain line on the coordinator's Alerts screen naming the desks with no
 * phone listening, "No phone alerts: Ward 5 desk, ED desk". It covers desks in use (a recently
 * used, unexpired sign-in), so a ward nobody has signed in to lately is not named. Nothing shows when every desk has a
 * phone on, when the server cannot say, or on any desk that is not the coordinator's. The server
 * sends one yes or no per desk, never a device.
 */
import { useContext, useEffect, useState } from "react";

import { StatusGlyph } from "@/components/wf";
import { PhonePushAccessContext } from "@/components/ward-management/shell/ward-phone-push";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import type { Unit } from "@/components/ward-management/ward-model";

import styles from "./alerts.module.css";

type Desk = { role: string; scope: unknown; listening: boolean };

/** How often the line is read again while the screen is open. A desk's phone changes rarely. */
const REREAD_MS = 5 * 60_000;

/** The ward desks and ED desks with no phone listening, named as the app names them, in a stable order. */
export function desksWithoutPhone(desks: readonly Desk[], units: readonly Pick<Unit, "id" | "name">[]): string[] {
  const names = new Set<string>();
  for (const desk of desks) {
    if (desk.listening) continue;
    const scope = desk.scope as { unitIds?: unknown; edId?: unknown } | null | undefined;
    if (desk.role === "ward" && Array.isArray(scope?.unitIds)) {
      const wards = scope.unitIds.flatMap((id) => units.find((unit) => unit.id === id)?.name ?? []);
      if (wards.length > 0) names.add(`${wards.join(" and ")} desk`);
    } else if (desk.role === "ed" && typeof scope?.edId === "string") {
      const name = edShortName(edById(scope.edId));
      if (name) names.add(`${name} desk`);
    }
  }
  return [...names].sort((left, right) => left.localeCompare(right));
}

export function desksWithoutPhoneWords(names: readonly string[]): string | null {
  return names.length === 0 ? null : `No phone alerts: ${names.join(", ")}.`;
}

export function AlertsDesksNoPhone({ enabled }: { enabled: boolean }) {
  const access = useContext(PhonePushAccessContext);
  const { units } = useWardFlowSelect("units");
  const [desks, setDesks] = useState<readonly Desk[]>([]);
  const api = access.kind === "connected" ? access.api : null;
  useEffect(() => {
    const read = api?.pushDesks;
    if (!enabled || !api || !read) return;
    let live = true;
    const load = () =>
      read
        .call(api)
        .then((next) => live && setDesks(next))
        .catch(() => live && setDesks([])); // Cannot say, so say nothing.
    void load();
    const timer = setInterval(() => void load(), REREAD_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, enabled]);
  const words = desksWithoutPhoneWords(desksWithoutPhone(desks, units));
  if (!enabled || !words) return null;
  return (
    <div className={styles.feedbackLine} role="status" data-testid="alerts-desks-no-phone">
      <StatusGlyph tone="neutral" />
      <span className={styles.feedbackText}>{words}</span>
    </div>
  );
}
