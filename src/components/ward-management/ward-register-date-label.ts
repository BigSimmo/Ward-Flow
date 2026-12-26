import { perthDateText } from "@/components/ward-management/ward-clock";

/** A contact register date ("2026-09-11") as the other screens write one ("11 Sep 2026", REG-216). */
export function registerDateLabel(isoDay: string): string {
  return perthDateText(new Date(`${isoDay}T00:00:00+08:00`), { day: "numeric", month: "short", year: "numeric" });
}
