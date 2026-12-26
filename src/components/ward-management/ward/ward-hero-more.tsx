"use client";

// D-436 item 3 (Josh, 13 Dec 2026; audit V5-6): the ward hero keeps Confirm numbers, Since you looked
// and Contact as pills, and folds the rarer Staff needed, Open on TV and Switch ward into one More pill.
// Off the phone it is the ward's only More menu, so it also holds Notices, Shift brief and Ward handover
// (REG-106); a phone keeps those at the end of its pinned tab row, under their own name.
// It is the kit menu (arrows, Escape, type-ahead) on the hero chip's look, as Share is on Out of area.

import { Bed, ChevronDown, Ellipsis, Presentation, UserPlus } from "lucide-react";
import { Icon, Menu, heroChipClassName, type MenuItem } from "@/components/wf";
import { useOptionalRouter } from "./ward-screen-helpers";

/** The More pill's test id: Switch ward's list opens under it and gives focus back to it. */
export const WARD_HERO_MORE_TEST_ID = "ward-hero-more";

/** What the More pill can hold; each is left out when this desk or screen does not offer it. */
type WardHeroMoreActions = {
  /** Opens the Staff needed sheet. */
  staffNeeded?: () => void;
  /** This ward's TV screen. */
  tvHref?: string;
  /** Opens the Switch ward list. */
  switchWard?: () => void;
  /** The ward's name, so the Switch ward item says which ward is open now. */
  unitName: string;
  /** Notices, Shift brief and Ward handover, after the ward's own actions. */
  pages?: readonly WardMoreItem[];
};

export type WardMoreItem = Exclude<MenuItem, { kind: "separator" | "heading" }>;

/** The menu's items, in a fixed order; an empty list means no More pill. */
export function wardHeroMoreItems(actions: WardHeroMoreActions, go: (href: string) => void): WardMoreItem[] {
  const items: WardMoreItem[] = [];
  if (actions.staffNeeded) {
    items.push({
      id: "staff-needed",
      label: <span data-testid="ward-staff-needed-open">Staff needed</span>,
      icon: UserPlus,
      onSelect: actions.staffNeeded,
    });
  }
  if (actions.tvHref) {
    const href = actions.tvHref;
    items.push({
      id: "tv",
      label: <span data-testid="ward-open-tv">Open on TV</span>,
      icon: Presentation,
      onSelect: () => go(href),
    });
  }
  if (actions.switchWard) {
    items.push({
      id: "switch",
      label: <span data-testid="ward-switch-btn">Switch ward</span>,
      icon: Bed,
      meta: actions.unitName,
      onSelect: actions.switchWard,
    });
  }
  return [...items, ...(actions.pages ?? [])];
}

/** The More pill on the ward hero, or nothing when it would be empty. */
export function WardHeroMore(actions: WardHeroMoreActions) {
  // Opted out of the React Compiler, as the ward's top bar is: it is on the ward page's first load.
  "use no memo";
  const router = useOptionalRouter();
  const items = wardHeroMoreItems(actions, (href) => {
    if (router) router.push(href);
    else window.location.assign(href);
  });
  if (items.length === 0) return null;
  return (
    <Menu
      label="More ward actions"
      items={items}
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className={heroChipClassName}
          aria-label="More ward actions"
          data-wf-hero-chip=""
          data-ward-brief-menu={actions.pages?.length ? "" : undefined}
          data-testid={WARD_HERO_MORE_TEST_ID}
        >
          <Icon icon={Ellipsis} size={16} />
          <span>More</span>
          <Icon icon={ChevronDown} size={14} />
        </button>
      )}
    />
  );
}
