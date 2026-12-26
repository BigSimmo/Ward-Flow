"use client";

import { useId } from "react";
import { BedSingle } from "lucide-react";

import { Card, CardBody, CardHead } from "@/components/wf";
import { usePatientNameDisplay } from "@/components/ward-management/settings/discreet-names";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import {
  useOptionalCommunityScopedReferrals,
  useOptionalWardFlowSelect,
} from "@/components/ward-management/ward-flow-provider";
import { patientListName } from "@/components/ward-management/ward-patients";
import styles from "../out-of-area/return-early-alerts.module.css";
import { catchmentInHospital } from "./catchment-in-hospital";
import type { CommunityTeam } from "./community-derivations";
import umrnStyles from "./home-team-heads-up.module.css";

/** REG-174: who from the team's catchment is in hospital, and the dates. Nothing when there is nobody. */
export function CatchmentInHospitalCard({ team, now }: { team: CommunityTeam; now: Instant }) {
  const headingId = useId();
  const nameFor = usePatientNameDisplay();
  const source = useOptionalWardFlowSelect("admissions", "patients");
  const referrals = useOptionalCommunityScopedReferrals();
  if (!source) return null;
  const stays = catchmentInHospital({ ...source, referrals }, team);
  if (stays.length === 0) return null;
  return (
    <Card aria-labelledby={headingId} data-testid="ward-community-catchment-in-hospital">
      <CardHead
        id={headingId}
        icon={BedSingle}
        iconPlain
        title="Your catchment, in hospital"
        meta={`${stays.length} ${stays.length === 1 ? "patient" : "patients"}`}
      />
      <CardBody>
        <ul className={styles.list}>
          {stays.map((stay) => (
            <li key={stay.key} className={styles.row} data-testid="ward-community-catchment-stay">
              <span>
                {nameFor(patientListName(stay.person), stay.person.umrn)} ·{" "}
                <span className={umrnStyles.umrn}>{stay.person.umrn}</span> · in hospital since{" "}
                {formatInstantWithDay(stay.since, now)} ·{" "}
                {stay.expectedOut === null
                  ? "no discharge date recorded"
                  : `expected discharge ${formatInstantWithDay(stay.expectedOut, now)}`}
              </span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
