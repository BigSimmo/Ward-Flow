import { isClockBreached } from "@/components/ward-management/ward-clock";
import { NoEndTimeRecorded } from "@/components/ward-management/ward-legal-end-missing";
import {
  currentLegalPosition,
  legalEndMissing,
  legalFormNowWords,
} from "@/components/ward-management/ward-legal-form-progression";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import type { Movement } from "@/components/ward-management/ward-model";
import type { EdScreenContext } from "./ed-screen-context";
import styles from "./ed.module.css";

/**
 * The form on an ED row, on a line of its own: "Form 4C ends 3:42 pm", the time exactly as typed, or
 * the amber "No end time recorded" (P-251). Nothing when no form is on record; nothing is worked out.
 */
export function EdFormLine({ movement, ctx }: { movement: Movement; ctx: Pick<EdScreenContext, "now" | "dayZero"> }) {
  const words = legalFormNowWords(movement);
  const { dueAt } = currentLegalPosition(movement);
  if (!words && dueAt === undefined) return null;
  return (
    <span className={styles.formLine} data-testid={`ward-ed-form-line-${movement.id}`}>
      {words ?? "Form"}
      {dueAt !== undefined
        ? ` ${isClockBreached(dueAt, ctx.now) ? "ended" : "ends"} ${typedClock(dueAt, ctx.now, ctx.dayZero)}`
        : " "}
      {legalEndMissing(movement) ? <NoEndTimeRecorded /> : null}
    </span>
  );
}
