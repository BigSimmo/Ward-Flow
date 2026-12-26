import { useState } from "react";

import {
  useAddressChips,
  useAddressFilter,
  useAddressPick,
  useAddressTab,
} from "@/components/ward-management/ward-url-state";
import type { HandoverChip, HandoverGrouping, HandoverPill, HandoverSort } from "./handover-model";

/**
 * What the Handover page shows, kept in the address as fixed ids (card 30, 26 Dec 2026): Back and a
 * reload keep the tab, and the grouping, order and highlights stay on for the shift.
 */
export type HandoverTab = "pts" | "beds" | "hist";
const TABS: readonly HandoverTab[] = ["pts", "beds", "hist"];
const PILLS: readonly HandoverPill[] = ["act", "urg", "due", "bed", "mov", "new"];
const CHIPS: readonly HandoverChip[] = ["spec", "form", "dec", "day", "mine", "esc"];

export const SORT_LABEL: Record<HandoverSort, string> = {
  wait: "Longest wait first",
  tier: "Tier first",
  due: "Due first",
};

export const GROUPING_LABEL: Record<HandoverGrouping, string> = {
  meet: "Group: meeting order",
  ed: "Group: emergency department",
  ward: "Group: destination ward",
  owner: "Group: owner",
  none: "No groups",
};
const SORTS = Object.keys(SORT_LABEL) as HandoverSort[];
const GROUPINGS = Object.keys(GROUPING_LABEL) as HandoverGrouping[];

/** The scope as it stands in the address: a place id ("network", "ed:..."), never a person. */
const isScope = (value: string): value is string => /^[a-z_]{1,20}(?::[A-Za-z0-9 _-]{1,40})?$/u.test(value);
export function useHandoverScope(linked: string | null): [string | null, (scope: string | null) => void] {
  const [picked, pick] = useAddressPick("scope", isScope);
  // A linked scope is checked against the real places first (`linked`); one chosen here already is one.
  const [chosen, setChosen] = useState<string | null>(null);
  const choose = (scope: string | null) => {
    setChosen(scope);
    pick(scope);
  };
  return [picked !== null && picked === chosen ? picked : linked, choose];
}

export function useHandoverView() {
  const [tab, setTab] = useAddressTab("pane", TABS, "pts");
  const [grouping, setGrouping] = useAddressFilter("group", GROUPINGS, "meet");
  const [sort, setSort] = useAddressFilter("order", SORTS, "wait");
  const [pill, setPill] = useAddressPick("mark", PILLS);
  const [chips, setChips] = useAddressChips("chips", CHIPS);
  return { tab, setTab, grouping, setGrouping, sort, setSort, pill, setPill, chips, setChips };
}
