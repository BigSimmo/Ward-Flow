"use client";

import { useContext, type RefObject } from "react";
import { ChevronsUpDown, Lock, LogOut, Repeat, RotateCcw, Settings } from "lucide-react";
import { useRouter } from "next/navigation";

import { Menu, type MenuItem } from "@/components/wf";
import { useCanLeaveDemo, useLeaveDemo } from "@/components/ward-management/shell/leave-demo";
import { useResetDemo } from "@/components/ward-management/demo-reset/ward-reset-demo";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { personaRoleLine } from "@/components/ward-management/shell/ward-desk-personas";
import { lockNow } from "@/components/ward-management/shell/ward-menu-events";
import { settingsHref } from "@/components/ward-management/shell/ward-facade";
import {
  APPEARANCE_CHOICES,
  appearanceChoice,
  chooseAppearance,
} from "@/components/ward-management/shell/ward-appearance-choices";
import { useWardDocumentPreferences } from "@/components/ward-management/shell/ward-rail-preferences";
import rail from "@/components/ward-management/shell/ward-rail.module.css";
import parts from "@/components/ward-management/shell-next/next-rail.module.css";

/* ── Account menu (DK1, Josh, 3 Nov 2026) ───────────────────────────────────────────────────── */

/**
 * The rail's person (and the iPad sheet's) opens an account menu: who is signed in, Settings (Help has
 * its own rail row, header link and phone row), then Switch desk for an account with more than one membership, or in the local demo "Try another
 * desk (demo)", which opens the desk drawer the person used to open. Sign out ends it, signed in only.
 * It replaced "Go to a desk" on the person, which listed every desk and no longer fits signing in.
 */
