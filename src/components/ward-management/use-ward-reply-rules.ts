import { useMemo } from "react";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { DEFAULT_REPLY_RULES, type ReplyRules } from "@/components/ward-management/ward-referral-due";

/** The limits this board reads a referral's due time against (`referralDue`), from Settings. */
export function useReplyRules(): ReplyRules {
  const flow = useOptionalWardFlowSelect("configuration", "dayZero");
  const minutes = flow?.configuration.referralDecisionTargetMinutes;
  const communityTeamHours = flow?.configuration.communityTeamHours;
  const dayZero = flow?.dayZero;
  return useMemo(
    () =>
      minutes === undefined
        ? DEFAULT_REPLY_RULES
        : { referralDecisionTargetMinutes: minutes, communityTeamHours, dayZero },
    [minutes, communityTeamHours, dayZero],
  );
}
