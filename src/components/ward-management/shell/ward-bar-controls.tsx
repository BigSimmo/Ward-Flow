"use client";

// The bar's own controls, moved out of `ward-bar.tsx` to keep it under the line cap: the phone
// Menu entry, the Service selector with its sheet, the drawer buttons and the primary action.
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { RefObject } from "react";

import { ContextualBackLink, navigateContextuallyBack } from "@/components/contextual-back-link";

import { hasMovedInWardFlow, markWardRouteReplace } from "./ward-back";
import { confirmLeavingShell } from "./ward-leave-guard";
import styles from "./ward-bar.module.css";

/**
 * The header's Back control (`ward-back.ts`): the previous Ward Flow screen, else `parentHref`.
 * `phone` draws it as a button in the Menu button's place on a phone, where `buttonRef` makes it the
 * phone sheets' focus return; otherwise it is a link leading the tablet and desktop bar.
 */
export function WardBarBack({
  parentHref,
  phone,
  liveOverSheet = false,
  buttonRef,
}: {
  parentHref: string;
  phone: boolean;
  liveOverSheet?: boolean;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const router = useRouter();
  if (phone) {
    return (
      <button
        type="button"
        ref={buttonRef}
        className={`${styles.phoneOnly} ${styles.phoneBack}`}
        aria-label="Back"
        data-testid="ward-bar-phone-back"
        data-sheet-inert-skip={liveOverSheet ? "" : undefined}
        onClick={function goBack() {
          navigateContextuallyBack(router, parentHref, hasMovedInWardFlow, markWardRouteReplace, () =>
            confirmLeavingShell(goBack),
          );
        }}
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.75} />
      </button>
    );
  }
  return (
    <ContextualBackLink
      fallbackHref={parentHref}
      canUseHistory={hasMovedInWardFlow}
      onFallback={markWardRouteReplace}
      className={styles.deskBack}
      aria-label="Back"
      data-testid="ward-bar-back"
    >
      <ArrowLeft aria-hidden="true" strokeWidth={2} />
      <span>Back</span>
    </ContextualBackLink>
  );
}
