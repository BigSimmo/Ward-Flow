// Alerts redesign (1 Nov 2026): the Urgency and Owner arrangements.
// V1-23 (13 Dec 2026 audit): they moved from a segmented switch on the tab row into the More menu,
// so one row of controls sits above the list (tabs and filter chips); the choice is a radio pair.
import { List, Users } from "lucide-react";

import type { MenuItem } from "@/components/wf";

export type ArrangeBy = "urgency" | "owner";

/** The More menu's "Group by" items: a heading, Urgency and Owner as radios, then a separator. */
export function arrangeMenuItems(value: ArrangeBy, onChange: (next: ArrangeBy) => void): MenuItem[] {
  const radio = (id: ArrangeBy, label: string, icon: typeof List): MenuItem => ({
    id: `arrange-${id}`,
    label,
    icon,
    checked: value === id,
    checkable: "radio",
    closeOnSelect: true,
    onSelect: () => onChange(id),
  });
  return [
    { kind: "heading", id: "arrange-heading", label: "Group by" },
    radio("urgency", "Urgency", List),
    radio("owner", "Owner", Users),
    { kind: "separator", id: "arrange-end" },
  ];
}
