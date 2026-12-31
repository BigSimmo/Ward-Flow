/*
 * A community team with nobody and nothing on record says so once: one card in place of rows of
 * zeros and empty headings. Any list, change or sent referral brings the usual page back.
 */
import { Inbox, Plus } from "lucide-react";
import { Button, Card, Hero, Icon } from "@/components/wf";
import { contactForTeam } from "@/components/ward-management/community/community-team-contact-mapping";
import { NO_TEAM_CONTACT } from "@/components/ward-management/reference/ward-reference-teams";
import { CommunityViewerLine, SwitchTeamButton } from "./community-screen-hero";
import { teamUnchangedThisShift } from "./community-screen-panels";
import type { CommunityScreenView } from "./community-screen";
import v6 from "./community-team-v6.module.css";
import styles from "./community-team-empty.module.css";

export function communityTeamIsEmpty(view: CommunityScreenView): boolean {
  return (
    !view.isDemoMode &&
    view.caseloadRows.length === 0 &&
    view.waitingCount === 0 &&
    view.lists.currentlyAdmitted.length === 0 &&
    view.lists.expectedBack.length === 0 &&
    view.lists.dischargedIntoTheArea.length === 0 &&
    view.sentReferrals.sent.length === 0 &&
    teamUnchangedThisShift(view)
  );
}

export function CommunityTeamEmptyHero({ view }: { view: CommunityScreenView }) {
  return (
    <div className={v6.standing}>
      <Hero
        level={1}
        title={
          <span data-testid="ward-community-hero-answer">
            {view.team.name} <span className={styles.heroKind}>community team</span>
          </span>
        }
        titleMeta={view.ownTeamOnly ? undefined : <SwitchTeamButton view={view} />}
      />
      <CommunityViewerLine ownTeamOnly={view.ownTeamOnly} />
    </div>
  );
}

export function CommunityTeamEmptyCard({ view }: { view: CommunityScreenView }) {
  const { team, openNewReferral } = view;
  return (
    <Card data-testid="ward-community-empty">
      <div className={styles.card}>
        <span className={styles.icon} aria-hidden="true">
          <Icon icon={Inbox} size={20} />
        </span>
        <div className={styles.text}>
          <h2 className={styles.title}>Nothing here for {team.name} yet</h2>
          <p className={styles.line}>
            Nobody is on the caseload, in hospital or waiting for an answer, and nothing has changed this shift.
            {contactForTeam(team.name) === null ? ` ${NO_TEAM_CONTACT}.` : null}
          </p>
        </div>
        <Button variant="pri" icon={Plus} onClick={openNewReferral}>
          Refer from team
        </Button>
      </div>
    </Card>
  );
}
