"use client";

import { useEffect, useRef } from "react";

import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { homeHrefFor } from "@/components/ward-management/ward-role-access";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { useOptionalToast } from "@/components/wf";

import { useWardAccessSnapshot } from "./ward-access-store";
import { useHeldCovers, type HeldCover } from "./ward-held-covers";

/** The cover already announced, and to whom. Memory only: the page tree is rebuilt when a desk changes. */
let told: { holder: string; covers: Map<string, { cover: HeldCover; toast: string | null }> } | null = null;

export function resetCoverWatcherForTests(): void {
  told = null;
}

/**
 * Card 26 (R2-24-3, 10, 17): one message when cover of another ward or ED starts, saying what is now
 * covered and how to open it, and one when it ends, with the way back to My ward. The person stays on
 * the page they are on. Each stays until it is closed. Renders nothing.
 */
export function WardCoverWatcher() {
  const { holder, covers } = useHeldCovers();
  const { access } = useWardAccessSnapshot();
  const toast = useOptionalToast();
  const now = useWardFlowClock(0);
  const latest = useRef({ now, access });
  useEffect(() => {
    latest.current = { now, access };
  });

  useEffect(() => {
    if (!holder || !toast) return;
    if (told?.holder !== holder) {
      // Another person's or desk's message never stays up for this one.
      for (const { toast: id } of told?.covers.values() ?? []) if (id) toast.dismiss(id);
      told = { holder, covers: new Map() };
    }
    const at = latest.current.now;
    for (const [id, { cover, toast: shown }] of [...told.covers]) {
      if (covers.some((held) => held.id === id)) continue;
      told.covers.delete(id);
      if (shown) toast.dismiss(shown);
      const home = latest.current.access;
      toast.push({
        tone: "info",
        title: `Your cover of ${cover.place} ended at ${formatInstantWithDay(cover.until < at ? cover.until : at, at)}.`,
        wrap: true,
        duration: 0,
        testId: "ward-cover-ended",
        nextStep: {
          label: home.role === "ward" ? "My ward" : "My home page",
          href: homeHrefFor(home, communityTeamSlug),
        },
      });
    }
    for (const cover of covers) {
      if (told.covers.has(cover.id)) continue;
      const shown = toast.push({
        tone: "info",
        title: `You now cover ${cover.place} until ${formatInstantWithDay(cover.until, at)}.`,
        ...(cover.joined
          ? { nextStep: { label: "Open", href: cover.href } }
          : { body: "To open it, choose Switch desk in your account menu." }),
        wrap: true,
        duration: 0,
        testId: "ward-cover-started",
      });
      told.covers.set(cover.id, { cover, toast: shown });
    }
  }, [holder, covers, toast]);

  return null;
}
