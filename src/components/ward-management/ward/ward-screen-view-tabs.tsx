// The ward page's three view tabs, split out of `ward-screen.tsx` to keep it under the line cap.
import type { WardTab } from "./ward-screen-tabs";
import styles from "./ward.module.css";

export function WardViewTab({
  view,
  activeTab,
  selectActiveTab,
  decisionsDue,
  decisionsDueLabel,
  referralsWaiting,
  isPhone,
}: {
  view: "home" | "decisions" | "referrals";
  activeTab: WardTab;
  selectActiveTab: (tab: WardTab) => void;
  decisionsDue: number;
  decisionsDueLabel: string;
  referralsWaiting: number;
  isPhone: boolean;
}) {
  if (view === "home")
    return (
      <button
        type="button"
        role="tab"
        id="tabBtn-attn"
        // Josh, 27 Oct 2026: two views, Ward home and Decisions. Placing and moving beds (the old Bed
        // board tab) opens inside Ward home, so Ward home stays the chosen view while it is open.
        aria-selected={activeTab !== "return" && activeTab !== "referrals"}
        tabIndex={activeTab !== "return" && activeTab !== "referrals" ? 0 : -1}
        aria-controls={
          activeTab === "coming"
            ? "tab-coming"
            : activeTab === "out"
              ? "tab-out"
              : activeTab === "beds"
                ? "tab-beds"
                : "tab-attn"
        }
        // Simplification A8 (19 Oct 2026): "Ward home", as the bed board names this tab, so "Home"
        // means only the app's front page.
        aria-label="Ward home (Worth Your Attention)"
        onClick={() => {
          selectActiveTab("attn");
        }}
      >
        <span className={styles.tabLabel} data-label="Ward home">
          Ward home
        </span>
      </button>
    );
  if (view === "decisions")
    return (
      <button
        type="button"
        role="tab"
        id="tabBtn-return"
        aria-selected={activeTab === "return"}
        tabIndex={activeTab === "return" ? 0 : -1}
        aria-controls="tab-return"
        aria-label={`Decisions (Ward record), ${decisionsDue > 0 ? (isPhone ? decisionsDue : `${decisionsDue} Due`) : "Done"}, ${decisionsDueLabel}`}
        onClick={() => {
          selectActiveTab("return");
        }}
      >
        <span className={styles.tabLabel} data-label="Decisions">
          Decisions
        </span>{" "}
        <span id="badgeReturn" title={decisionsDueLabel} aria-hidden="true">
          {/* Page tops (9 Nov 2026): the count alone, a red circle while decisions are due. */}
          {decisionsDue > 0 ? decisionsDue : "Done"}
        </span>
      </button>
    );
  // Josh, 3 Nov 2026 (WH7, reverses CRIT-07): the referral inbox left the top of the page for its
  // own Referrals tab, counted here by everything in it still waiting for this ward's answer: the
  // inbox's referrals plus the bed requests from an emergency department, so the tab never says 0
  // while Ward flow shows one waiting.
  const referralsLabel = `${referralsWaiting} ${referralsWaiting === 1 ? "referral" : "referrals"} waiting`;
  return (
    <button
      type="button"
      role="tab"
      id="tabBtn-referrals"
      aria-selected={activeTab === "referrals"}
      tabIndex={activeTab === "referrals" ? 0 : -1}
      aria-controls="tab-referrals"
      aria-label={`Referrals, ${referralsLabel}`}
      data-testid="ward-tab-referrals"
      onClick={() => {
        selectActiveTab("referrals");
      }}
    >
      <span className={styles.tabLabel} data-label="Referrals">
        Referrals
      </span>{" "}
      <span title={referralsLabel} aria-hidden="true">
        {referralsWaiting}
      </span>
    </button>
  );
}
