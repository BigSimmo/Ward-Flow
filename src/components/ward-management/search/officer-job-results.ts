import { isOfficerJob } from "@/components/ward-management/officer/officer-jobs";
import type { WardAccessRole } from "@/components/ward-management/ward-role-access";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";

type Lookup = {
  readonly patients: readonly Patient[];
  readonly referrals?: readonly Referral[];
  readonly movements: readonly Movement[];
};

/**
 * R2-30-10: the transport desk may not open a person's page or a movement, so the header search
 * dropped both and said "No matches found" for people on that desk's own job list. For that desk a
 * matched person or movement becomes the job itself, opened on My jobs (`?job=`), under the name the
 * job already shows and with no record number. A person with no live job still finds nothing. Every
 * other desk's results pass through unchanged.
 */
export function officerJobResults<
  T extends { kind: string; kindLabel: string; id: string; title: string; meta: string; href: string },
>(item: T, role: WardAccessRole, lookup: Lookup): T[] {
  if (role !== "officer" || (item.kind !== "person" && item.kind !== "movement")) return [item];
  return lookup.movements.filter(isOfficerJob).flatMap((movement) => {
    const subject = resolveSubjectPatient(movement, lookup);
    if (item.kind === "movement" ? movement.id !== item.id : subject.patient?.id !== item.id) return [];
    return [
      {
        ...item,
        kind: "movement",
        kindLabel: "Job",
        id: movement.id,
        title: subject.formalName,
        subjectUmrn: undefined,
        meta: "On your job list",
        href: `/bedchart/transport/officer?job=${encodeURIComponent(movement.id)}`,
      },
    ];
  });
}
