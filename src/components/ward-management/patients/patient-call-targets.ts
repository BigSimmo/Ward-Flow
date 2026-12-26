import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";
import { cadNumberLine } from "@/components/ward-management/ward-cad-number";
import { originName as movementOriginName } from "@/components/ward-management/ward-movement-origin";
import { originPlace } from "@/components/ward-management/origin-place";
import { startsAcceptedJourneyAtEd } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { allEmergencyDepartments, edById } from "@/components/ward-management/ward-sites";
import { edActingPlaceId, type WardAccess } from "@/components/ward-management/ward-role-access";
import type { CallTarget } from "./patient-call-list";
import { PATIENT_MODES, type PatientMode } from "./patient-mode";
import type { ContactRow } from "./patient-now-cards";
import { wardsOwingAnswer } from "@/components/ward-management/ward-waitlist";
import { clockOn } from "./patient-now-records";
import { recordExtrasFor } from "./patient-record-extras";

/** Who to call about this person now, in order, for the patient page. Split out of `patient-now-screen.tsx`. */
export function patientCallTargets({
  mode,
  movement,
  patient,
  wardUnit,
  acceptingUnit,
  acceptedWard,
  policeNotifiedAt,
  units,
  now,
  access,
}: {
  mode: PatientMode;
  movement?: Movement;
  patient?: Patient;
  /** The ward of the open stay, else the one that accepted the journey. */
  wardUnit?: Unit;
  acceptingUnit?: Unit;
  /** An accepted referral whose bed is not pulled yet. */
  acceptedWard?: { referral: Referral; unitName: string };
  policeNotifiedAt?: Instant;
  units: readonly Unit[];
  now: Instant;
  /** The reader's desk. A ward asked is not told to call itself, nor the sending ED its own number. */
  access?: WardAccess;
}): CallTarget[] {
  const originName = movement ? (movementOriginName(movement) ?? "Origin not recorded") : undefined;
  const isTransportBooked = movement?.transport !== undefined && movement.transport.cancelledAt === undefined;
  const cadNumber = movement?.transport?.cadNumber;
  // Who to call now, from the record only. Phone numbers are not held in this prototype.
  const contacts: ContactRow[] = [];
  const acceptedFromEd =
    acceptedWard && startsAcceptedJourneyAtEd(acceptedWard.referral.source)
      ? allEmergencyDepartments().find((ed) => ed.siteCode === acceptedWard.referral.originSiteCode)
      : undefined;
  // D-76: a journey from a community team has the team as its sender, not an ED.
  const sender = movement?.originEdId === undefined && movement ? "Sending community team" : "Sending ED";
  if (mode === "find" || mode === "held") {
    // D-676: the wards that still owe an answer come first. Only wards this desk's own copy names.
    if (mode === "find" && movement && access?.role !== "ward")
      for (const unitId of wardsOwingAnswer(movement)) {
        const askedUnit = units.find((unit) => unit.id === unitId);
        if (askedUnit) contacts.push({ name: askedUnit.name, role: "Yet to answer, nurse in charge" });
      }
    if (originName)
      contacts.push({ name: originName, role: sender === "Sending ED" ? "Sending ED, nurse in charge" : sender });
    if (acceptingUnit) contacts.push({ name: acceptingUnit.name, role: "Receiving ward" });
  } else if (mode === "transit") {
    if (acceptingUnit) contacts.push({ name: acceptingUnit.name, role: "Receiving ward" });
    if (isTransportBooked && movement?.transport)
      contacts.push({
        name: movement.transport.provider,
        role: cadNumber ? `Transport, ${cadNumberLine(cadNumber)}` : "Transport",
      });
    if (originName) contacts.push({ name: originName, role: sender });
  } else if ((mode === "ward" || mode === "leave" || mode === "awol" || mode === "ed") && wardUnit) {
    contacts.push({ name: wardUnit.name, role: "Ward, nurse in charge" });
    if (mode === "awol" && policeNotifiedAt !== undefined)
      contacts.push({ name: "Police", role: `Notified ${clockOn(policeNotifiedAt, now)}` });
  } else if (acceptedWard) {
    // REG-274: accepted with no bed pulled, the sender and the ward are who to call, before a journey.
    contacts.push({
      name: originPlace(acceptedWard.referral),
      role: acceptedFromEd ? "Sending ED, nurse in charge" : "Referred from",
    });
    contacts.push({ name: acceptedWard.unitName, role: "Accepting ward" });
  }
  // Round 2 (1 Nov 2026): with a community team actively caring, the case manager is the first call
  // in the community and the team is named as caring, not as a catchment.
  const activeCommunity = recordExtrasFor(patient?.id)?.community?.find((item) => item.status === "active");
  if (activeCommunity)
    contacts.push({
      name: activeCommunity.caseManager.name,
      // PT1: the title WA community teams use for the person who holds the care.
      role: `Care coordinator, ${activeCommunity.team}`,
      phone: activeCommunity.caseManager.phone,
    });
  if (patient?.catchmentCommunityTeam)
    contacts.push({
      name: patient.catchmentCommunityTeam,
      role:
        activeCommunity?.team === patient.catchmentCommunityTeam
          ? "Community team, caring now"
          : "Catchment community team",
    });
  if (patient?.generalPractitioner && !PATIENT_MODES[mode].placing)
    contacts.push({ name: patient.generalPractitioner, role: "GP" });

  /* Who to call: the same people, each looked up in the On-call directory for a mock number. */
  const originEd = movement ? edById(movement.originEdId) : acceptedFromEd;
  const ownEd = access?.role === "ed" && originEd !== undefined && edActingPlaceId(access, originEd.id) === originEd.id;
  return contacts.map((row): CallTarget => {
    if (originEd && row.name === (originName ?? contacts[0]?.name))
      return { kind: "ed", name: row.name, role: row.role, siteCode: originEd.siteCode, line: "liaison", own: ownEd };
    const ward = units.find((unit) => unit.name === row.name);
    if (ward) return { kind: "ward", name: row.name, role: row.role, unitId: ward.id };
    if (row.name === patient?.catchmentCommunityTeam) return { kind: "team", name: row.name, role: row.role };
    if (isTransportBooked && row.name === movement?.transport?.provider)
      return { kind: "transport", name: row.name, role: row.role };
    return { kind: "plain", name: row.name, role: row.role, phone: row.phone };
  });
}
