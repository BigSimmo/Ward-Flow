"use client";

import { useContext, useEffect, useMemo, useState } from "react";

import type { AuditEvent } from "./ward-audit";
import { useOptionalWardFlowSelect } from "./ward-flow-provider";
import { sessionRefusedLines, type RefusedLine } from "./ward-refused-lines";
import { accessIsWholeNetwork } from "./ward-role-access";
import type { SharedActivityAuditEvent } from "./ward-shared-activity-audit";
import type { SharedWorkspaceClient } from "./ward-shared-client";
import { useEffectiveWardAccess } from "./shell/ward-access-store";
import { SharedAccessContext } from "./shell/ward-shared-access-context";

const READ_EVERY_MS = 60_000;
/** How far back the first read goes: a day of saves, or this many pages. */
const FIRST_READ_PAGES = 5;
const FIRST_READ_MS = 24 * 60 * 60_000;

/** The refusals in one page of the server's audit rows, each named by its own row. */
export function refusalsInAudit(events: readonly SharedActivityAuditEvent[]): RefusedLine[] {
  return events.flatMap((event) => {
    const line = (event as { changes?: { refusal?: RefusedLine } | null }).changes?.refusal;
    return line?.details?.kind === "history-line" ? [{ ...line, id: `refused-${event.sequence}` }] : [];
  });
}

/**
 * R2-15-04: the refused saves on Governance. Signed in, the statewide coordinator's own audit read;
 * in the demo, this session's rejections. `problem` says the server could not be read.
 */
export function useGovernanceRefusals(listed: readonly AuditEvent[]): {
  lines: readonly RefusedLine[];
  problem: boolean;
} {
  const access = useEffectiveWardAccess();
  const rejections = useOptionalWardFlowSelect("rejections")?.rejections;
  const shared = useContext(SharedAccessContext);
  const api = shared?.api as Partial<Pick<SharedWorkspaceClient, "readActivityAuditPage">> | undefined;
  const read = accessIsWholeNetwork(access) ? api?.readActivityAuditPage : undefined;
  const [loaded, setLoaded] = useState<{ lines: readonly RefusedLine[]; problem: boolean }>({
    lines: [],
    problem: false,
  });

  useEffect(() => {
    if (!read) return;
    let cancelled = false;
    let reading = false;
    let whole = false;
    const load = async () => {
      if (reading) return;
      reading = true;
      try {
        const found: RefusedLine[] = [];
        let before: string | undefined;
        for (let page = 0; page < (whole ? 1 : FIRST_READ_PAGES); page++) {
          const { events, complete, nextCursor } = await read(before);
          if (cancelled) return;
          found.push(...refusalsInAudit(events));
          const oldest = Date.parse(events.at(-1)?.committed_at ?? "");
          if (complete || nextCursor === null || Date.now() - oldest > FIRST_READ_MS) break;
          before = nextCursor;
        }
        whole = true;
        setLoaded((shown) => {
          const ids = new Set(found.map((line) => line.id));
          return { lines: [...found, ...shown.lines.filter((line) => !ids.has(line.id))], problem: false };
        });
      } catch {
        if (!cancelled) setLoaded((shown) => ({ ...shown, problem: true }));
      } finally {
        reading = false;
      }
    };
    void load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(refresh, READ_EVERY_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [read]);

  return useMemo(
    () => (shared ? loaded : { lines: sessionRefusedLines(rejections ?? [], listed), problem: false }),
    [shared, loaded, rejections, listed],
  );
}
