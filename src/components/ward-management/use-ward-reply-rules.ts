import { useMemo } from "react";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useSenderPresentation } from "@/components/ward-management/ward-sender-presentation";
import { DEFAULT_REPLY_RULES, type ReplyRules } from "@/components/ward-management/ward-referral-due";

/** The limits this board reads a referral's due time against (`referralDue`), from Settings. */
export function useReplyRules(): ReplyRules {
  const flow = useOptionalWardFlowSelect("configuration", "dayZero");
  const minutes = flow?.configuration.referralDecisionTargetMinutes;
  const communityTeamHours = flow?.configuration.communityTeamHours;
  const dayZero = flow?.dayZero;
  const sender = useSenderPresentation();
  const senderFor = sender.required ? sender.referralFor : undefined;
  return useMemo(
    () =>
      minutes === undefined
        ? { ...DEFAULT_REPLY_RULES, senderFor }
        : { referralDecisionTargetMinutes: minutes, communityTeamHours, dayZero, senderFor },
    [minutes, communityTeamHours, dayZero, senderFor],
  );
}
