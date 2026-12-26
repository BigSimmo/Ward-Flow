import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { sameNameIds } from "@/components/ward-management/ward-same-name";
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";
import type { DischargeRecord } from "@/components/ward-management/ward-discharge-records";
import { recordName } from "./discharge-board-model";

/** RR-03 (Josh, 26 Dec 2026): the people on Discharges whose surname somebody else on it shares. */
export function dischargeSameNames(records: readonly DischargeRecord[]): ReadonlySet<string> {
  return sameNameIds(
    records.flatMap((record) =>
      record.identity.kind === "linked"
        ? [{ id: record.admissionId, formalName: recordName(record), umrn: record.identity.patient.umrn }]
        : [],
    ),
  );
}

/** The UMRN, age and sex under a name on Discharges, after the same-name tag; nothing with no person linked. */
export function DischargeTellApart({
  record,
  sameNames,
  dayZero,
  now,
  className,
  monoClassName,
  fallback,
}: {
  record: DischargeRecord | undefined;
  sameNames: ReadonlySet<string>;
  dayZero: Date;
  now: Instant;
  className?: string;
  monoClassName?: string;
  /** What stands in when no person is linked. */
  fallback?: string;
}) {
  const patients = useOptionalWardFlowSelect("patients")?.patients;
  if (record?.identity.kind !== "linked") return fallback ? <span className={className}>{fallback}</span> : null;
  const { id, umrn } = record.identity.patient;
  const patient = patients?.find((candidate) => candidate.id === id);
  return (
    <>
      <SameNameTag show={sameNames.has(record.admissionId)} testId={`ward-discharge-same-name-${record.admissionId}`} />
      <span className={className}>
        <span className={monoClassName}>{umrn}</span>
        {ageSexText(patient, dayZero, now)}
      </span>
    </>
  );
}
