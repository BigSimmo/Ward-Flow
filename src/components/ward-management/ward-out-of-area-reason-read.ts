import type { Admission } from "@/components/ward-management/ward-admissions";
import type { OutOfAreaReason } from "@/components/ward-management/ward-clinical-reasons";

/** The reason as it reads now: a stay nobody has answered for is "Not recorded". */
export function outOfAreaReasonOf(admission: Pick<Admission, "outOfAreaReason">): OutOfAreaReason {
  return admission.outOfAreaReason?.reason ?? "Not recorded";
}
