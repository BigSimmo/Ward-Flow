"use client";

import { usePageFormsUnsaved } from "@/components/wf/sheet-leave";
import { useDirtyStateGuard } from "./use-dirty-state-guard";

/**
 * R2-25-05 (Josh, 26 Dec 2026, card 30): one guard for every form drawn on a page. A link, the menu,
 * Back or a reload asks first while a form holds something typed or chosen that is not saved. A form
 * in a sheet asks by the same reading (`wf/sheet-leave.ts`). Renders nothing.
 */
export function PageFormLeaveGuard() {
  useDirtyStateGuard(usePageFormsUnsaved());
  return null;
}
