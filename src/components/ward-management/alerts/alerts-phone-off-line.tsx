"use client";

/**
 * D-339 item 1: one line on Alerts when this device will not buzz with BedChart closed. When it will,
 * the line names the one desk it buzzes for (card 26, R2-24-4). Hidden wherever they cannot apply (the local demo, a signed-out or other-role
 * desk, a browser with no push): those states come back from the hook as something other than the
 * states below.
 */
import { StatusGlyph } from "@/components/wf";
import { Button } from "@/components/wf";
import {
  PHONE_ALERTS_INSTALL_HINT,
  usePhoneAlertsSwitch,
} from "@/components/ward-management/shell/use-phone-alerts-switch";

import { usePhoneDeskWords } from "@/components/ward-management/shell/use-phone-desk-words";

import styles from "./alerts.module.css";

export function phoneOffLineWords(state: string): string | null {
  if (state === "off") return "Phone alerts are off on this device.";
  if (state === "denied") return "Phone alerts are blocked in this browser's settings.";
  if (state === "install") return PHONE_ALERTS_INSTALL_HINT;
  return null;
}

export function AlertsPhoneOffLine() {
  const { state, turnOn } = usePhoneAlertsSwitch();
  const { here, buzzesFor } = usePhoneDeskWords(state);
  const words = !buzzesFor
    ? phoneOffLineWords(state)
    : state === "on"
      ? `This phone buzzes for ${buzzesFor} only.`
      : `This phone buzzes for ${buzzesFor}, not ${here}.`;
  if (!words) return null;
  return (
    <div className={styles.feedbackLine} role="status" data-testid="alerts-phone-off-line">
      <StatusGlyph tone={state === "on" ? "success" : "warning"} />
      <span className={styles.feedbackText}>{words}</span>
      {state === "off" ? (
        <Button size="sm" variant="sec" onClick={turnOn}>
          {buzzesFor ? "Change to this desk" : "Turn on"}
        </Button>
      ) : null}
    </div>
  );
}
