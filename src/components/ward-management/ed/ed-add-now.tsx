"use client";

import { useState } from "react";
import { Building2 } from "lucide-react";

import { Button, Card, CardBody, CardHead } from "@/components/wf";
import { EdArrivalTimeField, type EdArrivalAnswer } from "./ed-arrival-time-field";
import { EdSegmentedField } from "./ed-referral-choices";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { calendarDateOf } from "@/components/ward-management/ward-clock";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { readEdArrival } from "@/components/ward-management/ward-ed-arrival-time";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { COHORTS, URGENCY_LEVELS, type Cohort } from "@/components/ward-management/ward-model";
import { AGE_NOT_RECORDED, patientCohort, type Patient } from "@/components/ward-management/ward-patients";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { edById } from "@/components/ward-management/ward-sites";

const EMPTY: EdArrivalAnswer = { edArrivalTime: "", edArrivalDate: "", edArrivalEarlierDay: false };

/**
 * FE-14 (Josh: "own site only"): someone already in this ED goes straight on its board, with the
 * arrival time as typed. An ED desk sees it on a record with nothing open. It sends this ED's own
 * review referral, already in the department, in place of refer, find and Mark arrived.
 */
export function PatientAddToEd({ patient }: { patient: Patient }) {
  const access = useEffectiveWardAccess();
  const { dayZero } = useWardFlowSelect("dayZero");
  const raise = useWardRaise(useRouteRole());
  const now = useWardFlowClock();
  const save = useWardFormSave(`${patient.id}:add-to-ed`);
  const [arrival, setArrival] = useState<EdArrivalAnswer>(EMPTY);
  const [urgency, setUrgency] = useState("");
  const [chosenBand, setChosenBand] = useState<Cohort | "">("");
  const [tried, setTried] = useState(false);
  const ed = access.role === "ed" && access.scope.kind === "ed" ? edById(access.scope.edId) : undefined;
  if (!ed || !dayZero) return null;

  const recorded = patientCohort(patient.dateOfBirth, calendarDateOf(now, dayZero));
  const recordBand = recorded === AGE_NOT_RECORDED ? undefined : recorded;
  const ageBand = recordBand ?? chosenBand;
  const reading = readEdArrival(arrival.edArrivalTime, arrival.edArrivalDate, now, dayZero);
  const tier = URGENCY_LEVELS.find((level) => String(level) === urgency);

  const add = () => {
    setTried(true);
    if (reading.kind !== "ok" || !tier || !ageBand) return;
    save.submit(
      () =>
        raise("RECEIVE_REFERRAL", {
          patientId: patient.id,
          ageBand,
          suburb: { kind: "unknown", reason: "not_known" },
          destinations: [{ kind: "emergency_department", edId: ed.id, purpose: "psychiatric_review" }],
          source: "ed_medical",
          originSiteCode: ed.siteCode,
          urgency: tier,
          transportNeeded: false,
          history: "",
          inDepartmentAt: reading.arrivedAt,
        }),
      () => setArrival(EMPTY),
    );
  };

  return (
    <Card data-testid="ward-patient-add-to-ed">
      <CardHead level={2} icon={Building2} title="In this ED now?" meta={ed.name} />
      <CardBody>
        <EdArrivalTimeField
          answer={arrival}
          now={now}
          dayZero={dayZero}
          missing={tried && (reading.kind === "missing" || reading.kind === "unreadable")}
          onChange={(next) => setArrival((current) => ({ ...current, ...next }))}
        />
        <EdSegmentedField
          label="Urgency"
          testId="ward-patient-add-to-ed-urgency"
          items={URGENCY_LEVELS.map((level) => ({ id: String(level), label: urgencyTierLabel(level) }))}
          value={urgency}
          onChange={setUrgency}
          missing={tried && !tier}
        />
        {recordBand ? null : (
          <EdSegmentedField
            label="Age band"
            testId="ward-patient-add-to-ed-age-band"
            items={COHORTS.map((band) => ({ id: band, label: band }))}
            value={chosenBand}
            onChange={setChosenBand}
            missing={tried && !ageBand}
          />
        )}
        <SaveFailedLine save={save} />
        <Button variant="pri" onClick={add} disabled={save.pending}>
          Add to my ED now
        </Button>
      </CardBody>
    </Card>
  );
}
