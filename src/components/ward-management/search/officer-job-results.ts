import { isOfficerJob } from "@/components/ward-management/officer/officer-jobs";
import type { WardAccessRole } from "@/components/ward-management/ward-role-access";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { foldPatientSearchHaystack, type Patient } from "@/components/ward-management/ward-patients";
import { queryWords } from "@/components/ward-management/search/search-text";

type Lookup = {
  readonly patients: readonly Patient[];
  readonly referrals?: readonly Referral[];
  readonly movements: readonly Movement[];
};

/** A person is matched on the shown words alone. A job may also match its places, never a long number. */
function foundByShownWords(query: string, shown: readonly string[], kind: string): boolean {
  if (query.trim() === "") return true;
  const text = shown.map(foldPatientSearchHaystack).join(" ");
  const others = queryWords(query.replaceAll(",", " ")).filter((word) => !text.includes(word));
  return kind === "person" ? others.length === 0 : others.join("").replace(/\D/gu, "").length < 3;
}

/**
 * R2-30-10: the transport desk may not open a person's page or a movement, so the header search
 * dropped both and said "No matches found" for people on that desk's own job list. For that desk a
 * matched person or movement becomes the job itself, opened on My jobs (`?job=`), under the name the
 * job already shows and with no record number. A person with no live job still finds nothing. Every
 * other desk's results pass through unchanged. `query` must fit what the job already shows (its name or
 * its own number): a record number or date of birth never points to a named job.
 */
export function officerJobResults<
  T extends { kind: string; kindLabel: string; id: string; title: string; meta: string; href: string },
>(item: T, role: WardAccessRole, lookup: Lookup, query: string): T[] {
  if (role !== "officer" || (item.kind !== "person" && item.kind !== "movement")) return [item];
  return lookup.movements.filter(isOfficerJob).flatMap((movement) => {
    const subject = resolveSubjectPatient(movement, lookup);
    if (item.kind === "movement" ? movement.id !== item.id : subject.patient?.id !== item.id) return [];
    if (!foundByShownWords(query, [subject.formalName, subject.displayName, movement.id], item.kind)) return [];
    return [
      {
        ...item,
        kind: "movement",
        kindLabel: "Job",
        id: movement.id,
        title: subject.formalName,
        umrn: undefined,
        dateOfBirth: undefined,
        subjectUmrn: undefined,
        meta: "On your job list",
        href: `/bedchart/transport/officer?job=${encodeURIComponent(movement.id)}`,
      },
    ];
  });
}