export function RailAccountMenu({
  persona,
  place,
  viewing,
  variant,
  onTryAnotherDesk,
  onLeave,
  triggerRef,
}: {
  persona: { name: string; initials: string; role: string };
  /** The desk's place ("Perth Central Desk"), when it belongs to this person. */
  place?: string | null;
  /** "Viewing … as …", when a desk page opened by its link belongs to another desk. */
  viewing?: string | null;
  /** `rail` is the rail's own card; `sheet` the iPad More pages foot. */
  variant: "rail" | "sheet";
  onTryAnotherDesk: () => void;
  /** Closes the sheet that holds the menu before an item acts. */
  onLeave?: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  const session = useContext(SharedSessionContext);
  const router = useRouter();
  const canLeaveDemo = useCanLeaveDemo();
  const leave = useLeaveDemo();
  // The sheet that holds the menu stays until the reset is confirmed: closing it would drop the question.
  const resetDemo = useResetDemo(onLeave);
  const act = (run: () => void) => () => {
    onLeave?.();
    run();
  };
  const appearance = appearanceChoice(useWardDocumentPreferences());
  const roleLine = place ? `${persona.role} · ${place}` : persona.role;
  // Role audit 14 Dec 2026 (D-446): a role that is also the name is said once, not under itself.
  const menuRoleLine = persona.role === persona.name && !place ? null : roleLine;
  // U56 (30 Nov 2026): the rail card of a desk with no drawn persona shows its role as its name alone;
  // "Demo desk" stays in the opened account menu, so the demo is still said once.
  const cardRole = personaRoleLine(persona);
  const items: MenuItem[] = [
    {
      kind: "heading",
      id: "who",
      label: (
        <span className={parts.accountHead}>
          <span className={parts.accountName}>{persona.name}</span>
          {menuRoleLine ? <span className={parts.accountRole}>{menuRoleLine}</span> : null}
          {session?.accountEmail ? <span className={parts.accountRole}>{session.accountEmail}</span> : null}
        </span>
      ),
    },
    { id: "lock-now", label: "Lock now", icon: Lock, onSelect: act(lockNow) },
    { id: "settings", label: "Settings", icon: Settings, onSelect: act(() => router.push(settingsHref())) },
  ];
  if (session?.switchRole) {
    items.push({ id: "switch-desk", label: "Switch desk", icon: Repeat, onSelect: act(session.switchRole) });
  } else if (!session) {
    items.push({ id: "try-desk", label: "Try another desk (demo)", icon: Repeat, onSelect: act(onTryAnotherDesk) });
  }
  items.push(
    // V5-25 (D-436): Appearance sits in the account menu, one choice of four.
    { kind: "heading", id: "appearance", label: "Appearance" },
    ...APPEARANCE_CHOICES.map((choice): MenuItem => ({
      id: `appearance-${choice.id}`,
      label: (
        <span className={parts.themeChoice}>
          <span className={parts.themePreview} data-theme-preview={choice.id} aria-hidden="true">
            {choice.id === "dark" ? null : <span className="day" />}
            {choice.id === "auto" || choice.id === "dark" ? <span className="night" /> : null}
          </span>
          {choice.label}
        </span>
      ),
      checkable: "radio",
      checked: appearance === choice.id,
      onSelect: () => chooseAppearance(choice.id),
    })),
    // Row density, motion and contrast live in Settings, Display (SA-11: the rail's own button is gone).
    {
      id: "appearance-more",
      label: "More display settings",
      onSelect: act(() => router.push(`${settingsHref()}#display`)),
    },
  );
  if (session || canLeaveDemo || resetDemo.offered) items.push({ kind: "separator", id: "sep" });
  if (resetDemo.offered) {
    // D-693: beside Leave the demo, in demo workspaces only. It asks first.
    items.push({ id: "reset-demo", label: "Reset demo", icon: RotateCcw, onSelect: resetDemo.ask });
  }
  if (session) {
    items.push({ id: "sign-out", label: "Sign out", icon: LogOut, onSelect: act(() => session.signOut()) });
  } else if (canLeaveDemo) {
    // Live audit item 22: the public demo's way out (`shell/leave-demo.ts`).
    items.push({
      id: "leave-demo",
      // Audit two (#43): the label says what leaving does, in 12 ink-3 under the label.
      label: (
        <span className={parts.accountHead}>
          <span>Leave the demo</span>
          <span className={parts.accountRole}>Clears this demo and ends the demo code</span>
        </span>
      ),
      icon: LogOut,
      onSelect: act(leave),
    });
  }
  const sheet = variant === "sheet";
  return (
    <>
      <Menu
        label="Account"
        items={items}
        className={parts.accountAnchor}
        trigger={({ ref, ...props }) => (
          <button
            type="button"
            {...props}
            ref={(node) => {
              ref.current = node;
              if (triggerRef) triggerRef.current = node;
            }}
            data-testid={sheet ? "ward-rail-sheet-persona-trigger" : "ward-rail-persona-trigger"}
            className={
              sheet
                ? `${rail.moreFootPerson} ${rail.moreFootPersonBtn}`
                : `${rail.userProfileCard} ${rail.userProfileCardBtn}`
            }
            aria-label={`${persona.name}${cardRole ? `, ${cardRole}` : ""}.${viewing ? ` ${viewing}.` : ""} Account menu`}
            title={cardRole ? `${persona.name} · ${cardRole}` : persona.name}
          >
            {/* CB-3 (axe 4.14 label-content-name-mismatch): the initials are drawn from the attribute,
              so the visible words the name must contain are the name and role alone. */}
            <span className={rail.userAvatar} aria-hidden="true" data-initials={persona.initials} />
            <span className={rail.userMeta}>
              <span className={rail.userName}>{persona.name}</span>
              {cardRole ? (
                <>
                  {" "}
                  <span className={rail.userRole}>{cardRole}</span>
                </>
              ) : null}
            </span>
            <ChevronsUpDown aria-hidden="true" className={rail.userChevron} strokeWidth={1.75} />
          </button>
        )}
      />
      {resetDemo.confirm}
    </>
  );
}
