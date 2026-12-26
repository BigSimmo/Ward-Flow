import { wardClosedLine } from "@/components/ward-management/capacity/ward-closure";
import type { Unit } from "@/components/ward-management/ward-model";

/** "Men only" is said as the record says it, "Male only"; a ward with no rule says nothing (MR-19). */
export function wardSexRule(unit: Pick<Unit, "sexDesignation">): string | null {
  return unit.sexDesignation === "Female only" || unit.sexDesignation === "Male only" ? unit.sexDesignation : null;
}

/** "Closed to admissions · Staffing · Male only": what stops an admission, or null when nothing does. */
export function wardAdmissionRules(unit: Unit): string | null {
  return [wardClosedLine(unit), wardSexRule(unit)].filter(Boolean).join(" · ") || null;
}
