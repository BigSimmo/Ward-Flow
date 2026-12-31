import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";

/** The stay a discharge notification or absence row names, read from its id. */
export function admissionIdOfInboxId(id: string): string | undefined {
  for (const prefix of [
    INBOX_CATEGORIES.support_notification_discharge.idPrefix,
    INBOX_CATEGORIES.absent_without_leave.idPrefix,
    INBOX_CATEGORIES.leave_return_passed.idPrefix,
    INBOX_CATEGORIES.home_return_review.idPrefix,
  ])
    if (id.startsWith(prefix)) return id.slice(prefix.length) || undefined;
  return undefined;
}
