// Broadcast alert events, declared apart from the `WardFlowEvent` union in `ward-flow-events.ts`
// for its line cap.
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type {
  BroadcastCategory,
  BroadcastSeverity,
  BroadcastTargetScope,
} from "@/components/ward-management/alerts/ward-broadcast-model";

export type BroadcastAlertEvent =
  | {
      /** Dispatch a statewide network broadcast directive across inpatient units and ED desks. */
      type: "DISPATCH_BROADCAST_ALERT";
      role: WardFlowRole;
      now: Instant;
      title: string;
      message: string;
      severity: BroadcastSeverity;
      category: BroadcastCategory;
      targetScope: BroadcastTargetScope;
      targetScopeLabel: string;
      durationMinutes: number;
      dispatchedByName: string;
      /** Item 22 (30 Nov 2026 rulings): one line on why a Critical send is Critical. Kept on Critical only. */
      criticalReason?: string;
      /** Absent means a directive. `bed_call` asks wards a set question (10 Oct 2026). */
      kind?: "directive" | "bed_call";
      /**
       * Alerts redesign (Josh, 1 Nov 2026): the desks chosen by group or one by one, ward unit ids and
       * ED ids. Absent means every desk `targetScope` covers. A bed call keeps only the wards.
       */
      targetUnitIds?: string[];
    }
  | {
      /** Acknowledge receipt of an active statewide broadcast alert for a specific ward/unit. */
      type: "ACKNOWLEDGE_BROADCAST_ALERT";
      role: WardFlowRole;
      now: Instant;
      alertId: string;
      unitId: string;
    }
  | {
      /** Stand down an active broadcast directive once network pressure resolves. */
      type: "STAND_DOWN_BROADCAST_ALERT";
      role: WardFlowRole;
      now: Instant;
      alertId: string;
      stoodDownByRole?: WardFlowRole;
    }
  | {
      /**
       * Top 25 item 25: keep an active broadcast alert live for longer. The added time is the
       * fixed `DEFAULT_BROADCAST_EXTENSION_MINUTES`, never a typed value. Ids only.
       */
      type: "EXTEND_BROADCAST_ALERT";
      role: WardFlowRole;
      now: Instant;
      alertId: string;
    }
  | {
      /**
       * Alerts redesign (Q149, 1 Nov 2026): ask more desks on a live directive or bed call. Each id
       * must be a real desk the alert has not asked yet; a bed call asks wards only. Ids only.
       */
      type: "ADD_BROADCAST_ALERT_UNITS";
      role: WardFlowRole;
      now: Instant;
      alertId: string;
      unitIds: string[];
    }
  | {
      /**
       * Global alerts, 10 Oct 2026: the coordinator asks the accepting ward (or the wards still
       * considering the referral) to pull one patient now. Ids only, no typed text.
       */
      type: "RAISE_PULL_NOW";
      role: WardFlowRole;
      now: Instant;
      movementId: string;
    };
